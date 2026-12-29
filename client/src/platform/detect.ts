import { Bridge, windowsTransport } from "./bridge.js";
import { IndexedDbSaveStorage } from "./indexeddb.js";
import { MemorySaveStorage } from "./memory.js";
import type { SaveStorage } from "./storage.js";

export interface Platform {
  readonly storage: SaveStorage;
  /** Shown to the player when saves will not survive closing the window. */
  readonly warning?: string;
  exportFile(name: string, envelope: string): Promise<void>;
  /** Told whenever the open game is or stops being unsaved, so closing can warn. */
  setUnsaved?(value: boolean): void;
  /** The chosen file's text, or `undefined` when the player cancels. */
  importFile(): Promise<string | undefined>;
}

function download(name: string, body: string): Promise<void> {
  const url = URL.createObjectURL(new Blob([body], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  return Promise.resolve();
}

function pick(): Promise<string | undefined> {
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.onchange = () => (input.files?.[0] ? input.files[0].text().then(resolve, reject) : resolve(undefined));
    input.oncancel = () => resolve(undefined);
    input.click();
  });
}

export async function detectPlatform(database: string): Promise<Platform> {
  const transport = windowsTransport();
  if (transport) {
    const bridge = new Bridge(transport);
    return { storage: bridge, setUnsaved: (value) => void bridge.setUnsaved(value).catch(() => undefined), exportFile: (n, e) => bridge.exportFile(n, e), importFile: () => bridge.importFile() };
  }
  const files = { exportFile: download, importFile: pick };
  try {
    return { storage: await IndexedDbSaveStorage.open(database), ...files };
  } catch {
    return {
      storage: new MemorySaveStorage(),
      ...files,
      warning: "This browser does not allow local saves. Export your game before closing the window.",
    };
  }
}
