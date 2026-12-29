import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { PortableCampaign, Scene, SimulationView } from "@the-running-dev/game-engine";

import { loadGameContent } from "../src/content.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions, LoadError, SaveBlockedError, UnsavedError } from "../src/platform/session.js";

const content = loadGameContent(
  JSON.parse(readFileSync(new URL("../../content/stable-life.json", import.meta.url), "utf8")) as PortableCampaign,
);
const REST = ["plan.add", { actionType: "rest" }] as const;
const stateOf = (envelope: string): string => JSON.stringify(JSON.parse(envelope).state);
const planned = (scene: Scene): number => (scene.view.kindView as SimulationView).plan.actions.length;

const sessions = (storage: MemorySaveStorage): GameSessions =>
  new GameSessions({ engine: content.engine, registry: content.registry, storage, campaignId: content.campaignId });

async function stored(storage: MemorySaveStorage, slotId: string) {
  const result = await storage.read(slotId);
  if (result.status !== "ok") throw new Error(`slot is ${result.status}`);
  return result.record;
}

/** Whatever the slot holds, as a caller that has just looked at it would name it. */
async function revision(storage: MemorySaveStorage, slotId: string): Promise<string> {
  const result = await storage.read(slotId);
  if (result.status === "absent" || result.status === "inaccessible") throw new Error(result.status);
  return result.revision;
}

async function started(seed = "seed-1", storage = new MemorySaveStorage()) {
  const game = sessions(storage);
  await game.newGame(seed);
  const record = () => stored(storage, game.slotId!);
  return { storage, game, record };
}

class FailingStorage extends MemorySaveStorage {
  fail = false;
  override write(slotId: string, envelope: string, expected: string | null): Promise<string> {
    if (this.fail) return Promise.reject(new Error("disk full"));
    return super.write(slotId, envelope, expected);
  }
}

