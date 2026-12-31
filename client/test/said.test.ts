/** What a player is told is the same in every client, in words, and says nothing that has not happened. */
import { readFileSync } from "node:fs";
import { beforeAll, expect, it } from "vitest";
import type { PortableCampaign, SimulationView } from "@the-running-dev/game-engine";

import { loadGameContent } from "../src/content.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions } from "../src/platform/session.js";
import { TextGame } from "../src/text/game.js";
import { endWeekLines } from "../src/ui/game-view.js";
import { describeChange, naming, type Naming } from "../src/ui/text.js";
import { performanceCard } from "../src/ui/work.js";

const content = loadGameContent(JSON.parse(readFileSync(new URL("../../content/stable-life.json", import.meta.url), "utf8")) as PortableCampaign);
let games: GameSessions;
let text: TextGame;
let names: Naming;
const view = async () => (await games.snapshot()).scene.view.kindView as SimulationView;

beforeAll(async () => {
  games = new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: content.campaignId });
  text = new TextGame(content, games, { write: async () => {}, read: async () => undefined });
  await games.newGame("said");
  names = naming(content.content, (await games.snapshot()).strings);
});

/** Ends weeks until an event asks for an answer whose results the engine states. */
async function untilAsked(): Promise<SimulationView> {
  for (let seed = 0; seed < 20; seed++) {
    await games.newGame(`asked-${seed}`, { discard: true });
    for (let week = 0; week < 30; week++) {
      const now = await view();
      const open = now.pendingEventResponses[0];
      if (open && now.planning.options.some((o) => o.targetId === open.id && o.answer?.results.length)) return now;
      if (open) await games.submit("plan.add", { actionType: "respond_to_event", targetId: open.id, choiceId: open.availableChoiceIds[0]! });
      if (!(await games.submit("end_week")).ok) break;
    }
  }
  throw new Error("no event with a chance came up");
}

it("says the warning, not the dismissal, to someone still employed", () => {
  const warned = {
    career: { currentEmployment: { jobId: "job-dishwasher" } },
    planning: {
      options: [],
      performance: {
        performance: 40, nextPerformance: 40, target: 40, minimumAcceptable: 55, factors: [], warnings: 1, warningCauses: ["performance_too_low"], causes: [],
        recovering: false, dismissed: false, limits: [{ code: "performance_too_low", messageKey: "simulation.reason.performance_too_low", warningsLeft: 1 }],
      },
    },
  } as unknown as SimulationView;
  const card = performanceCard(warned, names);
  expect(card).not.toContain("let go");
  expect(card).toContain("work isn");
});

it("tells the text client's player what each answer costs and brings, and names it once planned", async () => {
  const asked = await untilAsked();
  const open = asked.pendingEventResponses[0]!;
  const option = asked.planning.options.find((o) => o.targetId === open.id && o.answer?.results.length)!;
  const said = await text.run("look");
  expect(said).toContain("If it works:");
  if (option.successChance !== undefined) expect(said).toContain(`${option.successChance}% chance`);
  expect((await games.submit("plan.add", { actionType: "respond_to_event", targetId: open.id, choiceId: option.choiceId! })).ok).toBe(true);
  const planned = await view();
  const before = endWeekLines(planned, names, content.content).join("\n");
  const plan = await text.run("plan");
  expect(before).not.toMatch(/pending event/i);
  expect(plan).not.toMatch(/pending event/i);
  expect(plan).toContain("If it works:");
  if (option.successChance !== undefined) expect(before).toMatch(/^Respond [^:]+: .+: \d+% chance/m);
});

it("says how a roll came out in words", () => {
  const line = describeChange({ path: "checks.event-late-filing-notice.put-it-in-a-drawer", op: "set", value: "failure", reason: "check_failed", visible: true }, names)!;
  expect(`${line.amount} ${line.why}`).not.toMatch(/check failed|failure/i);
});
