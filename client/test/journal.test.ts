/**
 * The journal is replayed from the open game's seed and log, and kept so a repaint replays only what
 * is new. Two campaigns can share a seed and a log, so nothing kept may pass from one to the other.
 */
import { describe, expect, it } from "vitest";

import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions } from "../src/platform/session.js";
import type { View } from "../src/ui/game-view.js";
import { content } from "./published.js";

const STABLE = content.campaignId;
const SOFIA = "life-in-the-fast-lane-bulgaria";
const CLASSIC = "life-in-the-fast-lane-classic-standard-steady";

const sessions = () => new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: STABLE });
const view = async (games: GameSessions) => (await games.snapshot()).scene.view.kindView as View;

/** One week: whatever is waiting is answered, then the week is ended. */
async function week(games: GameSessions): Promise<void> {
  for (const { id, availableChoiceIds } of (await view(games)).pendingEventResponses) {
    await games.submit("plan.add", { actionType: "respond_to_event", targetId: id, choiceId: availableChoiceIds.at(-1)! });
  }
  expect((await games.submit("end_week")).ok).toBe(true);
}

/** The journal of the open game as a window that has seen no other game rebuilds it. */
async function replayedAfresh(games: GameSessions) {
  const fresh = sessions();
  await fresh.importEnvelope(games.exportEnvelope());
  const journal = fresh.history();
  expect(journal, "a fresh replay").toBeDefined();
  return journal!;
}

async function started(games: GameSessions, campaignId: string, seed: string, weeks = 0): Promise<void> {
  await games.newGame(seed, {}, campaignId);
  for (let n = 0; n < weeks; n++) await week(games);
}

describe("the journal after another campaign's was open", () => {
  it("is Classic's own after Stable Life with the same seed and the menu", async () => {
    const games = sessions();
    await started(games, STABLE, "shared");
    expect(games.history()).toEqual([]);
    await games.close();
    await started(games, CLASSIC, "shared");
    expect(games.history()).toEqual([]);
    await week(games);
    expect(games.history()).toEqual(await replayedAfresh(games));
  });

  it.each([[CLASSIC, SOFIA], [SOFIA, CLASSIC]])("is kept apart switching from %s to %s with one seed", async (first, second) => {
    const games = sessions();
    await started(games, first, "twins", 1);
    expect(games.history()).toEqual(await replayedAfresh(games));
    await started(games, second, "twins", 1);
    expect(games.history()).toEqual(await replayedAfresh(games));
  });

  it("is each save's own when two campaigns' logs share their start", async () => {
    const games = sessions();
    await started(games, STABLE, "prefix", 1);
    const stable = games.exportEnvelope();
    await started(games, SOFIA, "prefix", 2);
    const sofia = games.exportEnvelope();
    await games.importEnvelope(stable);
    expect(games.history()).toEqual(await replayedAfresh(games));
    // The longer log begins with every step of the one just replayed.
    await games.importEnvelope(sofia);
    expect(games.history()).toEqual(await replayedAfresh(games));
  });

  it("stays a fresh replay's while play goes on in each campaign", async () => {
    const games = sessions();
    const saves: string[] = [];
    for (const campaignId of [STABLE, CLASSIC, SOFIA]) {
      await started(games, campaignId, "onward", 1);
      games.history();
      saves.push(games.exportEnvelope());
    }
    for (let round = 0; round < 2; round++) {
      for (const [i, save] of saves.entries()) {
        await games.importEnvelope(save);
        expect(games.history()).toEqual(await replayedAfresh(games));
        await week(games);
        expect(games.history()).toEqual(await replayedAfresh(games));
        saves[i] = games.exportEnvelope();
      }
    }
  });

  it("still holds the last week's report when the game ends after a switch", async () => {
    const games = sessions();
    await started(games, STABLE, "ending");
    games.history();
    await started(games, CLASSIC, "ending");
    for (let n = 0; n < 60 && (await games.snapshot()).scene.status === "active"; n++) {
      await week(games);
      games.history();
    }
    expect((await games.snapshot()).scene.status).not.toBe("active");
    const journal = games.history();
    expect(journal?.at(-1)).toBeDefined();
    expect(journal).toEqual(await replayedAfresh(games));
  }, 120_000);
});
