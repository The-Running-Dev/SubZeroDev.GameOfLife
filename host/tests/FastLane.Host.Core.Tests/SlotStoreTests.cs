using System.Text;
using FastLane.Host.Core;

namespace FastLane.Host.Core.Tests;

public sealed class SlotStoreTests : IDisposable
{
    private readonly string _root = Directory.CreateTempSubdirectory("fastlane-").FullName;
    private SlotStore Store() => new(_root);
    private string Main => Path.Combine(_root, "auto-1.json");
    private string Backup => Path.Combine(_root, "auto-1.bak");

    public void Dispose() => Directory.Delete(_root, recursive: true);

    private sealed class Interrupted : Exception;

    /// <summary>Every slot and quarantined file with its bytes.</summary>
    private Dictionary<string, string> Files() => Directory
        .GetFiles(_root, "auto-1.*", SearchOption.AllDirectories)
        .Where(path => !path.EndsWith(".lock") && !path.EndsWith(".tmp"))
        .ToDictionary(path => Path.GetRelativePath(_root, path), path => Convert.ToBase64String(File.ReadAllBytes(path)));

    private (SlotStore Store, string Revision) TwoWrites()
    {
        var store = Store();
        var first = store.Write("auto-1", "one", null);
        return (store, store.Write("auto-1", "two", first));
    }

    private static void InterruptAt(SlotStore store, string checkpoint) =>
        store.Checkpoint = at => { if (at == checkpoint) throw new Interrupted(); };

    [Fact]
    public void KeepsThePreviousEnvelope_AndReturnsTheRevisionAReadGives()
    {
        var (_, revision) = TwoWrites();

        var read = Store().Read("auto-1");
        Assert.Equal(("two", "one", 2), (read.Record!.Current, read.Record.Previous, read.Record.Generation));
        Assert.Equal(revision, read.Revision);
    }

    [Fact]
    public void RefusesAStaleRevisionOrASecondCreateAndChangesNothing()
    {
        var store = Store();
        var first = store.Write("auto-1", "one", null);
        store.Write("auto-1", "two", first);
        var before = Files();

        Assert.Throws<SlotConflictException>(() => store.Write("auto-1", "stale", first));
        Assert.Throws<SlotConflictException>(() => store.Write("auto-1", "again", null));
        Assert.Throws<SlotConflictException>(() => store.Remove("auto-1", first, RemoveMode.Delete));
        Assert.Throws<SlotConflictException>(() => store.Remove("auto-1", first, RemoveMode.Quarantine));
        Assert.Equal(before, Files());
    }

    [Fact]
    public void ARecreatedSlotAtTheSameGenerationRejectsAStaleWriterAndRemover()
    {
        var store = Store();
        var old = store.Write("auto-1", "one", null);
        store.Remove("auto-1", old, RemoveMode.Delete);
        Assert.Throws<SlotConflictException>(() => store.Write("auto-1", "stale", old));
        var replacement = store.Write("auto-1", "one", null);
        Assert.Equal(1, store.Read("auto-1").Record!.Generation);
        var before = Files();

        Assert.NotEqual(old, replacement);
        Assert.Throws<SlotConflictException>(() => store.Write("auto-1", "stale", old));
        Assert.Throws<SlotConflictException>(() => store.Remove("auto-1", old, RemoveMode.Delete));
        Assert.Throws<SlotConflictException>(() => store.Remove("auto-1", old, RemoveMode.Quarantine));
        Assert.Equal(before, Files());
    }

    [Fact]
    public void AnUpdateAfterTheReadStopsTheDelete()
    {
        var store = Store();
        var seen = store.Write("auto-1", "one", null);
        Store().Write("auto-1", "two", seen);

        Assert.Throws<SlotConflictException>(() => store.Remove("auto-1", seen, RemoveMode.Delete));
        Assert.Equal("two", store.Read("auto-1").Record!.Current);
    }

