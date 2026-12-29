/** A place someone else holds shows no chance of getting it. */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { PortableCampaign } from "@the-running-dev/game-engine";

import { loadGameContent } from "../src/content.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions } from "../src/platform/session.js";
import { gameView, type Model } from "../src/ui/game-view.js";
import { naming } from "../src/ui/text.js";

const content = loadGameContent(JSON.parse(readFileSync(new URL("../../content/stable-life.json", import.meta.url), "utf8")) as PortableCampaign);

it("drops the chance from a taken post and keeps it on an open one", async () => {
  const games = new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: content.campaignId });
  await games.newGame("taken");
  const snapshot = await games.snapshot();
  const view = snapshot.scene.view.kindView as Model["view"];
  const job = "job-shift-supervisor";
  const apply = { actionType: "apply_for_job", targetId: job, timeCost: 1, moneyCostCents: 0, available: true, successChance: 37 };
  const render = (taken: unknown[]) =>
    gameView({
      view: { ...view, planning: { ...view.planning, options: [apply], taken } },
      names: naming(content.content, snapshot.strings),
      history: [],
      content: content.content,
      snapshot,
      status: "saved",
    } as unknown as Model);

  expect(render([])).toContain("37");
  const held = render([{ kind: "job", targetId: job, by: ["rival"] }]);
  expect(held).toContain("Taken by");
  expect(held).not.toMatch(/37\s*%|37 in 100|chance[^<]*37/i);
});
