/**
 * The rest of `design/42-acceptance-cases.md`'s campaign cases: the week's commitments (X1 to X3,
 * X6, C1 to C4), the forecast (F1 to F3), promotion timing (W5) and how a loss is reported. Each
 * runs on the published campaign cut down to the situation; numbers set here are fixtures.
 */

import { describe, expect, it } from "vitest";

import { FOOD_SERVICE, Player, published, unlimited, type Published } from "./stable-life.player.js";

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

/** Both of a course's actions are refused for want of hours, and refusing them costs nothing. */
function refusesTheCourse(player: Player, courseId: string): void {
  player.goTo("community-college");
  const before = structuredClone({ plan: player.kind.plan, planning: player.view.planning, enrolled: enrolment(player, courseId) });
  for (const actionType of ["attend_class", "study"]) expect(refusal(player, actionType, courseId), actionType).toBe(NOT_COMMITTED);
  expect({ plan: player.kind.plan, planning: player.view.planning, enrolled: enrolment(player, courseId) }).toEqual(before);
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
    expect(player.view.planning.forecast!.nextUncommitted).toEqual([`course:${NIGHT}`]);
    refusesTheCourse(player, NIGHT);
  });

  it("C5: refuses study and class for a course whose hours did not fit, with no progress", () => {
    const player = new Player("a", (p) => {
      quiet(p);
      course(p, NIGHT).weeklyTimeCost = 5;
    }).hire(DISHWASHER);
    enrol(player, NIGHT).endWeek();
    refusesTheCourse(player, NIGHT);
    player.endWeek();
    expect(enrolment(player, NIGHT)).toMatchObject({ weeksCompleted: 0, attendedUnits: 0, studyUnits: 0, missedSessions: 1 });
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

/** Ends the week and holds every line of the forecast made before it against what the week did. */
function agree(player: Player) {
  const forecast = player.view.planning.forecast!;
  const before = structuredClone(player.kind.player);
  const week = `week ${player.kind.calendar.currentWeek}`;
  const result = player.submit("end_week");
  expect(result.ok, week).toBe(true);
  player.arrived();
  const after = player.kind.player;
  const sum = (reason: string, path?: string) => result.changes
    .filter((c) => c.reason === reason && c.path.startsWith(path ?? "player."))
    .reduce((total, c) => total + (c.value as number), 0);
  const rentPaid = sum("rent_charged", "player.finances.cashCents");
  const arrearsAdded = after.housing.overdueRentCents - before.housing.overdueRentCents;
  const used = before.inventory.filter((item) =>
    (after.inventory.find((i) => i.instanceId === item.instanceId)?.quantity ?? 0) < item.quantity);
  const worn = after.inventory.flatMap((item) => {
    const was = before.inventory.find((i) => i.instanceId === item.instanceId);
    return !was || was.condition <= item.condition
      ? [] : [{ instanceId: item.instanceId, condition: item.condition, unusable: item.condition === 0, broken: item.broken }];
  });
  const flags = Object.entries(after.flags).filter(([key, set]) => set && key.startsWith("uncommitted:"));

  // Worked out from the authored costs and what the week left behind, not from the forecast.
  // A vehicle worn to condition 0 by this week's end no longer spares the transport cost.
  const items = content(published()).items;
  const rides = after.inventory.some((i) =>
    i.condition > 0 && items.find((d: Json) => d.id === i.definitionId).tags.includes("vehicle"));
  const home = content(published()).housing.find((h: Json) => h.id === after.housing.definitionId);
  const charge = home.weeklyCostCents + home.utilitiesCents + (rides ? 0 : home.transportCents);
  const shortfall = charge - rentPaid;
  // The engine's late fee where a campaign authors none: a tenth of what was missed.
  const lateFee = Math.round(shortfall / 10);
  expect(arrearsAdded, week).toBe(shortfall + lateFee);
  // Rent goes unpaid only when the week used up the cash.
  if (shortfall > 0) expect(after.finances.cashCents, week).toBe(0);

  // The warning is there only when this week's bills find too little cash.
  const { cashWarning, ...figures } = forecast as typeof forecast & { cashWarning?: { shortCents: number; savingsCover: boolean } };
  expect(cashWarning !== undefined, week).toBe(shortfall > 0);
  if (cashWarning) expect(cashWarning.shortCents, week).toBeGreaterThanOrEqual(shortfall);

  expect(figures, week).toEqual({
    wageCents: sum("wage_payment"),
    housingChargeCents: charge,
    shortfallCents: shortfall,
    lateFeeCents: lateFee,
    interestCents: sum("debt_interest"),
    runningCostCents: sum("item_cost_charged") + sum("running_cost_owed"),
    severanceCents: sum("severance_paid"),
    consumption: [used.length > 0 ? { group: "food", definitionId: used[0]!.definitionId } : { group: "food" }],
    cashCents: after.finances.cashCents,
    debtCents: after.finances.debtCents,
    overdueRentCents: after.housing.overdueRentCents,
    nextCommittedTimeUnits: committed(player),
    nextUncommitted: flags.map(([key]) => key.slice("uncommitted:".length)).sort(),
    wear: worn,
    dismissed: result.changes.some((c) => c.reason === "job_terminated"),
    uncertain: [],
  });
  return forecast;
}

/** Nothing drawn: no events, offers or promotions. A bicycle, which costs money to run. */
function drawless(cashCents: number, groceries: number) {
  return (p: Published) => {
    quiet(p);
    unlimited(p);
    scenario(p).startingCashCents = cashCents;
    content(p).opportunities = [];
    for (const j of content(p).jobs) j.promotionPaths = [];
    for (const rule of job(p, DISHWASHER).terminationRules) rule.severanceWeeks = 2;
    scenario(p).startingInventory = [
      { definitionId: "item-used-bicycle", quantity: 1 },
      ...(groceries > 0 ? [{ definitionId: "item-groceries-basic", quantity: groceries }] : []),
    ];
  };
}

describe("the forecast", () => {
  it("F1: matches wages, rent, interest, food, running costs and wear while there is money", () => {
    const player = new Player("a", drawless(1_000_000, 40)).hire(DISHWASHER);
    player.goTo("bank").plan("borrow_money", undefined, { amountCents: 100_000 });
    const seen: ReturnType<typeof agree>[] = [];
    for (let week = 0; week < 30; week++) {
      if (player.kind.player.needs.energy < 45 && player.reach("home", 1)) player.offer("rest");
      if (player.reach("workplace")) player.offer("work");
      seen.push(agree(player));
    }
    for (const line of ["wageCents", "housingChargeCents", "interestCents", "runningCostCents"] as const) {
      expect(seen.some((f) => f[line] > 0), line).toBe(true);
    }
    expect(seen.some((f) => f.consumption[0]!.definitionId)).toBe(true);
    // The vehicle due to break. Skipped maintenance takes it to condition 0, which every rule
    // treats as unusable: transport is charged again that same week and the running cost stops.
    const breaks = seen.findIndex((f) => f.wear.some((w) => w.unusable));
    expect(breaks).toBeGreaterThan(0);
    expect(seen[breaks]!.housingChargeCents - seen[breaks - 1]!.housingChargeCents).toBe(1_500);
    expect([seen[breaks - 1]!.runningCostCents, seen[breaks]!.runningCostCents]).toEqual([200, 0]);
    // Rented room: $95 rent and $18 utilities, plus $15 transport once the bicycle is unusable.
    expect(new Set(seen.slice(0, breaks).map((f) => f.housingChargeCents))).toEqual(new Set([11_300]));
    expect(seen.length - breaks).toBeGreaterThan(1);
    expect(new Set(seen.slice(breaks).map((f) => f.housingChargeCents))).toEqual(new Set([12_800]));
  });

  it("F1: matches the shortfall, late fee, arrears, owed costs, dismissal and severance without it", () => {
    const player = new Player("a", drawless(30_000, 0)).hire(DISHWASHER);
    const seen: ReturnType<typeof agree>[] = [];
    for (let week = 0; week < 12 && !player.over; week++) seen.push(agree(player));
    for (const line of ["shortfallCents", "lateFeeCents", "overdueRentCents", "severanceCents", "debtCents"] as const) {
      expect(seen.some((f) => f[line] > 0), line).toBe(true);
    }
    expect(seen.some((f) => f.shortfallCents === 0), "paid in full").toBe(true);
    expect(seen.some((f) => f.shortfallCents > 0 && f.shortfallCents < f.housingChargeCents), "part paid").toBe(true);
    expect(seen.some((f) => f.shortfallCents === f.housingChargeCents), "nothing paid").toBe(true);
    expect(seen.filter((f) => f.dismissed)).toHaveLength(1);
    expect(seen.some((f) => f.cashCents === 0 && f.runningCostCents > 0)).toBe(true);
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
