/**
 * Harmful events that act at once, on copies of the published campaign cut down to one event with no
 * weekly drift or thresholds. What each answer comes to in all is written here from the choice table
 * as it was when an answer settled the whole of it, not read from the content.
 */

import { describe, expect, it } from "vitest";

import { Player, published, type Published } from "./stable-life.player.js";

/* The portable form is plain JSON; a fixture edits it as data. */
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Needs = Partial<Record<"health" | "energy" | "happiness" | "stress", number>>;

const FLU = "event-winter-flu";
const DENTAL = "event-dental-emergency";
const BOILER = "event-boiler-gives-up";
const FRIEND = "event-friend-needs-a-favor";
const FRIDGE = "event-appliance-breaks";

/** choice, then the needs it comes to in all; the last of each is free. */
const TABLE: [string, [string, Needs][]][] = [
  [FLU, [["stay-in-bed", { health: -3, energy: -4 }], ["power-through", { health: -10, energy: -12 }]]],
  [DENTAL, [["pay-for-treatment", { health: 8 }], ["endure-it", { health: -6, stress: 9 }]]],
  [BOILER, [["call-a-plumber", { stress: -2 }], ["wear-a-coat", { stress: 8, health: -4 }]]],
  [FRIEND, [["help-out", { happiness: 7, energy: -8 }], ["beg-off", { happiness: -4 }]]],
  [FRIDGE, [["replace-it", { stress: -2 }], ["live-without", { stress: 4, happiness: -3 }]]],
];
/** What arrives: the harm to health and happiness, and the flu's smaller energy loss. Stress, and the
 *  rest of the flu's energy, depend on the answer and come with it. */
const ARRIVES: Record<string, Needs> = {
  [FLU]: { health: -10, energy: -4 },
  [DENTAL]: { health: -6 },
  [BOILER]: { health: -4 },
  [FRIEND]: { happiness: -4 },
  [FRIDGE]: { happiness: -3 },
};
const arrives = (eventId: string) => ARRIVES[eventId]!;

const START = { health: 66, energy: 50, happiness: 50, stress: 40 };

function quiet(events: string[], change?: (content: Json) => void) {
  return (portable: Published) => {
    const c = portable.campaign.content as unknown as Json;
    c.events = c.events.filter((e: Json) => events.includes(e.id));
    for (const event of c.events) event.conditions = { all: [] };
    c.eventChains = [];
    c.needDriftPerWeek = {};
    c.needThresholds = [];
    for (const home of c.housing) Object.assign(home, { weeklyCostCents: 0, utilitiesCents: 0, transportCents: 0 });
    Object.assign(c.scenarios[0], { startingCashCents: 100_000 });
    change?.(c);
  };
}

function start(events: string[], needs: Needs = {}, change?: (content: Json) => void) {
  const player = new Player("a", quiet(events, change));
  player.state = structuredClone(player.state);
  Object.assign(player.kind.player.needs, START, needs);
  return player;
}

/** A game whose first week has just ended with the event. */
const struck = (eventId: string, needs?: Needs, change?: (content: Json) => void) =>
  start([eventId], needs, change).endWeek();
const pendings = (player: Player) => player.kind.pendingEventResponses;
const answer = (player: Player, choiceId: string) =>
  player.plan("respond_to_event", pendings(player)[0]!.id, { choiceId }).endWeek();
/** Against the same number of weeks with no event at all, so only the event's own doing shows. */
const changed = (player: Player, weeks: number, change?: (content: Json) => void) => {
  const calm = start([], {}, change);
  for (let week = 0; week < weeks; week++) calm.endWeek();
  const before = calm.kind.player.needs as Required<Needs>;
  const after = player.kind.player.needs as Required<Needs>;
  return Object.fromEntries(
    (Object.keys(START) as (keyof Needs)[]).filter((n) => after[n] !== before[n]).map((n) => [n, after[n] - before[n]!]),
  );
};

/** What the week's report says as each arrives: its name, and what it costs. */
const SAYS: Record<string, string> = {
  [FLU]: "Winter Flu: it costs you 10 health and 4 energy.",
  [DENTAL]: "The Tooth Resigns: the toothache costs you 6 health.",
  [BOILER]: "The Boiler Gives Up: the cold costs you 4 health.",
  [FRIEND]: "A Friend Needs a Favor: the thought of saying no costs you 4 happiness.",
  [FRIDGE]: "The Fridge Passes On: losing it costs you 3 happiness.",
};
const arrivalKey = (eventId: string) => `stable-life.event.${eventId.slice("event-".length)}.arrival`;
/** The report's lines for the week that is ending. */
function reported(player: Player) {
  const result = player.tryEndWeek();
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.messages.filter((message) => message.visible).map((message) => message.key);
}

