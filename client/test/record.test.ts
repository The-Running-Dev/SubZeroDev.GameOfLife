/**
 * Records the action logs of the scripted players (`src/campaigns/stable-life.player.ts`) so the
 * browser tests can play the same years through the screens. Regenerated on every e2e run, so
 * it cannot drift from the campaign.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";

import { FOOD_SERVICE, Player, playWeek } from "../../src/campaigns/stable-life.player.js";

it("records a won year, a year lost at week 52 and a year lost to eviction", () => {
  const record = (name: string, seed: string, expected: string, turn: (player: Player) => void) => {
    const player = new Player(seed);
    while (!player.over) turn(player);
    expect(player.kind.resolution?.resolution, name).toBe(expected);
    const actions = player.state.actionLog.map((entry) => {
      const { actionId, params } = entry as { actionId: string; params?: Record<string, string | number> };
      return { actionId, ...(params ? { params } : {}) };
    });
    const state = JSON.stringify(player.state).replace(/"gameId":"[^"]+"/, '"gameId":"x"');
    return { name, seed, expected, actions, state };
  };
  const games = [
    record("won", "one", "goals_met", (player) => playWeek(player, FOOD_SERVICE)),
    record("out of time", "one", "week_limit_reached", (player) => playWeek(player, FOOD_SERVICE, { study: false })),
    record("evicted", "one", "failed", (player) => void player.answer().endWeek()),
  ];
  mkdirSync(new URL("../test-data/", import.meta.url), { recursive: true });
  writeFileSync(new URL("../test-data/games.json", import.meta.url), JSON.stringify(games));
});
