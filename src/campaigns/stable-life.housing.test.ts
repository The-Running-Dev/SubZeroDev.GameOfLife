/**
 * The four homes, on the published campaign as it is, through public engine operations. Money for
 * a move is borrowed at the bank, as a player would.
 */

import { describe, expect, it } from "vitest";

import { Player, unlimited, published } from "./stable-life.player.js";

interface Home {
  id: string;
  upfrontCostCents: number;
  depositCents?: number;
  weeklyCostCents: number;
  utilitiesCents: number;
  transportCents: number;
  energyRecoveryModifier: number;
  happinessModifier: number;
  healthModifier: number;
}

const homes = (published().campaign.content as unknown as { housing: Home[] }).housing;
const [ROOM, ...BETTER] = homes as [Home, ...Home[]];
const upfront = (home: Home) => home.upfrontCostCents + (home.depositCents ?? 0);
const weekly = (home: Home) => home.weeklyCostCents + home.utilitiesCents + home.transportCents;

/** A week in: at the bank, borrowing what the move needs, then home again. */
function funded(cents: number): Player {
  const player = new Player("homes", unlimited);
  player.goTo("bank").plan("borrow_money", undefined, { amountCents: cents }).goTo("home").endWeek();
  return player.answer();
}

const refusal = (player: Player, targetId: string) => {
  const before = structuredClone(player.kind);
  const result = player.submit("plan.add", { actionType: "move_housing", targetId });
  if (result.ok) return "accepted";
  expect(player.kind).toEqual(before);
  return result.errors[0]?.code;
};

describe("the four homes", () => {
  it("are the room a player starts in and three to move to, each dearer than the last", () => {
    expect(homes.map((h) => h.id)).toEqual(["housing-rented-room", "housing-cheap-studio", "housing-decent-apartment", "housing-house"]);
    expect(new Player().kind.player.housing.definitionId).toBe(ROOM.id);
    for (let i = 1; i < homes.length; i++) expect(weekly(homes[i]!)).toBeGreaterThan(weekly(homes[i - 1]!));
  });

  it.each(BETTER)("$id can be moved into, costs what it says and gives what it says", (home) => {
    const player = funded(200_000).plan("move_housing", home.id);
    expect(player.view.planning.entries.at(-1)).toMatchObject({ ok: true, moneyCostCents: upfront(home) });
    const result = player.submit("end_week");
    expect(result.ok).toBe(true);
    player.arrived();
    expect(player.kind.player.housing.definitionId).toBe(home.id);
    const changed = (reason: string, path: string) => result.changes.filter((c) => c.reason === reason && c.path === path);
    const cash = "player.finances.cashCents";
    expect(changed("action_move_housing", cash).map((c) => c.value)).toEqual([upfront(home)]);
    expect(changed("rent_charged", cash).map((c) => c.value)).toEqual([weekly(home)]);
    for (const [need, modifier] of [
      ["energy", home.energyRecoveryModifier], ["happiness", home.happinessModifier], ["health", home.healthModifier],
    ] as const) {
      const gained = changed("housing_effect", `player.needs.${need}`)
        .map((c) => (c.value as number) - (c.previous as number));
      expect(gained, need).toEqual(modifier === 0 ? [] : [modifier]);
    }
    // And the week after, at the new rent.
    const next = player.answer().submit("end_week");
    expect(next.changes.filter((c) => c.reason === "rent_charged").map((c) => c.value)).toEqual([weekly(home)]);
  });

  it.each(BETTER)("$id is refused to someone who cannot pay to move in", (home) => {
    const player = new Player();
    expect(player.cash).toBe(35_000);
    expect(refusal(player, home.id)).toBe(upfront(home) > 35_000 ? "insufficient_funds" : "accepted");
  });

  it("lets a player move back down", () => {
    const player = funded(100_000).plan("move_housing", "housing-cheap-studio").endWeek().answer();
    player.plan("move_housing", ROOM.id).endWeek();
    expect(player.kind.player.housing.definitionId).toBe(ROOM.id);
  });

  it("refuses a move to the same home, to nowhere, from elsewhere or without the time", () => {
    const player = funded(200_000);
    expect(refusal(player, ROOM.id)).toBe("requirement_unmet");
    expect(refusal(player, "housing-castle")).toBe("unknown_target");
    player.goTo("market");
    expect(refusal(player, "housing-cheap-studio")).toBe("wrong_location");
    player.goTo("home");
    while (player.offer("rest"));
    expect(refusal(player, "housing-cheap-studio")).toBe("insufficient_time");
  });

  it("refuses a move while rent is owed", () => {
    const player = new Player("homes", unlimited);
    while (player.kind.player.housing.overdueRentCents === 0 && !player.over) player.answer().endWeek();
    expect(player.over).toBe(false);
    expect(refusal(player.answer(), "housing-cheap-studio")).toBe("requirement_unmet");
  });
});
