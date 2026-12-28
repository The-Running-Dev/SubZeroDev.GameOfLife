using FastLane.Host.Core;

namespace FastLane.Host.Core.Tests;

public sealed class SlotStoreTests : IDisposable
{
    private readonly string _root = Directory.CreateTempSubdirectory("fastlane-").FullName;
    private SlotStore Store() => new(_root);
    private string Main => Path.Combine(_root, "auto-1.json");

    public void Dispose() => Directory.Delete(_root, recursive: true);

    private sealed class Interrupted : Exception;

    [Fact]
    public void KeepsThePreviousEnvelope()
    {
        var store = Store();
        Assert.Equal(1, store.Write("auto-1", "one", 0));
        Assert.Equal(2, store.Write("auto-1", "two", 1));

        var record = Store().Read("auto-1").Record!;
        Assert.Equal(("two", "one", 2), (record.Current, record.Previous, record.Generation));
    }

    [Fact]
    public void RefusesAStaleGenerationAndChangesNothing()
    {
        var store = Store();
        store.Write("auto-1", "one", 0);
        var before = File.ReadAllBytes(Main);

        Assert.Throws<SlotConflictException>(() => store.Write("auto-1", "stale", 0));
        Assert.Throws<SlotConflictException>(() => store.Remove("auto-1", 7));
        Assert.Equal(before, File.ReadAllBytes(Main));
    }

    [Fact]
    public void AnInterruptedWriteLeavesTheLastGoodSave()
    {
        var store = Store();
        store.Write("auto-1", "one", 0);
        store.Write("auto-1", "two", 1);

        store.Checkpoint = at => { if (at == "written") throw new Interrupted(); };
        Assert.Throws<Interrupted>(() => store.Write("auto-1", "three", 2));

        var read = Store().Read("auto-1");
        Assert.Equal(("ok", "two"), (read.Status, read.Record!.Current));
    }

    private Dictionary<string, string> Files() => Directory
        .GetFiles(_root, "auto-1.*", SearchOption.AllDirectories)
        .Where(path => !path.EndsWith(".lock") && !path.EndsWith(".tmp"))
        .ToDictionary(path => Path.GetRelativePath(_root, path), File.ReadAllText);

    private SlotStore TwoWrites()
    {
        var store = Store();
        store.Write("auto-1", "one", 0);
        store.Write("auto-1", "two", 1);
        return store;
    }

    [Theory]
    [InlineData(true)] // B1: the main file is truncated.
    [InlineData(false)] // B3: the main file is missing.
    public void RecoversFromTheBackupAndSaysSo_WithoutTouchingEitherFile(bool truncated)
    {
        var store = TwoWrites();
        if (truncated) File.WriteAllText(Main, "{ torn"); else File.Delete(Main);
        var before = Files();

        var read = store.Read("auto-1");
        Assert.Equal(("recovered", "one"), (read.Status, read.Record!.Current));
        Assert.False(string.IsNullOrEmpty(read.Cause));
        Assert.Throws<SlotDamagedException>(() => store.Write("auto-1", "next", read.Record.Generation));
        Assert.Throws<SlotDamagedException>(() => store.Remove("auto-1", read.Record.Generation));
        // B4: a new instance, as after a restart, still reports it.
        Assert.Equal("recovered", Assert.Single(Store().List()).Status);
        Assert.Equal(before, Files());
    }

    [Fact]
    public void ReportsASlotWithNothingReadableAndChangesNothing()
    {
        var store = TwoWrites();
        File.WriteAllText(Main, "{ torn");
        File.WriteAllText(Path.ChangeExtension(Main, ".bak"), "also torn");
        var before = Files();

        Assert.Equal("damaged", store.Read("auto-1").Status); // B2
        Assert.Equal("damaged", Assert.Single(store.List()).Status);
        Assert.Throws<SlotDamagedException>(() => store.Write("auto-1", "new", 0));
        Assert.Equal(before, Files());
    }

    [Fact]
    public void RemovingADamagedSlotQuarantinesItsFilesByteForByte()
    {
        var store = TwoWrites();
        File.WriteAllText(Main, "{ torn");
        var before = Files().Values.Order().ToList();

        store.Remove("auto-1", null); // B5

        Assert.Empty(store.List());
        Assert.All(Files().Keys, path => Assert.StartsWith("quarantine", path));
        Assert.Equal(before, Files().Values.Order().ToList());
    }

    [Fact]
    public void LetsExactlyOneOfTwoInstancesWriteAGeneration()
    {
        Store().Write("auto-1", "one", 0);

        var results = Enumerable.Range(0, 2).AsParallel().WithDegreeOfParallelism(2).Select(n =>
        {
            try { Store().Write("auto-1", $"writer-{n}", 1); return true; }
            catch (SlotConflictException) { return false; }
        }).ToList();

        Assert.Single(results, won => won);
        Assert.Equal(2, Store().Read("auto-1").Record!.Generation);
    }

    [Fact]
    public void LetsExactlyOneOfTwoProcessesWriteAGeneration()
    {
        Store().Write("auto-1", "one", 0);
        var start = Path.Combine(_root, "start");
        var writer = Path.Combine(AppContext.BaseDirectory, "SlotWriter.dll");
        var processes = Enumerable.Range(0, 2)
            .Select(_ => System.Diagnostics.Process.Start("dotnet", [writer, _root, "auto-1", start]))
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
        Assert.Throws<ArgumentException>(() => Store().Write(slotId, "x", 0));
}
