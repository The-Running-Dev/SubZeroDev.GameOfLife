/**
 * The save contract's storage half (design/40-initial-release.md §6). A browser implements it
 * over IndexedDB and the Windows host over files; everything above it is shared.
 */
export interface SlotRecord {
  slotFormat: 1;
  slotId: string;
  /** 1 on the first write, +1 on each later one. */
  generation: number;
  /** The engine's `SaveEnvelope` string, byte for byte as `saveGame` produced it. */
  current: string;
  /** The envelope `current` replaced. */
  previous?: string;
  savedAt: string;
}

export type SlotStatus = "ok" | "recovered" | "damaged";

export interface SlotSummary {
  slotId: string;
  /** 0 when nothing in the slot can be read. */
  generation: number;
  /** Empty when nothing in the slot can be read. */
  savedAt: string;
  status: SlotStatus;
}

export type ReadResult =
  | { status: "ok"; record: SlotRecord }
  /** The slot is damaged; `record` is what its backup holds, one write older. */
  | { status: "recovered"; record: SlotRecord; cause: string }
  | { status: "damaged"; cause: string }
  | { status: "absent" };

export interface SaveStorage {
  list(): Promise<readonly SlotSummary[]>;
  read(slotId: string): Promise<ReadResult>;
  /** Atomic. `expectedGeneration` 0 creates. Returns the new generation. A damaged slot refuses. */
  write(slotId: string, envelope: string, expectedGeneration: number): Promise<number>;
  /** `"damaged"` moves whatever the slot holds into a quarantine that is never deleted. */
  remove(slotId: string, expectedGeneration: number | "damaged"): Promise<void>;
}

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

export const SLOT_ID = /^[a-z0-9-]{1,64}$/;

/** The slot as it will be after writing `envelope` over `stored`, or a refusal. */
export function nextRecord(
  stored: SlotRecord | undefined,
  slotId: string,
  envelope: string,
  expectedGeneration: number,
  savedAt: string,
): SlotRecord {
  if (!SLOT_ID.test(slotId)) throw new Error(`invalid slot id "${slotId}"`);
  if ((stored?.generation ?? 0) !== expectedGeneration) throw new SlotConflictError(slotId);
  return {
    slotFormat: 1,
    slotId,
    generation: expectedGeneration + 1,
    current: envelope,
    ...(stored ? { previous: stored.current } : {}),
    savedAt,
  };
}

const UNREADABLE = "The stored record could not be read.";

/** What a stored value amounts to. Anything that is not a valid record for this slot is damage. */
export function classify(stored: unknown, slotId: string): ReadResult {
  if (stored === undefined) return { status: "absent" };
  const r = (typeof stored === "object" && stored !== null ? stored : {}) as Partial<SlotRecord>;
  const generation = Number.isInteger(r.generation) && r.generation! > 0 ? r.generation! : 0;
  const savedAt = typeof r.savedAt === "string" ? r.savedAt : "";
  const previous = typeof r.previous === "string" ? r.previous : undefined;
  if (r.slotFormat === 1 && r.slotId === slotId && generation && savedAt && typeof r.current === "string" && (r.previous === undefined || previous !== undefined)) {
    return { status: "ok", record: stored as SlotRecord };
  }
  return previous === undefined
    ? { status: "damaged", cause: UNREADABLE }
    : { status: "recovered", record: { slotFormat: 1, slotId, generation: generation || 1, current: previous, savedAt }, cause: UNREADABLE };
}

export function summarize(stored: unknown, slotId: string): SlotSummary {
  const result = classify(stored, slotId);
  const record = result.status === "ok" || result.status === "recovered" ? result.record : undefined;
  return {
    slotId,
    generation: record?.generation ?? 0,
    savedAt: record?.savedAt ?? "",
    status: result.status === "absent" ? "damaged" : result.status,
  };
}

/** The record a write or a plain delete may act on; a damaged slot allows neither. */
export function intact(stored: unknown, slotId: string): SlotRecord | undefined {
  const result = classify(stored, slotId);
  if (result.status === "absent") return undefined;
  if (result.status !== "ok") throw new SlotDamagedError(slotId);
  return result.record;
}
