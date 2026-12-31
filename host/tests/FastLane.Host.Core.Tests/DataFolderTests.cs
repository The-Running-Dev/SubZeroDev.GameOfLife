using FastLane.Host.Core;

namespace FastLane.Host.Core.Tests;

public sealed class DataFolderTests : IDisposable
{
    private readonly string _root = Directory.CreateTempSubdirectory("fastlane-").FullName;
    private string Former => Path.Combine(_root, "LifeInTheFastLane");
    private string Current => Path.Combine(_root, "GooseInTheBusLane");

    public void Dispose() => Directory.Delete(_root, recursive: true);

    private static void Write(string folder, string file, string text)
    {
        var path = Path.Combine(folder, file);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllText(path, text);
    }

    private void Seed()
    {
        Write(Former, "saves/auto-one.json", "one");
        Write(Former, "saves/auto-one.bak", "older");
        Write(Former, "saves/quarantine/auto-broken.json", "{ cut off");
        Write(Former, "webview/EBWebView/Default/Preferences", "settings");
    }

    private static SortedDictionary<string, string> Files(string folder) => new(
        Directory.GetFiles(folder, "*", SearchOption.AllDirectories)
            .ToDictionary(file => Path.GetRelativePath(folder, file), File.ReadAllText),
        StringComparer.Ordinal);

    [Fact]
    public void CopiesEverythingAndLeavesTheFormerFolderAsItWas()
    {
        Seed();
        var before = Files(Former);
        DataFolder.CopyFromFormerName(Former, Current);
        Assert.Equal(before, Files(Current));
        Assert.Equal(before, Files(Former));
        Assert.Equal([Current, Former], Directory.GetFileSystemEntries(_root).Order(StringComparer.Ordinal));
    }

    [Fact]
    public void NeverOverwritesDataAlreadyThere()
    {
        Seed();
        Write(Current, "saves/auto-one.json", "newer");
        DataFolder.CopyFromFormerName(Former, Current);
        Assert.Equal("newer", File.ReadAllText(Path.Combine(Current, "saves/auto-one.json")));
        Assert.Single(Files(Current));
    }

    [Fact]
    public void FillsAnEmptyFolder()
    {
        Seed();
        Directory.CreateDirectory(Current);
        DataFolder.CopyFromFormerName(Former, Current);
        Assert.Equal(Files(Former), Files(Current));
    }

    [Fact]
    public void WithoutAFormerFolderNothingIsMade()
    {
        DataFolder.CopyFromFormerName(Former, Current);
        Assert.Empty(Directory.GetFileSystemEntries(_root));
    }

    [Theory]
    [InlineData(1)]
    [InlineData(3)]
    [InlineData(4)]
    public void AnInterruptedCopyIsNotTakenForAFinishedOne(int after)
    {
        Seed();
        var count = 0;
        Assert.Throws<InvalidOperationException>(() => DataFolder.CopyFromFormerName(Former, Current, _ =>
        {
            if (++count == after) throw new InvalidOperationException("stopped");
        }));
        Assert.False(Directory.Exists(Current));
        DataFolder.CopyFromFormerName(Former, Current);
        Assert.Equal(Files(Former), Files(Current));
        Assert.False(Directory.Exists(Current + ".copying"));
    }

    [Fact]
    public void AFileThatCannotBeReadStopsTheWholeCopy()
    {
        Seed();
        using (new FileStream(Path.Combine(Former, "saves", "auto-one.json"), FileMode.Open, FileAccess.ReadWrite, FileShare.None))
            Assert.Throws<IOException>(() => DataFolder.CopyFromFormerName(Former, Current));
        Assert.False(Directory.Exists(Current));
        DataFolder.CopyFromFormerName(Former, Current);
        Assert.Equal(Files(Former), Files(Current));
    }
}
