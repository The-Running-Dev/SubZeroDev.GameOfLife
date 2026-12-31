/** A job, a place and a thing are each described where the player meets them, on screen and in text. */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { PortableCampaign, SimulationView } from "@the-running-dev/game-engine";

import { loadGameContent } from "../src/content.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions } from "../src/platform/session.js";
import { TextGame } from "../src/text/game.js";
import { gameView } from "../src/ui/game-view.js";
import { esc, naming } from "../src/ui/text.js";

const sofiaStrings = (JSON.parse(readFileSync(new URL("../../content/bulgaria.json", import.meta.url), "utf8")) as { strings: Record<string, string> }).strings;
const load = (file: string) => loadGameContent(JSON.parse(readFileSync(new URL(`../../content/${file}`, import.meta.url), "utf8")) as PortableCampaign);
const content = load("stable-life.json");
type Described = { id: string; descriptionKey: string };

async function start(pack = content) {
  const storage = new MemorySaveStorage();
  const session = () => new GameSessions({ engine: pack.engine, registry: pack.registry, storage, campaignId: pack.campaignId });
  const games = session();
  await games.newGame("described");
  const snapshot = await games.snapshot();
  const view = snapshot.scene.view.kindView as SimulationView;
  const about = (list: readonly unknown[], id: string) => snapshot.strings[(list as Described[]).find((d) => d.id === id)!.descriptionKey]!;
  const draw = (shown: SimulationView, strings = snapshot.strings) =>
    gameView({ snapshot, view: shown, status: "saved", history: [], content: pack.content, names: naming(pack.content, strings) });
  const reads = (game: GameSessions) => new TextGame(pack, game, { write: async () => {}, read: async () => undefined });
  const now = async (game = games) => (await game.snapshot()).scene.view.kindView as SimulationView;
  /** Plans the way to the nearest place that sells. */
  const toShop = async () => {
    const shop = (await now()).planning.options.find((o) => o.actionType === "shop")!;
    const place = shop.offeredAt?.find((p) => p.reachableNow);
    for (const targetId of (await now()).planning.destinations.find((d) => d.locationId === place?.locationId)?.route ?? [])
      await games.submit("plan.add", { actionType: "travel", targetId });
  };
  return { games, session, snapshot, view, about, draw, text: reads(games), reads, now, toShop };
}

/** The belongings row of the screen's "Your life" card, and nothing else on the page. */
const belongings = (html: string): string => html.slice(html.indexOf("<dt>Belongings</dt>")).split("</dl>")[0]!;

it("describes every job, the place the player is in and every place they could go", async () => {
  const { view, about, draw, text } = await start();
  const html = draw(view);
  const jobs = await text.run("jobs");
  const look = await text.run("look");
  const map = await text.run("map");
  expect(view.planning.jobs.length).toBeGreaterThan(1);
  for (const { jobId } of view.planning.jobs) {
    expect(html).toContain(esc(about(content.content.jobs, jobId)));
    expect(jobs).toContain(about(content.content.jobs, jobId));
  }
  const here = about(content.content.locations, view.planning.locationId);
  expect(html).toContain(esc(here));
  expect(look).toContain(here);
  expect(view.planning.destinations.length).toBeGreaterThan(1);
  for (const { locationId } of view.planning.destinations) {
    expect(html).toContain(esc(about(content.content.locations, locationId)));
    expect(map).toContain(about(content.content.locations, locationId));
  }
});

it("describes the very thing bought, where it is bought, once it is owned and after a reload", async () => {
  const bought = "item-paperback-novel";
  const { games, session, about, draw, text, reads, now, toShop } = await start();
  const said = about(content.content.items, bought);
  expect((await now()).inventory.map((i) => i.definitionId)).not.toContain(bought);
  await toShop();
  const shopping = await now();
  expect(shopping.planning.options.some((o) => o.actionType === "shop" && o.targetId === bought && o.available)).toBe(true);
  expect(draw(shopping)).toContain(esc(said));
  expect(await text.run("look")).toContain(said);

  expect((await games.submit("plan.add", { actionType: "shop", targetId: bought })).ok).toBe(true);
  expect((await games.submit("end_week")).ok).toBe(true);
  expect((await now()).inventory.map((i) => i.definitionId)).toContain(bought);
  expect(belongings(draw(await now()))).toContain(esc(said));
  expect(await text.run("inventory")).toContain(said);

  const again = session();
  await again.load(games.slotId!);
  const kept = await now(again);
  expect(kept.inventory.map((i) => i.definitionId)).toContain(bought);
  expect(belongings(draw(kept))).toContain(esc(said));
  expect(await reads(again).run("inventory")).toContain(said);
});

it("shows a description as text and nothing at all where there is none", async () => {
  const { snapshot, draw, now, toShop } = await start();
  await toShop();
  const view = await now();
  const key = (content.content.items as unknown as Described[]).find((d) => d.id === "item-paperback-novel")!.descriptionKey;
  const hostile = `<img src=x onerror=alert(1)> & "quoted"`;
  const escaped = draw(view, { ...snapshot.strings, [key]: hostile });
  expect(escaped).toContain(esc(hostile));
  expect(escaped).not.toContain("<img");
  const without = { ...snapshot.strings };
  delete without[key];
  const bare = draw(view, without);
  expect(bare).not.toContain(esc(snapshot.strings[key]!));
  expect(bare).not.toContain(key);
  expect(bare).not.toContain('<p class="about"></p>');
  expect(bare).not.toContain("undefined");
});

it("says Sofia's own descriptions on screen and in text", async () => {
  const sofia = load("bulgaria.json");
  const { view, about, draw, text } = await start(sofia);
  const html = draw(view);
  const map = await text.run("map");
  for (const { locationId } of view.planning.destinations) {
    const said = about(sofia.content.locations, locationId);
    expect(said).toBe(sofiaStrings[`bulgaria.location.${locationId}.description`]);
    expect(html).toContain(esc(said));
    expect(map).toContain(said);
  }
});

it.each(["stable-life.json", "classic-standard-steady.json", "bulgaria.json"])("says nothing untrue of home after a move in %s, on screen and in text", async (file) => {
  const pack = load(file);
  const { games, about, draw, text, now } = await start(pack);
  expect((await games.submit("plan.add", { actionType: "move_housing", targetId: "housing-cheap-studio" })).ok).toBe(true);
  expect((await games.submit("end_week")).ok).toBe(true);
  const moved = await now();
  expect(moved.housing.definitionId).toBe("housing-cheap-studio");
  expect(moved.planning.locationId).toBe("home");
  const said = about(pack.content.locations, "home");
  expect(said).toContain("Wherever you currently sleep.");
  expect(said).not.toMatch(/rented room/i);
  expect(draw(moved)).toContain(esc(said));
  expect(await text.run("look")).toContain(said);
});

it("says what bargain groceries cost in health before they are bought, on screen and in text", async () => {
  const { draw, text, now, toShop, about } = await start();
  await toShop();
  const said = about(content.content.items, "item-groceries-poor");
  expect(said).toMatch(/Health −3/);
  expect(draw(await now())).toContain(esc(said));
  expect(await text.run("look")).toContain(said);
});
