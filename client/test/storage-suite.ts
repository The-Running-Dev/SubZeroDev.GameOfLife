/**
 * What every `SaveStorage` does (S34.1). It runs unchanged over memory, over IndexedDB in a
 * browser and over the Windows host's bridge, so it uses nothing but the interface. Returns the
 * failures rather than asserting, because two of those places have no test runner inside.
 */
import { MAX_ENVELOPE_CHARS, type SaveStorage } from "../src/platform/storage.js";

export async function storageSuite(storage: SaveStorage): Promise<string[]> {
  const failures: string[] = [];
  const check = (name: string, ok: boolean) => void (ok || failures.push(name));
  const refused = (work: Promise<unknown>) => work.then(() => false, () => true);
  const slot = `suite-${Date.now().toString(36)}`;
  const read = async (id = slot) => {
    const result = await storage.read(id);
    return result.status === "ok" ? result : undefined;
  };

  check("an unused slot is absent", (await storage.read(slot)).status === "absent");
  const first = await storage.write(slot, "one", null);
  check("a write returns what a read then names", (await read())?.revision === first);
  const second = await storage.write(slot, "two", first);
  const stored = (await read())?.record;
  check("generations count up", stored?.generation === 2);
  check("the previous envelope is kept", stored?.current === "two" && stored.previous === "one");
  check("a stale write is refused", await refused(storage.write(slot, "stale", first)));
  check("creating over a save is refused", await refused(storage.write(slot, "stale", null)));
  check("a stale deletion is refused", await refused(storage.remove(slot, first, "delete")));
  check("a stale quarantine is refused", await refused(storage.remove(slot, first, "quarantine")));
  check("a refused step changes nothing", (await read())?.record.current === "two");
  check("the slot is listed as ok", (await storage.list()).some((s) => s.slotId === slot && s.status === "ok" && s.generation === 2));

  const race = await Promise.allSettled([storage.write(slot, "left", second), storage.write(slot, "right", second)]);
  check("of two writers at one revision, one wins", race.filter((r) => r.status === "fulfilled").length === 1);

  const text = "é \u2028 \" \\ 😀".repeat(1000);
  const long = await storage.write(slot, text, (await read())!.revision);
  check("an envelope comes back exactly", (await read())?.record.current === text);

  // The largest envelope, of the characters that grow most on the way to the Windows host.
  const largest = '"\\'.repeat(MAX_ENVELOPE_CHARS / 2);
  const full = await storage.write(slot, largest, long).catch(() => undefined);
  check("an envelope at the limit is written", full !== undefined && (await read())?.record.current === largest);
  const over = full ?? (await read())!.revision;
  check("one character over is refused", await refused(storage.write(slot, `${largest}x`, over)));
  check("an oversized write leaves the save and its backup", (await read())?.revision === over && (await read())?.record.previous === text);
  check("an oversized envelope creates nothing", (await refused(storage.write(`${slot}-over`, `${largest}x`, null))) && (await storage.read(`${slot}-over`)).status === "absent");

  await storage.remove(slot, over, "delete");
  check("a removed slot is absent", (await storage.read(slot)).status === "absent");
  check("a write to a deleted slot is refused", await refused(storage.write(slot, "back", long)));

  // The same id, the same envelope, the same generation: still a different save.
  const old = await storage.write(slot, "same", null);
  await storage.remove(slot, old, "delete");
  const replacement = await storage.write(slot, "same", null);
  check("a re-created slot has a new revision", replacement !== old && (await read())?.record.generation === 1);
  check("a writer from before the re-creation is refused", await refused(storage.write(slot, "stale", old)));
  check("a deletion confirmed before the re-creation is refused", await refused(storage.remove(slot, old, "delete")));
  check("a quarantine confirmed before the re-creation is refused", await refused(storage.remove(slot, old, "quarantine")));
  check("the replacement is untouched", (await read())?.revision === replacement);

  await storage.remove(slot, replacement, "quarantine");
  check("quarantine removes the slot", (await storage.read(slot)).status === "absent");
  check("a bad slot id is refused", await refused(storage.write("../escape", "x", null)));
  return failures;
}
