using System.Text.Json;
using FastLane.Host.Core;

namespace FastLane.Host.Core.Tests;

public sealed class BridgeTests : IDisposable
{
    private const string Origin = "https://fastlane.local";
    private readonly string _root = Directory.CreateTempSubdirectory("fastlane-").FullName;
    private readonly Bridge _bridge;

    public BridgeTests() => _bridge = new Bridge(new SlotStore(_root), new NoDialogs(), Origin);

    public void Dispose() => Directory.Delete(_root, recursive: true);

    private sealed class NoDialogs : IFileDialogs
    {
        public bool Export(string suggestedName, string content) => false;
        public string? Import(int maxChars) => null;
    }

    private JsonElement Send(string message, string source = Origin + "/index.html") =>
        JsonDocument.Parse(_bridge.Handle(source, message)).RootElement;

    private static string Code(JsonElement response) => response.GetProperty("error").GetProperty("code").GetString()!;

    [Fact]
    public void WritesReadsListsAndRemovesASlot()
    {
        var written = Send("""{"v":2,"id":"a","op":"write","slotId":"auto-1","envelope":"{}","expected":null}""");
        Assert.True(written.GetProperty("ok").GetBoolean());
        var revision = written.GetProperty("result").GetString()!;

        var read = Send("""{"v":2,"id":"b","op":"read","slotId":"auto-1"}""").GetProperty("result");
        Assert.Equal("ok", read.GetProperty("status").GetString());
        Assert.Equal(revision, read.GetProperty("revision").GetString());
        var record = read.GetProperty("record");
        Assert.Equal("{}", record.GetProperty("current").GetString());
        Assert.Equal(1, record.GetProperty("slotFormat").GetInt32());
        Assert.False(record.TryGetProperty("previous", out _));

        var summary = Assert.Single(Send("""{"v":2,"id":"c","op":"list"}""").GetProperty("result").EnumerateArray().ToList());
        Assert.Equal(("auto-1", "ok"), (summary.GetProperty("slotId").GetString(), summary.GetProperty("status").GetString()));

        var removed = Send($$"""{"v":2,"id":"d","op":"remove","slotId":"auto-1","observed":"{{revision}}","mode":"delete"}""");
        Assert.Equal(JsonValueKind.Null, removed.GetProperty("result").ValueKind);
    }

    [Fact]
    public void ReportsADamagedSlot_RefusesToWriteIt_AndRemovesItIntoQuarantine()
    {
        File.WriteAllText(Path.Combine(_root, "auto-1.json"), "{ torn");

        var read = Send("""{"v":2,"id":"a","op":"read","slotId":"auto-1"}""").GetProperty("result");
        Assert.Equal("damaged", read.GetProperty("status").GetString());
        var revision = read.GetProperty("revision").GetString();
        Assert.Equal("damaged", Code(Send("""{"v":2,"id":"b","op":"write","slotId":"auto-1","envelope":"{}","expected":null}""")));
        Assert.True(Send($$"""{"v":2,"id":"c","op":"remove","slotId":"auto-1","observed":"{{revision}}","mode":"quarantine"}""").GetProperty("ok").GetBoolean());
        Assert.Single(Directory.GetFiles(Path.Combine(_root, "quarantine")));
    }

    [Fact]
    public void ReportsAnInaccessibleSlot()
    {
        Directory.CreateDirectory(Path.Combine(_root, "auto-1.json"));

        var read = Send("""{"v":2,"id":"a","op":"read","slotId":"auto-1"}""").GetProperty("result");
        Assert.Equal("inaccessible", read.GetProperty("status").GetString());
        Assert.False(read.TryGetProperty("revision", out _));
        Assert.Equal("inaccessible", Code(Send("""{"v":2,"id":"b","op":"write","slotId":"auto-1","envelope":"{}","expected":null}""")));
    }

    [Fact]
    public void KeepsTheUnsavedFlag()
    {
        Assert.False(_bridge.Unsaved);
        Assert.True(Send("""{"v":2,"id":"a","op":"unsaved","value":true}""").GetProperty("ok").GetBoolean());
        Assert.True(_bridge.Unsaved);
        Send("""{"v":2,"id":"b","op":"unsaved","value":"false"}""");
        Assert.True(_bridge.Unsaved);
        Send("""{"v":2,"id":"c","op":"unsaved","value":false}""");
        Assert.False(_bridge.Unsaved);
    }

