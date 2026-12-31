namespace FastLane.Host.Core;

/// <summary>
/// Brings a player's data over from the folder named after the game's former name. It only copies:
/// the former folder is never changed or deleted. The copy is made in a staging folder and renamed
/// into place when it is complete, so an interrupted copy is never taken for a finished one, and a
/// folder that already holds anything is left as it is.
/// </summary>
public static class DataFolder
{
    public static void CopyFromFormerName(string former, string current) => CopyFromFormerName(former, current, null);

    /// <param name="copied">Test seam: called after each file, so a test can interrupt the copy.</param>
    internal static void CopyFromFormerName(string former, string current, Action<string>? copied)
    {
        if (Holds(current) || !Directory.Exists(former)) return;
        // Two copies of the game started together must not share the staging folder.
        using var turn = Lock(current + ".lock");
        if (Holds(current)) return;
        var staging = current + ".copying";
        // Left by a copy that did not finish. It holds nothing but copies.
        if (Directory.Exists(staging)) Directory.Delete(staging, recursive: true);
        Copy(former, staging, copied);
        if (Directory.Exists(current)) Directory.Delete(current); // empty, or this throws
        Directory.Move(staging, current);
    }

    private static bool Holds(string folder) =>
        File.Exists(folder) || Directory.Exists(folder) && Directory.EnumerateFileSystemEntries(folder).Any();

    private static void Copy(string from, string to, Action<string>? copied)
    {
        Directory.CreateDirectory(to);
        foreach (var file in Directory.GetFiles(from))
        {
            var target = Path.Combine(to, Path.GetFileName(file));
            using (var source = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.Read))
            using (var copy = new FileStream(target, FileMode.CreateNew, FileAccess.Write))
            {
                source.CopyTo(copy);
                copy.Flush(flushToDisk: true);
            }
            copied?.Invoke(target);
        }
        foreach (var folder in Directory.GetDirectories(from))
            Copy(folder, Path.Combine(to, Path.GetFileName(folder)), copied);
    }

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
