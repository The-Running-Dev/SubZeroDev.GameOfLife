import { SlotConflictError, classify, intact, nextRecord, summarize, type ReadResult, type SaveStorage, type SlotRecord, type SlotSummary } from "./storage.js";

/** For tests, and for a browser that refuses IndexedDB (the player is told saves will not last). */
export class MemorySaveStorage implements SaveStorage {
  readonly slots = new Map<string, SlotRecord>();
  readonly quarantine: unknown[] = [];

  async list(): Promise<readonly SlotSummary[]> {
    return [...this.slots].map(([slotId, stored]) => summarize(stored, slotId));
  }

  async read(slotId: string): Promise<ReadResult> {
    return classify(this.slots.get(slotId), slotId);
  }

  async write(slotId: string, envelope: string, expectedGeneration: number): Promise<number> {
    const stored = intact(this.slots.get(slotId), slotId);
    const record = nextRecord(stored, slotId, envelope, expectedGeneration, new Date().toISOString());
    this.slots.set(slotId, record);
    return record.generation;
  }

  async remove(slotId: string, expectedGeneration: number | "damaged"): Promise<void> {
    const stored = this.slots.get(slotId);
    if (expectedGeneration === "damaged") {
      if (stored !== undefined) this.quarantine.push(stored);
    } else if (intact(stored, slotId)?.generation !== expectedGeneration) {
      throw new SlotConflictError(slotId);
    }
    this.slots.delete(slotId);
  }
}
