import { SlotConflictError, nextRecord, summarize, type SaveStorage, type SlotRecord, type SlotSummary } from "./storage.js";

/** For tests, and for a browser that refuses IndexedDB (the player is told saves will not last). */
export class MemorySaveStorage implements SaveStorage {
  readonly slots = new Map<string, SlotRecord>();

  async list(): Promise<readonly SlotSummary[]> {
    return [...this.slots.values()].map(summarize);
  }

  async read(slotId: string): Promise<SlotRecord | undefined> {
    return this.slots.get(slotId);
  }

  async write(slotId: string, envelope: string, expectedGeneration: number): Promise<number> {
    const record = nextRecord(this.slots.get(slotId), slotId, envelope, expectedGeneration, new Date().toISOString());
    this.slots.set(slotId, record);
    return record.generation;
  }

  async remove(slotId: string, expectedGeneration: number): Promise<void> {
    if (this.slots.get(slotId)?.generation !== expectedGeneration) throw new SlotConflictError(slotId);
    this.slots.delete(slotId);
  }
}
