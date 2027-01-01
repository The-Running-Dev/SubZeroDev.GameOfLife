/** Finished games of each kind, written out for the browser tests to open. */
import { mkdirSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";

import { FOOD_SERVICE, Player, playWeek } from "../../src/campaigns/stable-life.player.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions } from "../src/platform/session.js";
import type { View } from "../src/ui/game-view.js";
import { content } from "./published.js";

/** Answers what is asked with the first choice the engine takes, and does nothing else. */
function idle(player: Player): void {
  for (const response of player.kind.pendingEventResponses as unknown as { id: string; availableChoiceIds: string[] }[]) {
    response.availableChoiceIds.some((choiceId) => player.submit("plan.add", { actionType: "respond_to_event", targetId: response.id, choiceId }).ok);
  }
  expect(player.submit("end_week").ok).toBe(true);
}

const endings = {
  goals_met: (player: Player) => playWeek(player, FOOD_SERVICE),
  week_limit_reached: (player: Player) => playWeek(player, FOOD_SERVICE, { study: false }),
  failed: idle,
};

it.each(Object.entries(endings))("writes a finished game: %s", async (resolution, week) => {
  for (let n = 0; n < 40; n++) {
    const seed = `end-${n}`;
    const player = new Player(seed);
    while (!player.over) week(player);
    if (player.kind.resolution?.resolution !== resolution) continue;

    const games = new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: content.campaignId });
    await games.newGame(seed, {}, content.campaignId);
    const actions = player.state.actionLog as unknown as { actionId: string; params?: Record<string, string | number> }[];
    for (const step of actions) expect((await games.submit(step.actionId, step.params)).ok).toBe(true);
    const scene = (await games.snapshot()).scene;
    expect(scene.status).not.toBe("active");
    expect((scene.view.kindView as View).goals.some((g) => g.status === "completed")).toBe(resolution === "goals_met");
    mkdirSync(new URL("../test-data/", import.meta.url), { recursive: true });
    writeFileSync(new URL(`../test-data/ending-${resolution}.json`, import.meta.url), JSON.stringify({ envelope: games.exportEnvelope() }));
    return;
  }
  throw new Error(`no seed in 40 ended ${resolution}`);
}, 60_000);
