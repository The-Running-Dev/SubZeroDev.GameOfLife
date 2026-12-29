using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace FastLane.Host.Core;

/// <summary>One save slot, as the client's <c>SlotRecord</c>. The envelope is opaque here.</summary>
/// <param name="Generation">+1 on each write; decides nothing.</param>
/// <param name="Revision">Fresh and random on each write, so no two writes leave the same bytes. Absent in older records.</param>
public sealed record SlotRecord(
    int SlotFormat,
    string SlotId,
    int Generation,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Revision,
    string Current,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Previous,
    string SavedAt);

public sealed record SlotSummary(string SlotId, int Generation, string SavedAt, string Status);

/// <summary>
/// The client's <c>ReadResult</c>: <c>ok</c>, <c>recovered</c> (from the backup), <c>damaged</c>,
/// <c>inaccessible</c> or <c>absent</c>. <c>Revision</c> names the stored bytes of both files; the last two have none.
/// </summary>
public sealed record ReadResult(
    string Status,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] SlotRecord? Record = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Cause = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Revision = null);

public enum RemoveMode { Delete, Quarantine }

public sealed class SlotConflictException(string slotId) : Exception($"Slot '{slotId}' was changed somewhere else.");

public sealed class SlotDamagedException(string slotId) : Exception($"Slot '{slotId}' is damaged and was left as it is.");

public sealed class SlotInaccessibleException(string slotId) : Exception($"Slot '{slotId}' could not be opened and was left as it is.");

