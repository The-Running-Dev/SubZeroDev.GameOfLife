/** Savings, salary negotiation and job performance, as the published campaign sets them up. */

import { describe, expect, it } from "vitest";

import { FOOD_SERVICE, Player, playWeek, published, type Published } from "./stable-life.player.js";

/* The portable form is plain JSON; a fixture edits it as data. */
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const content = (portable: Published) => portable.campaign.content as unknown as Json;

function quiet(change?: (c: Json) => void) {
  return (portable: Published) => {
    const c = content(portable);
    c.events = [];
    c.eventChains = [];
    for (const home of c.housing) Object.assign(home, { weeklyCostCents: 0, utilitiesCents: 0, transportCents: 0 });
    c.scenarios[0].startingCashCents = 100_000;
    change?.(c);
  };
}

const finances = (player: Player) => player.kind.player.finances as unknown as { cashCents: number; savingsCents: number; debtCents: number };
const employment = (player: Player) => player.kind.player.career.currentEmployment!;
const performance = (player: Player) => (player.view.planning as Json).performance;
const raise = (player: Player) => (player.view.planning as Json).raise;
/** The job held from the start, so a test is not about being hired. */
function hired(player: Player, jobId = "job-dishwasher"): Player {
  player.state = structuredClone(player.state);
  return player.hire(jobId);
}

describe("savings", () => {
  const banked = () => new Player("a", quiet()).goTo("bank").plan("deposit_savings", undefined, { amountCents: 40_000 }).endWeek();

  it("go in at the bank and come back out", () => {
    const player = banked();
    expect(finances(player)).toMatchObject({ cashCents: 60_000, savingsCents: 40_000 });
    player.goTo("bank").plan("withdraw_savings", undefined, { amountCents: 40_000 }).endWeek();
    expect(finances(player)).toMatchObject({ cashCents: 100_000, savingsCents: 0 });
  });

  it("are not paid out past what is there", () => {
    const player = banked().goTo("bank");
    expect(player.offer("withdraw_savings", undefined, { amountCents: 40_001 })).toBe(false);
  });

  it("are out of a pickpocket's reach", () => {
    const player = new Player("a", quiet((c) => {
      c.events = published().campaign.content && (published().campaign.content as unknown as Json).events.filter((e: Json) => e.id === "event-pickpocketed");
      c.scenarios[0].startingCashCents = 1_500;
    })).goTo("bank").plan("deposit_savings", undefined, { amountCents: 1_500 }).endWeek();
    expect(finances(player)).toMatchObject({ cashCents: 0, savingsCents: 1_500 });
  });

  const winnable = (c: Json) => {
    c.goals[0].conditions.all = c.goals[0].conditions.all.filter((x: Json) => x.field?.startsWith("player.finances"));
    c.scenarios[0].startingCashCents = 200_000;
  };

  it("count toward the $2,000", () => {
    const player = new Player("a", quiet((c) => { winnable(c); c.goals[0].conditions.all.push({ field: "player.finances.savingsCents", operator: "greater_than", value: 0 }); }));
    player.goTo("bank").plan("deposit_savings", undefined, { amountCents: 200_000 }).endWeek();
    expect(player.kind.resolution?.resolution).toBe("goals_met");
  });

  it("do not let a debt win", () => {
    const player = new Player("a", quiet((c) => { winnable(c); delete c.borrowing; }));
    player.goTo("bank").plan("borrow_money", undefined, { amountCents: 100 }).plan("deposit_savings", undefined, { amountCents: 200_000 }).endWeek();
    expect(player.over).toBe(false);
  });
});

