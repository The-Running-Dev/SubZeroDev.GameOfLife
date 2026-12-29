/**
 * Saves from the published campaign for the borrowing limit, with what the screens must show and
 * the state each case must end in.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { PortableCampaign, SimulationView } from "@the-running-dev/game-engine";

import { FOOD_SERVICE, Player, playWeek } from "../../src/campaigns/stable-life.player.js";
import { loadGameContent } from "../src/content.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions } from "../src/platform/session.js";

const content = loadGameContent(JSON.parse(readFileSync(new URL("../../content/stable-life.json", import.meta.url), "utf8")) as PortableCampaign);

type Step = { actionId: string; params?: Record<string, string | number> };

const log = (player: Player): Step[] =>
  player.state.actionLog.map((entry) => {
    const { actionId, params } = entry as Step;
    return { actionId, ...(params ? { params } : {}) };
  });

async function session(seed: string, steps: Step[]) {
  const game = new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: content.campaignId });
  await game.newGame(seed);
  for (const step of steps) expect((await game.submit(step.actionId, step.params)).ok).toBe(true);
  return game;
}

const view = async (game: GameSessions) => (await game.snapshot()).scene.view.kindView as SimulationView;

it("records the borrowing cases from the published campaign", async () => {
  const player = new Player("a");
  for (let week = 0; week < 8; week++) playWeek(player, FOOD_SERVICE, { study: false });
  player.answer().goTo("bank");
  const worked = await session("a", log(player));
  const before = (await view(worked)).planning.borrowing!;
  expect(before.availableCents).toBeGreaterThan(100);
  const envelope = worked.exportEnvelope();

  // One cent over is refused; all of it is lent.
  const over = await worked.submit("plan.add", { actionType: "borrow_money", amountCents: before.availableCents + 1 });
  expect(over.ok ? "accepted" : over.errors[0]?.code).toBe("credit_limit_reached");
  expect((await worked.submit("plan.add", { actionType: "borrow_money", amountCents: before.availableCents })).ok).toBe(true);
  expect((await worked.submit("end_week")).ok).toBe(true);
  const after = { ...(JSON.parse(worked.exportEnvelope()) as { state: object }).state, gameId: "x" };
  const owing = await view(worked);

  // Odd cents: all but 50c, then the 50c in two parts, and two repayments of the same kind.
  const odd = await session("a", []);
  await odd.importEnvelope(envelope);
  const take = async (actionType: string, amountCents: number) => expect((await odd.submit("plan.add", { actionType, amountCents })).ok, `${actionType} ${amountCents}`).toBe(true);
  await take("borrow_money", before.availableCents - 50);
  expect((await view(odd)).planning.borrowing!.availableCents).toBe(50);
  await take("borrow_money", 37);
  await take("borrow_money", 13);
  expect((await view(odd)).planning.borrowing!.availableCents).toBe(0);
  expect((await odd.submit("end_week")).ok).toBe(true);
  await take("repay_debt", 1055);
  await take("repay_debt", 1);
  expect((await odd.submit("end_week")).ok).toBe(true);
  const cents = { ...(JSON.parse(odd.exportEnvelope()) as { state: object }).state, gameId: "x" };

  // Four weeks without a wage and there is nothing to lend against.
  player.goTo("home");
  for (let week = 0; week < 4; week++) player.answer().endWeek();
  player.answer().goTo("bank");
  const lapsed = await session("a", log(player));
  expect((await view(lapsed)).planning.borrowing).toMatchObject({ limitCents: 0, availableCents: 0 });

  mkdirSync(new URL("../test-data/", import.meta.url), { recursive: true });
  writeFileSync(new URL("../test-data/borrowing.json", import.meta.url), JSON.stringify({
    worked: { envelope, ...before },
    after,
    cents,
    owing: { debtCents: owing.finances.debtCents, ...owing.planning.borrowing! },
    lapsed: lapsed.exportEnvelope(),
  }));
}, 120_000);