describe("saves (CL5, CL8, CL9, CL10)", () => {
  it("CL8/S1: stores the engine's envelope unmodified and resumes it byte for byte", async () => {
    const { storage, game, record } = await started();
    await game.submit(...REST);
    const stored = (await record()).current;
    expect(stored).toBe(game.exportEnvelope());
    expect(Object.keys(JSON.parse(stored))).toContain("checksum");

    const reopened = sessions(storage);
    await reopened.load(game.slotId!);

    expect(planned((await reopened.snapshot()).scene)).toBe(1);
    expect(reopened.slotId).toBe(game.slotId);
    expect(stateOf(reopened.exportEnvelope())).toBe(stateOf(stored));
    expect((await record()).current).toBe(stored);
  });

  it("replays the same seed and actions to the same state", async () => {
    const states: string[] = [];
    for (let run = 0; run < 2; run++) {
      const { game } = await started("seed-replay");
      await game.submit(...REST);
      await game.submit("end_week");
      states.push(stateOf(game.exportEnvelope()).replace(/"gameId":"[^"]+"/, '"gameId":"x"'));
      expect(game.history()).toHaveLength(1);
    }
    expect(states[0]).toBe(states[1]);
  });

  it("CL9: keeps the previous envelope and refuses a stale writer, who can keep its own", async () => {
    const { storage, game, record } = await started();
    const first = (await record()).current;
    const other = sessions(storage);
    await other.load(game.slotId!);
    await other.submit(...REST);
    const theirs = (await record()).current;
    expect((await record()).previous).toBe(first);

    await game.submit(...REST);
    expect(game.status).toBe("conflict");
    await expect(game.submit(...REST)).rejects.toBeInstanceOf(SaveBlockedError);
    expect((await record()).current).toBe(theirs);

    const theirSlot = game.slotId!;
    await game.keepAsNewSlot();
    expect(game.slotId).not.toBe(theirSlot);
    expect((await stored(storage, theirSlot)).current).toBe(theirs);
  });

  it("blocks further commands after a failed write until a retry succeeds", async () => {
    const storage = new FailingStorage();
    const { game, record } = await started("seed-1", storage);
    const saved = (await record()).current;

    storage.fail = true;
    await game.submit(...REST);
    expect(game.status).toBe("failed");
    await expect(game.submit(...REST)).rejects.toBeInstanceOf(SaveBlockedError);
    expect((await record()).current).toBe(saved);
    expect(planned((await game.snapshot()).scene)).toBe(1);

    storage.fail = false;
    await game.retry();
    expect(game.status).toBe("saved");
    expect((await record()).current).toBe(game.exportEnvelope());
  });

  it.each([
    ["damaged", (s: string) => s.slice(0, 40)],
    ["damaged", (s: string) => s.replace(/"cashCents":\d+/, '"cashCents":99999999')],
    ["unreadable_version", (s: string) => s.replace('"saveFormatVersion":1', '"saveFormatVersion":9')],
  ])("CL5/CL10: reports a %s save and leaves its bytes alone", async (problem, spoil) => {
    const { storage, game, record } = await started();
    await game.submit(...REST);
    const bad = spoil((await record()).current);
    await storage.write(game.slotId!, bad, await revision(storage, game.slotId!));
    const before = await record();

    const reopened = sessions(storage);
    const failure = await reopened.load(game.slotId!).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(LoadError);
    expect((failure as LoadError).problem).toBe(problem);
    expect(await record()).toEqual(before);

    await reopened.load(game.slotId!, "previous");
    expect(reopened.slotId).not.toBe(game.slotId);
    expect(await record()).toEqual(before);
  });

  it("CL4: moves a game between two clients through an exported envelope", async () => {
    const { game } = await started();
    await game.submit(...REST);
    const exported = game.exportEnvelope();

    const other = sessions(new MemorySaveStorage());
    await other.importEnvelope(exported);

    expect(stateOf(other.exportEnvelope())).toBe(stateOf(exported));
  });

  it("makes manual saves in their own slots", async () => {
    const { storage, game, record } = await started();
    const first = await game.saveCopy();
    await game.submit(...REST);
    const second = await game.saveCopy();
    expect(new Set([first, second, game.slotId]).size).toBe(3);

    const reopened = sessions(storage);
    await reopened.load(first);
    expect(planned((await reopened.snapshot()).scene)).toBe(0);
    expect(planned((await game.snapshot()).scene)).toBe(1);
    expect((await record()).current).toBe(game.exportEnvelope());
  });
});

describe("a damaged slot (CL5, CL10, CL12)", () => {
  it("CL12/B6: recovers out loud into a new slot, keeps the record, and quarantines it on removal", async () => {
    const { storage, game, record } = await started();
    await game.submit(...REST);
    const slotId = game.slotId!;
    // Not a valid SlotRecord, but with a readable previous envelope.
    const broken = { ...(await record()), current: 42 } as unknown as Awaited<ReturnType<typeof record>>;
    storage.slots.set(slotId, broken);

    expect((await storage.list())[0]!.status).toBe("recovered");
    const seen = await revision(storage, slotId);
    await expect(storage.write(slotId, "x", seen)).rejects.toThrow("damaged");
    await expect(storage.remove(slotId, seen, "delete")).rejects.toThrow("damaged");

    const reopened = sessions(storage);
    expect((await reopened.load(slotId)).recovered).toBeTruthy();
    expect(reopened.slotId).not.toBe(slotId);
    expect(storage.slots.get(slotId)).toBe(broken);

    await storage.remove(slotId, await revision(storage, slotId), "quarantine");
    expect(storage.quarantine).toEqual([broken]);
  });

  it("stops writing when its slot is damaged underneath it", async () => {
    const { storage, game } = await started();
    storage.slots.set(game.slotId!, {} as never);
    await game.submit(...REST);
    expect(game.status).toBe("damaged");
    await game.keepAsNewSlot();
    expect(game.status).toBe("saved");
  });
});

it("S6: shows no history when the replay does not arrive at the saved state", async () => {
  const { game } = await started("seed-replay");
  await game.submit("end_week");
  expect(game.history()).toHaveLength(1);

  // The same campaign version with other opening cash: it loads, and the replay ends elsewhere.
  const text = readFileSync(new URL("../../content/stable-life.json", import.meta.url), "utf8");
  expect(text).toMatch(/35000/);
  const changed = loadGameContent(JSON.parse(text.replace(/35000/g, "36000")) as PortableCampaign);
  const storage = new MemorySaveStorage();
  await storage.write("auto-x", game.exportEnvelope(), null);
  const other = new GameSessions({ engine: changed.engine, registry: changed.registry, storage, campaignId: content.campaignId });
  await other.load("auto-x");
  expect(other.history()).toBeUndefined();
});

describe("a slot that changes under an open game (F1, F3)", () => {
  it("F1: refuses a writer whose slot was deleted and re-created with the same save", async () => {
    const { storage, game, record } = await started();
    const slotId = game.slotId!;
    const envelope = game.exportEnvelope();
    await storage.remove(slotId, await revision(storage, slotId), "delete");
    const other = sessions(storage);
    await other.importEnvelope(envelope);
    expect([other.slotId, (await record()).generation]).toEqual([slotId, 1]);
    const replacement = structuredClone(storage.slots.get(slotId));

    await game.submit(...REST);

    expect(game.status).toBe("conflict");
    expect(storage.slots.get(slotId)).toEqual(replacement);
  });

  it.each([
    ["an envelope the engine cannot load", "garbage"],
    ["no envelope at all", 42],
  ])("F3: leaves a record holding %s, at an unchanged generation, and its backup", async (_, current) => {
    const { storage, game, record } = await started();
    await game.submit(...REST);
    const slotId = game.slotId!;
    const spoiled = { ...(await record()), current } as never;
    storage.slots.set(slotId, spoiled);
    const bytes = structuredClone(spoiled);

    await game.submit(...REST);

    expect(game.status).not.toBe("saved");
    expect(storage.slots.get(slotId)).toEqual(bytes);
    await game.keepAsNewSlot();
    expect([game.status, game.slotId === slotId]).toEqual(["saved", false]);
    expect(storage.slots.get(slotId)).toEqual(bytes);
  });

  it("upgrades a record an earlier build wrote, without rewriting it until the next save", async () => {
    const { storage, game, record } = await started();
    const { revision: _, ...old } = await record();
    storage.slots.set(game.slotId!, old);

    const reopened = sessions(storage);
    await reopened.load(game.slotId!);
    expect(storage.slots.get(game.slotId!)).toBe(old);

    await reopened.submit(...REST);
    expect(reopened.status).toBe("saved");
    expect(await record()).toMatchObject({ previous: old.current, generation: old.generation + 1 });
    expect((await record()).revision).toBeTruthy();
  });
});

describe("unsaved progress (F4)", () => {
  async function unsaved() {
    const storage = new FailingStorage();
    const told: boolean[] = [];
    const game = new GameSessions({
      engine: content.engine,
      registry: content.registry,
      storage,
      campaignId: content.campaignId,
      onUnsaved: (value) => told.push(value),
    });
    await game.newGame("seed-1");
    const slotId = game.slotId!;
    storage.fail = true;
    await game.submit(...REST);
    return { storage, game, told, slotId, envelope: game.exportEnvelope() };
  }

  const steps: [string, (game: GameSessions, slotId: string, leave?: { discard: boolean }) => Promise<unknown>][] = [
    ["leaving for the menu", (game, _, leave) => game.close(leave)],
    ["a new game", (game, _, leave) => game.newGame("seed-2", leave)],
    ["a load", (game, slotId, leave) => game.load(slotId, "current", leave)],
    ["an import", (game, _, leave) => game.importEnvelope(game.exportEnvelope(), leave)],
  ];

  it.each(steps)("refuses %s unless told to discard", async (_, step) => {
    const { game, slotId, envelope } = await unsaved();
    await expect(step(game, slotId)).rejects.toBeInstanceOf(UnsavedError);
    expect([game.status, game.slotId, game.exportEnvelope(), game.unsaved]).toEqual(["failed", slotId, envelope, true]);
  });

  it.each(steps.slice(1))("keeps the unsaved game when %s fails even though discarding was allowed", async (_, step) => {
    const { storage, game, slotId } = await unsaved();
    if (_ === "a load") storage.slots.set(slotId, {} as never);
    const envelope = game.exportEnvelope();
    await expect(step(game, slotId, { discard: true })).rejects.toThrow();
    expect([game.slotId, game.exportEnvelope(), game.unsaved]).toEqual([slotId, envelope, true]);
  });

  it("keeps the game through a failed retry, copy and new slot, and a retry writes exactly it", async () => {
    const { storage, game, told, slotId, envelope } = await unsaved();
    await expect(game.retry()).rejects.toBeInstanceOf(SaveBlockedError);
    await expect(game.saveCopy()).rejects.toThrow("disk full");
    await expect(game.keepAsNewSlot()).rejects.toBeInstanceOf(SaveBlockedError);
    expect([game.exportEnvelope(), game.unsaved]).toEqual([envelope, true]);

    storage.fail = false;
    await game.retry();
    expect([game.unsaved, told.at(-1)]).toEqual([false, false]);
    expect((await stored(storage, game.slotId!)).current).toBe(envelope);
    expect(slotId).toBeTruthy();
    await game.close();
    expect(game.isOpen).toBe(false);
  });

  it("discards when told to", async () => {
    const { game, told } = await unsaved();
    await game.close({ discard: true });
    expect([game.isOpen, game.unsaved, told.at(-1)]).toEqual([false, false, false]);
  });
});
