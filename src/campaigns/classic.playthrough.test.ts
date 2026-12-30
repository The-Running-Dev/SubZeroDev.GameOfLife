/**
 * S31 — Classic mode played through the engine (design 40 §4). Every game here is seeded, so a
 * count is a measurement of these seeds and these strategies and repeats exactly. The bounds
 * are looser than the counts measured, so a small balance change does not fail them.
 */

import { beforeAll, describe, expect, it } from "vitest";
import type { GameState } from "@the-running-dev/game-engine";

import {
  buildClassicCampaign,
  CLASSIC_VARIANTS,
  RIVAL_ID,
  type ClassicDifficulty,
  type ClassicPersonality,
} from "./classic.js";
import { CLERICAL, FOOD_SERVICE, Player, playWeek, PREMIUM_HOME, type CareerPath } from "./stable-life.player.js";

const campaign = (difficulty: ClassicDifficulty, personality: ClassicPersonality) => {
  const variant = CLASSIC_VARIANTS.find((v) => v.difficulty === difficulty && v.personality === personality)!;
  return { id: variant.id, build: () => buildClassicCampaign(variant) };
};
type Variant = ReturnType<typeof campaign>;

const PERSONALITIES = ["steady", "climber"] as const;

/** Competent players: either career; taking the course on a thin fund or a full one, or on a
 *  full one while wanting the decent apartment, in either of the two ways of weighing its price. */
const STRATEGIES = [FOOD_SERVICE, CLERICAL].flatMap((path) => [
  { path, studyFundCents: 70_000, wish: undefined },
  { path, studyFundCents: 130_000, wish: undefined },
  { path, studyFundCents: 130_000, wish: "comfort" as const },
  { path, studyFundCents: 130_000, wish: "prudent" as const },
]);
/** Two seed sets with nothing in common. */
const SEED_SETS = ["rival-a", "rival-b"];
const SEEDS_EACH = 12;

interface Game {
  resolution: string;
  week: number;
  tier: string;
  studied: boolean;
  worked: boolean;
  playerHome: boolean;
  rivalHome: boolean;
  /** Weeks in a row, at most, that the rival took no action while still playing. */
  longestIdle: number;
}

const rivalOf = (player: Player) => player.kind.world.agents.find((a) => a.id === RIVAL_ID)!;

const actionsTaken = (player: Player): number => Object.entries(rivalOf(player).actor.counters)
  .filter(([name]) => name.startsWith("action_"))
  .reduce((sum, [, count]) => sum + count, 0);

function game(seed: string, variant: Variant, { path, studyFundCents, wish }: (typeof STRATEGIES)[number], study = true): Game {
  const player = new Player(seed, variant);
  let idle = 0;
  let longestIdle = 0;
  let playerHome = false;
  let rivalHome = false;
  while (!player.over) {
    const playing = rivalOf(player).life!.resolution === null;
    const before = actionsTaken(player);
    playWeek(player, path, { studyFundCents, study, wish });
    playerHome ||= player.kind.player.housing.definitionId === PREMIUM_HOME;
    rivalHome ||= rivalOf(player).actor.housing.definitionId === PREMIUM_HOME;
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
    playerHome,
    rivalHome,
  };
}

/** Every strategy on every seed of a set. */
const games = (variant: Variant, set: string): Game[] => STRATEGIES.flatMap((strategy) =>
  Array.from({ length: SEEDS_EACH }, (_, index) => game(`${set}-${index}`, variant, strategy)));

const count = (all: Game[], keep: (g: Game) => boolean): number => all.filter(keep).length;
const rivalWins = (all: Game[]): number => count(all, (g) => g.resolution === "rival_won");

/** The win-rate targets, a quarter on standard and a half on hard, are provisional (owner,
 *  2026-12-29), so what is held here is that standard is a contest and hard is harder. */
