/**
 * The save contract's storage half (design/40-initial-release.md §6). A browser implements it
 * over IndexedDB and the Windows host over files; everything above it is shared.
 */
export interface SlotRecord {
  slotFormat: 1;
  slotId: string;
  /** 1 on the first write, +1 on each later one. Decides nothing: see `Revision`. */
  generation: number;
  /** Fresh and random on every write; absent from records an earlier build wrote. */
  revision?: string;
  /** The engine's `SaveEnvelope` string, byte for byte as `saveGame` produced it. */
  current: string;
  /** The envelope `current` replaced. */
  previous?: string;
  savedAt: string;
}

/**
 * Names exactly what a storage held when it was read. It changes when the stored bytes change by
 * any route, and no two writes share it, even across a delete and a re-creation of the slot.
 */
export type Revision = string;

export type SlotStatus = "ok" | "recovered" | "damaged" | "inaccessible";

export interface SlotSummary {
  slotId: string;
  /** 0 when nothing in the slot can be read. */
  generation: number;
  /** Empty when nothing in the slot can be read. */
  savedAt: string;
  status: SlotStatus;
}

export type ReadResult =
  | { status: "ok"; record: SlotRecord; revision: Revision }
  /** The slot is damaged; `record` is what its backup holds, one write older. */
  | { status: "recovered"; record: SlotRecord; cause: string; revision: Revision }
  | { status: "damaged"; cause: string; revision: Revision }
  /** The bytes could not be read, so nothing may be written or removed. */
  | { status: "inaccessible"; cause: string }
  | { status: "absent" };

export interface SaveStorage {
  list(): Promise<readonly SlotSummary[]>;
  read(slotId: string): Promise<ReadResult>;
  /** Atomic. `null` creates; otherwise only what `expected` names is replaced. A damaged slot refuses. */
  write(slotId: string, envelope: string, expected: Revision | null): Promise<Revision>;
  /**
   * Atomic, and only for what `observed` names. `delete` refuses a damaged slot; `quarantine`
   * moves whatever the slot holds somewhere that is never deleted.
   */
  remove(slotId: string, observed: Revision, mode: RemoveMode): Promise<void>;
}

export type RemoveMode = "delete" | "quarantine";

export class SlotConflictError extends Error {
  constructor(readonly slotId: string) {
    super("This saved game was changed somewhere else.");
    this.name = "SlotConflictError";
  }
}

export class SlotDamagedError extends Error {
  constructor(readonly slotId: string) {
    super("This saved game is damaged. It has been left as it is.");
    this.name = "SlotDamagedError";
  }
}

export class SlotInaccessibleError extends Error {
  constructor(readonly slotId: string) {
    super("This saved game cannot be read right now. It has been left as it is.");
    this.name = "SlotInaccessibleError";
  }
}

/**
 * The largest envelope that is written or loaded, in UTF-16 code units; the measurement behind it
 * is in client/README.md. Every storage refuses a larger one, so nothing is ever saved that cannot
 * be loaded again. The Windows host holds the same number (`Bridge.MaxEnvelopeChars`).
 */
export const MAX_ENVELOPE_CHARS = 2 * 1024 * 1024;

export class SaveTooLargeError extends Error {
  constructor() {
    super("This game has reached the largest size that can be saved, so that step was not taken. Everything before it is saved. Export the save to keep a copy.");
    this.name = "SaveTooLargeError";
  }
}

export function checkEnvelopeSize(envelope: string): void {
  if (envelope.length > MAX_ENVELOPE_CHARS) throw new SaveTooLargeError();
}

export const SLOT_ID = /^[a-z0-9-]{1,64}$/;

/** The browser's revision is the stored value itself, so any change to it is a different revision. */
export const revisionOf = (stored: unknown): Revision => JSON.stringify(stored) ?? "";

/** The slot as it will be after writing `envelope` over `stored`, or a refusal. */
export function nextRecord(
  stored: unknown,
  slotId: string,
  envelope: string,
  expected: Revision | null,
  savedAt: string,
): SlotRecord {
  if (!SLOT_ID.test(slotId)) throw new Error(`invalid slot id "${slotId}"`);
  checkEnvelopeSize(envelope);
  const found = classify(stored, slotId);
  if (found.status === "recovered" || found.status === "damaged") throw new SlotDamagedError(slotId);
  const old = found.status === "ok" ? found : undefined;
  if ((old?.revision ?? null) !== expected) throw new SlotConflictError(slotId);
  return {
    slotFormat: 1,
    slotId,
    generation: (old?.record.generation ?? 0) + 1,
    revision: crypto.randomUUID(),
    current: envelope,
    ...(old ? { previous: old.record.current } : {}),
    savedAt,
  };
}

/** Refuses a removal unless `stored` is still what the caller saw. */
export function checkRemoval(stored: unknown, slotId: string, observed: Revision, mode: RemoveMode): void {
  const found = classify(stored, slotId);
  if (found.status === "absent" || found.status === "inaccessible" || found.revision !== observed) {
    throw new SlotConflictError(slotId);
  }
  if (mode === "delete" && found.status !== "ok") throw new SlotDamagedError(slotId);
}

const UNREADABLE = "The stored record could not be read.";

/** What a stored value amounts to. Anything that is not a valid record for this slot is damage. */
export function classify(stored: unknown, slotId: string): ReadResult {
  if (stored === undefined) return { status: "absent" };
  const r = (typeof stored === "object" && stored !== null ? stored : {}) as Partial<SlotRecord>;
  const generation = Number.isInteger(r.generation) && r.generation! > 0 ? r.generation! : 0;
  const savedAt = typeof r.savedAt === "string" ? r.savedAt : "";
  const previous = typeof r.previous === "string" ? r.previous : undefined;
  const revision = revisionOf(stored);
  if (r.slotFormat === 1 && r.slotId === slotId && generation && savedAt && typeof r.current === "string" && (r.previous === undefined || previous !== undefined)) {
    return { status: "ok", record: stored as SlotRecord, revision };
  }
  return previous === undefined
    ? { status: "damaged", cause: UNREADABLE, revision }
    : { status: "recovered", record: { slotFormat: 1, slotId, generation: generation || 1, current: previous, savedAt }, cause: UNREADABLE, revision };
}

export function summarize(result: ReadResult, slotId: string): SlotSummary {
  const record = result.status === "ok" || result.status === "recovered" ? result.record : undefined;
  return {
    slotId,
    generation: record?.generation ?? 0,
    savedAt: record?.savedAt ?? "",
    status: result.status === "absent" ? "damaged" : result.status,
  };
}
