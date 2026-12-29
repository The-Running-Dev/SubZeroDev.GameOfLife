/**
 * Saves from the published campaign that stand just before a theft case, with the state each case
 * must end in. The browser and the Windows application are both held to these.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { PortableCampaign } from "@the-running-dev/game-engine";
import { canonicalize, sha256Hex } from "subzerodev-data-json";

import { FOOD_SERVICE, Player, playWeek } from "../../src/campaigns/stable-life.player.js";
import { loadGameContent } from "../src/content.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions } from "../src/platform/session.js";

const content = loadGameContent(JSON.parse(readFileSync(new URL("../../content/stable-life.json", import.meta.url), "utf8")) as PortableCampaign);

type Step = { actionId: string; params?: Record<string, string | number> };
type Pending = { id: string; eventId: string; takenCents?: number };

const log = (player: Player): Step[] =>
  player.state.actionLog.map((entry) => {
    const { actionId, params } = entry as Step;
    return { actionId, ...(params ? { params } : {}) };
  });

const THEFT = /^event-(pickpocketed|mugging-attempt)$/;
const THEFT_PENDING = /^pendingEventResponses\.pending-event-(pickpocketed|mugging-attempt)-52$/;
const comparable = (envelope: string): unknown => ({ ...(JSON.parse(envelope) as { state: object }).state, gameId: "x" });

/** The same game through the client's own session, then the steps of the case. */
async function record(seed: string, before: Step[], steps: Step[]) {
  const game = new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: content.campaignId });
  await game.newGame(seed);
  for (const step of before) expect((await game.submit(step.actionId, step.params)).ok).toBe(true);
  const envelope = game.exportEnvelope();
  for (const step of steps) expect((await game.submit(step.actionId, step.params)).ok).toBe(true);
  return { envelope, after: comparable(game.exportEnvelope()) as { status: string; kindState: unknown } };
}

const answer = (pending: Pending, choiceId: string): Step => ({
  actionId: "plan.add",
  params: { actionType: "respond_to_event", targetId: pending.id, choiceId },
});

it("records the theft cases from the published campaign", async () => {
  const found: Record<string, Awaited<ReturnType<typeof record>> & { takenCents: number; returnedCents: number }> = {};
  const wanted = ["small", "mugged-back", "mugged-lost", "last-week"];
  // Some players only let the weeks pass, which is how cash runs low; the others keep a job.
  for (let n = 0; n < 400 && Object.keys(found).length < wanted.length; n++) {
    const seed = `theft-${n}`;
    const works = n % 2 === 0;
    const player = new Player(seed);
    while (!player.over && Object.keys(found).length < wanted.length) {
      const pendings = player.kind.pendingEventResponses as unknown as Pending[];
      // Only a theft waiting on its own, so one answer is all the week needs.
      const [pending] = pendings;
      if (pending && pendings.length === 1 && THEFT.test(pending.eventId) && player.view.plan.actions.length === 0) {
        const end = { actionId: "end_week" };
        if (!found["small"] && pending.eventId === "event-pickpocketed" && pending.takenCents! < 800) {
          // Under the $8 a report keeps lost, so reporting gets nothing back.
          const reported = await record(seed, log(player), [answer(pending, "report-it"), end]);
          const written = await record(seed, log(player), [answer(pending, "write-it-off"), end]);
          expect(cash(reported.after)).toBe(cash(written.after));
          found["small"] = { ...reported, takenCents: pending.takenCents!, returnedCents: 0 };
        }
        if (pending.eventId === "event-mugging-attempt" && (!found["mugged-back"] || !found["mugged-lost"])) {
          const tried = await record(seed, log(player), [answer(pending, "run-away"), end]);
          // Rent and wages move cash in the same week, so the same week handing it over is the measure.
          const handed = await record(seed, log(player), [answer(pending, "hand-over-wallet"), end]);
          const returnedCents = cash(tried.after) - cash(handed.after);
          expect([0, pending.takenCents]).toContain(returnedCents);
          found[returnedCents ? "mugged-back" : "mugged-lost"] ??= { ...tried, takenCents: pending.takenCents!, returnedCents };
        }
      }
      if (!found["last-week"] && player.view.calendar.currentWeek === 52 && pendings.length === 0) {
        const result = player.engine.previewAction(player.state, "end_week");
        // A theft that fires as the last week ends: its response is opened, and the game then ends.
        if (result.ok && result.changes.some((c) => c.reason === "event_response_pending" && THEFT_PENDING.test(c.path))) {
          const last = await record(seed, log(player), [{ actionId: "end_week" }]);
          const fired = result.changes.find((c) => c.path === "player.finances.cashCents" && c.reason === "reward_deducted") as
            { previous: number; value: number };
          // Taken before the goals are judged: the finished game holds the reduced cash and nothing to answer.
          expect(last.after.status).not.toBe("active");
          expect(cash(last.after)).toBe(fired.value);
          found["last-week"] = { ...last, takenCents: fired.previous - fired.value, returnedCents: 0 };
        }
      }
      if (works) playWeek(player, FOOD_SERVICE);
      else {
        player.answer();
        if (!found["small"]) spendToUnderEight(player);
        player.endWeek();
      }
    }
  }
  expect(Object.keys(found).sort()).toEqual([...wanted].sort());
  mkdirSync(new URL("../test-data/", import.meta.url), { recursive: true });
  writeFileSync(new URL("../test-data/thefts.json", import.meta.url), JSON.stringify(found));
}, 600_000);

