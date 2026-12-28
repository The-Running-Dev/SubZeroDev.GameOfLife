/**
 * Plays the published form of the campaign through the engine's public calls only. The other
 * campaign tests read the content and can all pass while the game cannot be played, which is
 * how a map nobody could leave was published.
 */

import { describe, expect, it } from "vitest";
import {
  buildValidatedContentRegistry,
  createCountingIds,
  createEngine,
  fromPortable,
  simulationKind,
  type GameState,
  type KindRegistry,
  type SimulationKindState,
} from "@the-running-dev/game-engine";
import { toPortable } from "@the-running-dev/game-engine/authoring";

import { buildStableLifeCampaign, stableLifeCatalog, STABLE_LIFE_CAMPAIGN_ID } from "./stable-life.js";

const kinds = { simulation: simulationKind } as unknown as KindRegistry;

/** What `scripts/export-content.ts` writes, reloaded the way a host loads it. */
function published() {
  const result = buildStableLifeCampaign();
  if (!result.ok || !result.value) throw new Error(JSON.stringify(result.errors));
  return JSON.parse(JSON.stringify(toPortable(result.value, stableLifeCatalog))) as ReturnType<typeof toPortable>;
}

function newEngine() {
  const registry = buildValidatedContentRegistry([fromPortable(published()).built], kinds);
  if (!registry.ok || !registry.value) throw new Error(JSON.stringify(registry.errors));
  return createEngine({ kinds, registry: registry.value, ids: createCountingIds() });
}

const CONNECTIONS = new Map(
  (published().campaign.content as unknown as { locations: { id: string; connections: string[] }[] })
    .locations.map((location) => [location.id, location.connections]),
);

function route(from: string, to: string): string[] {
  const queue: string[][] = [[from]];
  const seen = new Set([from]);
  for (let path = queue.shift(); path; path = queue.shift()) {
    const here = path.at(-1)!;
    if (here === to) return path.slice(1);
    for (const next of CONNECTIONS.get(here) ?? []) {
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push([...path, next]);
    }
  }
  throw new Error(`no route from ${from} to ${to}`);
}

class Player {
  readonly engine = newEngine();
  state: GameState;
  private plannedLocation: string;

  constructor(seed = "playthrough") {
    const created = this.engine.createGame({ campaignId: STABLE_LIFE_CAMPAIGN_ID, seed });
    if (!created.ok || !created.value) throw new Error(JSON.stringify(created.errors));
    this.state = created.value;
    this.plannedLocation = this.kind.player.currentLocationId;
  }

  get kind(): SimulationKindState {
    return this.state.kindState as SimulationKindState;
  }

  private submit(actionId: string, params?: Record<string, string>) {
    const result = this.engine.submitAction(this.state, actionId, params);
    if (result.ok && result.value) this.state = result.value;
    return result;
  }

  plan(actionType: string, targetId?: string, extra: Record<string, string> = {}): this {
    const result = this.submit("plan.add", { actionType, ...(targetId ? { targetId } : {}), ...extra });
    if (!result.ok) throw new Error(`plan ${actionType} ${targetId ?? ""}: ${JSON.stringify(result.errors)}`);
    return this;
  }

  goTo(locationId: string): this {
    for (const hop of route(this.plannedLocation, locationId)) this.plan("travel", hop);
    this.plannedLocation = locationId;
    return this;
  }

  /** Every choice's last option is free and takes no time, so this never blocks a week. */
  answer(): this {
    for (const pending of this.kind.pendingEventResponses) {
      this.plan("respond_to_event", pending.id, { choiceId: pending.availableChoiceIds.at(-1)! });
    }
    return this;
  }

  tryEndWeek() {
    const result = this.submit("end_week");
    if (result.ok) this.plannedLocation = this.kind.player.currentLocationId;
    return result;
  }

  endWeek(): this {
    const week = this.kind.calendar.currentWeek;
    const result = this.tryEndWeek();
    if (!result.ok) throw new Error(`week ${week}: ${JSON.stringify(result.errors)}`);
    return this;
  }

  get over(): boolean {
    return this.state.status !== "active";
  }

  get cash(): number {
    return this.kind.player.finances.cashCents;
  }

  get job(): string | undefined {
    return this.kind.player.career.currentEmployment?.jobId;
  }

  hire(jobId: string): this {
    this.answer().goTo("employment-office").plan("search_for_work").plan("apply_for_job", jobId).endWeek();
    for (let week = 0; week < 4 && this.job !== jobId; week++) this.answer().endWeek();
    expect(this.job).toBe(jobId);
    return this;
  }

  workWeek(): this {
    return this.answer().goTo("workplace").plan("work").endWeek();
  }
}

describe("the published campaign has no unwritten text", () => {
  it("has a string for every key it references", () => {
    const { campaign, strings } = published();
    const missing = new Set<string>();
    const walk = (value: unknown, field: string): void => {
      if (typeof value === "string") {
        if (/(^key$|Key$)/.test(field) && value.startsWith("stable-life.") && !(value in strings)) missing.add(value);
        return;
      }
      if (value === null || typeof value !== "object") return;
      for (const [name, child] of Object.entries(value)) walk(child, Array.isArray(value) ? field : name);
    };
    walk(campaign, "");
    expect([...missing]).toEqual([]);
  });
});

