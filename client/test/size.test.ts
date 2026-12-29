import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { PortableCampaign, SimulationView } from "@the-running-dev/game-engine";

import { loadGameContent } from "../src/content.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions, MAX_ENVELOPE_CHARS } from "../src/platform/session.js";

const content = loadGameContent(
  JSON.parse(readFileSync(new URL("../../content/stable-life.json", import.meta.url), "utf8")) as PortableCampaign,
);

/** Plays one game to its end through the client's own session, filling each week with what the engine allows. */
it("measures a playthrough with full weeks, and its envelope stays well inside the limit", async () => {
  const game = new GameSessions({
    engine: content.engine,
    registry: content.registry,
    storage: new MemorySaveStorage(),
    campaignId: content.campaignId,
  });
  await game.newGame("size-seed");
  const view = async () => (await game.snapshot()).scene.view.kindView as SimulationView;
  let weeks = 0;
  let commandMs = 0;
  while ((await game.snapshot()).scene.status === "active" && weeks < 60) {
    for (const response of (await view()).pendingEventResponses) {
      const choice = response.availableChoiceIds.at(-1)!;
      expect((await game.submit("plan.add", { actionType: "respond_to_event", targetId: response.id, choiceId: choice })).ok).toBe(true);
    }
    for (let i = 0; i < 14; i++) {
      const rest = (await view()).planning.options.find((o) => o.actionType === "rest" && o.available);
      if (!rest) break;
      await game.submit("plan.add", { actionType: "rest" });
    }
    const start = performance.now();
    expect((await game.submit("end_week")).ok).toBe(true);
    commandMs = Math.max(commandMs, performance.now() - start);
    weeks++;
  }
  const chars = game.exportEnvelope().length;
  const replayStart = performance.now();
  const history = game.history();
  console.log(
    `weeks=${weeks} envelopeChars=${chars} worstEndWeekMs=${commandMs.toFixed(0)} historyMs=${(performance.now() - replayStart).toFixed(0)}`,
  );
  expect(history).toHaveLength(weeks);
  expect(chars).toBeLessThan(MAX_ENVELOPE_CHARS / 4);
}, 120_000);