/** In a week whose end brings a pickpocket, shops until less than $8 is left for them to find. */
function spendToUnderEight(player: Player): void {
  // The same week ended on the side, to see what it takes and from how much.
  const coming = player.engine.submitAction(player.state, "end_week");
  if (!coming.ok || !coming.value) return;
  const kind = coming.value.kindState as unknown as { pendingEventResponses: Pending[]; player: { finances: { cashCents: number } } };
  const theft = kind.pendingEventResponses.find((p) => p.eventId === "event-pickpocketed");
  const before = theft ? kind.player.finances.cashCents + theft.takenCents! : 0;
  if (before < 800) return;
  const market = player.view.planning.destinations.find((d) => d.locationId === "market");
  const goods = (market?.options ?? []).filter((o) => o.actionType === "shop" && o.available);
  // Each total that can be spent, with one set of goods that spends it.
  const totals = new Map<number, string[]>([[0, []]]);
  for (const good of goods) {
    for (const [total, chosen] of [...totals]) {
      const next = total + good.moneyCostCents;
      if (next < before && !totals.has(next)) totals.set(next, [...chosen, good.targetId!]);
    }
  }
  const spend = [...totals].find(([total]) => before - total < 800);
  if (!spend) return;
  player.goTo("market");
  for (const item of spend[1]) player.offer("shop", item);
}

function cash(state: unknown): number {
  const found = JSON.stringify(state).match(/"cashCents":(-?\d+)/);
  return Number(found![1]);
}

/**
 * Two pickpockets waiting at once. The published campaign cannot bring this about by itself, since
 * nothing schedules a pickpocket and its cooldown outlasts a week, so the save is altered to hold two
 * already due. Everything after that is the engine's.
 */
it("records two pickpockets waiting at once, from an altered save", async () => {
  const session = () => new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: content.campaignId });
  const pickpockets = (envelope: string) => (JSON.parse(envelope) as { state: { kindState: { pendingEventResponses: Pending[] } } })
    .state.kindState.pendingEventResponses.filter((p) => p.eventId === "event-pickpocketed");

  for (let n = 0; n < 200; n++) {
    const game = session();
    await game.newGame(`twins-${n}`);
    // Spent down to $32 after rent, so the second theft finds less than the first.
    for (const [actionType, targetId] of [["travel", "market"], ["shop", "item-used-bicycle"], ["shop", "item-sewing-kit"], ["shop", "item-paperback-novel"]] as const) {
      expect((await game.submit("plan.add", { actionType, targetId })).ok).toBe(true);
    }
    const saved = JSON.parse(game.exportEnvelope()) as {
      state: { kindState: { scheduledEvents: unknown[] } }; replayCompatible: boolean; checksum: string;
    };
    for (const id of ["due-1", "due-2"]) {
      saved.state.kindState.scheduledEvents.push({ id, eventId: "event-pickpocketed", scheduledWeek: 1, createdWeek: 1 });
    }
    saved.checksum = sha256Hex(canonicalize({ state: saved.state, replayCompatible: saved.replayCompatible }));
    await game.importEnvelope(canonicalize(saved));
    if (!(await game.submit("end_week")).ok) continue;
    const envelope = game.exportEnvelope();
    const pending = pickpockets(envelope);
    // Different amounts, so that an answer given to the wrong one shows.
    // And nothing else waiting, so these two answers are all the week asks for.
    const waiting = (JSON.parse(envelope) as { state: { kindState: { pendingEventResponses: unknown[] } } }).state.kindState.pendingEventResponses;
    if (pending.length !== 2 || waiting.length !== 2 || pending[0]!.takenCents === pending[1]!.takenCents) continue;
    expect(pending[0]!.id).not.toBe(pending[1]!.id);

    expect((await game.submit("plan.add", answer(pending[0]!, "report-it").params!)).ok).toBe(true);
    // One answer is one answer: the other still waits.
    expect((await game.submit("end_week")).ok).toBe(false);
    expect((await game.submit("plan.add", answer(pending[1]!, "write-it-off").params!)).ok).toBe(true);
    expect((await game.submit("end_week")).ok).toBe(true);
    const after = comparable(game.exportEnvelope());
    // Both are settled; the new week may bring something else.
    expect(pickpockets(game.exportEnvelope())).toEqual([]);

    mkdirSync(new URL("../test-data/", import.meta.url), { recursive: true });
    writeFileSync(new URL("../test-data/twins.json", import.meta.url),
      JSON.stringify({ envelope, after, takenCents: pending.map((p) => p.takenCents) }));
    return;
  }
  expect.unreachable("no seed left two pickpockets with different amounts");
});
