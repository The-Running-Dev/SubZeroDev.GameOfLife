/**
 * Saves that stand one week before something the screens have to say: a won race, a warning, its
 * recovery, a dismissal, raises, and savings counted toward the money goal. The browser tests open
 * them and end the week.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";

import { buildClassicCampaign, CLASSIC_VARIANTS } from "../../src/campaigns/classic.js";
import { FOOD_SERVICE, Player, playWeek } from "../../src/campaigns/stable-life.player.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions } from "../src/platform/session.js";
import type { View } from "../src/ui/game-view.js";
import { money, useCulture } from "../src/ui/money.js";
import { content } from "./published.js";

const saved: Record<string, unknown> = {};

type Step = { actionId: string; params?: Record<string, string | number> };

/** The player's game in the client's own session, so its envelope is one the screens could write. */
async function envelopeOf(seed: string, campaignId: string, actions: Step[]) {
  const games = new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: content.campaignId });
  await games.newGame(seed, {}, campaignId);
  for (const step of actions) expect((await games.submit(step.actionId, step.params)).ok).toBe(true);
  const envelope = games.exportEnvelope();
  const view = async () => (await games.snapshot()).scene.view.kindView as View;
  return { envelope, games, view };
}
const log = (player: Player) => [...(player.state.actionLog as unknown as Step[])];
const solo = content.campaignId;
const record = (name: string, value: unknown) => {
  saved[name] = value;
  mkdirSync(new URL("../test-data/", import.meta.url), { recursive: true });
  writeFileSync(new URL("../test-data/screens.json", import.meta.url), JSON.stringify(saved));
};

const employment = (player: Player) => player.kind.player.career.currentEmployment as { warnings?: number; weeklyPayCents: number } | undefined;

/** Food and sleep, so that only the thing under test goes wrong. */
function keep(player: Player): void {
  player.answer();
  const { energy } = player.kind.player.needs;
  if (energy < 45 && player.reach("home", 1)) player.offer("rest");
  if (!player.kind.player.inventory.some((i) => i.definitionId.startsWith("item-groceries")) && player.reach("market", 1)) player.offer("shop", "item-groceries-poor");
}

it("records a race the player is about to win", async () => {
  const variant = CLASSIC_VARIANTS[0]!;
  for (let n = 0; n < 60; n++) {
    const seed = `win-${n}`;
    const player = new Player(seed, { id: variant.id, build: () => buildClassicCampaign(variant) });
    while (!player.over) playWeek(player, FOOD_SERVICE);
    if (player.view.resolution?.resolution === "rival_won" || !player.view.goals.some((g) => g.status === "completed")) continue;
    const actions = log(player);
    const last = actions.map((a) => a.actionId).lastIndexOf("end_week");
    const { envelope, games, view } = await envelopeOf(seed, variant.id, actions.slice(0, last));
    // A race still being run, so the win is over the rival and not only over the goals.
    expect((await games.submit("end_week")).ok).toBe(true);
    if ((await view()).rivals?.[0]?.status !== "playing") continue;
    record("win", { envelope });
    return;
  }
  throw new Error("no seed in 60 let the player finish first");
}, 120_000);

it("records a warning, the week that clears it and the week that dismisses", async () => {
  search: for (let n = 0; n < 40; n++) {
    const seed = `warned-${n}`;
    const player = new Player(seed);
    player.hire("job-dishwasher");
    let warn: Step[] | undefined;
    for (let week = 0; week < 8 && !warn; week++) {
      keep(player);
      const before = log(player);
      player.endWeek();
      if (employment(player)?.warnings) warn = before;
    }
    if (!warn) continue;
    const warned = log(player);

    // Missing on: the warned job ends.
    let dismiss: Step[] | undefined;
    for (let week = 0; week < 6 && !dismiss; week++) {
      keep(player);
      const before = log(player);
      player.endWeek();
      if (!player.job) dismiss = before;
    }
    if (!dismiss) continue;

    // Turning up again from the warning: it is cleared.
    const again = new Player(seed);
    for (const step of warned) again.submit(step.actionId, step.params);
    again.arrived();
    let recover: Step[] | undefined;
    for (let week = 0; week < 8 && !recover; week++) {
      keep(again);
      if (again.reach("workplace")) again.offer("work");
      const before = log(again);
      again.endWeek();
      if (!again.job) continue search;
      if (!employment(again)?.warnings) recover = before;
    }
    if (!recover) continue;
    record("warn", { envelope: (await envelopeOf(seed, solo, warn)).envelope });
    record("dismiss", { envelope: (await envelopeOf(seed, solo, dismiss)).envelope });
    record("recover", { envelope: (await envelopeOf(seed, solo, recover)).envelope });
    return;
  }
  throw new Error("no seed in 40 warned, recovered and dismissed");
}, 120_000);

it("records a raise granted, one refused, the wait after it and the top of the job", async () => {
  useCulture({ currency: "USD", locale: "en" });
  const found: Record<string, unknown> = {};
  for (let n = 0; n < 60 && !(found["granted"] && found["refused"] && found["top"]); n++) {
    const seed = `raise-${n}`;
    const player = new Player(seed);
    player.hire("job-dishwasher");
    for (let week = 0; week < 45 && !player.over && player.job; week++) {
      player.answer();
      const job = player.job;
      const asked = player.reach("workplace") && player.offer("negotiate_job_terms");
      const pay = employment(player)!.weeklyPayCents;
      const now = player.kind.calendar.currentWeek;
      // The rest of the week as a sensible player spends it; the log before its end is the save.
      playWeek(player, FOOD_SERVICE, { study: false });
      const actions = log(player);
      const before = actions.slice(0, actions.map((a) => a.actionId).lastIndexOf("end_week"));
      if (!asked || player.job !== job) continue;
      const raised = employment(player)!.weeklyPayCents > pay;
      const key = raised ? "granted" : "refused";
      found[key] ??= { envelope: (await envelopeOf(seed, solo, before)).envelope, next: now + 8 };
      const standing = player.view.planning.raise!;
      if (raised && standing.raiseCents === 0 && !found["top"]) {
        expect(standing.weeklyPayCents).toBe(standing.ceilingWeeklyPayCents);
        player.answer();
        player.reach("workplace");
        found["top"] = { envelope: (await envelopeOf(seed, solo, log(player))).envelope, pay: money(standing.ceilingWeeklyPayCents) };
      }
    }
  }
  expect(Object.keys(found).sort()).toEqual(["granted", "refused", "top"]);
  for (const [name, value] of Object.entries(found)) record(name, value);
}, 240_000);

it("records a week that moves cash into savings and keeps it in the money goal", async () => {
  useCulture({ currency: "USD", locale: "en" });
  const seed = "saver";
  const player = new Player(seed);
  keep(player);
  expect(player.reach("bank")).toBe(true);
  player.plan("deposit_savings", undefined, { amountCents: 5_000 });
  const actions = log(player);
  const { envelope, games, view } = await envelopeOf(seed, solo, actions);
  expect((await games.submit("end_week")).ok).toBe(true);
  const { finances } = await view();
  expect(finances.savingsCents).toBe(5_000);
  record("savings", { envelope, total: money(finances.cashCents + finances.savingsCents), savings: money(finances.savingsCents) });
});
