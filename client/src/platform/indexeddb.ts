import { SlotConflictError, classify, intact, nextRecord, summarize, type ReadResult, type SaveStorage, type SlotSummary } from "./storage.js";

const TABLE = "slots";
/** Removed damaged records. Nothing here is ever deleted. */
const QUARANTINE = "quarantine";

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
    const request = indexedDB.open(database, 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(TABLE)) db.createObjectStore(TABLE, { keyPath: "slotId" });
      if (!db.objectStoreNames.contains(QUARANTINE)) db.createObjectStore(QUARANTINE, { autoIncrement: true });
    };
    const db = await result(request);
    // Ask the browser not to evict saves under storage pressure; export stays the real backup.
    void navigator.storage?.persist?.().catch(() => false);
    return new IndexedDbSaveStorage(db);
  }

  private table(): IDBObjectStore {
    return this.db.transaction(TABLE, "readonly").objectStore(TABLE);
  }

  async list(): Promise<readonly SlotSummary[]> {
    const table = this.table();
    const [keys, values] = await Promise.all([result(table.getAllKeys()), result(table.getAll())]);
    return keys.map((key, i) => summarize(values[i], String(key)));
  }

  async read(slotId: string): Promise<ReadResult> {
    return classify(await result(this.table().get(slotId)), slotId);
  }

  /** Runs `change` against the stored record inside one transaction; a throw aborts it. */
  private update(slotId: string, change: (stored: unknown, table: IDBObjectStore) => number): Promise<number> {
    // `durability: "strict"` asks the browser to flush before reporting success.
    const transaction = this.db.transaction([TABLE, QUARANTINE], "readwrite", { durability: "strict" });
    const table = transaction.objectStore(TABLE);
    return new Promise((resolve, reject) => {
      let value = 0;
      let failure: unknown;
      transaction.oncomplete = () => resolve(value);
      transaction.onabort = () => reject(failure ?? transaction.error ?? new Error("The save was not written."));
      const get = table.get(slotId);
      get.onsuccess = () => {
        try {
          value = change(get.result, table);
        } catch (error) {
          failure = error;
          transaction.abort();
        }
      };
    });
  }

  write(slotId: string, envelope: string, expectedGeneration: number): Promise<number> {
    return this.update(slotId, (stored, table) => {
      const record = nextRecord(intact(stored, slotId), slotId, envelope, expectedGeneration, new Date().toISOString());
      table.put(record);
      return record.generation;
    });
  }

  async remove(slotId: string, expectedGeneration: number | "damaged"): Promise<void> {
    await this.update(slotId, (stored, table) => {
      if (expectedGeneration === "damaged") {
        if (stored !== undefined) table.transaction.objectStore(QUARANTINE).add(stored);
      } else if (intact(stored, slotId)?.generation !== expectedGeneration) {
        throw new SlotConflictError(slotId);
      }
      table.delete(slotId);
      return 0;
    });
  }
}
