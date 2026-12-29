/** The week's report names the post a promotion was won for, missed, held back from or lost to the rival. */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { PortableCampaign } from "@the-running-dev/game-engine";

import { loadGameContent } from "../src/content.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions } from "../src/platform/session.js";
import { describeChange, describeMessage, holding, naming } from "../src/ui/text.js";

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

it("names the rival who holds a lost place, where the view says who", async () => {
  const games = new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: content.campaignId });
  await games.newGame("lost");
  const names = naming(content.content, (await games.snapshot()).strings);
  const job = "job-shift-supervisor";
  const change = { path: `player.career.promotion.${job}.outcome`, op: "set", value: "position_filled", reason: "position_filled", visible: true } as const;
  const message = { key: "simulation.reason.position_filled", visible: true } as Parameters<typeof describeMessage>[0];
  const view = {
    planning: { taken: [{ kind: "job", targetId: job, by: ["rival"] }] },
    rivals: [{ id: "rival", displayNameKey: "none" }],
  } as unknown as Parameters<typeof holding>[1];

  const said = holding(names, view);
  expect(describeChange(change, said)?.why).toBe("Rival has that place.");
  expect(describeMessage(message, said, [change])).toBe("Rival has that place.");
  // Without the view's word for who, the engine's own sentence stands.
  expect(describeChange(change, names)?.why).toBe(names.text("simulation.reason.position_filled", "position_filled"));
  expect(describeMessage(message, names, [change])).toBe(names.text(message.key, "position filled"));
});
