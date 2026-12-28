/**
 * The rest of `design/42-acceptance-cases.md`'s campaign cases: the week's commitments (X1 to X3,
 * X6, C1 to C4), the forecast (F1 to F3), promotion timing (W5) and how a loss is reported. Each
 * runs on the published campaign cut down to the situation; numbers set here are fixtures.
 */

import { describe, expect, it } from "vitest";

import { FOOD_SERVICE, Player, type Published } from "./stable-life.player.js";

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const content = (portable: Published) => portable.campaign.content as unknown as Json;
const scenario = (portable: Published) => content(portable).scenarios[0];
const course = (portable: Published, id: string) => content(portable).courses.find((c: Json) => c.id === id);
const job = (portable: Published, id: string) => content(portable).jobs.find((j: Json) => j.id === id);

const DISHWASHER = FOOD_SERVICE.entryJob;
const NIGHT = "course-night-class-supervision";
const SCHOOL = "course-high-school-equivalency";
/** `design/40` and `design/42` call this refusal `commitment_unmet`; the engine emits this code. */
const NOT_COMMITTED = "time_not_committed";

/** No events, and money enough that nothing turns on it. */
function quiet(portable: Published): void {
  content(portable).events = [];
  content(portable).eventChains = [];
  scenario(portable).startingCashCents = 1_000_000;
}

const enrolment = (player: Player, id: string) => player.kind.player.education.enrollments.find((e) => e.courseId === id)!;
const committed = (player: Player) => player.view.calendar.committedTimeUnits;
const refusal = (player: Player, actionType: string, targetId?: string) => {
  const result = player.submit("plan.add", { actionType, ...(targetId ? { targetId } : {}) });
  return result.ok ? "accepted" : result.errors[0]?.code;
};

function enrol(player: Player, ...ids: string[]): Player {
  player.goTo("community-college");
  for (const id of ids) player.plan("enroll_course", id);
  return player;
}

/** A worker who never rests, taken to the first week that starts with no energy left. */
function exhausted(): Player {
  const player = new Player("a", quiet).hire(DISHWASHER);
  while (player.kind.player.needs.energy > 0) player.goTo("workplace").plan("work").endWeek();
  return player;
}

