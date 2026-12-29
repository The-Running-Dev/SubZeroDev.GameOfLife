/** The debt limit, on the published campaign: half of the last four weeks' wages, less the debt. */

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { host } from "./stable-life.host.js";
import { FOOD_SERVICE, Player, playWeek } from "./stable-life.player.js";

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const standing = (player: Player) => (player.view.planning as Json).borrowing;
const borrow = (player: Player, amountCents: number) => player.submit("plan.add", { actionType: "borrow_money", amountCents });

function atBank(weeks = 0): Player {
  const player = new Player("a");
  for (let week = 0; week < weeks; week++) playWeek(player, FOOD_SERVICE, { study: false });
  player.answer().goTo("bank");
  return player;
}

describe("borrowing", () => {
  it("lends nothing to someone who has not been paid", () => {
    const player = atBank();
    expect(standing(player)).toMatchObject({ limitCents: 0, availableCents: 0 });
    const refused = borrow(player, 1);
    expect(refused.ok ? "accepted" : refused.errors[0]?.code).toBe("credit_limit_reached");
  });

  it("lends half of the last four weeks' wages, once", () => {
    const player = atBank(8);
    const { limitCents, availableCents, recentPayCents } = standing(player);
    expect(recentPayCents).toHaveLength(4);
    expect(limitCents).toBe(Math.floor(recentPayCents.reduce((sum: number, c: number) => sum + c, 0) / 2));
    expect(availableCents).toBe(limitCents);
    expect(availableCents).toBeGreaterThan(0);
    expect(borrow(player, availableCents + 1).ok).toBe(false);
    expect(borrow(player, availableCents).ok).toBe(true);
    expect(borrow(player, 1).ok).toBe(false);
  });

  it("stops lending four weeks after the last wage", () => {
    const player = atBank(8);
    player.goTo("home");
    for (let week = 0; week < 4; week++) player.answer().endWeek();
    expect(player.over).toBe(false);
    expect(standing(player).limitCents).toBe(0);
  });

  it("still evicts a player who never works and borrows all there is", () => {
    const player = new Player("a");
    while (!player.over) {
      player.answer();
      if (player.reach("bank") && standing(player).availableCents > 0) borrow(player, standing(player).availableCents);
      player.endWeek();
    }
    expect(player.kind.player.housing.evictionStage).toBe("evicted");
  });
});

const debt = (player: Player) => player.kind.player.finances.debtCents;
const agrees = (player: Player) => {
  const { limitCents, availableCents } = standing(player);
  expect(availableCents).toBe(Math.max(0, limitCents - debt(player)));
  return availableCents as number;
};

describe("credit as the weeks change", () => {
  it("shrinks by what is owed, interest included, and grows again when it is repaid", () => {
    const player = atBank(8);
    borrow(player, Math.floor(agrees(player) / 2));
    const owedBefore = debt(player);
    player.endWeek().answer().endWeek().answer().goTo("bank");
    const owed = debt(player);
    expect(owed).toBeGreaterThan(owedBefore);
    const left = agrees(player);
    const repay = Math.min(owed, player.cash);
    expect(repay).toBeGreaterThan(0);
    expect(player.submit("plan.add", { actionType: "repay_debt", amountCents: repay }).ok).toBe(true);
    player.endWeek().answer().goTo("bank");
    expect(debt(player)).toBeLessThan(owed);
    expect(agrees(player)).toBeGreaterThanOrEqual(left);
  });

  it("falls week by week once the work stops, to nothing after four", () => {
    const player = atBank(8);
    player.goTo("home");
    const limits = [standing(player).limitCents as number];
    for (let week = 0; week < 4; week++) {
      player.answer().endWeek();
      limits.push(standing(player).limitCents);
    }
    expect(limits).toEqual([...limits].sort((a, b) => b - a));
    expect(new Set(limits).size).toBeGreaterThan(2);
    expect(limits.at(-1)).toBe(0);
  });

  it("is nothing for a 0.1.0 save until wages are paid again", async () => {
    const { load, save } = host();
    const file = new URL("../../releases/0.1.0/save.json", import.meta.url);
    const player = new Player("unused").resume(await save(await load(readFileSync(file, "utf8"))));
    expect(player.kind.player.finances).not.toHaveProperty("recentPayCents");
    expect(standing(player)).toMatchObject({ limitCents: 0, availableCents: 0 });
    player.submit("plan.remove", { index: 1 });
    player.endWeek();
    for (let week = 0; week < 8; week++) playWeek(player, FOOD_SERVICE, { study: false });
    expect(standing(player).limitCents).toBeGreaterThan(0);
  });
});
