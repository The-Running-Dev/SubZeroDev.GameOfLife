/**
 * What the plan view says, held against what the published campaign then does: the four findings of
 * the review of GameEngine S213 (F1 to F4). Where a test changes the campaign, the change is what
 * makes the case arise; the rest is the content as shipped.
 */

import { describe, expect, it } from "vitest";
import type { StateChange } from "@the-running-dev/game-engine";

import { FOOD_SERVICE, Player, playWeek, published, type Published } from "./stable-life.player.js";

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const content = (portable: Published) => portable.campaign.content as unknown as Json;

const NIGHT = "course-night-class-supervision";
const COLLEGE = "community-college";

/** No events, and money enough that nothing turns on it. */
function quiet(portable: Published): void {
  content(portable).events = [];
  content(portable).eventChains = [];
  content(portable).scenarios[0].startingCashCents = 1_000_000;
}

const text = (changes: readonly StateChange[]) => changes.map((change) => JSON.stringify(change));
/** Whether `changes` are all among `seen`, each used once. */
function within(changes: readonly StateChange[], seen: readonly StateChange[]): boolean {
  const left = text(seen);
  return text(changes).every((change) => {
    const at = left.indexOf(change);
    if (at >= 0) left.splice(at, 1);
    return at >= 0;
  });
}

function endWeek(player: Player): StateChange[] {
  const result = player.submit("end_week");
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  player.arrived();
  return result.changes.filter((change) => change.visible);
}

/** Every destination the view offers, against the options shown once its route is planned. */
function checkDestinations(player: Player): number {
  const { destinations, remainingTimeUnits } = player.view.planning;
  const start = player.state;
  let checked = 0;
  for (const destination of destinations) {
    if (!destination.available) continue;
    for (const stop of destination.route) player.plan("travel", stop);
    const there = player.view.planning;
    const listed = content(published()).locations.find((l: Json) => l.id === destination.locationId).actionTypes as string[];
    expect(there.locationId).toBe(destination.locationId);
    expect(there.remainingTimeUnits).toBe(remainingTimeUnits - destination.timeCost!);
    expect(destination.options).toEqual(
      there.options.filter((option) => option.actionType !== "travel" && listed.includes(option.actionType)),
    );
    checked += 1;
    player.state = start;
  }
  return checked;
}

/** Every place an option is offered at, against that destination. */
function checkOffered(player: Player): number {
  const { options, destinations } = player.view.planning;
  let checked = 0;
  for (const option of options) {
    for (const place of option.offeredAt ?? []) {
      const destination = destinations.find((d) => d.locationId === place.locationId)!;
      expect(destination.route.length).toBeGreaterThan(0);
      expect([place.reachableNow, place.reasonCode, place.messageKey])
        .toEqual([destination.available, destination.reasonCode, destination.messageKey]);
      checked += 1;
    }
  }
  return checked;
}

const course = (player: Player, id: string) => player.view.planning.courses.find((c) => c.courseId === id)!;
const standing = (player: Player, id: string) =>
  player.kind.player.education.enrollments.filter((e) => e.courseId === id).at(-1)!.status;

describe("F1: what the plan is sure to do", () => {
  it("states nothing the week does not then do, over twelve weeks of the shipped campaign", () => {
    const player = new Player("two");
    for (let week = 0; week < 12 && !player.over; week++) {
      player.answer();
      if (player.reach("workplace")) player.offer("work");
      if (player.reach("home")) player.offer("rest");
      const { entries } = player.view.planning;
      const seen = endWeek(player);
      for (const entry of entries) {
        expect(within(entry.changes, seen), entry.actionType).toBe(true);
        expect(entry.outcomes, entry.actionType).toBeUndefined();
        expect(entry.conditionalChanges).toEqual([]);
      }
    }
  });

  it("keeps both results of an uncertain repair apart, and the week does one of them", () => {
    const results = new Set<string>();
    for (const seed of ["a", "b", "c", "d", "e", "f"]) {
      const player = new Player(seed, (portable) => {
        quiet(portable);
        const items = content(portable).items.filter((item: Json) => item.maintenanceRules?.length);
        for (const item of items) for (const rule of item.maintenanceRules) rule.skillCheck = { difficulty: 0, minimumChance: 50, maximumChance: 50 };
        content(portable).scenarios[0].startingInventory.push({ definitionId: items[0].id, quantity: 1 });
      });
      player.endWeek();
      const repair = player.view.planning.options.find((o) => o.actionType === "maintain_item" && (o.available || o.offeredAt?.some((p) => p.reachableNow)))!;
      if (!repair.available) player.goTo(repair.offeredAt!.find((place) => place.reachableNow)!.locationId);
      const before = player.engine.serialize(player.state);
      player.plan("maintain_item", repair.targetId);
      const planned = player.engine.serialize(player.state);
      const entry = player.view.planning.entries.at(-1)!;
      expect(player.view.planning.entries.at(-1)).toEqual(entry);
      expect(player.engine.serialize(player.state)).toBe(planned);
      expect(planned).not.toBe(before);
      expect(entry.successChance).toBe(50);
      expect(entry.outcomes!.map((outcome) => outcome.result).sort()).toEqual(["failure", "success"]);
      const seen = endWeek(player);
      expect(within(entry.changes, seen)).toBe(true);
      const did = entry.outcomes!.filter((outcome) => within([...entry.changes, ...outcome.changes], seen));
      expect(did).toHaveLength(1);
      results.add(did[0]!.result);
    }
    expect([...results].sort()).toEqual(["failure", "success"]);
  });
});

