/**
 * Saves written by the installed Windows application, loaded by the client a web build serves.
 * installer.yml points FASTLANE_PACKAGED_SAVES at the acceptance results; without it nothing runs.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";
import type { PortableCampaign } from "@the-running-dev/game-engine";

import { loadGameContent } from "../src/content.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions } from "../src/platform/session.js";

const folder = process.env["FASTLANE_PACKAGED_SAVES"];
const content = loadGameContent(JSON.parse(readFileSync(new URL("../../content/stable-life.json", import.meta.url), "utf8")) as PortableCampaign);

it.skipIf(!folder)("loads what each installed package saved", async () => {
  const files = readdirSync(folder!, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith("windows-save.json"));
  expect(files).toHaveLength(3);
  for (const file of files) {
    const envelope = (JSON.parse(readFileSync(path.join(folder!, file), "utf8")) as { current: string }).current;
    const game = new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: content.campaignId });
    await game.importEnvelope(envelope);
    expect((await game.snapshot()).scene.view.kindView).toMatchObject({ calendar: { currentWeek: 2 } });
  }
});
