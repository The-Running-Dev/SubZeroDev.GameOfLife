/** A badly taken interview and a hire are decided apart, so what is said of the one must not decide the other. */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { PortableCampaign, SimulationView } from "@the-running-dev/game-engine";

import { loadGameContent } from "../src/content.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions } from "../src/platform/session.js";
import { TextGame } from "../src/text/game.js";
import { report } from "../src/ui/game-view.js";
import { naming } from "../src/ui/text.js";

const content = loadGameContent(JSON.parse(readFileSync(new URL("../../content/stable-life.json", import.meta.url), "utf8")) as PortableCampaign);

/** Anything that settles the application one way or the other. */
const VERDICT = /(do not|don't|did not|didn't) get the job|not (been )?hired|turned (you )?down|no offer|you are hired|you got the job/i;

/** On this seed the application sent in week 1 is accepted in the week the interview goes badly. */
async function atInterview() {
  const games = new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: content.campaignId });
  await games.newGame("interview-28");
  const view = async () => (await games.snapshot()).scene.view.kindView as SimulationView;
  for (const targetId of (await view()).planning.destinations.find((d) => d.locationId === "employment-office")!.route)
    expect((await games.submit("plan.add", { actionType: "travel", targetId })).ok).toBe(true);
  expect((await games.submit("plan.add", { actionType: "search_for_work" })).ok).toBe(true);
  expect((await games.submit("plan.add", { actionType: "apply_for_job", targetId: "job-dishwasher" })).ok).toBe(true);
  expect((await games.submit("end_week")).ok).toBe(true);
  const interview = (await view()).pendingEventResponses.find((r) => r.eventId === "event-job-interview-invitation")!;
  return { games, view, interview };
}

it("reports the bad interview and the job together on screen, without contradiction", async () => {
  const { games, view, interview } = await atInterview();
  expect((await games.submit("plan.add", { actionType: "respond_to_event", targetId: interview.id, choiceId: "attend-interview" })).ok).toBe(true);
  const result = await games.submit("end_week");
  if (!result.ok) throw new Error("the week did not end");
  expect(result.messages.map((m) => m.key)).toContain("stable-life.event.job-interview-invitation.outcome.stumbled");
  expect((await view()).career.currentEmployment?.jobId).toBe("job-dishwasher");
  const snapshot = await games.snapshot();
  const said = report({ messages: result.messages.filter((m) => m.visible), changes: result.changes.filter((c) => c.visible) }, 2, naming(content.content, snapshot.strings));
  expect(said).toContain("Dishwasher");
  expect(said).toContain("car park");
  expect(said).not.toMatch(VERDICT);
});

it("says the same in the text client", async () => {
  const { games, view } = await atInterview();
  const text = new TextGame(content, games, { write: async () => {}, read: async () => undefined });
  await text.run("respond attend-interview");
  const said = await text.run("end week");
  expect((await view()).career.currentEmployment?.jobId).toBe("job-dishwasher");
  expect(said).toContain("car park");
  expect(said).toContain("Dishwasher");
  expect(said).not.toMatch(VERDICT);
});
