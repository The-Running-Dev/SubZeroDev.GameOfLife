/** The saves kept with each release record open in this build, unchanged, and play on. */
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { expect, it } from "vitest";

import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions } from "../src/platform/session.js";
import { content } from "./published.js";

const releases = new URL("../../releases/", import.meta.url);
const records = readdirSync(releases).flatMap((version) =>
  ["", ...readdirSync(new URL(`${version}/`, releases))]
    .map((folder) => `${version}/${folder ? `${folder}/` : ""}save.json`)
    .filter((file) => existsSync(new URL(file, releases))),
);

it.each(records)("opens releases/%s", async (file) => {
  const envelope = readFileSync(new URL(file, releases), "utf8");
  const saved = JSON.parse(envelope) as { campaignId: string; state: object };
  const games = new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: content.campaignId });
  await games.importEnvelope(envelope);
  expect(games.campaignId).toBe(saved.campaignId);
  const state = () => (JSON.parse(games.exportEnvelope()) as { state: { campaignVersion: string } }).state;
  const opened = state();
  // 0.1.0 is migrated on the way in (test/cases.test.ts); a current save is kept as it was.
  if ((saved.state as { campaignVersion: string }).campaignVersion === opened.campaignVersion) expect(opened).toEqual(saved.state);
  // Asking for the consequences of what is on offer leaves the save as it was.
  await games.snapshot();
  expect(state()).toEqual(opened);
});
