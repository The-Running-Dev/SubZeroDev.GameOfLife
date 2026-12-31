using System.Security.Cryptography;

namespace FastLane.Host.Core;

/// <summary>
/// Brings a player's data over from the folder named after the game's former name. It only copies:
/// the former folder is never changed or deleted. The copy is made in a staging folder and renamed
/// into place only when the former folder is, file for file, what it was when the copy started, so an
/// interrupted or overtaken copy is never taken for a finished one. A folder that already holds
/// anything is left as it is. A link inside the former folder is not followed: the copy is refused.
/// </summary>
public static class DataFolder
{
    public static void CopyFromFormerName(string former, string current, Func<bool> formerIsRunning) =>
        CopyFromFormerName(former, current, null, formerIsRunning);

    public static void CopyFromFormerName(string former, string current) => CopyFromFormerName(former, current, null, null);

    /// <param name="copied">Test seam: called after each file, so a test can interrupt or overtake the copy.</param>
    internal static void CopyFromFormerName(string former, string current, Action<string>? copied, Func<bool>? formerIsRunning = null)
    {
        if (Holds(current) || !Directory.Exists(former)) return;
        // Two copies of the game started together take turns.
        using var turn = Lock(current + ".lock");
        if (Holds(current)) return;
        if (Directory.Exists(current) && IsLink(current))
            throw new IOException($"{current} is a link to another folder. Remove the link, then start the game again.");
        RequireClosed(formerIsRunning);
        RemoveLeftovers(current);

        var staging = $"{current}.copying-{Guid.NewGuid():N}";
        // Written first: only a staging folder with this file beside it is ever removed.
        File.WriteAllText(staging + ".owner", "A copy of the game's saves that was being made.");
        try
        {
            var before = Snapshot(former);
            Directory.CreateDirectory(staging);
            foreach (var folder in before.Keys.Where(path => path.EndsWith('/')))
                Directory.CreateDirectory(Path.Combine(staging, folder));
            foreach (var (file, _) in before.Where(entry => !entry.Key.EndsWith('/')))
            {
                var target = Path.Combine(staging, file);
                using (var source = new FileStream(Path.Combine(former, file), FileMode.Open, FileAccess.Read, FileShare.Read))
                using (var copy = new FileStream(target, FileMode.CreateNew, FileAccess.Write))
                {
                    source.CopyTo(copy);
                    copy.Flush(flushToDisk: true);
                }
                copied?.Invoke(target);
            }
            RequireClosed(formerIsRunning);
            if (!Same(before, Snapshot(former)) || !Same(before, Snapshot(staging)))
                throw new IOException($"The saves in {former} changed while they were being copied.");
            if (Directory.Exists(current)) Directory.Delete(current); // empty, or this throws
            Directory.Move(staging, current);
            File.Delete(staging + ".owner");
        }
        catch
        {
            // Best effort: what stays is removed by the next start, and is never used.
            try { Remove(staging); }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
            throw;
        }
    }

    private static void RequireClosed(Func<bool>? formerIsRunning)
    {
        if (formerIsRunning?.Invoke() == true)
            throw new IOException("The game under its former name, Life in the Fast Lane, is still running. Close it.");
    }

    /// <summary>Every folder (with a trailing slash) and file, by relative path, with each file's hash.</summary>
    private static SortedDictionary<string, string> Snapshot(string root)
    {
        var found = new SortedDictionary<string, string>(StringComparer.Ordinal);
        if (IsLink(root)) throw Linked(root);
        var folders = new Stack<string>([root]);
        while (folders.Count > 0)
        {
            foreach (var entry in Directory.GetFileSystemEntries(folders.Pop()))
            {
                if (IsLink(entry)) throw Linked(entry);
                var name = Path.GetRelativePath(root, entry).Replace('\\', '/');
                if (Directory.Exists(entry))
                {
                    found[name + "/"] = "";
                    folders.Push(entry);
                }
                else
                {
                    using var file = new FileStream(entry, FileMode.Open, FileAccess.Read, FileShare.Read);
                    found[name] = Convert.ToHexString(SHA256.HashData(file));
                }
            }
        }
        return found;
    }

    private static bool Same(SortedDictionary<string, string> first, SortedDictionary<string, string> second) =>
        first.SequenceEqual(second);

    private static bool IsLink(string path) => File.GetAttributes(path).HasFlag(FileAttributes.ReparsePoint);

    private static IOException Linked(string path) =>
        new($"{path} is a link to somewhere else, which is not followed. Copy what it points to into its place, then start the game again.");

    /// <summary>Removes what earlier copies left, and nothing that lacks their owner file.</summary>
    private static void RemoveLeftovers(string current)
    {
        var parent = Path.GetDirectoryName(current)!;
        foreach (var owner in Directory.GetFiles(parent, Path.GetFileName(current) + ".copying-*.owner"))
            Remove(owner[..^".owner".Length]);
    }

    private static void Remove(string staging)
    {
        // Only plain folders and files are ever made in it, so there is no link to go through.
        if (Directory.Exists(staging)) Directory.Delete(staging, recursive: true);
        File.Delete(staging + ".owner");
    }

    private static bool Holds(string folder) =>
        File.Exists(folder) || Directory.Exists(folder) && Directory.EnumerateFileSystemEntries(folder).Any();

    private static FileStream Lock(string path)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        for (var attempt = 0; ; attempt++)
        {
            try { return new FileStream(path, FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None, 1, FileOptions.DeleteOnClose); }
            catch (IOException) when (attempt < 300) { Thread.Sleep(100); }
            catch (UnauthorizedAccessException) when (attempt < 300) { Thread.Sleep(100); }
        }
    }
}