/// <summary>
/// One JSON file per slot. A write goes to a temporary file, is flushed to disk and then atomically
/// replaces the slot, keeping the replaced file as <c>.bak</c>. Every read, write and removal happens
/// under an exclusive per-slot file lock, which also covers a second instance of the app.
/// A write or removal names the revision it saw and is refused when the stored bytes are no longer those.
/// A damaged slot is never rewritten: reads report it, and hand out the backup when there is one;
/// writes are refused; quarantining moves its files into <c>quarantine/</c>, which nothing deletes.
/// Bytes that cannot be read are never replaced, moved or deleted.
/// </summary>
public sealed partial class SlotStore
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private readonly string _root;

    /// <summary>Test seam: called between the steps of a write or removal, so a test can interrupt it.</summary>
    internal Action<string>? Checkpoint { get; set; }

    public SlotStore(string root)
    {
        _root = root;
        Directory.CreateDirectory(root);
    }

    [GeneratedRegex("^[a-z0-9-]{1,64}\\z")]
    private static partial Regex SlotIdPattern();

    public static bool IsSlotId(string? value) => value is not null && SlotIdPattern().IsMatch(value);

    private string PathFor(string slotId, string extension = ".json") =>
        IsSlotId(slotId) ? Path.Combine(_root, slotId + extension) : throw new ArgumentException("Invalid slot id.", nameof(slotId));

    public IReadOnlyList<SlotSummary> List()
    {
        // Entries, not files: whatever stands where a slot should be is reported.
        var ids = Directory.EnumerateFileSystemEntries(_root)
            .Where(path => path.EndsWith(".json", StringComparison.Ordinal) || path.EndsWith(".bak", StringComparison.Ordinal))
            .Select(path => Path.GetFileNameWithoutExtension(path))
            .Where(IsSlotId)
            .Distinct(StringComparer.Ordinal);
        var slots = new List<SlotSummary>();
        foreach (var id in ids)
        {
            var result = Read(id);
            if (result.Status != "absent")
                slots.Add(new SlotSummary(id, result.Record?.Generation ?? 0, result.Record?.SavedAt ?? "", result.Status));
        }
        return slots;
    }

    public ReadResult Read(string slotId)
    {
        try
        {
            using var guard = Lock(slotId);
            return Inspect(slotId).Result;
        }
        catch (SlotInaccessibleException e) { return new("inaccessible", Cause: e.Message); }
    }

    /// <summary>A null <paramref name="expected"/> creates the slot. Returns the new revision.</summary>
    public string Write(string slotId, string envelope, string? expected)
    {
        using var guard = Lock(slotId);
        var stored = Changeable(slotId);
        if (stored.Result.Status is "damaged" or "recovered") throw new SlotDamagedException(slotId);
        // An absent slot has no revision to the caller, so only a null expectation matches it.
        if (expected != (stored.Result.Status == "absent" ? null : stored.Result.Revision)) throw new SlotConflictException(slotId);

        var record = new SlotRecord(1, slotId, (stored.Result.Record?.Generation ?? 0) + 1, Guid.NewGuid().ToString("N"),
            envelope, stored.Result.Record?.Current, DateTime.UtcNow.ToString("O"));
        var bytes = JsonSerializer.SerializeToUtf8Bytes(record, Json);
        var temporary = PathFor(slotId, $".{Guid.NewGuid():N}.tmp");
        using (var stream = new FileStream(temporary, FileMode.CreateNew, FileAccess.Write, FileShare.None))
        {
            stream.Write(bytes);
            stream.Flush(flushToDisk: true);
        }
        Checkpoint?.Invoke("written");

        var main = PathFor(slotId);
        if (stored.Main.Content is null) Retry(() => File.Move(temporary, main));
        else Retry(() => File.Replace(temporary, main, PathFor(slotId, ".bak")));
        Checkpoint?.Invoke("replaced");
        return RevisionOf(new(bytes), stored.Main);
    }

    /// <summary>Acts only on the bytes <paramref name="observed"/> names. Quarantine moves them; nothing is destroyed.</summary>
    public void Remove(string slotId, string observed, RemoveMode mode)
    {
        using var guard = Lock(slotId);
        var stored = Changeable(slotId);
        if (stored.Result.Status == "absent" || stored.Result.Revision != observed) throw new SlotConflictException(slotId);
        var main = PathFor(slotId);
        var backup = PathFor(slotId, ".bak");

        if (mode == RemoveMode.Delete)
        {
            if (stored.Result.Status != "ok") throw new SlotDamagedException(slotId);
            // Backup first: an interruption must not leave a deleted slot reappearing from it.
            Retry(() => File.Delete(backup));
            Checkpoint?.Invoke("between");
            Retry(() => File.Delete(main));
            return;
        }

        var quarantine = Directory.CreateDirectory(Path.Combine(_root, "quarantine")).FullName;
        var stamp = Path.Combine(quarantine, $"{slotId}.{DateTime.UtcNow.Ticks}.{Guid.NewGuid():N}");
        var files = new[] { (Path: main, stored.Main.Content, Extension: ".json"), (Path: backup, stored.Backup.Content, Extension: ".bak") };
        // Interrupted halfway, a good slot is still good (backup went first) and a damaged one
        // still offers its backup (main went first).
        if (stored.Result.Status == "ok") Array.Reverse(files);
        foreach (var file in files)
        {
            if (file.Content is not null) Retry(() => File.Move(file.Path, stamp + file.Extension));
            Checkpoint?.Invoke("between");
        }
    }

    /// <summary>One file as read: its bytes, or missing (null), or there but not readable.</summary>
    private readonly record struct Bytes(byte[]? Content, bool Unreadable = false)
    {
        public string Mark => Unreadable ? "unreadable" : Content is null ? "missing" : Convert.ToHexStringLower(SHA256.HashData(Content));
    }

    private sealed record Snapshot(ReadResult Result, Bytes Main, Bytes Backup);

    private static string RevisionOf(Bytes main, Bytes backup) => $"{main.Mark}.{backup.Mark}";

    /// <summary>Reads each file once, so the revision names exactly the bytes the record came from. Needs the lock.</summary>
    private Snapshot Inspect(string slotId)
    {
        var main = ReadBytes(PathFor(slotId));
        var backup = ReadBytes(PathFor(slotId, ".bak"));
        return new(Judge(slotId, main, backup), main, backup);
    }

    private static ReadResult Judge(string slotId, Bytes main, Bytes backup)
    {
        const string unreadable = "The save file could not be opened.";
        if (main.Unreadable) return new("inaccessible", Cause: unreadable);
        var revision = RevisionOf(main, backup);
        if (Parse(main.Content, slotId) is { } record) return new("ok", record, Revision: revision);
        if (backup.Unreadable) return new("inaccessible", Cause: unreadable);
        if (main.Content is null && backup.Content is null) return new("absent");
        var cause = main.Content is null ? "The save file is missing." : "The save file could not be read.";
        return Parse(backup.Content, slotId) is { } recovered
            ? new("recovered", recovered, cause, revision)
            : new("damaged", Cause: cause, Revision: revision);
    }

    /// <summary>The slot, unless any of its bytes cannot be read: those are never replaced.</summary>
    private Snapshot Changeable(string slotId)
    {
        var stored = Inspect(slotId);
        return stored.Main.Unreadable || stored.Backup.Unreadable ? throw new SlotInaccessibleException(slotId) : stored;
    }

    /// <summary>Only "not found" means missing; anything else that stops a read is not.</summary>
    private static Bytes ReadBytes(string path)
    {
        for (var attempt = 0; ; attempt++)
        {
            try { return new(File.ReadAllBytes(path)); }
            catch (Exception e) when (e is FileNotFoundException or DirectoryNotFoundException) { return new(null); }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException)
            {
                if (attempt >= 3) return new(null, Unreadable: true);
                Thread.Sleep(30 * (attempt + 1));
            }
        }
    }

    private static SlotRecord? Parse(byte[]? content, string slotId)
    {
        if (content is null) return null;
        try
        {
            using var reader = new StreamReader(new MemoryStream(content), Encoding.UTF8);
            var record = JsonSerializer.Deserialize<SlotRecord>(reader.ReadToEnd(), Json);
            return record is { SlotFormat: 1, Generation: > 0, Current: not null, SavedAt: not null } && record.SlotId == slotId
                ? record
                : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private FileStream Lock(string slotId)
    {
        var path = PathFor(slotId, ".lock");
        for (var attempt = 0; ; attempt++)
        {
            try { return new FileStream(path, FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None); }
            catch (IOException) when (attempt < 100) { Thread.Sleep(20); }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { throw new SlotInaccessibleException(slotId); }
        }
    }

    /// <summary>Virus scanners and sync clients hold files briefly on Windows.</summary>
    private static void Retry(Action action)
    {
        for (var attempt = 0; ; attempt++)
        {
            try { action(); return; }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException && attempt < 5) { Thread.Sleep(40 * (attempt + 1)); }
        }
    }
}
