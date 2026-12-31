/**
 * Saves written by the build before the borrowing limit (commit c2c543d, engine 7ab8020), recorded
 * once and never edited: a 20-week game with the five weeks that followed it, and a game owing
 * more than the limit now allows.
 */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { PortableCampaign, SimulationView } from "@the-running-dev/game-engine";

import { loadGameContent } from "../src/content.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions } from "../src/platform/session.js";

const content = loadGameContent(JSON.parse(readFileSync(new URL("../../content/stable-life.json", import.meta.url), "utf8")) as PortableCampaign);
const recorded = JSON.parse(readFileSync(new URL("fixtures/previous-build.json", import.meta.url), "utf8")) as {
  worked: string;
  rest: { actionId: string; params?: Record<string, string | number> }[];
  later: string;
  debtor: string;
};

const state = (envelope: string): unknown => (JSON.parse(envelope) as { state: unknown }).state;
/** Without what differs by design: the random game id, and the pay record the old build did not keep. */
const comparable = (value: unknown): unknown =>
  JSON.parse(JSON.stringify(value, (key, v: unknown) => (key === "gameId" || key === "recentPayCents" || key === "messageKey" ? undefined : v)));

async function open(envelope: string) {
  const game = new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: content.campaignId });
  await game.importEnvelope(envelope);
  const view = async () => (await game.snapshot()).scene.view.kindView as SimulationView;
  return { game, view };
}

it("loads a previous build's save unchanged, and plays on to the state that build reached", async () => {
  const { game, view } = await open(recorded.worked);
  expect(state(game.exportEnvelope())).toEqual(state(recorded.worked));
  expect((await view()).planning.borrowing).toMatchObject({ limitCents: 0, recentPayCents: [] });
  for (const step of recorded.rest) expect((await game.submit(step.actionId, step.params)).ok).toBe(true);
  // Two things differ on purpose. The waiting toothache now does its harm before the week's actions, so
  // exercise wins it back, where it used to be wasted at full health and the harm landed after. And work
  // is now scored on attendance, skill, energy and stress, so this dishwasher with little cooking stands
  // at 61 where attendance alone had reached 90. The counters count changes made, so they move too.
  const expected = comparable(state(recorded.later)) as {
    kindState: { player: { needs: { health: number }; career: { currentEmployment: { performance: number } }; counters: Record<string, number> } };
  };
  expected.kindState.player.career.currentEmployment.performance = 61;
  expected.kindState.player.counters["performance_changed"] = 5;
  expected.kindState.player.needs.health += 6;
  expected.kindState.player.counters["action_exercise"]! += 2;
  expected.kindState.player.counters["action_respond_to_event"]! += 2;
  expected.kindState.player.counters["event_effect"]! -= 1;
  expect(comparable(state(game.exportEnvelope()))).toEqual(expected);
  expect((await view()).planning.borrowing!.limitCents).toBeGreaterThan(0);
});

it("keeps a debt over the limit, lends no more, and plays on", async () => {
  const { game, view } = await open(recorded.debtor);
  expect(state(game.exportEnvelope())).toEqual(state(recorded.debtor));
  expect((await view()).finances.debtCents).toBeGreaterThan(0);
  const more = await game.submit("plan.add", { actionType: "borrow_money", amountCents: 100 });
  expect(more.ok ? "accepted" : more.errors[0]?.code).toBe("credit_limit_reached");
  expect((await game.submit("end_week")).ok).toBe(true);
});
