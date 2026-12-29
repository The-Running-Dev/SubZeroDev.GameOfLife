import { checkEnvelopeSize, SaveTooLargeError, SlotConflictError, SlotDamagedError, SlotInaccessibleError, type ReadResult, type RemoveMode, type Revision, type SaveStorage, type SlotSummary } from "./storage.js";

/**
 * The client half of the Windows host bridge, protocol version 2. The other half is
 * `host/src/FastLane.Host.Core/Bridge.cs`. Every request carries an id and is answered exactly
 * once; a write succeeds only when the host has acknowledged the file replacement.
 */
export const BRIDGE_VERSION = 2;

export interface BridgeTransport {
  postMessage(message: string): void;
  addEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
}

interface Response {
  v: number;
  id: string;
  ok: boolean;
  result?: unknown;
  error?: { code: string; message: string };
}

export class BridgeError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "BridgeError";
  }
}

export class Bridge implements SaveStorage {
  private readonly pending = new Map<string, (response: Response) => void>();
  private sequence = 0;

  constructor(private readonly transport: BridgeTransport, private readonly timeoutMs = 30_000) {
    transport.addEventListener("message", (event) => {
      if (typeof event.data !== "string") return;
      let response: Response;
      try {
        response = JSON.parse(event.data) as Response;
      } catch {
        return;
      }
      if (response?.v === BRIDGE_VERSION) this.pending.get(response.id)?.(response);
    });
  }

  private call(op: string, fields: Record<string, unknown>, timeoutMs: number | null = this.timeoutMs): Promise<unknown> {
    const id = `r${++this.sequence}`;
    return new Promise((resolve, reject) => {
      // No timeout for a file dialog: the player may take as long as they like.
      const timer =
        timeoutMs === null
          ? undefined
          : setTimeout(() => {
              this.pending.delete(id);
              reject(new BridgeError("timeout", "The app did not answer."));
            }, timeoutMs);
      this.pending.set(id, (response) => {
        clearTimeout(timer);
        this.pending.delete(id);
        if (response.ok) resolve(response.result ?? undefined);
        else if (response.error?.code === "conflict") reject(new SlotConflictError(String(fields["slotId"])));
        else if (response.error?.code === "damaged") reject(new SlotDamagedError(String(fields["slotId"])));
        else if (response.error?.code === "inaccessible") reject(new SlotInaccessibleError(String(fields["slotId"])));
        else reject(new BridgeError(response.error?.code ?? "unknown", response.error?.message ?? "The app refused."));
      });
      this.transport.postMessage(JSON.stringify({ v: BRIDGE_VERSION, id, op, ...fields }));
    });
  }

  async list(): Promise<readonly SlotSummary[]> {
    return (await this.call("list", {})) as SlotSummary[];
  }

  async read(slotId: string): Promise<ReadResult> {
    return (await this.call("read", { slotId })) as ReadResult;
  }

  async write(slotId: string, envelope: string, expected: Revision | null): Promise<Revision> {
    // Before posting: the host drops a message over its own limit without saying which one it was.
    checkEnvelopeSize(envelope);
    return (await this.call("write", { slotId, envelope, expected })) as Revision;
  }

  async remove(slotId: string, observed: Revision, mode: RemoveMode): Promise<void> {
    await this.call("remove", { slotId, observed, mode });
  }

  /** So that closing the window can ask first. */
  async setUnsaved(value: boolean): Promise<void> {
    await this.call("unsaved", { value });
  }

  async exportFile(name: string, envelope: string): Promise<void> {
    checkEnvelopeSize(envelope);
    await this.call("export", { name, envelope }, null);
  }

  /** The chosen file's text, or `undefined` when the player cancels. */
  async importFile(): Promise<string | undefined> {
    return (await this.call("import", {}, null)) as string | undefined;
  }
}

export function windowsTransport(): BridgeTransport | undefined {
  return (globalThis as { chrome?: { webview?: BridgeTransport } }).chrome?.webview;
}
