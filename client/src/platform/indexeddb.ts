import { SlotConflictError, nextRecord, summarize, type SaveStorage, type SlotRecord, type SlotSummary } from "./storage.js";

const TABLE = "slots";

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * IndexedDB rather than `localStorage`: a read, a generation check and a write inside one
 * `readwrite` transaction are serialized across tabs, and the quota is not 5 MB of UTF-16.
 */
export class IndexedDbSaveStorage implements SaveStorage {
  private constructor(private readonly db: IDBDatabase) {}

  static async open(database: string): Promise<IndexedDbSaveStorage> {
    const request = indexedDB.open(database, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(TABLE, { keyPath: "slotId" });
    const db = await result(request);
    // Ask the browser not to evict saves under storage pressure; export stays the real backup.
    void navigator.storage?.persist?.().catch(() => false);
    return new IndexedDbSaveStorage(db);
  }

  private table(): IDBObjectStore {
    return this.db.transaction(TABLE, "readonly").objectStore(TABLE);
  }

  async list(): Promise<readonly SlotSummary[]> {
    return ((await result(this.table().getAll())) as SlotRecord[]).map(summarize);
  }

  async read(slotId: string): Promise<SlotRecord | undefined> {
    return (await result(this.table().get(slotId))) as SlotRecord | undefined;
  }

  /** Runs `change` against the stored record inside one transaction; a throw aborts it. */
  private update(slotId: string, change: (stored: SlotRecord | undefined, table: IDBObjectStore) => number): Promise<number> {
    // `durability: "strict"` asks the browser to flush before reporting success.
    const transaction = this.db.transaction(TABLE, "readwrite", { durability: "strict" });
    const table = transaction.objectStore(TABLE);
    return new Promise((resolve, reject) => {
      let value = 0;
      let failure: unknown;
      transaction.oncomplete = () => resolve(value);
      transaction.onabort = () => reject(failure ?? transaction.error ?? new Error("The save was not written."));
      const get = table.get(slotId);
      get.onsuccess = () => {
        try {
          value = change(get.result as SlotRecord | undefined, table);
        } catch (error) {
          failure = error;
          transaction.abort();
        }
      };
    });
  }

  write(slotId: string, envelope: string, expectedGeneration: number): Promise<number> {
    return this.update(slotId, (stored, table) => {
      const record = nextRecord(stored, slotId, envelope, expectedGeneration, new Date().toISOString());
      table.put(record);
      return record.generation;
    });
  }

  async remove(slotId: string, expectedGeneration: number): Promise<void> {
    await this.update(slotId, (stored, table) => {
      if (stored?.generation !== expectedGeneration) throw new SlotConflictError(slotId);
      table.delete(slotId);
      return 0;
    });
  }
}
