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
/// The host half of bridge protocol version 2 (client: <c>client/src/platform/bridge.ts</c>). It carries
/// save storage, the two file dialogs and the page's "unsaved" flag, and nothing else. The page never supplies a path.
/// </summary>
public sealed class Bridge(SlotStore store, IFileDialogs dialogs, string origin)
{
    public const int Version = 2;
    /// <summary>Longer than any revision the store issues.</summary>
    public const int MaxRevisionChars = 200;
    /// <summary>The client's envelope limit; the measurement behind it is in client/README.md.</summary>
    public const int MaxEnvelopeChars = 2 * 1024 * 1024;
    /// <summary>
    /// Escaped inside a JSON string, an envelope can double (every quote and backslash); the rest
    /// of a request is allowed for on top.
    /// </summary>
    public const int MaxMessageChars = 2 * MaxEnvelopeChars + 1024;

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    /// <summary>Whether the page says the open game has a change that is not saved.</summary>
    public bool Unsaved { get; set; }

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
        // A string with a lone surrogate escape parses but cannot be read out.
        catch (InvalidOperationException) { return Error(id, "bad_request", "Not valid text."); }
        catch (SlotConflictException e) { return Error(id, "conflict", e.Message); }
        catch (SlotDamagedException e) { return Error(id, "damaged", e.Message); }
        catch (SlotInaccessibleException e) { return Error(id, "inaccessible", e.Message); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return Error(id, "storage", "The file could not be written or read."); }
    }

    private static string Error(string id, string code, string message) =>
        JsonSerializer.Serialize(new { v = Version, id, ok = false, error = new { code, message } }, Json);

    private object? Run(string op, JsonElement request) => op switch
    {
        "list" => store.List(),
        "read" => store.Read(SlotId(request)),
        "write" => store.Write(SlotId(request), Text(request, "envelope", MaxEnvelopeChars), Expected(request)),
        "remove" => Remove(request),
        "unsaved" => SetUnsaved(request),
        "export" => dialogs.Export(FileName(request), Text(request, "envelope", MaxEnvelopeChars)),
        "import" => dialogs.Import(MaxEnvelopeChars),
        _ => throw new Refusal("unknown_op", "Unknown operation."),
    };

    private object? Remove(JsonElement request)
    {
        var mode = Text(request, "mode", 16) switch
        {
            "delete" => RemoveMode.Delete,
            "quarantine" => RemoveMode.Quarantine,
            _ => throw new Refusal("bad_request", "Unknown removal mode."),
        };
        store.Remove(SlotId(request), Text(request, "observed", MaxRevisionChars), mode);
        return null;
    }

    private object? SetUnsaved(JsonElement request)
    {
        Unsaved = request.TryGetProperty("value", out var value) && value.ValueKind is JsonValueKind.True or JsonValueKind.False
            ? value.GetBoolean()
            : throw new Refusal("bad_request", "'value' is missing.");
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

    /// <summary>Required, and null only to create a slot.</summary>
    private static string? Expected(JsonElement request) =>
        request.TryGetProperty("expected", out var value) && value.ValueKind == JsonValueKind.Null
            ? null
            : Text(request, "expected", MaxRevisionChars);
}
