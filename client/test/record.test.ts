/**
 * Records the action logs of the scripted players (`src/campaigns/stable-life.player.ts`) so the
 * browser tests can play the same years through the screens. Regenerated on every e2e run, so
 * it cannot drift from the campaign.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";

import { CLERICAL, FOOD_SERVICE, Player, playWeek, published, type CareerPath } from "../../src/campaigns/stable-life.player.js";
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
  // The first seed that wins, so a change in balance does not need a new number here. That
  // both paths can be won at all is what the campaign's own tests hold.
  const won = (name: string, path: CareerPath) => {
    for (let seed = 0; seed < 40; seed++) {
      const player = new Player(`win-${seed}`);
      while (!player.over) playWeek(player, path);
      if (player.kind.resolution?.resolution === "goals_met") return transcript(name, `win-${seed}`, player);
    }
    throw new Error(`${name}: no winning seed in 40`);
  };
  const games = [
    won("won", FOOD_SERVICE),
    won("won clerical", CLERICAL),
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
  expect(missing).toEqual([]);
  mkdirSync(new URL("../test-data/", import.meta.url), { recursive: true });
  writeFileSync(new URL("../test-data/games.json", import.meta.url), JSON.stringify(games));
}, 120_000);
