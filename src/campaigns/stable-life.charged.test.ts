/**
 * What a week charges against what the plan showed: `design/40-initial-release.md` §7 check 3 over
 * played games, and case P4 of `design/42-acceptance-cases.md`, a checked maintenance that fails.
 */

import { describe, expect, it } from "vitest";

import { FOOD_SERVICE, Player, playWeek, published, type Published } from "./stable-life.player.js";

/* The portable form is plain JSON; a fixture edits it as data. */
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const content = (portable: Published) => portable.campaign.content as unknown as Json;

interface Change {
  path: string;
  op: string;
  value?: unknown;
  reason: string;
}

/** What the week's changes took for planned actions: time units and cents. */
function charged(changes: Change[]) {
  const by = (path: string) => changes
    .filter((c) => c.path === path && c.op === (path.startsWith("calendar") ? "increment" : "decrement") && c.reason.startsWith("action_"))
    .reduce((sum, c) => sum + Number(c.value), 0);
  return { time: by("calendar.spentTimeUnits"), money: by("player.finances.cashCents") };
}

const shown = (player: Player) => player.view.planning.entries.reduce(
  (sum, e) => ({ time: sum.time + e.timeCost, money: sum.money + e.moneyCostCents }),
  { time: 0, money: 0 },
);

/** Compares every week that ends with what its plan showed. */
class Charged extends Player {
  weeks = 0;
  actions = 0;

  override tryEndWeek() {
    const planned = shown(this);
    const performed = this.view.planning.entries.length;
    const week = this.engine.previewAction(this.state, "end_week");
    const result = super.tryEndWeek();
    if (result.ok && week.ok) {
      expect(charged(week.changes as Change[])).toEqual(planned);
      this.weeks++;
      this.actions += performed;
    }
    return result;
  }
}

describe("what a week charges", () => {
  it.each(["charged-a", "charged-b", "charged-c"])("is what the plan showed, every week of %s", (seed) => {
    const player = new Charged(seed);
    while (!player.over) playWeek(player, FOOD_SERVICE);
    expect(player.weeks).toBeGreaterThan(10);
    expect(player.actions).toBeGreaterThan(20);
  });

  /** The published campaign checks no maintenance, so the bicycle is given a hard one. */
  const hardRepair = (portable: Published) => {
    const bicycle = content(portable).items.find((i: Json) => i.id === "item-used-bicycle");
    bicycle.maintenanceRules[0].skillCheck = { attribute: "intelligence", difficulty: 95 };
  };

  it("P4: a failed maintenance takes the time and money shown and leaves the clock as shown", () => {
    let failures = 0;
    for (let n = 0; n < 20; n++) {
      const owner = () => {
        const player = new Player(`repair-${n}`, hardRepair).goTo("market").plan("shop", "item-used-bicycle").endWeek();
        return player.answer();
      };
      const player = owner();
      const bicycle = player.kind.player.inventory.find((i) => i.definitionId === "item-used-bicycle")!;
      player.goTo("home").plan("maintain_item", bicycle.instanceId);
      const planned = shown(player);
      const entry = player.view.planning.entries.at(-1)!;
      expect(entry.successChance).toBeLessThan(100);

      const week = player.engine.previewAction(player.state, "end_week");
      if (!week.ok) throw new Error(JSON.stringify(week.errors));
      if (!(week.changes as Change[]).some((c) => c.reason === "check_failed")) continue;
      failures++;
      expect(charged(week.changes as Change[])).toEqual(planned);

      // The clock moves on as it does in a week with no repair at all.
      const untouched = owner().goTo("home").endWeek();
      player.endWeek();
      const clock = (p: Player) => p.kind.player.inventory.find((i) => i.definitionId === "item-used-bicycle")!.weeksSinceMaintenance;
      expect(clock(player)).toBe(clock(untouched));
    }
    expect(failures).toBeGreaterThan(5);
  });
});
