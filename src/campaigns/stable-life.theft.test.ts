/**
 * Thefts, on copies of the published campaign cut down until the theft is the only money moving.
 * The expected figures are written here from the choice table ($20 taken, reporting keeps the loss
 * to $8), not read from the content.
 */

import { describe, expect, it } from "vitest";

import { FOOD_SERVICE, Player, playWeek, published, type Published } from "./stable-life.player.js";

/* The portable form is plain JSON; a fixture edits it as data. */
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const content = (portable: Published) => portable.campaign.content as unknown as Json;

const PICKPOCKET = "event-pickpocketed";
const MUGGING = "event-mugging-attempt";

interface Fixture {
  cash: number;
  events?: string[];
  weekLimit?: number;
  change?: (content: Json) => void;
}

function quiet({ cash, events = [PICKPOCKET], weekLimit, change }: Fixture) {
  return (portable: Published) => {
    const c = content(portable);
    c.events = c.events.filter((e: Json) => events.includes(e.id));
    c.eventChains = [];
    for (const home of c.housing) Object.assign(home, { weeklyCostCents: 0, utilitiesCents: 0, transportCents: 0 });
    Object.assign(c.scenarios[0], { startingCashCents: cash, ...(weekLimit ? { weekLimit } : {}) });
    change?.(c);
  };
}

/** A game whose first week has just ended, with the given events the only ones there are. */
const robbed = (fixture: Fixture, seed = "a") => new Player(seed, quiet(fixture)).endWeek();
const pendings = (player: Player) => player.kind.pendingEventResponses;
const stress = (player: Player) => player.kind.player.needs.stress;
const reply = (player: Player, eventId: string, choiceId: string) => {
  const pending = pendings(player).find((p) => p.eventId === eventId)!;
  return player.plan("respond_to_event", pending.id, { choiceId });
};
const option = (player: Player, choiceId: string) =>
  player.view.planning.options.find((o) => o.actionType === "respond_to_event" && o.choiceId === choiceId)!;
const answerOf = (player: Player) => player.view.planning.entries.find((e) => e.actionType === "respond_to_event")!.answer!;

/** The same two weeks with nothing stolen, for what a week does to stress by itself. */
const undisturbed = (cash: number) => new Player("a", quiet({ cash, events: [] })).endWeek().endWeek();

/** cash at the theft, amount taken, amount reporting gets back */
const AT: [number, number, number][] = [
  [1, 1, 0],
  [500, 500, 0],
  [799, 799, 0],
  [800, 800, 0],
  [801, 801, 1],
  [1500, 1500, 700],
  [1999, 1999, 1199],
  [2000, 2000, 1200],
  [5000, 2000, 1200],
];

describe("a pickpocket", () => {
  it.each(AT)("with %i cents takes %i as it happens, and reporting returns %i", (cash, taken, back) => {
    const reported = robbed({ cash });
    expect(reported.cash).toBe(cash - taken);
    expect(pendings(reported)).toMatchObject([{ eventId: PICKPOCKET, takenCents: taken }]);
    reply(reported, PICKPOCKET, "report-it").endWeek();
    expect(reported.cash).toBe(cash - taken + back);
    expect(cash - reported.cash).toBe(Math.min(cash, 800));

    const written = reply(robbed({ cash }), PICKPOCKET, "write-it-off").endWeek();
    expect(written.cash).toBe(cash - taken);

    const calm = undisturbed(cash);
    expect(stress(reported) - stress(calm)).toBe(4);
    expect(stress(written) - stress(calm)).toBe(8);
    expect(pendings(reported)).toEqual([]);
    expect(pendings(written)).toEqual([]);
  });

  it("does not happen to an empty pocket", () => {
    const player = robbed({ cash: 0 });
    expect(pendings(player)).toEqual([]);
    expect(player.cash).toBe(0);
  });

  it("recovers the same whatever is earned or spent afterwards", () => {
    const fixture = {
      cash: 5_000,
      change: (c: Json) => Object.assign(c.scenarios[0], {
        startingInventory: [{ definitionId: "item-used-bicycle", quantity: 1 }],
      }),
    };
    // Spent on food, or added to by selling the bicycle: the report returns the same $12.
    const spend = (player: Player) => {
      player.goTo("market");
      player.plan("shop", "item-groceries-poor");
    };
    const sell = (player: Player) => {
      player.goTo("market").plan("sell_item", player.kind.player.inventory[0]!.instanceId);
    };
    const after = (then: (player: Player) => void, choiceId: string) => {
      const player = robbed(fixture);
      reply(player, PICKPOCKET, choiceId);
      then(player);
      return player.endWeek().cash;
    };
    for (const then of [spend, sell]) {
      expect(after(then, "report-it") - after(then, "write-it-off")).toBe(1_200);
    }
    expect(after(spend, "write-it-off")).toBeLessThan(3_000);
    expect(after(sell, "write-it-off")).toBeGreaterThan(3_000);
  });

  it("is answered once: a second or unknown answer is refused and nothing is paid twice", () => {
    const player = robbed({ cash: 5_000 });
    const [pending] = pendings(player);
    expect(player.offer("respond_to_event", pending!.id, { choiceId: "no-such-choice" })).toBe(false);
    reply(player, PICKPOCKET, "report-it");
    expect(player.offer("respond_to_event", pending!.id, { choiceId: "report-it" })).toBe(false);
    expect(player.offer("respond_to_event", pending!.id, { choiceId: "write-it-off" })).toBe(false);
    player.endWeek();
    expect(player.cash).toBe(4_200);
    expect(player.offer("respond_to_event", pending!.id, { choiceId: "report-it" })).toBe(false);
    player.endWeek();
    expect(player.cash).toBe(4_200);
  });

  it("blocks the week until answered, and a refused week changes nothing", () => {
    const player = robbed({ cash: 5_000 });
    const before = structuredClone(player.kind);
    expect(player.tryEndWeek().ok).toBe(false);
    expect(player.kind).toEqual(before);
    expect(option(player, "write-it-off").available).toBe(true);
  });

  it("can be written off with nothing left in cash", () => {
    const player = robbed({ cash: 500 });
    expect(player.cash).toBe(0);
    expect(option(player, "write-it-off")).toMatchObject({ available: true, moneyCostCents: 0, timeCost: 0 });
    reply(player, PICKPOCKET, "write-it-off").endWeek();
    expect(player.cash).toBe(0);
  });
});