describe("F2: a destination's options", () => {
  it("are the ones shown once the route is planned, over a year of the shipped campaign", () => {
    const player = new Player("three");
    let checked = 0;
    while (!player.over) {
      checked += checkDestinations(player);
      playWeek(player, FOOD_SERVICE);
    }
    expect(checked).toBeGreaterThan(150);
  });

  it("agree where a course's requirement reads the plan, the place or the time left", () => {
    for (const [field, operator, value] of [
      ["plan.actions.length", "greater_or_equal", 1],
      ["plan.actions.length", "less_or_equal", 1],
      ["player.currentLocationId", "equals", COLLEGE],
      ["calendar.remainingTimeUnits", "less_or_equal", 60],
    ] as const) {
      const player = new Player("a", (portable) => {
        quiet(portable);
        for (const each of content(portable).courses) {
          each.requirements = [{ type: "location", condition: { field, operator, value }, failureCode: "requirement_unmet", messageKey: "core.reason.requirement_unmet" }];
        }
      });
      expect(checkDestinations(player), field).toBeGreaterThan(5);
      expect(checkDestinations(player.goTo("workplace")), field).toBeGreaterThan(5);
    }
  });
});

describe("F3: a course at its limits", () => {
  /** Enrols, then attends every class but the first `missed`, studying each week. */
  function study(id: string, missed: number, change: (portable: Published) => void = quiet): { player: Player; seen: string[] } {
    const player = new Player("a", change);
    const enrol = player.view.planning.options.find((o) => o.actionType === "enroll_course" && o.targetId === id)!;
    const place = enrol.available ? undefined : enrol.offeredAt!.find((p) => p.reachableNow)!.locationId;
    if (place) player.goTo(place);
    player.plan("enroll_course", id).endWeek();
    const seen: string[] = [];
    let skipped = 0;
    for (let week = 0; week < 30 && standing(player, id) === "active"; week++) {
      if (player.kind.player.needs.energy < 60 && player.reach("home", 1)) player.offer("rest");
      const attend = player.view.planning.options.find((o) => o.actionType === "attend_class" && o.targetId === id)!;
      if (!attend.available && attend.offeredAt?.some((p) => p.reachableNow)) player.goTo(attend.offeredAt.find((p) => p.reachableNow)!.locationId);
      if (skipped < missed) skipped += 1;
      else player.plan("attend_class", id);
      for (let n = 0; n < 3; n++) player.offer("study", id);
      const told = course(player, id);
      player.endWeek();
      const became = { active: "continues", completed: "completes", failed: "fails" }[standing(player, id) as "active"];
      expect(told.weekOutcome).toBe(became);
      seen.push(`${told.weekOutcome}/${told.risk}/${told.missesLeft}`);
    }
    return { player, seen };
  }

  /** Eight weeks at 70% leave room for two misses, so the session rule and not attendance decides. */
  const twoMisses = (portable: Published) => {
    quiet(portable);
    content(portable).courses.find((c: Json) => c.id === NIGHT).failureRules.maximumMissedSessions = 2;
  };

  it("is not at risk in the week it completes with its last miss used", () => {
    const { player, seen } = study(NIGHT, 2, twoMisses);
    expect(standing(player, NIGHT)).toBe("completed");
    expect(seen.at(-1)).toBe("completes/none/0");
    expect(seen.at(-2)).toBe("continues/at_risk/0");
  });

  it("fails on the miss after the last one allowed", () => {
    const { player, seen } = study(NIGHT, 3, twoMisses);
    expect(standing(player, NIGHT)).toBe("failed");
    expect(seen.some((week) => week.includes("/certain/"))).toBe(true);
  });

  it("has no miss to spare from the first week where none is allowed", () => {
    const strict = (portable: Published) => {
      quiet(portable);
      Object.assign(content(portable).courses.find((c: Json) => c.id === NIGHT).failureRules, { maximumMissedSessions: 0, minimumAttendanceRatio: 100 });
    };
    const { player, seen } = study(NIGHT, 0, strict);
    expect(standing(player, NIGHT)).toBe("completed");
    expect(new Set(seen.slice(0, -1))).toEqual(new Set(["continues/at_risk/0"]));
    expect(seen.at(-1)).toBe("completes/none/0");
  });
});

describe("F4: where an action is offered", () => {
  it("says of each place what its destination says, over a year of the shipped campaign", () => {
    const player = new Player("three");
    let checked = 0;
    while (!player.over) {
      checked += checkOffered(player);
      playWeek(player, FOOD_SERVICE);
    }
    expect(checked).toBeGreaterThan(1_000);
  });

  it("keeps a place there is no time left for, and gives the reason", () => {
    const player = new Player("a", quiet);
    while (player.offer("rest"));
    const enrol = () => player.view.planning.options.find((o) => o.actionType === "enroll_course" && o.targetId === NIGHT)!;
    checkOffered(player);
    expect(enrol().available).toBe(false);
    expect(enrol().offeredAt).toEqual([expect.objectContaining({ locationId: COLLEGE, reachableNow: false, reasonCode: "insufficient_time" })]);
    player.submit("plan.clear");
    expect(enrol().offeredAt).toEqual([{ locationId: COLLEGE, reachableNow: true }]);
  });

  it("says an event must be answered first", () => {
    for (const seed of ["one", "two", "three", "four", "five"]) {
      const player = new Player(seed);
      while (!player.over && !player.kind.pendingEventResponses.length) player.endWeek();
      if (!player.view.planning.destinations.some((d) => d.reasonCode === "event_response_pending")) continue;
      expect(checkOffered(player)).toBeGreaterThan(0);
      const blocked = player.view.planning.options.flatMap((option) => option.offeredAt ?? []);
      expect(blocked.every((place) => !place.reachableNow && place.reasonCode === "event_response_pending")).toBe(true);
      player.answer();
      expect(player.view.planning.destinations.some((d) => d.available)).toBe(true);
      return;
    }
    throw new Error("no seed reached an event that must be answered");
  });
});
