/**
 * A job application whose odds may still move before the week ends. No scripted player gets the
 * skill a checked job asks for, so the save is altered to hold it; everything else is the engine's.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import { canonicalize, sha256Hex } from "subzerodev-data-json";
import type { PortableCampaign, SimulationView } from "@the-running-dev/game-engine";

import { loadGameContent } from "../src/content.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions } from "../src/platform/session.js";

const content = loadGameContent(JSON.parse(readFileSync(new URL("../../content/stable-life.json", import.meta.url), "utf8")) as PortableCampaign);
const session = () => new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: content.campaignId });

it("records an application for a checked job, from an altered save", async () => {
  const game = session();
  await game.newGame("application");
  const view = async () => (await game.snapshot()).scene.view.kindView as SimulationView;
  const plan = async (actionType: string, targetId?: string) =>
    expect((await game.submit("plan.add", { actionType, ...(targetId ? { targetId } : {}) })).ok, `${actionType} ${targetId ?? ""}`).toBe(true);
  await plan("travel", "market");
  await plan("shop", "item-work-uniform");
  expect((await game.submit("end_week")).ok).toBe(true);

  const saved = JSON.parse(game.exportEnvelope()) as { state: { kindState: { player: { skills: Record<string, number> } } }; replayCompatible: boolean; checksum: string };
  saved.state.kindState.player.skills["cooking"] = 30;
  saved.checksum = sha256Hex(canonicalize({ state: saved.state, replayCompatible: saved.replayCompatible }));
  await game.importEnvelope(canonicalize(saved));
  const [first] = (await view()).planning.destinations.find((d) => d.locationId === "employment-office")!.route ?? [];
  expect(first).toBeDefined();
  for (const hop of (await view()).planning.destinations.find((d) => d.locationId === "employment-office")!.route!) await plan("travel", hop);
  await plan("search_for_work");
  const envelope = game.exportEnvelope();

  const option = (await view()).planning.options.find((o) => o.actionType === "apply_for_job" && o.targetId === "job-line-cook")!;
  expect(option).toMatchObject({ available: true, chanceMayChange: true });
  await plan("apply_for_job", "job-line-cook");
  const entry = (await view()).planning.entries.at(-1)!;
  expect(entry).toMatchObject({ actionType: "apply_for_job", ok: true, chanceMayChange: true, successChance: option.successChance });
  expect((await game.submit("end_week")).ok).toBe(true);
  const after = { ...(JSON.parse(game.exportEnvelope()) as { state: object }).state, gameId: "x" };

  mkdirSync(new URL("../test-data/", import.meta.url), { recursive: true });
  writeFileSync(new URL("../test-data/application.json", import.meta.url), JSON.stringify({ envelope, after, chance: option.successChance }));
});