describe("what each answer shows before it is chosen", () => {
  it.each(AT)("with %i cents shows %i taken and %i to recover", (cash, taken, back) => {
    const player = robbed({ cash });
    for (const [choiceId, timeCost, off, recovered] of [["report-it", 1, 4, back], ["write-it-off", 0, 0, 0]] as const) {
      const shown = option(player, choiceId);
      expect(shown).toMatchObject({ available: true, moneyCostCents: 0, timeCost });
      expect(shown.answer!.takenCents).toBe(taken);
      expect(shown.answer!.results).toEqual([]);
      expect(shown.answer!.sure.filter((e) => e.kind !== "need")).toEqual(
        recovered ? [{ kind: "recovery", target: "player.finances.cashCents", operation: "add", value: recovered }] : [],
      );
      expect(shown.answer!.sure.filter((e) => e.kind === "need").map((e) => [e.operation, e.value]))
        .toEqual(off ? [["subtract", off]] : []);
    }
    const offered = option(player, "report-it").answer;
    reply(player, PICKPOCKET, "report-it");
    expect(answerOf(player)).toEqual(offered);
  });
});

describe("two thefts in one week", () => {
  /** A mugging already due, so it and the pickpocket both fire in week 1. */
  function twice(seed: string, cash: number) {
    const player = new Player(seed, quiet({ cash, events: [PICKPOCKET, MUGGING] }));
    player.kind.scheduledEvents.push({ id: "due", eventId: MUGGING, scheduledWeek: 1, createdWeek: 1 });
    // The drawn event may be the mugging again; only a seed that draws the other one is of use.
    return player.endWeek();
  }
  const seeds = Array.from({ length: 80 }, (_, i) => `two-${i}`)
    .filter((seed) => pendings(twice(seed, 4_000)).some((p) => p.eventId === PICKPOCKET));

  it("takes the second from what the first left, and settles each on its own amount", () => {
    expect(seeds.length).toBeGreaterThan(5);
    const outcomes = new Set<number>();
    for (const seed of seeds) {
      const player = twice(seed, 4_000);
      expect(pendings(player).map((p) => [p.eventId, p.takenCents])).toEqual([[MUGGING, 3_000], [PICKPOCKET, 1_000]]);
      expect(player.cash).toBe(0);
      reply(player, PICKPOCKET, "report-it");
      reply(player, MUGGING, "run-away").endWeek();
      // The report returns $2 of the $10; a run that succeeds returns the $30.
      expect([200, 3_200]).toContain(player.cash);
      outcomes.add(player.cash);
      expect(pendings(player)).toEqual([]);
    }
    expect([...outcomes].sort((x, y) => x - y)).toEqual([200, 3_200]);
  });

  it("returns nothing for handing the wallet over, and takes no more", () => {
    const player = twice(seeds[0]!, 10_000);
    expect(player.cash).toBe(5_000);
    reply(player, PICKPOCKET, "write-it-off");
    reply(player, MUGGING, "hand-over-wallet").endWeek();
    expect(player.cash).toBe(5_000);
  });
});