describe("the week's commitments", () => {
  it("X1: keeps time to travel home and rest when an exhausted worker's job does not fit", () => {
    const player = exhausted();
    expect(committed(player)).toBe(7);
    expect(refusal(player.goTo("workplace"), "work")).toBe(NOT_COMMITTED);
    player.goTo("home").plan("rest");
    expect(player.view.planning.entries.every((e) => e.ok)).toBe(true);
  });

  it("W10: pays nothing for a week the job's hours did not fit", () => {
    const player = exhausted();
    expect(refusal(player.goTo("workplace"), "work")).toBe(NOT_COMMITTED);
    const result = player.submit("end_week");
    expect(result.changes.filter((c) => c.reason === "wage_payment" && (c.value as number) > 0)).toEqual([]);
  });

  it("X2: commits the job again once that rest has lifted the threshold", () => {
    const player = exhausted().goTo("home").plan("rest").endWeek();
    expect(player.kind.player.needs.energy).toBeGreaterThan(0);
    expect(committed(player)).toBe(10);
  });

  it("X3: leaves out a course that does not fit beside the job, and refuses its class", () => {
    const player = new Player("a", (p) => {
      quiet(p);
      course(p, NIGHT).weeklyTimeCost = 5;
    }).hire(DISHWASHER);
    enrol(player, NIGHT).endWeek();
    expect(committed(player)).toBe(10);
    expect(player.view.calendar.totalTimeUnits - committed(player)).toBe(4);
    expect(refusal(player.goTo("community-college"), "attend_class", NIGHT)).toBe(NOT_COMMITTED);
  });

  it("C5: refuses the class of a course whose hours did not fit, with no progress", () => {
    // `study` is refused the same way once the engine's follow-up fix is pinned.
    const player = new Player("a", (p) => {
      quiet(p);
      course(p, NIGHT).weeklyTimeCost = 5;
    }).hire(DISHWASHER);
    enrol(player, NIGHT).endWeek();
    expect(refusal(player.goTo("community-college"), "attend_class", NIGHT)).toBe(NOT_COMMITTED);
    player.endWeek();
    expect(enrolment(player, NIGHT)).toMatchObject({ weeksCompleted: 0, attendedUnits: 0, missedSessions: 1 });
  });

  it("X6: nets what frees time against the block before fitting the job and course", () => {
    const player = new Player("a", (p) => {
      quiet(p);
      content(p).needThresholds = [{ need: "energy", atOrBelow: 100, committedTimeUnits: 7 }];
      const coat = content(p).items.find((i: Json) => i.id === "item-secondhand-coat");
      for (const [id, operation, value] of [["item-ties", "add", 2], ["item-frees", "subtract", 3]] as const) {
        content(p).items.push({
          ...coat, id, maintenanceRules: [],
          effects: [{ target: "calendar.committedTimeUnits", operation, value, sourceId: id }],
        });
        scenario(p).startingInventory.push({ definitionId: id, quantity: 1 });
      }
    }).hire(DISHWASHER);
    enrol(player, NIGHT).endWeek();
    expect(committed(player)).toBe(9);
    expect(refusal(player.goTo("workplace"), "work")).toBe(NOT_COMMITTED);
    expect(refusal(player.goTo("community-college"), "attend_class", NIGHT)).toBe("accepted");
  });

  it("C1: has no class in the week of enrolling, and one the week after", () => {
    const player = enrol(new Player("a", quiet), NIGHT);
    expect(refusal(player, "attend_class", NIGHT)).toBe(NOT_COMMITTED);
    player.endWeek();
    expect(enrolment(player, NIGHT)).toMatchObject({ weeksCompleted: 0, missedSessions: 0 });
    expect(committed(player)).toBe(3);
    expect(refusal(player, "attend_class", NIGHT)).toBe("accepted");
  });

  it("C2: keeps this week's hours and gives no class after withdrawing and enrolling again", () => {
    const player = enrol(new Player("a", quiet), NIGHT).endWeek();
    const hours = committed(player);
    player.plan("withdraw_course", NIGHT).plan("enroll_course", NIGHT);
    expect(committed(player)).toBe(hours);
    expect(refusal(player, "attend_class", NIGHT)).toBe(NOT_COMMITTED);
    player.endWeek();
    expect(enrolment(player, NIGHT)).toMatchObject({ attendedUnits: 0, weeksCompleted: 0 });
  });

  it("C3: commits the earlier enrolment when only one fits, and counts the other missed", () => {
    const player = new Player("a", quiet).hire(DISHWASHER);
    enrol(player, NIGHT, SCHOOL).endWeek();
    expect(committed(player)).toBe(13);
    player.goTo("community-college");
    expect(refusal(player, "attend_class", NIGHT)).toBe("accepted");
    expect(refusal(player, "attend_class", SCHOOL)).toBe(NOT_COMMITTED);
    player.endWeek();
    expect(enrolment(player, NIGHT).missedSessions).toBe(0);
    expect(enrolment(player, SCHOOL).missedSessions).toBe(1);
  });

  it("C4: completes a course once, with its rewards, and gives a new enrolment nothing", () => {
    const player = new Player("a", (p) => {
      quiet(p);
      course(p, NIGHT).durationWeeks = 2;
    });
    enrol(player, NIGHT).endWeek();
    const attend = () => player.plan("attend_class", NIGHT).plan("study", NIGHT);
    attend().endWeek();
    attend().plan("enroll_course", SCHOOL).endWeek();
    const { education, skills } = player.kind.player;
    expect(education.completedCourseIds).toEqual([NIGHT]);
    expect(education.credentials.filter((c) => c.courseId === NIGHT)).toHaveLength(1);
    expect(skills["management"]).toBeGreaterThanOrEqual(10);
    expect(Object.keys(skills).filter((key) => key.includes("."))).toEqual([]);
    expect(enrolment(player, SCHOOL)).toMatchObject({ weeksCompleted: 0, attendedUnits: 0 });
  });
});

