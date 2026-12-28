import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { PortableCampaign, Scene, SimulationView } from "@the-running-dev/game-engine";

import { loadGameContent } from "../src/content.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions, LoadError, SaveBlockedError } from "../src/platform/session.js";

const content = loadGameContent(
  JSON.parse(readFileSync(new URL("../../content/stable-life.json", import.meta.url), "utf8")) as PortableCampaign,
);
const REST = ["plan.add", { actionType: "rest" }] as const;
const stateOf = (envelope: string): string => JSON.stringify(JSON.parse(envelope).state);
const planned = (scene: Scene): number => (scene.view.kindView as SimulationView).plan.actions.length;

const sessions = (storage: MemorySaveStorage): GameSessions =>
  new GameSessions({ engine: content.engine, registry: content.registry, storage, campaignId: content.campaignId });

async function started(seed = "seed-1", storage = new MemorySaveStorage()) {
  const game = sessions(storage);
  await game.newGame(seed);
  const record = async () => (await storage.read(game.slotId!))!;
  return { storage, game, record };
}

class FailingStorage extends MemorySaveStorage {
  fail = false;
  override write(slotId: string, envelope: string, expected: number): Promise<number> {
    if (this.fail) return Promise.reject(new Error("disk full"));
    return super.write(slotId, envelope, expected);
  }
}

describe("saves (CL5, CL8, CL9, CL10)", () => {
  it("CL8: stores the engine's envelope unmodified and resumes it byte for byte", async () => {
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
    expect((await storage.read(theirSlot))!.current).toBe(theirs);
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
    ["damaged", (s: string) => s.replace('"cashCents":20000', '"cashCents":99999999')],
    ["unreadable_version", (s: string) => s.replace('"saveFormatVersion":1', '"saveFormatVersion":9')],
  ])("CL5/CL10: reports a %s save and leaves its bytes alone", async (problem, spoil) => {
    const { storage, game, record } = await started();
    await game.submit(...REST);
    const bad = spoil((await record()).current);
    await storage.write(game.slotId!, bad, (await record()).generation);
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
