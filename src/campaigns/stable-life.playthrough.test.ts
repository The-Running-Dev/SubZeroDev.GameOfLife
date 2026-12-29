/**
 * Plays the published form of the campaign through the engine's public calls only. The other
 * campaign tests read the content and can all pass while the game cannot be played, which is
 * how a map nobody could leave was published.
 */

import { describe, expect, it } from "vitest";
import { CONNECTIONS, FOOD_SERVICE, Player, unlimited, playWeek, published } from "./stable-life.player.js";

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

  it("refuses skilled clerical work without the uniform, when it is planned", () => {
    const player = new Player().goTo("employment-office").plan("search_for_work").endWeek();
    expect(player.answer().goTo("employment-office").offer("apply_for_job", "job-systems-administrator")).toBe(false);
  });

  it("buys groceries and pays for them", () => {
    const player = new Player().goTo("market").plan("shop", "item-groceries-basic").endWeek();
    expect(player.kind.player.inventory.map((i) => i.definitionId)).toContain("item-groceries-basic");
    expect(player.kind.player.finances.cashCents).toBeLessThan(20_000);
  });

  it("has no free way to eat", () => {
    expect(new Player().offer("eat")).toBe(false);
  });

  it("drifts needs at the rates the design states", () => {
    const result = new Player().submit("end_week");
    const drift = (need: string) => result.changes
      .filter((c) => c.reason === "need_drift" && c.path === `player.needs.${need}`)
      .reduce((sum, c) => sum + (c.previous as number) - (c.value as number), 0);
    expect([drift("satiety"), drift("energy"), drift("happiness")]).toEqual([25, 10, 2]);
  });

  it("refuses work without a job, and more time than the week has, when planned", () => {
    expect(new Player().goTo("workplace").offer("work")).toBe(false);

    const overbooked = new Player();
    for (let i = 0; i < 14; i++) overbooked.plan("rest");
    expect(overbooked.offer("rest")).toBe(false);
  });

  it("finishes a course on borrowed money and earns its credential", () => {
    const course = "course-high-school-equivalency";
    const player = new Player("playthrough", unlimited).goTo("bank").plan("borrow_money", undefined, { amountCents: 150_000 }).endWeek();
    player.answer().goTo("community-college").plan("enroll_course", course);
    // Refused in the enrollment week once a course starts the week after; taken where it is not.
    player.offer("attend_class", course);
    player.offer("study", course);
    player.endWeek();
    for (let week = 0; week < 10 && !player.kind.player.education.completedCourseIds.includes(course); week++) {
      player.answer().plan("attend_class", course).plan("study", course).endWeek();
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
    const player = new Player("one");
    let unlocked = false;
    while (!player.over) {
      playWeek(player, FOOD_SERVICE, { study: false });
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