    [Theory]
    [InlineData("https://example.com/")]
    [InlineData("https://fastlane.local.example.com/")]
    [InlineData("http://fastlane.local/")]
    [InlineData("file:///c:/index.html")]
    public void RefusesAnotherOrigin(string source) =>
        Assert.Equal("bad_origin", Code(Send("""{"v":2,"id":"a","op":"list"}""", source)));

    [Theory]
    [InlineData("unsupported_version", """{"v":1,"id":"a","op":"list"}""")]
    [InlineData("unknown_op", """{"v":2,"id":"a","op":"run"}""")]
    [InlineData("bad_request", """{"v":2,"op":"list"}""")]
    [InlineData("bad_request", """[1]""")]
    [InlineData("bad_request", "not json")]
    [InlineData("bad_request", """{"v":2,"id":"a","op":"read","slotId":"../../secrets"}""")]
    [InlineData("bad_request", """{"v":2,"id":"a","op":"write","slotId":"auto-1","envelope":"{}"}""")]
    [InlineData("bad_request", """{"v":2,"id":"a","op":"write","slotId":"auto-1","envelope":"{}","expected":0}""")]
    [InlineData("bad_request", """{"v":2,"id":"a","op":"write","slotId":"auto-1","envelope":"\ud800","expected":null}""")]
    [InlineData("bad_request", """{"v":2,"id":"a","op":"remove","slotId":"auto-1","mode":"delete"}""")]
    [InlineData("bad_request", """{"v":2,"id":"a","op":"remove","slotId":"auto-1","observed":null,"mode":"delete"}""")]
    [InlineData("bad_request", """{"v":2,"id":"a","op":"remove","slotId":"auto-1","observed":"x"}""")]
    [InlineData("bad_request", """{"v":2,"id":"a","op":"remove","slotId":"auto-1","observed":"x","mode":"purge"}""")]
    [InlineData("bad_request", """{"v":2,"id":"a","op":"unsaved"}""")]
    [InlineData("bad_request", """{"v":2,"id":"a","op":"export","name":"..\\x.json","envelope":"{}"}""")]
    [InlineData("conflict", """{"v":2,"id":"a","op":"write","slotId":"auto-1","envelope":"{}","expected":"gone"}""")]
    [InlineData("conflict", """{"v":2,"id":"a","op":"remove","slotId":"auto-1","observed":"gone","mode":"delete"}""")]
    public void RefusesABadRequestWithATypedError(string code, string message) =>
        Assert.Equal(code, Code(Send(message)));

    [Fact]
    public void RefusesAnOverlongRevision() =>
        Assert.Equal("too_large", Code(Send(
            $$"""{"v":2,"id":"a","op":"remove","slotId":"auto-1","observed":"{{new string('a', Bridge.MaxRevisionChars + 1)}}","mode":"delete"}""")));

    [Theory]
    [InlineData(0, true)]
    [InlineData(1, false)]
    public void TakesAnEnvelopeUpToTheLimit_HoweverMuchEscapingGrowsIt(int over, bool accepted)
    {
        // Quotes and backslashes only, which double on the way here.
        var envelope = string.Concat(Enumerable.Repeat("\"\\", Bridge.MaxEnvelopeChars / 2)) + new string('x', over);
        var message = JsonSerializer.Serialize(
            new { v = 2, id = "r1234567", op = "write", slotId = new string('a', 64), envelope, expected = (string?)null },
            new JsonSerializerOptions { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping });
        Assert.True(message.Length > 2 * Bridge.MaxEnvelopeChars);

        var response = Send(message);

        Assert.Equal(accepted, response.GetProperty("ok").GetBoolean());
        if (!accepted) Assert.Equal("too_large", Code(response));
        Assert.Equal(accepted, File.Exists(Path.Combine(_root, new string('a', 64) + ".json")));
    }

    [Fact]
    public void RefusesAnOversizedMessage() =>
        Assert.Equal("too_large", Code(Send(new string(' ', Bridge.MaxMessageChars + 1))));
}