describe("the forecast", () => {
  it("F1: is what the week then does, line by line, through upkeep, a vehicle wearing out, rent and debt", () => {
    const player = new Player("a", (p) => {
      quiet(p);
      // No draws in play: a promotion is one, and the forecast assumes it fails.
      for (const j of content(p).jobs) j.promotionPaths = [];
      scenario(p).startingInventory.push({ definitionId: "item-used-bicycle", quantity: 1 });
      scenario(p).startingInventory.push({ definitionId: "item-groceries-basic", quantity: 40 });
    }).hire(DISHWASHER);
    player.goTo("bank").plan("borrow_money", undefined, { amountCents: 100_000 });
    // `design/42`'s vehicle due to break: skipped maintenance wears it to condition 0, which every
    // rule treats as broken. The engine rolls no breakage, so `InventoryItem.broken` stays false.
    let worn = false;
    for (let week = 0; week < 30 && !player.over; week++) {
      if (player.kind.player.needs.energy < 45) player.goTo("home").offer("rest");
      if (player.reach("workplace")) player.offer("work");
      const forecast = player.view.planning.forecast!;
      const result = player.submit("end_week");
      player.arrived();
      const moved = (reason: string) => result.changes
        .filter((c) => c.reason === reason && c.path === "player.finances.cashCents")
        .reduce((sum, c) => sum + Math.abs(c.value as number), 0);
      expect(moved("wage_payment"), `week ${week}`).toBe(forecast.wageCents);
      expect(moved("rent_charged"), `week ${week}`).toBe(forecast.housingChargeCents);
      expect({
        cashCents: player.cash,
        debtCents: player.kind.player.finances.debtCents,
        overdueRentCents: player.kind.player.housing.overdueRentCents,
        nextCommittedTimeUnits: committed(player),
      }, `week ${week}`).toMatchObject({
        cashCents: forecast.cashCents,
        debtCents: forecast.debtCents,
        overdueRentCents: forecast.overdueRentCents,
        nextCommittedTimeUnits: forecast.nextCommittedTimeUnits,
      });
      worn ||= player.kind.player.inventory.some((i) => i.condition === 0);
    }
    expect(worn).toBe(true);
  });

  it("F2: shows the dismissal and severance before the week that brings them", () => {
    const player = new Player("a", (p) => {
      quiet(p);
      for (const rule of job(p, DISHWASHER).terminationRules) rule.severanceWeeks = 2;
    }).hire(DISHWASHER);
    const pay = player.kind.player.career.currentEmployment!.weeklyPayCents;
    let forecast = player.view.planning.forecast!;
    while (!forecast.dismissed && !player.over) {
      player.endWeek();
      expect(player.job).toBe(DISHWASHER);
      forecast = player.view.planning.forecast!;
    }
    expect(forecast.severanceCents).toBe(2 * pay);
    player.endWeek();
    expect(player.job).toBeUndefined();
  });

  it("F4: keeps what follows a certain check guaranteed", () => {
    const player = new Player("a", (p) => {
      quiet(p);
      const bicycle = content(p).items.find((i: Json) => i.id === "item-used-bicycle");
      bicycle.maintenanceRules[0].skillCheck = { attribute: "intelligence", difficulty: 0, minimumChance: 100, maximumChance: 100 };
      scenario(p).startingInventory.push({ definitionId: "item-used-bicycle", quantity: 1 });
    });
    const bicycle = player.kind.player.inventory.find((i) => i.definitionId === "item-used-bicycle")!;
    player.endWeek().plan("maintain_item", bicycle.instanceId).plan("rest");
    const [check, after] = player.view.planning.entries.slice(-2);
    expect([check!.successChance, check!.certainty, after!.certainty]).toEqual([100, "guaranteed", "guaranteed"]);
    const result = player.submit("end_week");
    expect(result.changes.filter((c) => c.reason === "action_skipped")).toEqual([]);
    expect(player.kind.player.inventory.find((i) => i.instanceId === bicycle.instanceId)!.weeksSinceMaintenance).toBeLessThan(2);
  });

  it("F5: shows a certain hire's effect on next week before the week ends", () => {
    const player = new Player("a", (p) => {
      quiet(p);
      job(p, DISHWASHER).hiringCheck = { skill: "cooking", difficulty: 0, minimumChance: 100, maximumChance: 100 };
    });
    player.goTo("employment-office").plan("search_for_work").plan("apply_for_job", DISHWASHER);
    let forecast = player.view.planning.forecast!;
    while (!player.job) {
      forecast = player.view.planning.forecast!;
      player.endWeek();
      expect(player.kind.calendar.currentWeek).toBeLessThan(6);
    }
    expect(forecast.nextCommittedTimeUnits).toBe(10);
    expect(committed(player)).toBe(10);
  });

  it("F3: names each kind of draw as uncertain", () => {
    const player = new Player("a", (p) => {
      job(p, DISHWASHER).hiringCheck = { skill: "cooking", difficulty: 30 };
    });
    player.goTo("employment-office").plan("search_for_work").plan("apply_for_job", DISHWASHER);
    // The check is rolled as the week the application resolves in ends, which may be a later one.
    const seen = new Set<string>();
    for (let week = 0; week < 6 && !seen.has("checks"); week++) {
      for (const kind of player.view.planning.forecast!.uncertain) seen.add(kind);
      player.answer().endWeek();
    }
    expect([...seen]).toEqual(expect.arrayContaining(["events", "opportunities", "checks"]));
  });
});

