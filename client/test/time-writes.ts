import type { SaveStorage } from "../src/platform/storage.js";

/** Median and worst time, in milliseconds, to replace a slot that holds `envelope` (S35). */
export async function timeWrites(storage: SaveStorage, envelope: string): Promise<{ median: number; worst: number }> {
  const slot = `timing-${Date.now().toString(36)}`;
  let revision = await storage.write(slot, envelope, null);
  const times: number[] = [];
  for (let i = 0; i < 20; i++) {
    const start = performance.now();
    revision = await storage.write(slot, envelope, revision);
    times.push(performance.now() - start);
  }
  await storage.remove(slot, revision, "delete");
  times.sort((a, b) => a - b);
  return { median: Math.round(times[10]!), worst: Math.round(times[19]!) };
}
