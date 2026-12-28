using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace FastLane.Host.Core;

/// <summary>One save slot, as the client's <c>SlotRecord</c>. The envelope is opaque here.</summary>
public sealed record SlotRecord(
    int SlotFormat,
    string SlotId,
    int Generation,
    string Current,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Previous,
    string SavedAt);

public sealed record SlotSummary(string SlotId, int Generation, string SavedAt);

public sealed class SlotConflictException(string slotId) : Exception($"Slot '{slotId}' was changed somewhere else.");

public sealed class SlotDamagedException(string slotId) : Exception($"Slot '{slotId}' is damaged and has no readable backup.");

/// <summary>
/// One JSON file per slot. A write goes to a temporary file, is flushed to disk and then atomically
/// replaces the slot, keeping the replaced file as <c>.bak</c>. The generation check and the replace
/// happen under an exclusive per-slot file lock, which also covers a second instance of the app.
/// A damaged slot file is never discarded: reads fall back to the backup, and the next write moves
/// the damaged bytes aside.
/// </summary>
public sealed partial class SlotStore
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private readonly string _root;

    /// <summary>Test seam: called between the steps of a write, so a test can interrupt it.</summary>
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
        var ids = Directory.EnumerateFiles(_root)
            .Where(path => path.EndsWith(".json", StringComparison.Ordinal) || path.EndsWith(".bak", StringComparison.Ordinal))
            .Select(path => Path.GetFileNameWithoutExtension(path))
            .Where(IsSlotId)
            .Distinct(StringComparer.Ordinal);
        var slots = new List<SlotSummary>();
        foreach (var id in ids)
        {
            var record = Load(PathFor(id), id) ?? Load(PathFor(id, ".bak"), id);
            // A slot with nothing readable is still listed, so the player is told about it.
            slots.Add(record is null
                ? new SlotSummary(id, 0, File.GetLastWriteTimeUtc(PathFor(id)).ToString("O"))
                : new SlotSummary(id, record.Generation, record.SavedAt));
        }
        return slots;
    }

    public SlotRecord? Read(string slotId)
    {
        var main = PathFor(slotId);
        var backup = PathFor(slotId, ".bak");
        if (Load(main, slotId) is { } record) return record;
        if (Load(backup, slotId) is { } recovered) return recovered;
        return File.Exists(main) || File.Exists(backup) ? throw new SlotDamagedException(slotId) : null;
    }

    public int Write(string slotId, string envelope, int expectedGeneration)
    {
        using var guard = Lock(slotId);
        var main = PathFor(slotId);
        var backup = PathFor(slotId, ".bak");
        var stored = Read(slotId);
        if ((stored?.Generation ?? 0) != expectedGeneration) throw new SlotConflictException(slotId);

        var record = new SlotRecord(1, slotId, expectedGeneration + 1, envelope, stored?.Current, DateTime.UtcNow.ToString("O"));
        var temporary = PathFor(slotId, $".{Guid.NewGuid():N}.tmp");
        using (var stream = new FileStream(temporary, FileMode.CreateNew, FileAccess.Write, FileShare.None))
        {
            stream.Write(JsonSerializer.SerializeToUtf8Bytes(record, Json));
            stream.Flush(flushToDisk: true);
        }
        Checkpoint?.Invoke("written");

        var damaged = File.Exists(main) && Load(main, slotId) is null;
        if (damaged)
        {
            // Keep the unreadable bytes, and do not let them replace the good backup.
            File.Move(main, PathFor(slotId, $".damaged-{DateTime.UtcNow.Ticks}"));
            Checkpoint?.Invoke("set-aside");
        }
        if (File.Exists(main)) Retry(() => File.Replace(temporary, main, backup));
        else Retry(() => File.Move(temporary, main));
        return record.Generation;
    }

    public void Remove(string slotId, int expectedGeneration)
    {
        using var guard = Lock(slotId);
        var main = PathFor(slotId);
        var backup = PathFor(slotId, ".bak");
        int generation;
        try { generation = Read(slotId)?.Generation ?? -1; }
        catch (SlotDamagedException) { generation = 0; }
        if (generation != expectedGeneration) throw new SlotConflictException(slotId);
        // Backup first: an interruption must not leave a deleted slot reappearing from it.
        File.Delete(backup);
        File.Delete(main);
    }

    private static SlotRecord? Load(string path, string slotId)
    {
        if (!File.Exists(path)) return null;
        try
        {
            var record = JsonSerializer.Deserialize<SlotRecord>(File.ReadAllText(path, Encoding.UTF8), Json);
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
