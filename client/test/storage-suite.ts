/**
 * What every `SaveStorage` does (S34.1). It runs unchanged over memory, over IndexedDB in a
 * browser and over the Windows host's bridge, so it uses nothing but the interface. Returns the
 * failures rather than asserting, because two of those places have no test runner inside.
 */
import type { SaveStorage } from "../src/platform/storage.js";

export async function storageSuite(storage: SaveStorage): Promise<string[]> {
  const failures: string[] = [];
  const check = (name: string, ok: boolean) => void (ok || failures.push(name));
  const refused = (work: Promise<unknown>) => work.then(() => false, () => true);
  const slot = `suite-${Date.now().toString(36)}`;
  const record = async () => {
    const result = await storage.read(slot);
    return result.status === "ok" ? result.record : undefined;
  };

  check("an unused slot is absent", (await storage.read(slot)).status === "absent");
  check("a first write is generation 1", (await storage.write(slot, "one", 0)) === 1);
  check("a second write is generation 2", (await storage.write(slot, "two", 1)) === 2);
  const stored = await record();
  check("the previous envelope is kept", stored?.current === "two" && stored.previous === "one");
  check("a stale write is refused", await refused(storage.write(slot, "stale", 1)));
  check("a refused write changes nothing", (await record())?.current === "two");
  check("the slot is listed as ok", (await storage.list()).some((s) => s.slotId === slot && s.status === "ok" && s.generation === 2));

  const race = await Promise.allSettled([storage.write(slot, "left", 2), storage.write(slot, "right", 2)]);
  check("of two writers at one generation, one wins", race.filter((r) => r.status === "fulfilled").length === 1);

  const text = "é \u2028 \" \\ 😀".repeat(1000);
  await storage.write(slot, text, 3);
  check("an envelope comes back exactly", (await record())?.current === text);

  check("a stale removal is refused", await refused(storage.remove(slot, 1)));
  await storage.remove(slot, 4);
  check("a removed slot is absent", (await storage.read(slot)).status === "absent");
  check("a bad slot id is refused", await refused(storage.write("../escape", "x", 0)));
  return failures;
}