    [Fact]
    public void ADamagedSlotReplacedAfterTheReadIsNotQuarantined()
    {
        var store = Store();
        File.WriteAllText(Main, "{ torn");
        var seen = store.Read("auto-1").Revision!;
        File.WriteAllText(Main, "{ torn differently");
        var before = Files();

        Assert.Throws<SlotConflictException>(() => store.Remove("auto-1", seen, RemoveMode.Quarantine));
        Assert.Equal(before, Files());
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void BytesChangedUnderTheSameGenerationRejectAStaleWrite(bool mainFile)
    {
        var (store, seen) = TwoWrites();
        var path = mainFile ? Main : Backup;
        File.WriteAllText(path, File.ReadAllText(path).Replace(mainFile ? "two" : "one", "elsewhere"));
        var before = Files();

        Assert.Equal(2, store.Read("auto-1").Record!.Generation);
        Assert.Throws<SlotConflictException>(() => store.Write("auto-1", "stale", seen));
        Assert.Throws<SlotConflictException>(() => store.Remove("auto-1", seen, RemoveMode.Delete));
        Assert.Equal(before, Files());
    }

    [Fact]
    public void ADirectoryWhereASlotShouldBeIsInaccessibleAndTheOthersStayUsable()
    {
        var store = Store();
        var healthy = store.Write("auto-2", "fine", null);
        Directory.CreateDirectory(Main);

        Assert.Equal([("auto-1", "inaccessible"), ("auto-2", "ok")], store.List().Select(s => (s.SlotId, s.Status)).Order());
        var read = store.Read("auto-1");
        Assert.Equal(("inaccessible", null), (read.Status, read.Revision));
        Assert.Throws<SlotInaccessibleException>(() => store.Write("auto-1", "new", null));
        Assert.Throws<SlotInaccessibleException>(() => store.Remove("auto-1", "any", RemoveMode.Quarantine));
        Assert.True(Directory.Exists(Main));
        Assert.False(File.Exists(Backup));
        store.Write("auto-2", "still", healthy);
    }

    [Theory]
    [InlineData("auto-1.json")]
    [InlineData("auto-1.lock")]
    public void AHeldFileMakesOnlyItsSlotInaccessible(string held)
    {
        var (store, revision) = TwoWrites();
        store.Write("auto-2", "fine", null);
        var before = Files();

        using (new FileStream(Path.Combine(_root, held), FileMode.Open, FileAccess.ReadWrite, FileShare.None))
        {
            Assert.Equal([("auto-1", "inaccessible"), ("auto-2", "ok")], store.List().Select(s => (s.SlotId, s.Status)).Order());
            Assert.Throws<SlotInaccessibleException>(() => store.Write("auto-1", "new", revision));
            Assert.Throws<SlotInaccessibleException>(() => store.Remove("auto-1", revision, RemoveMode.Delete));
        }

        Assert.Equal(before, Files());
        store.Write("auto-1", "three", revision);
    }

    [Fact]
    public void AnUnreadableBackupStillReadsButIsNeverReplacedOrRemoved()
    {
        var store = Store();
        store.Write("auto-1", "one", null);
        Directory.CreateDirectory(Backup);
        var read = store.Read("auto-1");
        var before = File.ReadAllBytes(Main);

        Assert.Equal(("ok", "one"), (read.Status, read.Record!.Current));
        Assert.Throws<SlotInaccessibleException>(() => store.Write("auto-1", "two", read.Revision));
        Assert.Throws<SlotInaccessibleException>(() => store.Remove("auto-1", read.Revision!, RemoveMode.Delete));
        Assert.Throws<SlotInaccessibleException>(() => store.Remove("auto-1", read.Revision!, RemoveMode.Quarantine));
        Assert.Equal(before, File.ReadAllBytes(Main));
    }

    [Fact]
    public void AnOldRecordIsReadAsItIsAndUpgradedByTheNextWrite()
    {
        const string old = """{"slotFormat":1,"slotId":"auto-1","generation":4,"current":"four","previous":"three","savedAt":"2026-01-01T00:00:00Z"}""";
        File.WriteAllText(Main, old, new UTF8Encoding(false));
        var store = Store();

        var read = store.Read("auto-1");
        Assert.Equal(("ok", "four", "three", null), (read.Status, read.Record!.Current, read.Record.Previous, read.Record.Revision));
        Assert.Single(store.List());
        Assert.Equal(old, File.ReadAllText(Main));

        store.Write("auto-1", "five", read.Revision);
        var next = store.Read("auto-1").Record!;
        Assert.Equal(("five", "four", 5), (next.Current, next.Previous, next.Generation));
        Assert.NotNull(next.Revision);
        Assert.Equal(old, File.ReadAllText(Backup));
    }

    [Theory]
    [InlineData("written", "two", "one")]
    [InlineData("replaced", "three", "two")]
    public void AnInterruptedWriteLeavesAGoodSave(string checkpoint, string current, string previous)
    {
        var (store, revision) = TwoWrites();
        InterruptAt(store, checkpoint);
        Assert.Throws<Interrupted>(() => store.Write("auto-1", "three", revision));

        var read = Store().Read("auto-1");
        Assert.Equal(("ok", current, previous), (read.Status, read.Record!.Current, read.Record.Previous));
    }

    [Fact]
    public void AnInterruptedDeleteLeavesTheLatestSaveAndCanBeRepeated()
    {
        var (store, revision) = TwoWrites();
        InterruptAt(store, "between");
        Assert.Throws<Interrupted>(() => store.Remove("auto-1", revision, RemoveMode.Delete));

        var read = Store().Read("auto-1");
        Assert.Equal(("ok", "two"), (read.Status, read.Record!.Current));
        Store().Remove("auto-1", read.Revision!, RemoveMode.Delete);
        Assert.Equal("absent", Store().Read("auto-1").Status);
    }

    [Theory]
    [InlineData(false, "ok", "two")]
    [InlineData(true, "recovered", "one")]
    public void AnInterruptedQuarantineLosesNoBytes(bool damaged, string status, string current)
    {
        var (store, _) = TwoWrites();
        if (damaged) File.WriteAllText(Main, "{ torn");
        var revision = store.Read("auto-1").Revision!;
        var before = Files().Values.Order().ToList();
        InterruptAt(store, "between");

        Assert.Throws<Interrupted>(() => store.Remove("auto-1", revision, RemoveMode.Quarantine));

        var read = Store().Read("auto-1");
        Assert.Equal((status, current), (read.Status, read.Record!.Current));
        Assert.Equal(before, Files().Values.Order().ToList());
    }

    [Theory]
    [InlineData(true)] // B1: the main file is truncated.
    [InlineData(false)] // B3: the main file is missing.
    public void RecoversFromTheBackupAndSaysSo_WithoutTouchingEitherFile(bool truncated)
    {
        var (store, _) = TwoWrites();
        if (truncated) File.WriteAllText(Main, "{ torn"); else File.Delete(Main);
        var before = Files();

        var read = store.Read("auto-1");
        Assert.Equal(("recovered", "one"), (read.Status, read.Record!.Current));
        Assert.False(string.IsNullOrEmpty(read.Cause));
        Assert.Throws<SlotDamagedException>(() => store.Write("auto-1", "next", read.Revision));
        Assert.Throws<SlotDamagedException>(() => store.Remove("auto-1", read.Revision!, RemoveMode.Delete));
        // B4: a new instance, as after a restart, still reports it.
        Assert.Equal("recovered", Assert.Single(Store().List()).Status);
        Assert.Equal(before, Files());
    }

    [Fact]
    public void ReportsASlotWithNothingReadableAndChangesNothing()
    {
        var (store, _) = TwoWrites();
        File.WriteAllText(Main, "{ torn");
        File.WriteAllText(Backup, "also torn");
        var before = Files();

        Assert.Equal("damaged", store.Read("auto-1").Status); // B2
        Assert.Equal("damaged", Assert.Single(store.List()).Status);
        Assert.Throws<SlotDamagedException>(() => store.Write("auto-1", "new", null));
        Assert.Equal(before, Files());
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void QuarantineMovesADamagedOrGoodSlotByteForByte(bool damaged)
    {
        var (store, _) = TwoWrites();
        if (damaged) File.WriteAllText(Main, "{ torn");
        var before = Files().Values.Order().ToList();

        store.Remove("auto-1", store.Read("auto-1").Revision!, RemoveMode.Quarantine); // B5

        Assert.Empty(store.List());
        Assert.All(Files().Keys, path => Assert.StartsWith("quarantine", path));
        Assert.Equal(before, Files().Values.Order().ToList());
    }

    [Fact]
    public void LetsExactlyOneOfTwoInstancesWriteOverARevision()
    {
        var revision = Store().Write("auto-1", "one", null);

        var results = Enumerable.Range(0, 2).AsParallel().WithDegreeOfParallelism(2).Select(n =>
        {
            try { Store().Write("auto-1", $"writer-{n}", revision); return true; }
            catch (SlotConflictException) { return false; }
        }).ToList();

        Assert.Single(results, won => won);
        Assert.Equal(2, Store().Read("auto-1").Record!.Generation);
    }

    [Fact]
    public void LetsExactlyOneOfTwoProcessesWriteOverARevision()
    {
        var revision = Store().Write("auto-1", "one", null);
        var start = Path.Combine(_root, "start");
        var writer = Path.Combine(AppContext.BaseDirectory, "SlotWriter.dll");
        var processes = Enumerable.Range(0, 2)
            .Select(_ => System.Diagnostics.Process.Start("dotnet", [writer, _root, "auto-1", start, revision]))
            .ToList();
        Assert.True(SpinWait.SpinUntil(() => Directory.GetFiles(_root, "ready-*").Length == 2, TimeSpan.FromSeconds(30)));
        File.WriteAllText(start, "");
        foreach (var process in processes) Assert.True(process.WaitForExit(TimeSpan.FromSeconds(30)));

        Assert.Equal([0, 2], processes.Select(p => p.ExitCode).Order());
        Assert.Equal(2, Store().Read("auto-1").Record!.Generation);
    }

    [Theory]
    [InlineData("../escape")]
    [InlineData("Upper")]
    [InlineData("")]
    [InlineData("a.b")]
    [InlineData("trailing\n")]
    public void RefusesAnythingThatIsNotASlotId(string slotId) =>
        Assert.Throws<ArgumentException>(() => Store().Write(slotId, "x", null));
}
