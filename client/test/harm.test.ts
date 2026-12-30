/**
 * Saves written by the build before harmful events acted at once (commit 4f15168), recorded once and
 * never edited: one game per event, stopped with that event waiting, and what each answer came to
 * there a week later.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { PortableCampaign, SimulationView } from "@the-running-dev/game-engine";

import { loadGameContent } from "../src/content.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions } from "../src/platform/session.js";

const published = () => JSON.parse(readFileSync(new URL("../../content/stable-life.json", import.meta.url), "utf8")) as PortableCampaign;
const content = loadGameContent(published());
// Stress has since come to fall by 2 a week, not 5. Playing on is compared under the old fall, so
// that what differs is only when harm arrives.
const oldFall = published();
(oldFall.campaign.content as unknown as { needDriftPerWeek: { stress: number } }).needDriftPerWeek.stress = -5;
const asThen = loadGameContent(oldFall);

interface Outcome {
  status: string;
  needs: Record<string, number>;
  cash: number;
  relationships: unknown;
}
const recorded = JSON.parse(readFileSync(new URL("fixtures/before-harm.json", import.meta.url), "utf8")) as
  Record<string, { envelope: string; responseId: string; after: Record<string, Outcome> }>;

/** What arrives with each event, and so is owed to a save that was written before it did. */
const OWED: Record<string, Record<string, number>> = {
  "event-winter-flu": { health: -10, energy: -4 },
  "event-dental-emergency": { health: -6 },
  "event-boiler-gives-up": { health: -4 },
  "event-friend-needs-a-favor": { happiness: -4 },
  "event-appliance-breaks": { happiness: -3 },
};

type Saved = { status: string; kindState: { pendingEventResponses: { eventId: string }[]; player: { needs: Record<string, number>; finances: { cashCents: number }; relationships: unknown } } };
const state = (envelope: string) => (JSON.parse(envelope) as { state: Saved }).state;

async function open(envelope: string, loaded = content) {
  const game = new GameSessions({ engine: loaded.engine, registry: loaded.registry, storage: new MemorySaveStorage(), campaignId: loaded.campaignId });
  await game.importEnvelope(envelope);
  const view = async () => (await game.snapshot()).scene.view.kindView as SimulationView;
  return { game, view };
}

describe.each(Object.entries(recorded))("a save with %s waiting", (eventId, { envelope, responseId, after }) => {
  it("loads unchanged, and shows the harm before anything is done", async () => {
    const { game, view } = await open(envelope);
    expect(state(game.exportEnvelope())).toEqual(state(envelope));
    const before = (await view()).needs;
    const answers = (await view()).planning.options.filter((o) => o.actionType === "respond_to_event" && o.targetId === responseId);
    expect(answers.map((o) => o.choiceId)).toEqual(Object.keys(after));

    // The first accepted action is what writes it into the save.
    const first = await game.submit("plan.add", { actionType: "respond_to_event", targetId: responseId, choiceId: Object.keys(after)[1]! });
    expect(first.ok).toBe(true);
    // And it is named in the report of that action, though the card it came on may be gone by then.
    if (first.ok) expect(first.messages.map((message) => message.key)).toEqual([`stable-life.event.${eventId.slice(6)}.arrival`]);
    const stored = state(envelope).kindState.player.needs;
    const written = state(game.exportEnvelope()).kindState.player.needs;
    for (const need of Object.keys(stored)) {
      expect(written[need], need).toBe(Math.max(0, stored[need]! + (OWED[eventId]![need] ?? 0)));
    }
    expect((await view()).needs).toEqual(before);
  });

  it.each(Object.keys(after))("plays on with %s to what that build reached", async (choiceId) => {
    const { game } = await open(envelope, asThen);
    expect((await game.submit("plan.add", { actionType: "respond_to_event", targetId: responseId, choiceId })).ok).toBe(true);
    expect((await game.submit("end_week")).ok).toBe(true);
    const now = state(game.exportEnvelope());
    // An event that arrives as this week ends now does its harm at once, where that build waited.
    const needs = { ...now.kindState.player.needs };
    for (const next of now.kindState.pendingEventResponses) {
      for (const [need, delta] of Object.entries(OWED[next.eventId] ?? {})) needs[need]! -= delta;
    }
    expect({
      status: now.status,
      needs,
      cash: now.kindState.player.finances.cashCents,
      relationships: now.kindState.player.relationships,
    }).toEqual(after[choiceId]);
  });
});

it("names an event that arrives after an older save is taken up", async () => {
  const { envelope, responseId, after } = recorded["event-appliance-breaks"]!;
  const { game, view } = await open(envelope);
  expect((await game.submit("plan.add", { actionType: "respond_to_event", targetId: responseId, choiceId: Object.keys(after)[0]! })).ok).toBe(true);
  const before = (await view()).needs.health;
  const week = await game.submit("end_week");
  expect(week.ok && week.messages.map((message) => message.key)).toContain("stable-life.event.boiler-gives-up.arrival");
  expect((await view()).needs.health).toBeLessThan(before);
});
