/** The week's report names the post a promotion was won for, missed, held back from or lost to the rival. */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { PortableCampaign } from "@the-running-dev/game-engine";

import { loadGameContent } from "../src/content.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions } from "../src/platform/session.js";
import { describeChange, naming } from "../src/ui/text.js";

const content = loadGameContent(JSON.parse(readFileSync(new URL("../../content/stable-life.json", import.meta.url), "utf8")) as PortableCampaign);

it("names the post in every promotion outcome", async () => {
  const games = new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: content.campaignId });
  await games.newGame("promotion");
  const names = naming(content.content, (await games.snapshot()).strings);
  const job = "job-shift-supervisor";
  const post = names.name(job);
  const outcome = (value: string, reason: string) =>
    describeChange({ path: `player.career.promotion.${job}.outcome`, op: "set", value, reason, visible: true }, names);

  expect(describeChange({ path: "player.career.currentEmployment.jobId", op: "set", value: job, reason: "job_promoted", visible: true }, names))
    .toMatchObject({ what: `Promotion: ${post}`, amount: "won" });
  expect(outcome("passed_over", "promotion_check_failed")).toMatchObject({ what: `Promotion: ${post}`, amount: "missed" });
  expect(outcome("held_back", "promotion_held_back")).toMatchObject({ what: `Promotion: ${post}`, amount: "held back" });
  expect(outcome("position_filled", "position_filled")).toMatchObject({ what: `Post: ${post}`, amount: "taken" });
});
