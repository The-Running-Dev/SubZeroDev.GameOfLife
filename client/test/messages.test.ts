/** Every line the engine can put among a week's messages is said by the report and the text client. */
import { expect, it } from "vitest";

import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions } from "../src/platform/session.js";
import { TextGame } from "../src/text/game.js";
import { report, type Week } from "../src/ui/game-view.js";
import { esc, naming } from "../src/ui/text.js";
import { content } from "./published.js";

const CODES = [
  "raise_refused", "wage_lost", "savings_not_used", "promotion_held_back", "promotion_pay_lower",
  "job_standing_kept", "position_filled", "rival_won",
];

const open = () => new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: content.campaignId });

it("says each cause in the weekly report, in words", async () => {
  const games = open();
  await games.newGame("messages");
  const { strings } = await games.snapshot();
  const names = naming(content.content, strings);
  const messages = CODES.map((code) => ({ key: `simulation.reason.${code}`, visible: true }));
  const html = report({ changes: [], messages } as unknown as Week, 1, names);
  for (const code of CODES) {
    const words = strings[`simulation.reason.${code}`];
    expect(words, code).toBeTruthy();
    expect(html, code).toContain(esc(words));
  }
});

it("says the last week's messages when a finished game is opened again in the text client", async () => {
  const saves = new Map<string, string>();
  const text = new TextGame(content, open(), { write: async (name, envelope) => void saves.set(name, envelope), read: async (name) => saves.get(name) });
  await text.run(`new ${content.campaignId} messages`);
  // Nothing is done, so the year ends in defeat within a few months.
  let ending = "";
  for (let week = 0; week < 52 && !ending.includes("The year did not go to plan. The plan has moved in with a goose."); week++) {
    for (let answered = 0; answered < 10; answered++) {
      // The last choice offered is one that costs nothing.
      const choice = [...(await text.run("respond")).split("\n\n")[0]!.matchAll(/^ {2}(\S+) {2}/gm)].at(-1)?.[1];
      if (!choice) break;
      await text.run(`respond ${choice}`);
    }
    ending = await text.run("end week");
  }
  expect(ending).toContain("The year did not go to plan. The plan has moved in with a goose.");
  const lines = ending.split("\n\n")[0]!.split("\n").filter(Boolean);
  await text.run("save over");
  const reopened = await text.run("load over");
  for (const line of lines) expect(reopened).toContain(line);
});
