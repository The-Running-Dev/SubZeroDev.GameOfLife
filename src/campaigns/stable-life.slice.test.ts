/**
 * The first-slice checks of `design/40-initial-release.md` §7, played through the engine's public
 * calls. The seeds named below are ones the scripted players are known to win; the same seed
 * always plays the same year, so a change in balance shows up here.
 */

import { describe, expect, it } from "vitest";
import type { StateChange } from "@the-running-dev/game-engine";

import { CLERICAL, FOOD_SERVICE, Player, unlimited, playWeek, published, type CareerPath } from "./stable-life.player.js";

const resolution = (player: Player) => player.kind.resolution?.resolution;

function playYear(path: CareerPath, seed: string): Player {
  const player = new Player(seed);
  while (!player.over) playWeek(player, path);
  return player;
}

/** Ends the week and returns what the engine said changed. */
function endWeekChanges(player: Player): StateChange[] {
  const result = player.submit("end_week");
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  player.arrived();
  return result.changes;
}

function refused(player: Player, actionType: string, targetId?: string, extra: Record<string, string | number> = {}) {
  const before = player.kind.plan;
  const result = player.submit("plan.add", { actionType, ...(targetId ? { targetId } : {}), ...extra });
  expect(player.kind.plan).toEqual(before);
  return result.ok ? "accepted" : result.errors[0]?.code;
}

describe("scripted players can win", () => {
  const wins: [string, CareerPath, string[]][] = [
    ["food service", FOOD_SERVICE, ["two", "three", "five", "seven"]],
    ["clerical", CLERICAL, ["two", "four", "seven", "eleven"]],
  ];

  it.each(wins)("by way of %s, on several seeds", (_name, path, seeds) => {
    for (const seed of seeds) {
      const player = playYear(path, seed);
      expect(resolution(player), seed).toBe("goals_met");
      expect(player.kind.player.career.highestTierAchieved, seed).not.toBe("entry");
      expect(player.kind.player.education.credentials.map((c) => c.level), seed).toContain("certificate");
      expect(player.cash, seed).toBeGreaterThanOrEqual(200_000);
      expect(player.kind.player.finances.debtCents, seed).toBe(0);
    }
  });
});

describe("the year can be lost, and not gamed", () => {
  const SEEDS = ["one", "two", "three"];

  it("is lost at week 52 by a worker who never studies", () => {
    for (const seed of SEEDS) {
      const player = new Player(seed);
      while (!player.over) playWeek(player, FOOD_SERVICE, { study: false });
      expect(resolution(player), seed).toBe("week_limit_reached");
    }
  });

  it.each([
    ["borrow_money", "bank", undefined, { amountCents: 50_000 }],
    ["rest", "home", undefined, {}],
    ["exercise", "recreation-area", undefined, {}],
    ["socialize", "recreation-area", "npc-old-friend", {}],
    ["search_for_work", "employment-office", undefined, {}],
  ] as const)("is not won by repeating %s", (actionType, location, target, extra) => {
    for (const seed of SEEDS) {
      const player = new Player(seed);
      while (!player.over) {
        player.answer();
        if (player.reach(location)) for (let n = 0; n < 14 && player.offer(actionType, target, extra); n++);
        player.endWeek();
      }
      expect(resolution(player), seed).not.toBe("goals_met");
    }
  });
});

describe("what the campaign says about itself", () => {
  it("is a challenge, not Classic mode, while there is no rival", () => {
    expect(published().campaign.content).toMatchObject({ scenarios: [{ mode: "challenge" }] });
  });

  it("states the cash a player really starts with", () => {
    const { strings } = published();
    expect(new Player().cash).toBe(35_000);
    expect(Object.values(strings).filter((text) => /two hundred/i.test(text))).toEqual([]);
  });
});

describe("exhaustion costs a week of work and leaves a way out", () => {
  it("keeps enough of the week free to get home and rest, for a worker who never has", () => {
    for (const seed of ["a", "b", "c", "d", "e"]) {
      const player = new Player(seed).hire("job-dishwasher");
      while (player.kind.player.needs.energy > 0 && !player.over) player.shift();
      expect(player.kind.player.needs.energy, seed).toBe(0);
      player.answer().goTo("home").plan("rest").endWeek();
      expect(player.kind.player.needs.energy, seed).toBeGreaterThan(0);
      expect(player.job, seed).toBe("job-dishwasher");
    }
  });
});

