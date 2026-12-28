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
    public void WritesAndReadsASlot()
    {
        var written = Send("""{"v":1,"id":"a","op":"write","slotId":"auto-1","envelope":"{}","expectedGeneration":0}""");
        Assert.True(written.GetProperty("ok").GetBoolean());
        Assert.Equal(1, written.GetProperty("result").GetInt32());

        var read = Send("""{"v":1,"id":"b","op":"read","slotId":"auto-1"}""").GetProperty("result");
        Assert.Equal("ok", read.GetProperty("status").GetString());
        var record = read.GetProperty("record");
        Assert.Equal("{}", record.GetProperty("current").GetString());
        Assert.Equal(1, record.GetProperty("slotFormat").GetInt32());
        Assert.False(record.TryGetProperty("previous", out _));
    }

    [Fact]
    public void ReportsADamagedSlot_RefusesToWriteIt_AndRemovesItIntoQuarantine()
    {
        File.WriteAllText(Path.Combine(_root, "auto-1.json"), "{ torn");

        var read = Send("""{"v":1,"id":"a","op":"read","slotId":"auto-1"}""").GetProperty("result");
        Assert.Equal("damaged", read.GetProperty("status").GetString());
        Assert.Equal("damaged", Code(Send("""{"v":1,"id":"b","op":"write","slotId":"auto-1","envelope":"{}","expectedGeneration":0}""")));
        Assert.True(Send("""{"v":1,"id":"c","op":"remove","slotId":"auto-1","expectedGeneration":"damaged"}""").GetProperty("ok").GetBoolean());
        Assert.Single(Directory.GetFiles(Path.Combine(_root, "quarantine")));
    }

    [Theory]
    [InlineData("https://example.com/")]
    [InlineData("https://fastlane.local.example.com/")]
    [InlineData("http://fastlane.local/")]
    [InlineData("file:///c:/index.html")]
    public void RefusesAnotherOrigin(string source) =>
        Assert.Equal("bad_origin", Code(Send("""{"v":1,"id":"a","op":"list"}""", source)));

    [Theory]
    [InlineData("unsupported_version", """{"v":2,"id":"a","op":"list"}""")]
    [InlineData("unknown_op", """{"v":1,"id":"a","op":"run"}""")]
    [InlineData("bad_request", """{"v":1,"op":"list"}""")]
    [InlineData("bad_request", """[1]""")]
    [InlineData("bad_request", "not json")]
    [InlineData("bad_request", """{"v":1,"id":"a","op":"read","slotId":"../../secrets"}""")]
    [InlineData("bad_request", """{"v":1,"id":"a","op":"write","slotId":"auto-1","envelope":"{}"}""")]
    [InlineData("bad_request", """{"v":1,"id":"a","op":"export","name":"..\\x.json","envelope":"{}"}""")]
    [InlineData("conflict", """{"v":1,"id":"a","op":"write","slotId":"auto-1","envelope":"{}","expectedGeneration":3}""")]
    public void RefusesABadRequestWithATypedError(string code, string message) =>
        Assert.Equal(code, Code(Send(message)));

    [Fact]
    public void RefusesAnOversizedMessage() =>
        Assert.Equal("too_large", Code(Send(new string(' ', Bridge.MaxMessageChars + 1))));
}