describe("what the report says as harm arrives", () => {
  const text = published().strings;
  const lastWeek = (c: Json) => { c.scenarios[0].weekLimit = 1; };

  it.each(TABLE.map(([eventId]) => eventId))("%s names itself and what it costs", (eventId) => {
    expect(text[arrivalKey(eventId)]).toBe(SAYS[eventId]);
    expect(reported(start([eventId]))).toContain(arrivalKey(eventId));
  });

  it.each(TABLE.map(([eventId]) => eventId))("%s is named in the last week, where no card is left", (eventId) => {
    const player = start([eventId], {}, lastWeek);
    expect(reported(player)).toContain(arrivalKey(eventId));
    expect(player.over).toBe(true);
    expect(pendings(player)).toEqual([]);
  });

  it.each([FLU, DENTAL, BOILER])("%s is named when it ends the game at once", (eventId) => {
    // The week itself takes 4 health, which leaves 1 for the event to take.
    const player = start([eventId], { health: 5 });
    expect(reported(player)).toContain(arrivalKey(eventId));
    expect(player.kind.resolution?.resolution).toBe("failed");
    expect(pendings(player)).toEqual([]);
  });
});

describe.each(TABLE)("%s", (eventId, choices) => {
  it("takes its harm as it arrives and waits for an answer", () => {
    const player = struck(eventId);
    expect(changed(player, 1)).toEqual(arrives(eventId));
    expect(pendings(player)).toMatchObject([{ eventId }]);
  });

  it.each(choices)("comes to the same in all when answered with %s", (choiceId, net) => {
    expect(changed(answer(struck(eventId), choiceId), 2)).toEqual(net);
  });

  it("chooses no answer, and the week waits for the player's", () => {
    const refused = struck(eventId).tryEndWeek();
    expect(refused.ok ? "ended" : refused.errors[0]?.code).toBe("event_response_pending");
  });

  it("is not escaped by arriving in the last week", () => {
    const last = (c: Json) => { c.scenarios[0].weekLimit = 1; };
    const player = struck(eventId, {}, last);
    expect(player.over).toBe(true);
    expect(changed(player, 1, last)).toEqual(arrives(eventId));
    expect(pendings(player)).toEqual([]);
  });
});

describe("the friend's favour", () => {
  const priya = (player: Player) =>
    player.kind.player.relationships.find((r) => r.npcId === "npc-old-friend")!.affinity;

  // She starts at 70.
  it.each([["help-out", 76], ["beg-off", 66]])("answered with %s leaves Priya at %i", (choiceId, to) => {
    expect(priya(answer(struck(FRIEND), choiceId))).toBe(to);
  });
});

describe("a flu in the last week", () => {
  const healthy = (c: Json) => {
    c.scenarios[0].weekLimit = 1;
    c.goals[0].conditions = { field: "player.needs.health", operator: "greater_or_equal", value: 60 };
  };

  it("takes a player at health 62 below the goal of 60", () => {
    // The week itself takes 4 health before the goals are judged.
    const calm = start([], {}, healthy).endWeek();
    expect(calm.kind.player.needs.health).toBe(62);
    expect(calm.kind.resolution?.resolution).toBe("goals_met");
    const player = struck(FLU, {}, healthy);
    expect(player.kind.player.needs.health).toBe(52);
    expect(player.kind.resolution?.resolution).toBe("week_limit_reached");
  });
});

/*
 * The engine records the money a theft took and pays back no more, but has no such record for a need
 * (design/90-decisions.md, deferred). Where the loss of happiness stopped at 0, the answer still gives
 * back its whole amount. These pin what that comes to: before this change both helping Priya from 0
 * and replacing the fridge from 0 ended 4 and 3 points lower.
 */
describe("the edges of harm that acts at once", () => {
  const happiness = (eventId: string, choiceId: string, from: number) =>
    answer(struck(eventId, { happiness: from }), choiceId).kind.player.needs.happiness;

  it.each([[0, 11], [4, 11], [8, 11], [9, 12]])("helping Priya from happiness %i ends at %i", (from, to) => {
    expect(happiness(FRIEND, "help-out", from)).toBe(to);
  });

  it.each([[0, 3], [7, 3], [8, 4]])("replacing the fridge from happiness %i ends at %i", (from, to) => {
    expect(happiness(FRIDGE, "replace-it", from)).toBe(to);
  });

  it("a flu that takes the last of a player's health ends the game before an answer can be given", () => {
    // 14 at the start of the week is 10 when the flu arrives.
    const player = struck(FLU, { health: 14 });
    expect(player.kind.resolution?.resolution).toBe("failed");
    expect(pendings(player)).toEqual([]);
    expect(struck(FLU, { health: 15 }).over).toBe(false);
  });
});
