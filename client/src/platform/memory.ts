import { checkRemoval, classify, nextRecord, revisionOf, summarize, type ReadResult, type RemoveMode, type Revision, type SaveStorage, type SlotRecord, type SlotSummary } from "./storage.js";

/** For tests, and for a browser that refuses IndexedDB (the player is told saves will not last). */
export class MemorySaveStorage implements SaveStorage {
  readonly slots = new Map<string, SlotRecord>();
  readonly quarantine: unknown[] = [];

  async list(): Promise<readonly SlotSummary[]> {
    return [...this.slots].map(([slotId, stored]) => summarize(classify(stored, slotId), slotId));
  }

  async read(slotId: string): Promise<ReadResult> {
    // A copy, as the other storages return: what the caller holds is not the stored object.
    return classify(structuredClone(this.slots.get(slotId)), slotId);
  }

  async write(slotId: string, envelope: string, expected: Revision | null): Promise<Revision> {
    const record = nextRecord(this.slots.get(slotId), slotId, envelope, expected, new Date().toISOString());
    this.slots.set(slotId, record);
    return revisionOf(record);
  }

  async remove(slotId: string, observed: Revision, mode: RemoveMode): Promise<void> {
    const stored = this.slots.get(slotId);
    checkRemoval(stored, slotId, observed, mode);
    if (mode === "quarantine") this.quarantine.push(stored);
    this.slots.delete(slotId);
  }
}