describe("money, goods and the room", () => {
  it("leaves a player who looks for work at once out of arrears", () => {
    const player = new Player().goTo("employment-office").plan("search_for_work")
      .plan("apply_for_job", "job-dishwasher").endWeek();
    player.answer().goTo("market").plan("shop", "item-groceries-basic").endWeek();
    expect(player.kind.player.housing.overdueRentCents).toBe(0);
    player.answer().goTo("workplace").plan("work").endWeek();
    expect(player.kind.player.housing.overdueRentCents).toBe(0);
  });

  it("consumes one grocery item a week", () => {
    const player = new Player().goTo("market").plan("shop", "item-groceries-basic").plan("shop", "item-groceries-basic");
    player.endWeek();
    const held = () => player.kind.player.inventory.filter((i) => i.definitionId.startsWith("item-groceries"))
      .reduce((sum, i) => sum + i.quantity, 0);
    expect(held()).toBe(2);
    player.answer().endWeek();
    expect(held()).toBe(1);
    expect(player.kind.player.needs.satiety).toBeGreaterThan(50);
  });

  it("maintains an owned bicycle, for money and time", () => {
    const player = new Player().goTo("market").plan("shop", "item-used-bicycle").endWeek();
    const bicycle = player.kind.player.inventory.find((i) => i.definitionId === "item-used-bicycle")!;
    player.answer().goTo("home").plan("maintain_item", bicycle.instanceId);
    expect(player.view.planning.entries.at(-1)).toMatchObject({ timeCost: 1, moneyCostCents: 1_500 });
    const paid = endWeekChanges(player).filter((c) => c.path === "player.finances.cashCents").map((c) => c.value);
    expect(paid).toContain(1_500);
  });

  it("lends, charges interest and takes repayment", () => {
    const player = new Player("playthrough", unlimited).goTo("bank").plan("borrow_money", undefined, { amountCents: 10_000 });
    const cash = player.cash;
    player.endWeek();
    // The loan arrives and the rent leaves in the same week.
    expect(player.cash).toBe(cash + 10_000 - 12_800);
    const owed = player.kind.player.finances.debtCents;
    expect(owed).toBeGreaterThanOrEqual(10_000);
    player.answer().endWeek();
    expect(player.kind.player.finances.debtCents).toBeGreaterThan(owed);
    const before = player.kind.player.finances.debtCents;
    player.answer().goTo("bank").plan("repay_debt", undefined, { amountCents: 5_000 }).endWeek();
    expect(player.kind.player.finances.debtCents).toBeLessThan(before);
  });

  it("puts missed rent into arrears, lets it be paid, and evicts a tenant who never does", () => {
    const payer = new Player("playthrough", unlimited).goTo("bank").plan("borrow_money", undefined, { amountCents: 100_000 });
    payer.endWeek();
    const idle = new Player();
    for (let week = 0; week < 3; week++) idle.answer().endWeek();
    expect(idle.kind.player.housing.overdueRentCents).toBeGreaterThan(0);

    const late = new Player("playthrough", unlimited).answer().endWeek().answer().endWeek().answer().endWeek();
    late.goTo("bank").plan("borrow_money", undefined, { amountCents: 100_000 }).plan("pay_bills").endWeek();
    expect(late.kind.player.housing.overdueRentCents).toBe(0);

    while (!idle.over) idle.answer().endWeek();
    expect(idle.kind.player.housing.evictionStage).toBe("evicted");
    expect(resolution(idle)).toBe("failed");
  });
});

describe("what cannot be done is refused when it is planned", () => {
  it("refuses the wrong place, the missing job, the unaffordable and the overbooked", () => {
    const player = new Player();
    expect(refused(player, "shop", "item-groceries-basic")).toBe("wrong_location");
    expect(refused(player, "eat")).toBe("wrong_location");
    player.goTo("workplace");
    expect(refused(player, "work")).not.toBe("accepted");
    player.goTo("market").plan("shop", "item-basic-computer");
    expect(refused(player, "shop", "item-washing-machine")).toBe("insufficient_funds");
    const rich = new Player().goTo("home");
    for (let i = 0; i < 14; i++) rich.plan("rest");
    expect(refused(rich, "rest")).toBe("insufficient_time");
  });

  it("charges what it previewed", () => {
    const player = new Player().hire("job-dishwasher").workWeek().workWeek().answer();
    player.goTo("market").plan("shop", "item-groceries-basic").goTo("workplace").plan("work");
    const { entries, forecast, plannedTimeUnits } = player.view.planning;
    expect(plannedTimeUnits).toBe(entries.reduce((sum, e) => sum + e.timeCost, 0));
    const changes = endWeekChanges(player);
    const moved = (reason: string) => changes.filter((c) => c.reason === reason && c.path === "player.finances.cashCents")
      .reduce((sum, c) => sum + (c.value as number), 0);
    expect(moved("wage_payment")).toBe(forecast!.wageCents);
    expect(moved("rent_charged")).toBe(forecast!.housingChargeCents);
    expect(entries.find((e) => e.actionType === "shop")?.moneyCostCents).toBe(4_500);
  });
});

