import { checkRemoval, classify, nextRecord, revisionOf, summarize, type ReadResult, type RemoveMode, type Revision, type SaveStorage, type SlotSummary } from "./storage.js";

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
 * IndexedDB rather than `localStorage`: a read, a revision check and a write inside one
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
    const keys = await result(this.table().getAllKeys());
    // One value at a time, so one that cannot be read does not hide the others.
    return Promise.all(keys.map(async (key) => summarize(await this.read(String(key)), String(key))));
  }

  async read(slotId: string): Promise<ReadResult> {
    try {
      return classify(await result(this.table().get(slotId)), slotId);
    } catch {
      return { status: "inaccessible", cause: "The browser could not read it." };
    }
  }

  /** Runs `change` against the stored record inside one transaction; a throw aborts it. */
  private update<T>(slotId: string, change: (stored: unknown, table: IDBObjectStore) => T): Promise<T> {
    // `durability: "strict"` asks the browser to flush before reporting success.
    const transaction = this.db.transaction([TABLE, QUARANTINE], "readwrite", { durability: "strict" });
    const table = transaction.objectStore(TABLE);
    return new Promise((resolve, reject) => {
      let value: T;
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

  write(slotId: string, envelope: string, expected: Revision | null): Promise<Revision> {
    return this.update(slotId, (stored, table) => {
      const record = nextRecord(stored, slotId, envelope, expected, new Date().toISOString());
      table.put(record);
      return revisionOf(record);
    });
  }

  remove(slotId: string, observed: Revision, mode: RemoveMode): Promise<void> {
    return this.update(slotId, (stored, table) => {
      checkRemoval(stored, slotId, observed, mode);
      if (mode === "quarantine") table.transaction.objectStore(QUARANTINE).add(stored);
      table.delete(slotId);
    });
  }
}
