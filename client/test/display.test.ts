/** What the screen says about a plan, a place and a course, from the engine's own view. */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { PortableCampaign } from "@the-running-dev/game-engine";

import { loadGameContent } from "../src/content.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions } from "../src/platform/session.js";
import { gameView, type View } from "../src/ui/game-view.js";
import { naming } from "../src/ui/text.js";

const content = loadGameContent(JSON.parse(readFileSync(new URL("../../content/stable-life.json", import.meta.url), "utf8")) as PortableCampaign);

async function start() {
  const game = new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: content.campaignId });
  await game.newGame("display");
  const draw = async (change: (view: View) => void = () => undefined) => {
    const snapshot = await game.snapshot();
    const view = structuredClone(snapshot.scene.view.kindView) as View;
    change(view);
    const names = naming(content.content, snapshot.strings);
    return { view, html: gameView({ snapshot, view, status: "saved", history: [], content: content.content, names }) };
  };
  return { game, draw };
}

it("F4: gives the reason beside a place the week no longer allows the way to", async () => {
  const { game, draw } = await start();
  // Back and forth until somewhere that offers something is too far for what is left.
  for (let i = 0; i < 40; i++) {
    const { view, html } = await draw();
    const late = view.planning.options.flatMap((o) => o.offeredAt ?? []).find((p) => !p.reachableNow);
    if (late) {
      expect(late.reasonCode).toBe("insufficient_time");
      expect(html).toMatch(/Offered at: [^<]*\([^)]*[a-z]\)/);
      return;
    }
    const next = view.planning.destinations.find((d) => d.available && d.route.length === 1)!;
    expect((await game.submit("plan.add", { actionType: "travel", targetId: next.locationId })).ok).toBe(true);
  }
  throw new Error("the week never ran short");
});

it.each([
  ["continues", "none", 1, ["1 more class(es) can be missed.", "On course to pass."]],
  ["continues", "at_risk", 0, ["0 more class(es) can be missed.", "At risk of failing."]],
  ["completes", "none", 0, ["Completes this week on this plan."]],
  ["fails", "at_risk", 0, ["Fails at the end of this week on this plan."]],
  ["continues", "certain", 0, ["Cannot be passed any more."]],
] as const)("F3: a course that %s, risk %s, with %i misses left", async (weekOutcome, risk, missesLeft, lines) => {
  const { draw } = await start();
  const { html } = await draw((view) => {
    view.planning.courses = [{
      courseId: "basic-certificate", durationWeeks: 4, weeksLeft: 2, classThisWeek: "planned", attendancePercent: 100,
      minimumAttendancePercent: 75, missedSessions: 0, maximumMissedSessions: 1, missesLeft, studyUnits: 0,
      requiredStudyUnits: 4, studyUnitsPerWeek: 1, studyUnitsDue: 1, studySessionsNeeded: 1, weekOutcome, risk, risks: [],
    }];
  });
  for (const line of lines) expect(html).toContain(line);
  if (weekOutcome === "completes") expect(html).not.toContain("can be missed");
});

// Nothing in this campaign rolls as it runs (no maintenance check, no negotiation), so the view is altered.
it("F1: words a certain change, a chance and a change resting on earlier chances apart", async () => {
  const { game, draw } = await start();
  await game.submit("plan.add", { actionType: "travel", targetId: "market" });
  const change = (value: number) => [{ path: "player.finances.cashCents", op: "decrement", value, reason: "bought", visible: true }] as never;
  const { html } = await draw((view) => {
    Object.assign(view.planning.entries[0]!, {
      successChance: 50, changes: change(100), conditionalChanges: change(300),
      outcomes: [{ result: "success", changes: change(200) }, { result: "failure", changes: [] }],
    });
  });
  for (const line of ["50% chance.", "Sure to happen: Cash −$1.", "If it works: Cash −$2.", "If it fails: nothing more.", "If the earlier chances fail: Cash −$3.", "if the chances fail."]) {
    expect(html).toContain(line);
  }
});
