/**
 * The Classic campaigns as the browser tests carry them, and a save that stands one week before the
 * rival wins. The export does not publish these campaigns yet, so they are built here from the same
 * sources with the same call.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { PortableCampaign } from "@the-running-dev/game-engine";
import { toPortable } from "@the-running-dev/game-engine/authoring";

import { buildClassicCampaign, classicCatalog, CLASSIC_VARIANTS } from "../../src/campaigns/classic.js";
import { FOOD_SERVICE, Player, playWeek } from "../../src/campaigns/stable-life.player.js";
import { loadGameContent } from "../src/content.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions } from "../src/platform/session.js";
import { choose, disclosure } from "../src/ui/choice.js";
import type { View } from "../src/ui/game-view.js";
import { describeChange, naming } from "../src/ui/text.js";

const solo = JSON.parse(readFileSync(new URL("../../content/stable-life.json", import.meta.url), "utf8")) as PortableCampaign;
const variants = Object.values(CLASSIC_VARIANTS);
const classics = variants.map((variant) => {
  const built = buildClassicCampaign(variant);
  if (!built.ok || !built.value) throw new Error(built.errors.map((e) => e.code).join(", "));
  return toPortable(built.value, classicCatalog(variant));
});
const content = loadGameContent(solo, ...classics);

const open = (storage = new MemorySaveStorage()) =>
  new GameSessions({ engine: content.engine, registry: content.registry, storage, campaignId: content.campaignId });

it("writes the Classic campaigns for the browser build", () => {
  mkdirSync(new URL("../test-data/campaigns/", import.meta.url), { recursive: true });
  classics.forEach((portable, i) => writeFileSync(new URL(`../test-data/campaigns/${i}.json`, import.meta.url), JSON.stringify(portable)));
});

it("leads two choices to one campaign each, and says what the rival starts with", () => {
  expect(choose(content.campaigns, {}).campaign.id).toBe(content.campaignId);
  const race = (difficulty: string, rival: string) => choose(content.campaigns, { mode: "Classic: race a rival", difficulty, rival }).campaign;
  const picked = ["Standard", "Hard"].flatMap((d) => ["Gordon Pell, Who Has a Plan", "Vivian Stahl, Already Early"].map((r) => race(d, r).id));
  expect(new Set(picked).size).toBe(4);
  expect(disclosure(race("Standard", "Gordon Pell, Who Has a Plan"))).toBe("The rival starts with nothing that you do not.");
  expect(disclosure(race("Hard", "Gordon Pell, Who Has a Plan"))).toBe("The rival starts with: Cooking +30, Programming +30, Discipline +30.");
});

it("reopens each save in its own campaign", async () => {
  const storage = new MemorySaveStorage();
  const games = open(storage);
  const slots = new Map<string, string>();
  for (const campaign of content.campaigns) {
    await games.newGame(`own-${campaign.id}`, {}, campaign.id);
    slots.set(games.slotId!, campaign.id);
    await games.close();
  }
  for (const [slot, campaignId] of slots) {
    await games.load(slot);
    expect(games.campaignId).toBe(campaignId);
    expect((await games.submit("end_week")).ok).toBe(true);
    await games.close();
  }
});

it("records a week that a rival is about to win", async () => {
  const variant = variants.at(-1)!;
  const build = () => buildClassicCampaign(variant);
  for (let n = 0; n < 60; n++) {
    const seed = `race-${n}`;
    const player = new Player(seed, { id: variant.id, build });
    // A player who keeps a job and never studies cannot win, so only the rival or the year ends it.
    while (!player.over) playWeek(player, FOOD_SERVICE, { study: false });
    if (player.kind.resolution?.resolution !== "rival_won") continue;

    const games = open();
    await games.newGame(seed, {}, variant.id);
    const actions = player.state.actionLog as unknown as { actionId: string; params?: Record<string, string | number> }[];
    const last = actions.map((a) => a.actionId).lastIndexOf("end_week");
    for (const step of actions.slice(0, last)) expect((await games.submit(step.actionId, step.params)).ok).toBe(true);
    const envelope = games.exportEnvelope();
    expect((await games.submit("end_week")).ok).toBe(true);
    const scene = (await games.snapshot()).scene;
    const view = scene.view.kindView as View;
    expect(scene.status).not.toBe("active");
    expect(view.resolution?.resolution).toBe("rival_won");
    writeFileSync(new URL("../test-data/rival-win.json", import.meta.url), JSON.stringify({ envelope, rival: variant.rivalName.text }));
    return;
  }
  throw new Error("no seed in 60 let the rival finish first");
});

// The post itself is the engine's to refuse (its S216 tests); what is held here is how it is said.
it("says that a post was taken", async () => {
  const games = open();
  await games.newGame("taken", {}, variants[0]!.id);
  const { strings } = await games.snapshot();
  const campaign = content.campaigns.find((c) => c.id === games.campaignId)!;
  const names = naming(campaign.content, strings);
  const job = (campaign.content.jobs as unknown as { id: string; contested?: boolean }[]).find((j) => j.contested)!;
  expect(names.text("simulation.reason.position_filled", "missing")).toBe("Someone else has that place.");
  const line = describeChange({ path: `player.career.contests.${job.id}`, op: "set", value: "position_filled", reason: "position_filled", visible: true }, names);
  expect(line).toEqual({ what: `Post: ${names.name(job.id)}`, amount: "taken", why: "Someone else has that place." });
});

it("says a promotion that went to someone else", async () => {
  const games = open();
  await games.newGame("promotion", {}, variants[0]!.id);
  const { strings } = await games.snapshot();
  const campaign = content.campaigns.find((c) => c.id === games.campaignId)!;
  const names = naming(campaign.content, strings);
  const job = (campaign.content.jobs as unknown as { id: string }[])[0]!;
  const line = describeChange({ path: `player.career.promotion.${job.id}.outcome`, op: "set", value: "position_filled", reason: "position_filled", visible: true }, names);
  expect(line).toMatchObject({ what: `Post: ${names.name(job.id)}`, amount: "taken" });
});

it("records a week in which the rival holds a post or a home", async () => {
  const variant = variants.at(-1)!;
  for (let n = 0; n < 20; n++) {
    const seed = `taken-${n}`;
    const player = new Player(seed, { id: variant.id, build: () => buildClassicCampaign(variant) });
    // A player who keeps a job stays in the game long enough for the rival to get ahead.
    while (!player.over && !player.view.planning.taken) playWeek(player, FOOD_SERVICE, { study: false });
    if (player.over) continue;

    const games = open();
    await games.newGame(seed, {}, variant.id);
    for (const step of player.state.actionLog as unknown as { actionId: string; params?: Record<string, string | number> }[]) {
      expect((await games.submit(step.actionId, step.params)).ok).toBe(true);
    }
    const { scene, strings } = await games.snapshot();
    const taken = (scene.view.kindView as View).planning.taken![0]!;
    const name = naming(content.campaigns.find((c) => c.id === variant.id)!.content, strings).name(taken.targetId);
    mkdirSync(new URL("../test-data/", import.meta.url), { recursive: true });
    writeFileSync(new URL("../test-data/rival-taken.json", import.meta.url), JSON.stringify({ envelope: games.exportEnvelope(), name, rival: variant.rivalName.text }));
    return;
  }
  throw new Error("the rival took nothing in 20 games");
});