describe.each(PERSONALITIES)("S31 — racing the %s rival", (personality) => {
  const played = new Map<string, Game[]>();
  beforeAll(() => {
    for (const difficulty of ["standard", "hard"] as const) {
      for (const set of SEED_SETS) played.set(`${difficulty}:${set}`, games(campaign(difficulty, personality), set));
    }
    // The measurement the pull request quotes, printed so that a run repeats it.
    for (const difficulty of ["standard", "hard"] as const) {
      const races = SEED_SETS.flatMap((set) => played.get(`${difficulty}:${set}`)!);
      process.stdout.write(`${difficulty} ${personality}: of ${races.length} games the rival won ${rivalWins(races)}, `
        + `the player ${count(races, (g) => g.resolution === "goals_met")}; the decent apartment was taken by the `
        + `player in ${count(races, (g) => g.playerHome)} and the rival in ${count(races, (g) => g.rivalHome)}\n`);
    }
  }, 900_000);
  const all = (difficulty: ClassicDifficulty): Game[] => SEED_SETS.flatMap((set) => played.get(`${difficulty}:${set}`)!);

  /** A race the player wins early cuts the rival's year short, so its progress is measured
   *  against a player who only works and so cannot win. */
  it.each(["standard", "hard"] as const)("has it work, study and be promoted on %s, over 104 seeds", (difficulty) => {
    const races = Array.from({ length: 104 }, (_, index) => game(`rival-progress-${index}`, campaign(difficulty, personality),
      { ...STRATEGIES[index % STRATEGIES.length]!, wish: undefined }, false));
    expect(count(races, (g) => g.worked)).toBeGreaterThanOrEqual(races.length * 0.95);
    expect(count(races, (g) => g.studied)).toBeGreaterThanOrEqual(races.length * 0.6);
    expect(count(races, (g) => g.tier !== "entry")).toBeGreaterThanOrEqual(races.length * 0.6);
  }, 900_000);

  it("is played by a player who takes the premium home", () => {
    expect(count([...all("standard"), ...all("hard")], (g) => g.playerHome)).toBeGreaterThan(0);
  });

  it("is a contest on standard: each side wins some", () => {
    const races = all("standard");
    expect(rivalWins(races)).toBeGreaterThanOrEqual(races.length * 0.1);
    expect(count(races, (g) => g.resolution === "goals_met")).toBeGreaterThanOrEqual(races.length * 0.1);
  });

  it.each(SEED_SETS)("is harder on hard, on seed set %s", (set) => {
    expect(rivalWins(played.get(`hard:${set}`)!)).toBeGreaterThan(rivalWins(played.get(`standard:${set}`)!));
  });

  it("never sits out two weeks running while it is still playing", () => {
    expect(Math.max(...[...all("standard"), ...all("hard")].map((g) => g.longestIdle))).toBeLessThanOrEqual(1);
  });
});

describe("S31 — a player who does nothing", () => {
  it("has no way to win", () => {
    for (const set of SEED_SETS) {
      for (let index = 0; index < 10; index++) {
        const player = new Player(`${set}-${index}`, campaign("standard", "steady"));
        while (!player.over) player.answer().endWeek();
        expect(player.kind.resolution!.resolution).not.toBe("goals_met");
      }
    }
  }, 600_000);
});

/** The rival moves up by itself, with the same action and the same refusals as the player. On
 *  this seed it takes the decent apartment in week 44 when nobody else has. */
describe("S31 — the two compete for a premium home", () => {
  const HOME = "housing-decent-apartment";
  const race = () => new Player("home-6", campaign("hard", "climber"));
  const rivalHome = (player: Player) => rivalOf(player).actor.housing.definitionId;
  const week = (player: Player) => playWeek(player, CLERICAL, { study: false });
  const offered = (player: Player) => {
    expect(player.answer().reach("home")).toBe(true);
    return player.view.planning.options.find((o) => o.actionType === "move_housing" && o.targetId === HOME)!;
  };

  it("refuses the player a home the rival took first", () => {
    const player = race();
    while (!player.over && rivalHome(player) !== HOME) week(player);
    expect(rivalHome(player)).toBe(HOME);
    expect(offered(player)).toMatchObject({ available: false, reasonCode: "position_filled" });
  }, 600_000);

  it("keeps the rival out of a home the player took first", () => {
    const player = race();
    while (player.kind.calendar.currentWeek < 40) week(player);
    expect(offered(player).available).toBe(true);
    expect(player.offer("move_housing", HOME)).toBe(true);
    player.endWeek();
    expect(player.kind.player.housing.definitionId).toBe(HOME);
    while (!player.over) {
      week(player);
      expect(rivalHome(player)).not.toBe(HOME);
    }
    expect(player.kind.calendar.currentWeek).toBeGreaterThan(44);
  }, 600_000);
});

describe("S31 — the race repeats and resumes", () => {
  it("replays the same from the same seed and inputs", () => {
    const run = (): GameState => {
      const player = new Player("rival-replay", campaign("standard", "steady"));
      while (!player.over) playWeek(player, FOOD_SERVICE);
      return player.state;
    };
    expect(run()).toEqual(run());
  }, 600_000);

  it("continues exactly from a save taken mid-race", () => {
    const straight = new Player("rival-resume", campaign("hard", "climber"));
    for (let week = 0; week < 30 && !straight.over; week++) playWeek(straight, CLERICAL);
    const resumed = new Player("rival-resume", campaign("hard", "climber"));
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
    const player = new Player("rival-view", campaign("standard", "steady"));
    for (let week = 0; week < 10; week++) playWeek(player, FOOD_SERVICE);
    const [rival] = player.view.rivals!;
    expect(rival).toMatchObject({ id: RIVAL_ID, status: "playing" });
    expect(Object.keys(rival!).filter((key) => /cash|need|inventory|skill|location/i.test(key))).toEqual([]);
  });
});