describe("salary negotiation", () => {
  const asked = () => {
    const player = hired(new Player("a", quiet()));
    player.answer().goTo("workplace").plan("negotiate_job_terms").endWeek();
    return player;
  };

  it("is heard once in eight weeks, whatever job is held by then", () => {
    const player = asked();
    const week = player.kind.calendar.currentWeek - 1;
    expect(raise(player).nextRequestWeek).toBe(week + 8);
    player.goTo("employment-office").plan("search_for_work").plan("apply_for_job", "job-retail-associate").endWeek();
    player.goTo("workplace");
    expect(player.offer("negotiate_job_terms")).toBe(false);
  });

  it("never pays past 15% above the job's own wage", () => {
    const player = hired(new Player("a", quiet((c) => {
      c.raises.charismaPercent = 10_000;
      c.needDriftPerWeek = {};
      c.needThresholds = [];
      for (const job of c.jobs) job.promotionPaths = [];
    })));
    const base = employment(player).weeklyPayCents;
    let asked = 0;
    for (let week = 0; week < 45 && !player.over; week++) {
      player.state = structuredClone(player.state);
      Object.assign(player.kind.player.needs, { energy: 80, stress: 0 });
      player.answer();
      if (player.reach("workplace")) {
        if (player.offer("negotiate_job_terms")) asked++;
        player.offer("work");
      }
      player.endWeek();
      expect(employment(player).weeklyPayCents).toBeLessThanOrEqual(Math.floor((base * 115) / 100));
    }
    // Three raises of 5% compound past 15%, so the last is cut to the ceiling.
    expect(asked).toBeGreaterThanOrEqual(3);
    expect(employment(player).weeklyPayCents).toBe(Math.floor((base * 115) / 100));
  });
});

describe("job performance", () => {
  /** Turns up every week, worn out and worried: nothing restores energy and stress stays high. */
  const worn = (c: Json) => {
    c.needDriftPerWeek = { health: 0, energy: -100, happiness: 0, satiety: 0, stress: 100 };
    c.needThresholds = [];
  };

  it("scores attendance, the job's skill, energy and stress, and shows each", () => {
    const player = hired(new Player("a", quiet()));
    expect(performance(player).factors.map((f: Json) => [f.source, f.key, f.weight])).toEqual([
      ["attendance", "attendanceRatio", 40], ["skill", "cooking", 30], ["need", "energy", 30], ["need", "stress", -30],
    ]);
  });

  it("warns, naming the cause, and then dismisses someone who only turns up", () => {
    const player = hired(new Player("a", quiet(worn)));
    const seen: string[] = [];
    for (let week = 0; week < 20 && player.job; week++) {
      player.shift();
      if (player.job && employment(player).warnings) seen.push(...((employment(player) as Json).warningCauses ?? []));
    }
    expect(seen).toContain("performance_too_low");
    expect(player.job).toBeUndefined();
  });

  it("lets a warned worker recover by getting rest and calm back", () => {
    const player = hired(new Player("a", quiet(worn)));
    for (let week = 0; week < 20 && !employment(player).warnings; week++) player.shift();
    expect(employment(player).warnings).toBeGreaterThan(0);
    player.state = structuredClone(player.state);
    Object.assign(player.kind.player.needs, { energy: 100, stress: 0 });
    let cleared = false;
    for (let week = 0; week < 8 && player.job && !cleared; week++) {
      Object.assign(player.kind.player.needs, { energy: 100, stress: 0 });
      player.shift();
      player.state = structuredClone(player.state);
      cleared = !employment(player).warnings;
    }
    expect(cleared).toBe(true);
  });

  it("leaves an ordinary worker who rests unwarned for a year", () => {
    for (let n = 0; n < 10; n++) {
      const player = new Player(`perf-${n}`);
      let warned = 0;
      while (!player.over) {
        playWeek(player, FOOD_SERVICE);
        // The script misses shifts to study. A week warned for that too is not this rule's doing.
        const held = player.kind.player.career.currentEmployment as Json;
        if ((held?.attendanceRatio ?? 0) >= 75 && (held?.warningCauses ?? []).includes("performance_too_low")) warned++;
      }
      expect(warned, `perf-${n}`).toBe(0);
    }
  }, 120_000);
});
