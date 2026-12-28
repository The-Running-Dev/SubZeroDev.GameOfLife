import type { SaveStorage } from "../src/platform/storage.js";

/** Median and worst time, in milliseconds, to replace a slot that holds `envelope` (S35). */
export async function timeWrites(storage: SaveStorage, envelope: string): Promise<{ median: number; worst: number }> {
  const slot = `timing-${Date.now().toString(36)}`;
  let generation = await storage.write(slot, envelope, 0);
  const times: number[] = [];
  for (let i = 0; i < 20; i++) {
    const start = performance.now();
    generation = await storage.write(slot, envelope, generation);
    times.push(performance.now() - start);
  }
  await storage.remove(slot, generation);
  times.sort((a, b) => a - b);
  return { median: Math.round(times[10]!), worst: Math.round(times[19]!) };
}
