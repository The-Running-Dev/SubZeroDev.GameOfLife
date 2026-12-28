/**
 * S31 — Classic mode played through the engine (design 40 §4). Every game here is seeded, so a
 * count is a measurement of these seeds and these strategies and repeats exactly. The bounds
 * are looser than the counts measured, so a small balance change does not fail them.
 */

import { beforeAll, describe, expect, it } from "vitest";
import type { GameState } from "@the-running-dev/game-engine";

import {
  buildClassicCampaign,
  buildClassicHardCampaign,
  CLASSIC_CAMPAIGN_ID,
  CLASSIC_HARD_CAMPAIGN_ID,
  RIVAL_ID,
} from "./classic.js";
import { CLERICAL, FOOD_SERVICE, Player, playWeek, type CareerPath } from "./stable-life.player.js";

const STANDARD = { id: CLASSIC_CAMPAIGN_ID, build: buildClassicCampaign };
const HARD = { id: CLASSIC_HARD_CAMPAIGN_ID, build: buildClassicHardCampaign };
const SEEDS = Array.from({ length: 100 }, (_, index) => `rival-${index}`);

interface Game {
  resolution: string;
  week: number;
  tier: string;
  studied: boolean;
  worked: boolean;
  /** Weeks in a row, at most, that the rival took no action while still playing. */
  longestIdle: number;
}

const rivalOf = (player: Player) => player.kind.world.agents.find((a) => a.id === RIVAL_ID)!;

const actionsTaken = (player: Player): number => Object.entries(rivalOf(player).actor.counters)
  .filter(([name]) => name.startsWith("action_"))
  .reduce((sum, [, count]) => sum + count, 0);

function game(seed: string, variant: typeof STANDARD, path: CareerPath, study: boolean): Game {
  const player = new Player(seed, variant);
  let idle = 0;
  let longestIdle = 0;
  while (!player.over) {
    const playing = rivalOf(player).life!.resolution === null;
    const before = actionsTaken(player);
    playWeek(player, path, { study });
    if (!playing) continue;
    idle = actionsTaken(player) === before ? idle + 1 : 0;
    longestIdle = Math.max(longestIdle, idle);
  }
  const { actor } = rivalOf(player);
  return {
    resolution: player.kind.resolution!.resolution,
    week: player.kind.calendar.currentWeek,
    tier: actor.career.highestTierAchieved,
    studied: actor.education.completedCourseIds.length > 0,
    worked: (actor.counters["wage_payment"] ?? 0) > 0,
    longestIdle,
  };
}

const games = (variant: typeof STANDARD, study: boolean): Game[] =>
  SEEDS.map((seed, index) => game(seed, variant, index % 2 === 0 ? FOOD_SERVICE : CLERICAL, study));

const count = (all: Game[], keep: (g: Game) => boolean): number => all.filter(keep).length;

describe.each([
  { name: "standard", variant: STANDARD },
  { name: "hard", variant: HARD },
])("S31 — the rival on $name", ({ variant }) => {
  let competent: Game[];
  beforeAll(() => {
    competent = games(variant, true);
  }, 600_000);

  it("progresses through work, study and promotion", () => {
    expect(count(competent, (g) => g.worked)).toBeGreaterThanOrEqual(95);
    expect(count(competent, (g) => g.studied)).toBeGreaterThanOrEqual(60);
    expect(count(competent, (g) => g.tier !== "entry")).toBeGreaterThanOrEqual(60);
  });

  it("can be beaten by a competent player, and can beat one", () => {
    expect(count(competent, (g) => g.resolution === "goals_met")).toBeGreaterThanOrEqual(5);
    expect(count(competent, (g) => g.resolution === "rival_won")).toBeGreaterThanOrEqual(5);
  });

  it("never sits out two weeks running while it is still playing", () => {
    expect(Math.max(...competent.map((g) => g.longestIdle))).toBeLessThanOrEqual(1);
  });
});

describe("S31 — difficulty and players who fall behind", () => {
  it("beats a player who only works more often on hard than on standard", () => {
    const standard = count(games(STANDARD, false), (g) => g.resolution === "rival_won");
    const hard = count(games(HARD, false), (g) => g.resolution === "rival_won");
    expect(standard).toBeGreaterThanOrEqual(30);
    expect(hard).toBeGreaterThanOrEqual(65);
    expect(hard).toBeGreaterThan(standard);
  }, 600_000);

  it("leaves a player who does nothing with no way to win", () => {
    for (const seed of SEEDS.slice(0, 20)) {
      const player = new Player(seed, STANDARD);
      while (!player.over) player.answer().endWeek();
      expect(player.kind.resolution!.resolution).not.toBe("goals_met");
    }
  }, 600_000);
});

describe("S31 — the race repeats and resumes", () => {
  it("replays the same from the same seed and inputs", () => {
    const run = (): GameState => {
      const player = new Player("rival-replay", STANDARD);
      while (!player.over) playWeek(player, FOOD_SERVICE);
      return player.state;
    };
    expect(run()).toEqual(run());
  }, 600_000);

  it("continues exactly from a save taken mid-race", () => {
    const straight = new Player("rival-resume", HARD);
    for (let week = 0; week < 30 && !straight.over; week++) playWeek(straight, CLERICAL);
    const resumed = new Player("rival-resume", HARD);
    for (let week = 0; week < 15; week++) playWeek(resumed, CLERICAL);
    const saved = resumed.engine.serialize(resumed.state);
    const loaded = resumed.engine.deserialize(saved);
    expect(loaded.ok).toBe(true);
    resumed.state = loaded.value!;
    resumed.arrived();
    for (let week = 15; week < 30 && !resumed.over; week++) playWeek(resumed, CLERICAL);
    expect(resumed.state).toEqual(straight.state);
  }, 600_000);

  it("shows the player the rival's public progress and nothing private", () => {
    const player = new Player("rival-view", STANDARD);
    for (let week = 0; week < 10; week++) playWeek(player, FOOD_SERVICE);
    const [rival] = player.view.rivals!;
    expect(rival).toMatchObject({ id: RIVAL_ID, status: "playing" });
    expect(Object.keys(rival!).filter((key) => /cash|need|inventory|skill|location/i.test(key))).toEqual([]);
  });
});
