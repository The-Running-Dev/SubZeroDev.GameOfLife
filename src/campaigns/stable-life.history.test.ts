/**
 * A `0.1.0` game carried into `0.2.0` with a week half planned (`design/42` case S8).
 * `releases/0.1.0/save.json` was written by the published engine and campaign; see `generate.mjs`
 * beside it. Its plan holds `eat`, which that build allowed anywhere and `0.2.0` does not.
 */

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { host } from "./stable-life.host.js";
import { FOOD_SERVICE, Player, playWeek } from "./stable-life.player.js";

const file = new URL("../../releases/0.1.0/save.json", import.meta.url);
const bytes = readFileSync(file, "utf8");
const kept = JSON.parse(bytes).state.kindState;

/** Loaded the way a host loads it, then saved: what a player has after migration. */
async function migrated() {
  const { load, save } = host();
  return save(await load(bytes));
}

/** The migrated game, with the entry the new rules refuse taken out by the player. */
async function resumed(): Promise<Player> {
  const player = new Player("unused").resume(await migrated());
  expect(player.submit("plan.remove", { index: 1 }).ok).toBe(true);
  return player.endWeek();
}

const actions = (player: Player) => player.kind.plan!.actions.map((a) => [a.type, a.targetId]);

describe("a 0.1.0 game with a week half planned", () => {
  it("keeps its progress and its whole plan, is no longer replayable, and leaves the file alone", async () => {
    const envelope = await migrated();
    const player = new Player("unused").resume(envelope);
    expect(JSON.parse(envelope)).toMatchObject({ campaignVersion: "0.2.0", replayCompatible: false });
    expect(actions(player)).toEqual([["rest", undefined], ["eat", undefined], ["travel", "employment-office"]]);
    const { calendar, player: before } = kept;
    expect(player.kind.calendar.currentWeek).toBe(calendar.currentWeek);
    expect(player.kind.player).toMatchObject({
      finances: before.finances, needs: before.needs, attributes: before.attributes, skills: before.skills,
      inventory: before.inventory, housing: before.housing, education: before.education, relationships: before.relationships,
    });
    expect(readFileSync(file, "utf8")).toBe(bytes);
  });

  it("marks the entry the new rules refuse, and changes nothing until the player removes it", async () => {
    const player = new Player("unused").resume(await migrated());
    expect(player.view.planning.entries.map((e) => [e.actionType, e.ok, e.reasonCode])).toEqual([
      ["rest", true, undefined],
      ["eat", false, "wrong_location"],
      ["travel", true, undefined],
    ]);
    const before = structuredClone(player.kind);
    expect(player.submit("end_week").ok).toBe(false);
    expect(player.kind).toEqual(before);
    expect(player.submit("plan.remove", { index: 1 }).ok).toBe(true);
    player.endWeek();
    expect(player.kind.calendar.currentWeek).toBe(kept.calendar.currentWeek + 1);
    expect(player.kind.player.currentLocationId).toBe("employment-office");
  });

  it("saves and loads again part-way through, with nothing changed", async () => {
    const player = await resumed();
    player.answer().goTo("home").plan("rest");
    const state = player.engine.serialize(player.state);
    const again = player.engine.deserialize(state);
    expect(again.ok && player.engine.serialize(again.value!)).toBe(state);
  });

  it("can be won, the same way with or without a reload on the way", async () => {
    const finish = async (reloadAt?: number) => {
      const player = await resumed();
      while (!player.over) {
        if (player.kind.calendar.currentWeek === reloadAt) {
          player.state = player.engine.deserialize(player.engine.serialize(player.state)).value!;
        }
        // A theft is reported rather than written off; `playWeek` answers everything else.
        for (const pending of player.kind.pendingEventResponses) {
          if (pending.eventId === "event-pickpocketed") {
            player.offer("respond_to_event", pending.id, { choiceId: "report-it" });
          }
        }
        playWeek(player, FOOD_SERVICE);
      }
      return player;
    };
    const straight = await finish();
    expect(straight.kind.resolution?.resolution).toBe("goals_met");
    expect((await finish(20)).kind).toEqual(straight.kind);
  });

  it("can be lost to eviction", async () => {
    const player = await resumed();
    while (!player.over) player.answer().endWeek();
    expect(player.kind.resolution?.resolution).toBe("failed");
    expect(player.kind.player.housing.evictionStage).toBe("evicted");
  });

  it("can be lost at the week limit", async () => {
    const player = await resumed();
    while (!player.over) playWeek(player, FOOD_SERVICE, { study: false });
    expect(player.kind.resolution?.resolution).toBe("week_limit_reached");
  });
});
