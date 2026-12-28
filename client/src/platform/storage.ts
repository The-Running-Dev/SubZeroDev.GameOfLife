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

export type SlotSummary = Pick<SlotRecord, "slotId" | "generation" | "savedAt">;

export interface SaveStorage {
  list(): Promise<readonly SlotSummary[]>;
  read(slotId: string): Promise<SlotRecord | undefined>;
  /** Atomic. `expectedGeneration` 0 creates. Returns the new generation. */
  write(slotId: string, envelope: string, expectedGeneration: number): Promise<number>;
  remove(slotId: string, expectedGeneration: number): Promise<void>;
}

export class SlotConflictError extends Error {
  constructor(readonly slotId: string) {
    super("This saved game was changed somewhere else.");
    this.name = "SlotConflictError";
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

export const summarize = ({ slotId, generation, savedAt }: SlotRecord): SlotSummary => ({ slotId, generation, savedAt });
