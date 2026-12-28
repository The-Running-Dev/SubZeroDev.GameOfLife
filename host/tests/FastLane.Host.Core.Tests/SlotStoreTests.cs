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

        var record = Store().Read("auto-1")!;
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

    [Theory]
    [InlineData("written")]
    [InlineData("set-aside")]
    public void AnInterruptedWriteLeavesTheLastGoodSave(string step)
    {
        var store = Store();
        store.Write("auto-1", "one", 0);
        store.Write("auto-1", "two", 1);
        if (step == "set-aside") File.WriteAllText(Main, "{ torn");
        var expected = step == "set-aside" ? "one" : "two";

        store.Checkpoint = at => { if (at == step) throw new Interrupted(); };
        Assert.Throws<Interrupted>(() => store.Write("auto-1", "three", step == "set-aside" ? 1 : 2));

        Assert.Equal(expected, Store().Read("auto-1")!.Current);
    }

    [Fact]
    public void ReadsTheBackupWhenTheMainFileIsDamaged_AndKeepsTheDamagedBytes()
    {
        var store = Store();
        store.Write("auto-1", "one", 0);
        store.Write("auto-1", "two", 1);
        File.WriteAllText(Main, "{ torn");

        var recovered = store.Read("auto-1")!;
        Assert.Equal("one", recovered.Current);
        store.Write("auto-1", "next", recovered.Generation);

        var aside = Assert.Single(Directory.GetFiles(_root, "auto-1.damaged-*"));
        Assert.Equal("{ torn", File.ReadAllText(aside));
        Assert.Equal("next", store.Read("auto-1")!.Current);
    }

    [Fact]
    public void ReportsASlotWithNothingReadable_AndRefusesToWriteOverIt()
    {
        File.WriteAllText(Main, "{ torn");
        var store = Store();

        Assert.Equal(0, Assert.Single(store.List()).Generation);
        Assert.Throws<SlotDamagedException>(() => store.Read("auto-1"));
        Assert.Throws<SlotDamagedException>(() => store.Write("auto-1", "new", 0));
        Assert.Equal("{ torn", File.ReadAllText(Main));

        store.Remove("auto-1", 0);
        Assert.Empty(store.List());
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
        Assert.Equal(2, Store().Read("auto-1")!.Generation);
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
