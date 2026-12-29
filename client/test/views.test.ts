/** Records saves that are partway through something, for the browser tests to open. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { PortableCampaign, SimulationView } from "@the-running-dev/game-engine";

import { loadGameContent } from "../src/content.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions } from "../src/platform/session.js";
import { explore } from "./explorer.js";

const content = loadGameContent(JSON.parse(readFileSync(new URL("../../content/stable-life.json", import.meta.url), "utf8")) as PortableCampaign);

it("records a save with an offer open and a course under way and a theft and a microwave complaint unanswered", async () => {
  const wanted: Record<string, (view: SimulationView) => boolean> = {
    offer: (view) => view.activeOpportunities.length > 0 && view.pendingEventResponses.length === 0,
    course: (view) => view.education.enrollments.some((e) => e.status === "active") && view.pendingEventResponses.length === 0 && view.calendar.currentWeek < 40,
    theft: (view) => view.pendingEventResponses.some((r) => r.eventId === "event-pickpocketed") && view.plan.actions.length === 0,
    microwave: (view) =>
      view.pendingEventResponses.some((r) => r.eventId === "event-microwave-objects") && view.plan.actions.length === 0 && view.finances.cashCents >= 2000,
  };
  const found: Record<string, string> = {};
  for (const { seed, player } of explore(Array.from({ length: 20 }, (_, i) => `explore-${i}`))) {
    const game = new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: content.campaignId });
    await game.newGame(seed);
    for (const entry of player.state.actionLog) {
      const { actionId, params } = entry as { actionId: string; params?: Record<string, string | number> };
      expect((await game.submit(actionId, params)).ok).toBe(true);
      const view = (await game.snapshot()).scene.view.kindView as SimulationView;
      for (const [name, holds] of Object.entries(wanted)) if (!found[name] && holds(view)) found[name] = game.exportEnvelope();
      if (Object.keys(found).length === 4) break;
    }
    if (Object.keys(found).length === 4) break;
  }
  expect(Object.keys(found).sort()).toEqual(["course", "microwave", "offer", "theft"]);
  mkdirSync(new URL("../test-data/", import.meta.url), { recursive: true });
  writeFileSync(new URL("../test-data/saves.json", import.meta.url), JSON.stringify(found));
}, 120_000);
