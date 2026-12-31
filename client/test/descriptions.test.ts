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

const content = loadGameContent(JSON.parse(readFileSync(new URL("../../content/stable-life.json", import.meta.url), "utf8")) as PortableCampaign);
type Described = { id: string; descriptionKey: string };

async function start() {
  const games = new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: content.campaignId });
  await games.newGame("described");
  const snapshot = await games.snapshot();
  const view = snapshot.scene.view.kindView as SimulationView;
  const about = (list: readonly unknown[], id: string) => snapshot.strings[(list as Described[]).find((d) => d.id === id)!.descriptionKey]!;
  const draw = (shown: SimulationView) =>
    gameView({ snapshot, view: shown, status: "saved", history: [], content: content.content, names: naming(content.content, snapshot.strings) });
  const text = new TextGame(content, games, { write: async () => {}, read: async () => undefined });
  return { games, view, about, draw, text };
}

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

it("describes a thing where it is bought and once it is owned", async () => {
  const { games, about, draw, text } = await start();
  const now = async () => (await games.snapshot()).scene.view.kindView as SimulationView;
  const shop = (await now()).planning.options.find((o) => o.actionType === "shop")!;
  const place = shop.offeredAt?.find((p) => p.reachableNow);
  for (const targetId of (await now()).planning.destinations.find((d) => d.locationId === place?.locationId)?.route ?? [])
    await games.submit("plan.add", { actionType: "travel", targetId });
  const offered = (await now()).planning.options.filter((o) => o.actionType === "shop" && o.available);
  expect(offered.length).toBeGreaterThan(0);
  const html = draw(await now());
  const look = await text.run("look");
  for (const { targetId } of offered) {
    expect(html).toContain(esc(about(content.content.items, targetId!)));
    expect(look).toContain(about(content.content.items, targetId!));
  }
  const bought = offered[0]!.targetId!;
  expect((await games.submit("plan.add", { actionType: "shop", targetId: bought })).ok).toBe(true);
  expect((await games.submit("end_week")).ok).toBe(true);
  const owner = await now();
  const thing = owner.inventory.find((i) => i.definitionId === bought);
  // What is eaten in the week is gone from the list, so it has nothing to describe there.
  const held = owner.inventory[0];
  expect(thing ?? held).toBeDefined();
  const mine = draw(owner);
  const inventory = await text.run("inventory");
  for (const { definitionId } of owner.inventory) {
    expect(mine).toContain(esc(about(content.content.items, definitionId)));
    expect(inventory).toContain(about(content.content.items, definitionId));
  }
});