describe("promotion timing", () => {
  it("W5: pays the old rate in the week of a promotion and the new rate after it", () => {
    const player = new Player("a", (p) => {
      quiet(p);
      job(p, DISHWASHER).promotionPaths = [
        { toJobId: "job-line-cook", minimumWeeksInRole: 1, minimumPerformance: 0, requirements: [], contested: false, baseChance: 100 },
      ];
    }).hire(DISHWASHER);
    const work = () => {
      player.goTo("workplace").plan("work");
      const result = player.submit("end_week");
      player.arrived();
      return result.changes.filter((c) => c.reason === "wage_payment").map((c) => c.value);
    };
    const old = player.kind.player.career.currentEmployment!.weeklyPayCents;
    expect(work()).toEqual([old]);
    expect(player.job).toBe("job-line-cook");
    const promoted = player.kind.player.career.currentEmployment!.weeklyPayCents;
    expect(promoted).toBeGreaterThan(old);
    expect(work()).toEqual([promoted]);
  });
});

describe("money taken away", () => {
  it("is reported as a loss, not a gain", () => {
    const player = new Player("a", (p) => {
      scenario(p).startingCashCents = 1_000_000;
      const event = content(p).events.find((e: Json) => e.automaticOutcome && !e.chainId);
      event.automaticOutcome = { effects: [], rewards: [{ type: "money", value: -4_000 }], messages: [] };
      event.conditions = { all: [] };
      content(p).events = [event];
      content(p).eventChains = [];
    });
    let reasons: string[] = [];
    for (let week = 0; week < 8 && reasons.length === 0; week++) {
      const result = player.submit("end_week");
      player.arrived();
      reasons = result.changes
        .filter((c) => c.path === "player.finances.cashCents" && c.reason.startsWith("reward_"))
        .map((c) => c.reason);
    }
    expect(reasons).toContain("reward_deducted");
    expect(reasons).not.toContain("reward_granted");
  });
});
