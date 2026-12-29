/**
 * Cases from `design/42-acceptance-cases.md`, each on a copy of the published campaign cut down to
 * the situation it names. The numbers set here are fixtures and not balance. P1 to P6 and W1 to
 * W10 are the engine's own tests; cases that turn on forecasts, class attendance, time allocation
 * or promotion timing wait for the engine commit that settles them.
 */

import { describe, expect, it } from "vitest";

import { FOOD_SERVICE, Player, published, register, type Published } from "./stable-life.player.js";

/* The portable form is plain JSON; a fixture edits it as data. */
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const content = (portable: Published) => portable.campaign.content as unknown as Json;
const scenario = (portable: Published) => content(portable).scenarios[0];

const SEEDS = ["a", "b", "c", "d", "e", "f", "g", "h"];

/** A negotiation that is checked, at a workplace that offers it, so a plan has something to draw. */
function negotiable(portable: Published): void {
  content(portable).locations.find((l: Json) => l.id === "workplace").actionTypes.push("negotiate_job_terms");
}

describe("planning and chance", () => {
  it.each(["job-line-cook", "job-systems-administrator", "job-infrastructure-engineer"])(
    "P7: carries the chance of %s to its option and plan entry, for the client to show",
    (jobId) => {
      const player = new Player("a", (portable) => {
        for (const job of content(portable).jobs) job.requirements = [];
      });
      player.goTo("employment-office").plan("search_for_work");
      const option = player.view.planning.options.find((o) => o.actionType === "apply_for_job" && o.targetId === jobId)!;
      expect(option.successChance).toBeGreaterThan(0);
      expect(option.successChance).toBeLessThan(100);
      player.plan("apply_for_job", jobId);
      expect(player.view.planning.entries.at(-1)!.successChance).toBe(option.successChance);
    },
  );

  it("P8: marks what follows a drawing entry conditional", () => {
    const player = new Player("a", negotiable).hire("job-dishwasher").answer();
    player.goTo("workplace").plan("negotiate_job_terms").plan("work").plan("travel", "home");
    const [first, second, third] = player.view.planning.entries.slice(-3);
    expect([first!.certainty, second!.certainty, third!.certainty]).toEqual(["guaranteed", "conditional", "conditional"]);
  });

  it("P9: offers an action on what an earlier entry buys, and fails it when the purchase is removed", () => {
    const player = new Player().goTo("market").plan("shop", "item-used-bicycle").goTo("home");
    const carried = player.kind.player.inventory.map((i) => i.instanceId);
    const offered = player.view.planning.options
      .find((o) => o.actionType === "maintain_item" && o.available && !carried.includes(o.targetId!))!;
    player.plan("maintain_item", offered.targetId!);
    const purchase = player.view.planning.entries.findIndex((e) => e.actionType === "shop");
    expect(player.submit("plan.remove", { index: purchase }).ok).toBe(true);
    expect(player.view.planning.entries.find((e) => e.actionType === "maintain_item")?.ok).toBe(false);
  });

  it("P10: refuses a target that exists neither now nor in the preview", () => {
    const player = new Player();
    const result = player.submit("plan.add", { actionType: "maintain_item", targetId: "nothing" });
    expect(result.ok ? "accepted" : result.errors[0]?.code).toBe("unknown_target");
  });

  it("P11: never skips an entry because of how an event's check rolled", () => {
    let checked = 0;
    for (const seed of SEEDS) {
      const player = new Player(seed, (portable) => {
        content(portable).events = content(portable).events.filter((e: Json) => e.id === "event-mugging-attempt");
        content(portable).eventChains = [];
      });
      while (!player.over && player.kind.pendingEventResponses.length === 0) player.endWeek();
      const pending = player.kind.pendingEventResponses[0];
      if (!pending) continue;
      player.plan("respond_to_event", pending.id, { choiceId: "run-away" }).plan("rest").goTo("market");
      const planned = player.view.planning.entries.length;
      const before = player.kind.calendar.currentWeek;
      const result = player.submit("end_week");
      expect(result.ok, seed).toBe(true);
      expect(player.kind.calendar.currentWeek, seed).toBe(before + 1);
      expect(result.changes.filter((c) => c.reason === "action_skipped"), seed).toEqual([]);
      expect(player.kind.player.currentLocationId, `${seed} ${planned}`).toBe("market");
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe("money at week end", () => {
  const owning = (cashCents: number) => (portable: Published) => {
    scenario(portable).startingCashCents = cashCents;
    scenario(portable).startingInventory = [{ definitionId: "item-used-bicycle", quantity: 1 }];
    content(portable).events = [];
    content(portable).eventChains = [];
  };

  it.each([["X4", 0, 200], ["X5", 50, 150]])("%s: owes what cash cannot cover of a running cost", (_id, cash, owed) => {
    const player = new Player("a", owning(cash));
    const changes = player.submit("end_week").changes;
    expect(player.cash).toBe(0);
    expect(player.kind.player.finances.debtCents).toBeGreaterThanOrEqual(owed);
    expect(changes.filter((c) => c.reason === "running_cost_owed").map((c) => c.value)).toEqual([owed]);
  });
});

describe("overtime and a change of job", () => {
  it("W11: pays overtime at the old job's rate and carries none of it to the new one", () => {
    const player = new Player("a", (portable) => {
      content(portable).events = [];
      content(portable).eventChains = [];
      for (const job of content(portable).jobs) job.compensation.overtimeRate = 15_000;
    }).hire(FOOD_SERVICE.partTimeJob);
    const oldPay = player.kind.player.career.currentEmployment!.weeklyPayCents;
    player.goTo("employment-office").plan("search_for_work").plan("apply_for_job", FOOD_SERVICE.entryJob);

    let paid: unknown[] = [];
    while (player.job === FOOD_SERVICE.partTimeJob) {
      player.goTo("workplace").plan("work").plan("work_overtime");
      const result = player.submit("end_week");
      paid = result.changes.filter((c) => c.reason === "wage_payment").map((c) => c.value);
      player.arrived();
      player.answer();
    }

    expect(player.job).toBe(FOOD_SERVICE.entryJob);
    expect(paid).toEqual([oldPay + Math.round(oldPay * 1.5)]);
    const newPay = player.kind.player.career.currentEmployment!.weeklyPayCents;
    const next = player.goTo("workplace").plan("work").submit("end_week");
    expect(next.changes.filter((c) => c.reason === "wage_payment").map((c) => c.value)).toEqual([newPay]);
  });
});

describe("event reachability", () => {
  it.each(["event-boiler-gives-up", "event-landlord-inspection", "event-neighbor-borrows-again"])(
    "offers both choices of %s in play",
    (id) => {
      const player = new Player("a", (portable) => {
        content(portable).events = content(portable).events.filter((e: Json) => e.id === id);
        content(portable).eventChains = [];
        scenario(portable).startingCashCents = 1_000_000;
      });
      for (let week = 0; week < 20 && player.kind.pendingEventResponses.length === 0; week++) player.endWeek();
      const [pending] = player.kind.pendingEventResponses;
      expect(pending?.eventId).toBe(id);
      expect(pending?.availableChoiceIds).toHaveLength(2);
    },
  );
});

describe("purchases with their own events (design/41 O25)", () => {
  it("has at least three items that each gate an event which cannot fire without them", () => {
    const gating = content(published()).events
      .map((e: Json) => e.conditions.exists)
      .filter((q: Json) => q?.collection === "player.inventory")
      .map((q: Json) => q.where.value);
    expect(new Set(gating).size).toBeGreaterThanOrEqual(3);
  });

  it.each([
    ["event-car-breakdown", "item-used-bicycle"],
    ["event-pigeon-territorial-dispute", "item-used-bicycle"],
    ["event-neon-sign-misunderstanding", "item-novelty-neon-sign"],
    ["event-microwave-objects", "item-microwave"],
  ])("fires %s only for an owner of %s", (id, item) => {
    const fires = (owned: boolean) => {
      const player = new Player("a", (portable) => {
        content(portable).events = content(portable).events.filter((e: Json) => e.id === id);
        content(portable).eventChains = [];
        scenario(portable).startingCashCents = 1_000_000;
        scenario(portable).startingInventory = owned ? [{ definitionId: item, quantity: 1 }] : [];
      });
      let seen = false;
      for (let week = 0; week < 20 && !seen && !player.over; week++) {
        const result = player.submit("end_week");
        expect(result.ok).toBe(true);
        player.arrived();
        seen = player.kind.pendingEventResponses.some((p) => p.eventId === id)
          || JSON.stringify(player.kind).includes(id);
      }
      return seen;
    };
    expect([fires(true), fires(false)]).toEqual([true, false]);
  });
});

describe("theft and borrowing", () => {
  it("O14: gives every theft a way to soften it", () => {
    const thefts = content(published()).events.filter((e: Json) => e.category === "crime");
    expect(thefts.length).toBeGreaterThan(0);
    for (const theft of thefts) expect(theft.choices?.length, theft.id).toBeGreaterThanOrEqual(2);
  });

  it("asks to borrow nothing the player may not own", () => {
    const portable = published();
    const text = Object.entries(portable.strings as Record<string, string>)
      .filter(([key]) => key.startsWith("stable-life.event.neighbor-borrows-again."));
    expect(text.length).toBeGreaterThan(0);
    for (const [key, line] of text) expect(line, key).not.toMatch(/toolkit/i);
  });
});

describe("job requirements", () => {
  /** Skill rewards raise a skill to their value, so the best single reward is the ceiling. */
  it("can every one be met with the content that exists, to apply and to be promoted", () => {
    const { jobs, courses, items, backgrounds } = content(published());
    const ceiling = (skill: string) => Math.max(0, ...backgrounds.map((b: Json) => b.startingSkills?.[skill] ?? 0), ...courses
      .flatMap((c: Json) => c.rewards)
      .filter((r: Json) => r.type === "skill" && r.target === skill).map((r: Json) => r.value));
    const reachable = (requirement: Json): boolean => {
      if (requirement.type === "skill") {
        const { field, operator, value } = requirement.condition;
        return operator === "greater_or_equal" && ceiling(field.replace("player.skills.", "")) >= value;
      }
      if (requirement.type === "item") {
        const wanted = requirement.condition.exists.where.value;
        return items.some((i: Json) => i.id === wanted && i.purchasePriceCents !== undefined);
      }
      return false; // A kind of requirement this test does not know has not been shown reachable.
    };
    const unreachable = jobs.flatMap((job: Json) => [
      ...job.requirements.map((r: Json) => [job.id, r]),
      ...job.promotionPaths.flatMap((path: Json) => path.requirements.map((r: Json) => [`${job.id} to ${path.toJobId}`, r])),
    ]).filter(([, r]: Json) => !reachable(r)).map(([where, r]: Json) => `${where}: ${JSON.stringify(r.condition)}`);
    expect(unreachable).toEqual([]);
  });
});

describe("the top-paid job", () => {
  it("asks for more skill than any job below it, at a level a course can give, and can say no", () => {
    const { jobs, courses } = content(published());
    const skillNeeded = (job: Json) => Math.max(0, ...job.requirements
      .filter((r: Json) => r.type === "skill").map((r: Json) => r.condition.value));
    const [top, ...rest] = [...jobs].sort((a: Json, b: Json) =>
      b.compensation.baseWeeklyPayCents - a.compensation.baseWeeklyPayCents);
    expect(top.id).toBe("job-wifi-scapegoat");
    for (const job of rest) expect(skillNeeded(top), job.id).toBeGreaterThan(skillNeeded(job));
    const taught = courses.flatMap((c: Json) => c.rewards)
      .filter((r: Json) => r.type === "skill" && r.target === top.hiringCheck.skill).map((r: Json) => r.value);
    expect(Math.max(...taught)).toBeGreaterThanOrEqual(skillNeeded(top));
    expect(top.hiringCheck.difficulty).toBeGreaterThan(skillNeeded(top));
    // Being promoted into it asks no less than applying.
    const promotions = rest.flatMap((job: Json) => job.promotionPaths).filter((p: Json) => p.toJobId === top.id);
    for (const path of promotions) expect(skillNeeded(path)).toBe(skillNeeded(top));
  });
});

describe("reward values", () => {
  /** One valid and one bad form of each reward type. */
  const rewards: [string, Json, Json][] = [
    ["money", { value: 100 }, { value: 1.5 }],
    ["skill", { target: "cooking", value: 30 }, { target: "player.skills.cooking", value: 30 }],
    ["attribute", { target: "intelligence", value: 5 }, { target: "cunning", value: 5 }],
    ["reputation", { target: "employability", value: 3 }, { target: "employability", value: 0.5 }],
    ["relationship", { target: "npc-old-friend", value: 2 }, { target: "npc-nobody", value: 2 }],
    ["item", { target: "item-work-uniform", value: 1 }, { target: "item-work-uniform", value: 0 }],
    ["credential", { target: "course-high-school-equivalency" }, { target: "course-high-school-equivalency", value: "none" }],
    ["opportunity", { target: "opportunity-focus-group" }, { target: "opportunity-nothing" }],
    ["unlock_location", { target: "bank" }, { target: "nowhere" }],
    ["unlock_course", { target: "course-high-school-equivalency" }, { target: "course-nothing" }],
    ["flag", { target: "greeted", value: true }, { target: "greeted", value: 1 }],
    ["counter", { target: "greetings", value: 1 }, { target: "greetings", value: 1.5 }],
    [
      "modifier",
      { value: { target: "player.needs.stress", operation: "add", value: 1, sourceId: "s" } },
      { value: { target: "player.needs.stress", operation: "raise", value: 1, sourceId: "s" } },
    ],
  ];

  const sources: [string, (portable: Published, reward: Json) => void][] = [
    ["an event", (p, r) => content(p).events.find((e: Json) => e.automaticOutcome).automaticOutcome.rewards.push(r)],
    ["an accepted offer", (p, r) => { content(p).opportunities[0].acceptRewards = [r]; }],
    ["a course", (p, r) => content(p).courses[0].rewards.push(r)],
    ["a goal", (p, r) => { content(p).goals[0].rewards = [r]; }],
  ];

  it.each(rewards)("RW1: accepts a good %s reward and rejects a bad one, from each source", (type, good, bad) => {
    for (const [source, add] of sources) {
      const check = (reward: Json) => {
        const portable = published();
        add(portable, { type, ...reward });
        return register(portable);
      };
      expect(check(good).errors, source).toEqual([]);
      expect(check(bad).ok, source).toBe(false);
    }
  });

  it("RW2: keeps two modifiers from one source apart, the same way on replay", () => {
    const twice = (portable: Published) => {
      const event = content(portable).events.find((e: Json) => e.automaticOutcome && !e.chainId);
      const modifier = (value: number) =>
        ({ type: "modifier", value: { target: "player.needs.stress", operation: "add", value, sourceId: event.id } });
      event.automaticOutcome.rewards = [modifier(1), modifier(2)];
      event.conditions = { all: [] };
      content(portable).events = [event];
      content(portable).eventChains = [];
    };
    const play = () => {
      const player = new Player("a", twice);
      for (let week = 0; week < 6 && player.kind.activeEffects.length < 2; week++) player.answer().endWeek();
      return player.kind.activeEffects.filter((e) => e.sourceKind === "system").map((e) => e.id);
    };
    const ids = play();
    expect(ids.length).toBeGreaterThanOrEqual(2);
    expect(new Set(ids).size).toBe(ids.length);
    expect(play()).toEqual(ids);
  });
});
