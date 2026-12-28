/**
 * Records the action logs of the scripted players (`src/campaigns/stable-life.player.ts`) so the
 * browser tests can play the same years through the screens. Regenerated on every e2e run, so
 * it cannot drift from the campaign.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";

import { FOOD_SERVICE, Player, playWeek, published } from "../../src/campaigns/stable-life.player.js";
import { explore, keyOf } from "./explorer.js";

it("records a won year, a year lost at week 52 and a year lost to eviction", () => {
  const transcript = (name: string, seed: string, player: Player) => {
    const actions = player.state.actionLog.map((entry) => {
      const { actionId, params } = entry as { actionId: string; params?: Record<string, string | number> };
      return { actionId, ...(params ? { params } : {}) };
    });
    const state = JSON.stringify(player.state).replace(/"gameId":"[^"]+"/, '"gameId":"x"');
    return { name, seed, expected: player.kind.resolution!.resolution, actions, state };
  };
  const record = (name: string, seed: string, expected: string, turn: (player: Player) => void) => {
    const player = new Player(seed);
    while (!player.over) turn(player);
    expect(player.kind.resolution?.resolution, name).toBe(expected);
    return transcript(name, seed, player);
  };
  const games = [
    record("won", "one", "goals_met", (player) => playWeek(player, FOOD_SERVICE)),
    record("out of time", "one", "week_limit_reached", (player) => playWeek(player, FOOD_SERVICE, { study: false })),
    record("evicted", "one", "failed", (player) => void player.answer().endWeek()),
  ];
  const explored = explore(Array.from({ length: 80 }, (_, i) => `explore-${i}`));
  games.push(...explored.map(({ seed, player }) => transcript(`explores ${seed}`, seed, player)));
  const covered = new Set(games.flatMap((game) => game.actions.flatMap((a) => keyOf(a.actionId, a.params))));
  console.log(`${explored.length} exploring years; covered: ${[...covered].sort().join(" ")}`);
  const events = (published().campaign.content as unknown as { events: { id: string; choices?: { id: string }[] }[] }).events;
  const missing = events
    .flatMap((e) => (e.choices ?? []).map((c) => `choice:${e.id.replace(/^event-/, "")}:${c.id}`))
    .filter((key) => !covered.has(key));
  // No play can reach these: nothing in the campaign raises housing damage above 30 or anyone's
  // resentment above 50, which is what their events ask for.
  const unreachable = /^choice:(boiler-gives-up|landlord-inspection|neighbor-borrows-again):/;
  expect(missing.filter((key) => !unreachable.test(key))).toEqual([]);
  mkdirSync(new URL("../test-data/", import.meta.url), { recursive: true });
  writeFileSync(new URL("../test-data/games.json", import.meta.url), JSON.stringify(games));
}, 120_000);