describe("a mugging", () => {
  it.each([[500, 500], [3_000, 3_000], [9_000, 3_000]])("with %i cents takes %i, and a good run returns it", (cash, taken) => {
    const results = new Set<number>();
    for (let n = 0; n < 40; n++) {
      const player = robbed({ cash, events: [MUGGING] }, `run-${n}`);
      expect(player.cash).toBe(cash - taken);
      const calm = undisturbed(cash);
      const shown = option(player, "run-away").answer!;
      expect(shown.results.map((r) => [r.result, r.effects.filter((e) => e.kind === "recovery").map((e) => e.value)]))
        .toEqual([["success", [taken]], ["failure", []]]);
      reply(player, MUGGING, "run-away").endWeek();
      expect([cash - taken, cash]).toContain(player.cash);
      if (player.cash === cash) expect(stress(player)).toBe(stress(calm));
      else expect(stress(player) - stress(calm)).toBe(10);
      results.add(player.cash);
    }
    expect(results.size).toBe(2);
  });

  it("is one of the two thefts covered here, so a third needs its own cases", () => {
    expect(content(published()).events.filter((e: Json) => e.category === "crime").map((e: Json) => e.id).sort())
      .toEqual([MUGGING, PICKPOCKET]);
  });
});

describe("a theft as the game ends", () => {
  const goal = (cents: number) => (c: Json) => {
    c.goals[0].conditions = { field: "player.finances.cashCents", operator: "greater_or_equal", value: cents };
  };

  it("stands in the last week, stress and all, with nothing left to answer", () => {
    const player = robbed({ cash: 5_000, weekLimit: 1 });
    expect(player.kind.resolution?.resolution).toBe("week_limit_reached");
    expect(player.cash).toBe(3_000);
    expect(stress(player) - stress(new Player("a", quiet({ cash: 5_000, events: [], weekLimit: 1 })).endWeek())).toBe(8);
    expect(pendings(player)).toEqual([]);
  });

  it("happens in week 52 of a full year too", () => {
    const player = new Player("a", quiet({
      cash: 5_000,
      change: (c) => {
        c.events[0].conditions = { field: "calendar.currentWeek", operator: "equals", value: 52 };
        // Nobody eats in this fixture, so the needs are held still for the year.
        c.needDriftPerWeek = {};
        c.goals[0].failureConditions = { field: "player.needs.health", operator: "less_than", value: 0 };
      },
    }));
    while (!player.over) player.answer().endWeek();
    expect(player.kind.calendar.currentWeek).toBeGreaterThanOrEqual(52);
    expect(player.kind.resolution?.resolution).toBe("week_limit_reached");
    expect(player.cash).toBe(3_000);
    expect(pendings(player)).toEqual([]);
  });

  it("is counted before a winning week is judged", () => {
    const player = robbed({ cash: 12_000, change: goal(10_000) });
    expect(player.kind.resolution?.resolution).toBe("goals_met");
    expect(player.cash).toBe(10_000);
    expect(pendings(player)).toEqual([]);
  });

  it("can stop a win, which reporting then earns back", () => {
    const player = robbed({ cash: 11_500, change: goal(10_000) });
    expect(player.over).toBe(false);
    expect(player.cash).toBe(9_500);
    reply(player, PICKPOCKET, "report-it").endWeek();
    expect(player.cash).toBe(10_700);
    expect(player.kind.resolution?.resolution).toBe("goals_met");
  });

  it("can bring on a failure, which leaves nothing to answer", () => {
    const player = robbed({
      cash: 1_500,
      change: (c) => { c.goals[0].failureConditions = { field: "player.finances.cashCents", operator: "less_than", value: 100 }; },
    });
    expect(player.kind.resolution?.resolution).toBe("failed");
    expect(player.cash).toBe(0);
    expect(pendings(player)).toEqual([]);
  });

  it("leaves no theft unanswered at the end of played games", () => {
    for (let n = 0; n < 30; n++) {
      const player = new Player(`end-${n}`);
      while (!player.over) playWeek(player, FOOD_SERVICE, { study: n % 2 === 0 });
      expect(pendings(player).filter((p) => p.takenCents !== undefined), `end-${n}`).toEqual([]);
    }
  }, 120_000);
});

describe("saving around a theft", () => {
  const reload = (player: Player) => {
    const loaded = player.engine.deserialize(player.engine.serialize(player.state));
    expect(loaded.ok).toBe(true);
    player.state = loaded.value!;
    return player;
  };

  it("comes out the same reloaded after the theft, after planning, and after settling", () => {
    const run = (between: (player: Player) => unknown) => {
      const player = robbed({ cash: 5_000 });
      between(player);
      reply(player, PICKPOCKET, "report-it");
      between(player);
      player.endWeek();
      between(player);
      return player.endWeek();
    };
    const straight = run(() => undefined);
    const reloaded = run(reload);
    expect(reloaded.cash).toBe(4_200);
    expect(reloaded.kind).toEqual(straight.kind);
    expect(run(() => undefined).kind).toEqual(straight.kind);
  });
});

describe("the microwave", () => {
  it.each([["get-it-fixed", 2_000], ["put-up-with-it", 0]] as const)("is settled by %s", (choiceId, paid) => {
    const player = robbed({
      cash: 5_000,
      events: ["event-microwave-objects"],
      change: (c) => Object.assign(c.scenarios[0], { startingInventory: [{ definitionId: "item-microwave", quantity: 1 }] }),
    });
    reply(player, "event-microwave-objects", choiceId).endWeek();
    expect(player.cash).toBe(5_000 - paid);
    expect(pendings(player)).toEqual([]);
  });
});
