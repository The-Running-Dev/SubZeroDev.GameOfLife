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
        Assert.Equal([Current, Former], Directory.GetFileSystemEntries(_root).Order(StringComparer.Ordinal));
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

    // --- the former application, or anything else, writing while the copy runs ------------------

    /// <summary>Runs a copy that changes the former folder after the first file, and expects no result.</summary>
    private void RefusedWhileTheSourceChanges(Action change)
    {
        var changed = false;
        Assert.ThrowsAny<IOException>(() => DataFolder.CopyFromFormerName(Former, Current, _ =>
        {
            if (changed) return;
            changed = true;
            change();
        }));
        Assert.False(Directory.Exists(Current));
        var after = Files(Former);
        DataFolder.CopyFromFormerName(Former, Current);
        Assert.Equal(after, Files(Current));
        Assert.Equal(after, Files(Former));
    }

    [Fact]
    public void ASaveWrittenDuringTheCopyIsNotAccepted()
    {
        Seed();
        RefusedWhileTheSourceChanges(() =>
        {
            foreach (var file in Directory.GetFiles(Path.Combine(Former, "saves")))
                File.WriteAllText(file, "written while copying");
        });
    }

    [Fact]
    public void ASaveAndItsBackupReplacedDuringTheCopyAreNotAccepted()
    {
        Seed();
        RefusedWhileTheSourceChanges(() =>
        {
            var save = Path.Combine(Former, "saves", "auto-one.json");
            File.Move(save, Path.Combine(Former, "saves", "auto-one.bak"), overwrite: true);
            File.WriteAllText(save, "two");
        });
    }

    [Fact]
    public void ASlotAddedAfterTheFilesWereListedIsNotAccepted()
    {
        Seed();
        RefusedWhileTheSourceChanges(() => Write(Former, "saves/auto-two.json", "new"));
    }

    [Fact]
    public async Task TwoCopiesStartedTogetherGiveOneCompleteFolder()
    {
        Seed();
        using var gate = new Barrier(2);
        var runs = Enumerable.Range(0, 2).Select(_ => Task.Run(() =>
        {
            gate.SignalAndWait();
            DataFolder.CopyFromFormerName(Former, Current);
        })).ToArray();
        await Task.WhenAll(runs);
        Assert.Equal(Files(Former), Files(Current));
        Assert.Equal([Current, Former], Directory.GetFileSystemEntries(_root).Order(StringComparer.Ordinal));
    }

    [Fact]
    public void WhatAnInterruptedCopyLeftDoesNotTouchAFolderThatHoldsData()
    {
        Seed();
        Assert.Throws<InvalidOperationException>(() => DataFolder.CopyFromFormerName(Former, Current, _ => throw new InvalidOperationException()));
        Write(Current, "saves/auto-one.json", "newer");
        DataFolder.CopyFromFormerName(Former, Current);
        Assert.Equal("newer", File.ReadAllText(Path.Combine(Current, "saves/auto-one.json")));
        Assert.Single(Files(Current));
    }

    [Fact]
    public void AFolderThisCopyDidNotMakeIsNeverDeleted()
    {
        Seed();
        Write(Current + ".copying", "mine.txt", "someone else's");
        DataFolder.CopyFromFormerName(Former, Current);
        Assert.Equal("someone else's", File.ReadAllText(Path.Combine(Current + ".copying", "mine.txt")));
        Assert.Equal(Files(Former), Files(Current));
    }

    [Theory]
    [InlineData("saves/linked")]
    [InlineData("webview")]
    public void ALinkInTheFormerFolderIsNotFollowed(string where)
    {
        Seed();
        var outside = Path.Combine(_root, "outside");
        Write(outside, "private.txt", "not the game's");
        var link = Path.Combine(Former, where);
        if (Directory.Exists(link)) Directory.Delete(link, recursive: true);
        Directory.CreateSymbolicLink(link, outside);
        Assert.ThrowsAny<IOException>(() => DataFolder.CopyFromFormerName(Former, Current));
        Assert.False(Directory.Exists(Current));
        Assert.Equal("not the game's", File.ReadAllText(Path.Combine(outside, "private.txt")));
    }

    [Theory]
    [InlineData(1)]
    [InlineData(2)]
    public void TheFormerApplicationMustBeClosedBeforeAndAfterTheCopy(int runningAtCheck)
    {
        Seed();
        var checks = 0;
        Assert.Throws<IOException>(() => DataFolder.CopyFromFormerName(Former, Current, () => ++checks == runningAtCheck));
        Assert.False(Directory.Exists(Current));
        DataFolder.CopyFromFormerName(Former, Current, () => false);
        Assert.Equal(Files(Former), Files(Current));
    }

    [Fact]
    public void WhatAKilledCopyLeftIsRemovedByTheNext()
    {
        Seed();
        var left = Current + ".copying-0";
        Write(left, "saves/half.json", "half");
        File.WriteAllText(left + ".owner", "");
        DataFolder.CopyFromFormerName(Former, Current);
        Assert.Equal(Files(Former), Files(Current));
        Assert.Equal([Current, Former], Directory.GetFileSystemEntries(_root).Order(StringComparer.Ordinal));
    }
}