describe("events a player has to answer", () => {
  const { events } = published().campaign.content as unknown as {
    events: { id: string; choices?: { timeCost?: number; moneyCostCents?: number; requirements?: unknown[] }[] }[];
  };
  const withChoices = events.filter((event) => event.choices);

  it("offers a choice on at least twelve, each with a free option that takes no time", () => {
    expect(withChoices.length).toBeGreaterThanOrEqual(12);
    for (const event of withChoices) {
      const last = event.choices!.at(-1)!;
      expect([last.timeCost ?? 0, last.moneyCostCents ?? 0, last.requirements?.length ?? 0], event.id).toEqual([0, 0, 0]);
    }
  });
});

describe("playing Stable Life through the engine", () => {
  it("leaves home and reaches every location", () => {
    for (const locationId of CONNECTIONS.keys()) {
      const player = new Player().goTo(locationId).endWeek();
      expect(player.kind.player.currentLocationId).toBe(locationId);
    }
  });

  it("finds a job, turns up, and is paid", () => {
    const player = new Player().hire("job-dishwasher");
    const before = player.cash;
    player.workWeek();
    expect(player.cash).toBeGreaterThan(before);
    expect(player.kind.player.career.currentEmployment?.attendanceRatio).toBe(100);
    player.answer().endWeek();
    expect(player.kind.player.career.currentEmployment?.attendanceRatio).toBeLessThan(100);
  });

  it("takes a part-time job at five units and 55% pay", () => {
    const player = new Player().hire("job-dishwasher-part-time");
    expect(player.kind.player.career.currentEmployment?.weeklyPayCents).toBe(11_550);
  });

  it("refuses skilled clerical work without the uniform", () => {
    const player = new Player().goTo("employment-office").plan("search_for_work")
      .plan("apply_for_job", "job-systems-administrator");
    const result = player.tryEndWeek();
    expect(result.ok).toBe(false);
    expect(player.kind.calendar.currentWeek).toBe(1);
  });

  it("buys groceries and pays for them", () => {
    const player = new Player().goTo("market").plan("shop", "item-groceries-basic").endWeek();
    expect(player.kind.player.inventory.map((i) => i.definitionId)).toContain("item-groceries-basic");
    expect(player.kind.player.finances.cashCents).toBeLessThan(20_000);
  });

  it("gets nothing from the free eat action", () => {
    const eating = new Player().plan("eat").plan("eat").endWeek();
    const idle = new Player().endWeek();
    expect(eating.kind.player.needs.satiety).toBe(idle.kind.player.needs.satiety);
  });

  it("drifts needs at the rates the design states", () => {
    const player = new Player();
    const before = player.kind.player.needs;
    player.endWeek();
    expect(before.satiety - player.kind.player.needs.satiety).toBe(25);
    expect(before.energy - player.kind.player.needs.energy).toBe(10);
  });

  it("rejects a week that works without a job, or that spends more time than it has", () => {
    const unemployed = new Player().goTo("workplace").plan("work");
    expect(unemployed.tryEndWeek().ok).toBe(false);

    const overbooked = new Player();
    for (let i = 0; i < 15; i++) overbooked.plan("rest");
    expect(overbooked.tryEndWeek().errors[0]?.code).toBe("insufficient_time");
  });

  it("saves up from a job, finishes a course, and earns its credential", () => {
    const player = new Player().hire("job-dishwasher");
    for (let week = 0; week < 8; week++) player.workWeek();
    player.answer().goTo("community-college").plan("enroll_course", "course-high-school-equivalency");
    player.plan("attend_class", "course-high-school-equivalency").plan("study", "course-high-school-equivalency").endWeek();
    for (let week = 0; week < 10; week++) {
      if (player.kind.player.education.completedCourseIds.includes("course-high-school-equivalency")) break;
      player.answer().plan("attend_class", "course-high-school-equivalency")
        .plan("study", "course-high-school-equivalency").endWeek();
    }
    expect(player.kind.player.education.credentials.map((c) => c.level)).toContain("school");
  });

  it("loses by eviction when nothing is done about the rent", () => {
    const player = new Player();
    while (!player.over) player.answer().endWeek();
    expect(player.kind.player.housing.evictionStage).toBe("evicted");
    expect(player.kind.resolution?.resolution).toBe("failed");
    expect(player.kind.calendar.currentWeek).toBeLessThan(52);
  });

  it("runs a working year to an ending, unlocking milestones on the way", () => {
    const player = new Player().hire("job-dishwasher");
    let unlocked = false;
    while (!player.over) {
      player.workWeek();
      unlocked ||= player.kind.player.flags["achieved:achievement-financial-cushion"] === true;
    }
    expect(unlocked).toBe(true);
    expect(player.kind.resolution?.resolution).toBe("week_limit_reached");
  });

  it("replays identically from the same seed, and continues identically from a save, across seeds", () => {
    for (const seed of ["one", "two", "three", "four", "five"]) {
      const play = (player: Player, weeks: number) => {
        for (let week = 0; week < weeks && !player.over; week++) player.workWeek();
        return player;
      };
      const straight = play(new Player(seed).hire("job-dishwasher"), 30);
      const again = play(new Player(seed).hire("job-dishwasher"), 30);
      expect(again.engine.serialize(again.state), seed).toBe(straight.engine.serialize(straight.state));

      const resumed = play(new Player(seed).hire("job-dishwasher"), 12);
      const loaded = resumed.engine.deserialize(resumed.engine.serialize(resumed.state));
      if (!loaded.ok || !loaded.value) throw new Error(JSON.stringify(loaded.errors));
      resumed.state = loaded.value;
      play(resumed, 18);
      expect(resumed.engine.serialize(resumed.state), seed).toBe(straight.engine.serialize(straight.state));
    }
  });
});