describe("events, rewards and opportunities change the state", () => {
  it("leaves a different player behind for the costly choice of an event than for the free one", () => {
    let compared = 0;
    for (const seed of ["one", "two", "three", "four", "five"]) {
      const arrive = () => {
        const player = new Player(seed).hire("job-dishwasher");
        while (!player.over && player.kind.pendingEventResponses.length === 0) player.workWeek();
        return player;
      };
      const costly = arrive();
      const free = arrive();
      const pending = costly.kind.pendingEventResponses[0];
      if (!pending || !costly.offer("respond_to_event", pending.id, { choiceId: pending.availableChoiceIds[0]! })) continue;
      free.answer();
      endWeekChanges(costly.answer());
      endWeekChanges(free);
      expect(costly.kind.player, `${seed} ${pending.eventId}`).not.toEqual(free.kind.player);
      compared++;
    }
    expect(compared).toBeGreaterThan(0);
  });

  it("pays out an accepted opportunity", () => {
    let paid = false;
    for (const seed of ["one", "two", "three", "four", "five", "six", "seven", "eight"]) {
      const player = new Player(seed).hire("job-dishwasher");
      while (!player.over && !paid) {
        const offer = player.kind.activeOpportunities.find((o) =>
          o.definitionId === "opportunity-focus-group" || o.definitionId === "opportunity-market-stall");
        if (offer) {
          player.answer().plan("accept_opportunity", offer.id);
          const changes = endWeekChanges(player);
          paid = changes.some((c) => c.reason === "reward_granted" && c.path === "player.finances.cashCents");
          expect(paid, seed).toBe(true);
        } else player.workWeek();
      }
      if (paid) break;
    }
    expect(paid).toBe(true);
  });
});

describe("every change is accounted for", () => {
  it("has a reason, and cash and needs equal what the changes add up to", () => {
    const player = new Player("eight");
    const read = (path: string) => path.split(".").reduce<unknown>((at, key) => (at as Record<string, unknown>)[key], player.kind);
    const watched = /^player\.(needs\.\w+|finances\.cashCents)$/;
    const submit = player.submit.bind(player);
    let checked = 0;
    player.submit = (actionId, params) => {
      const before = player.kind;
      const result = submit(actionId, params);
      if (actionId !== "end_week" || !result.ok) return result;
      const running = new Map<string, number>();
      for (const change of result.changes) {
        expect(change.reason, change.path).toBeTruthy();
        if (!watched.test(change.path)) continue;
        const start = running.get(change.path)
          ?? change.path.split(".").reduce<unknown>((at, key) => (at as Record<string, unknown>)[key], before) as number;
        expect(change.previous, `${change.path} ${change.reason}`).toBe(start);
        const value = change.value as number;
        running.set(change.path, change.op === "set" ? value : change.op === "increment" ? start + value : start - value);
      }
      for (const path of [...Object.keys(before.player.needs).map((n) => `player.needs.${n}`), "player.finances.cashCents"]) {
        const was = path.split(".").reduce<unknown>((at, key) => (at as Record<string, unknown>)[key], before);
        expect(read(path), path).toBe(running.get(path) ?? was);
        checked++;
      }
      return result;
    };
    while (!player.over) playWeek(player, FOOD_SERVICE);
    expect(checked).toBeGreaterThan(100);
  });
});

describe("saving part-way through a week", () => {
  it("restores the plan and continues byte for byte", () => {
    for (const seed of ["one", "two", "three"]) {
      const finish = (player: Player) => {
        player.plan("work").endWeek();
        for (let week = 0; week < 6; week++) player.workWeek();
        return player.engine.serialize(player.state);
      };
      const start = () => new Player(seed).hire("job-dishwasher").answer().goTo("workplace");

      const resumed = start();
      const loaded = resumed.engine.deserialize(resumed.engine.serialize(resumed.state));
      if (!loaded.ok || !loaded.value) throw new Error(JSON.stringify(loaded.errors));
      expect(loaded.value).toEqual(resumed.state);
      resumed.state = loaded.value;
      expect(finish(resumed), seed).toBe(finish(start()));
    }
  });
});
