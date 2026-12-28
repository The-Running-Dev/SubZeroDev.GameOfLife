using System.Text.Json;

namespace FastLane.Host.Core;

public interface IFileDialogs
{
    /// <summary>Asks where to save, and writes there. False when the player cancels.</summary>
    bool Export(string suggestedName, string content);

    /// <summary>The chosen file's text, or null when the player cancels.</summary>
    string? Import(int maxChars);
}

/// <summary>
/// The host half of bridge protocol version 1 (client: <c>client/src/platform/bridge.ts</c>). It carries
/// save storage and the two file dialogs and nothing else. The page never supplies a path.
/// </summary>
public sealed class Bridge(SlotStore store, IFileDialogs dialogs, string origin)
{
    public const int Version = 1;
    /// <summary>The client's envelope limit; the measurement behind it is in client/README.md.</summary>
    public const int MaxEnvelopeChars = 2 * 1024 * 1024;
    /// <summary>An envelope escaped inside a JSON string can grow, so the message limit is higher.</summary>
    public const int MaxMessageChars = 2 * MaxEnvelopeChars;

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private sealed class Refusal(string code, string message) : Exception(message)
    {
        public string Code { get; } = code;
    }

    /// <summary>Answers one request with exactly one response.</summary>
    public string Handle(string source, string message)
    {
        var id = "";
        try
        {
            if (!Uri.TryCreate(source, UriKind.Absolute, out var from) || from.GetLeftPart(UriPartial.Authority) != origin)
                throw new Refusal("bad_origin", "Messages are accepted from the game only.");
            if (message.Length > MaxMessageChars) throw new Refusal("too_large", "The message is too large.");

            using var document = JsonDocument.Parse(message);
            var request = document.RootElement;
            if (request.ValueKind != JsonValueKind.Object) throw new Refusal("bad_request", "Not a request.");
            if (request.TryGetProperty("id", out var requestId) && requestId.ValueKind == JsonValueKind.String && requestId.GetString()!.Length <= 64)
                id = requestId.GetString()!;
            else throw new Refusal("bad_request", "A request needs an id.");
            if (!request.TryGetProperty("v", out var version) || version.ValueKind != JsonValueKind.Number || !version.TryGetInt32(out var v) || v != Version)
                throw new Refusal("unsupported_version", "Unsupported bridge version.");

            return JsonSerializer.Serialize(new { v = Version, id, ok = true, result = Run(Text(request, "op", 32), request) }, Json);
        }
        catch (Refusal e) { return Error(id, e.Code, e.Message); }
        catch (JsonException) { return Error(id, "bad_request", "Not valid JSON."); }
        catch (SlotConflictException e) { return Error(id, "conflict", e.Message); }
        catch (SlotDamagedException e) { return Error(id, "damaged", e.Message); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return Error(id, "storage", "The file could not be written or read."); }
    }

    private static string Error(string id, string code, string message) =>
        JsonSerializer.Serialize(new { v = Version, id, ok = false, error = new { code, message } }, Json);

    private object? Run(string op, JsonElement request) => op switch
    {
        "list" => store.List(),
        "read" => store.Read(SlotId(request)),
        "write" => store.Write(SlotId(request), Text(request, "envelope", MaxEnvelopeChars), Generation(request)),
        "remove" => Remove(request),
        "export" => dialogs.Export(FileName(request), Text(request, "envelope", MaxEnvelopeChars)),
        "import" => dialogs.Import(MaxEnvelopeChars),
        _ => throw new Refusal("unknown_op", "Unknown operation."),
    };

    private object? Remove(JsonElement request)
    {
        var damaged = request.TryGetProperty("expectedGeneration", out var expected)
            && expected.ValueKind == JsonValueKind.String && expected.GetString() == "damaged";
        store.Remove(SlotId(request), damaged ? null : Generation(request));
        return null;
    }

    private static string Text(JsonElement request, string name, int max)
    {
        if (!request.TryGetProperty(name, out var value) || value.ValueKind != JsonValueKind.String)
            throw new Refusal("bad_request", $"'{name}' is missing.");
        var text = value.GetString()!;
        return text.Length <= max ? text : throw new Refusal("too_large", $"'{name}' is too large.");
    }

    private static string SlotId(JsonElement request)
    {
        var value = Text(request, "slotId", 64);
        return SlotStore.IsSlotId(value) ? value : throw new Refusal("bad_request", "Invalid slot id.");
    }

    private static string FileName(JsonElement request)
    {
        var name = Text(request, "name", 80);
        return name.EndsWith(".json", StringComparison.Ordinal) && SlotStore.IsSlotId(name[..^5])
            ? name
            : throw new Refusal("bad_request", "Invalid file name.");
    }

    private static int Generation(JsonElement request) =>
        request.TryGetProperty("expectedGeneration", out var value) && value.ValueKind == JsonValueKind.Number
            && value.TryGetInt32(out var generation) && generation >= 0
            ? generation
            : throw new Refusal("bad_request", "'expectedGeneration' is missing.");
}
