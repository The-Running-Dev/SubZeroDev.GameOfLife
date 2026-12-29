/**
 * Savings, raises and scored work, in a copy of Stable Life with the rules turned on and euros for
 * money. No published campaign has them yet, so the browser build carries this one.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { PortableCampaign } from "@the-running-dev/game-engine";

import { FOOD_SERVICE, Player, playWeek } from "../../src/campaigns/stable-life.player.js";
import { loadGameContent } from "../src/content.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions } from "../src/platform/session.js";
import type { View } from "../src/ui/game-view.js";
import { cultureOf, money, useCulture } from "../src/ui/money.js";

const solo = JSON.parse(readFileSync(new URL("../../content/stable-life.json", import.meta.url), "utf8")) as PortableCampaign;

interface Editable {
  locations: { actionTypes: string[] }[];
  raises?: unknown;
  performanceRules?: unknown;
  jobs: { performance: Record<string, unknown> }[];
}

const work = structuredClone(solo);
(work.campaign as { id: string }).id = "test-work";
Object.assign(work.strings, { "campaign.currency": "EUR", "campaign.locale": "en", "campaign.setting": "Test euros" });
const rules = work.campaign.content as unknown as Editable;
for (const location of rules.locations) location.actionTypes.push("deposit_savings", "withdraw_savings", "negotiate_job_terms");
rules.raises = { waitWeeks: 8, ceilingBasisPoints: 1500, charismaPercent: 50, performancePercent: 50 };
rules.performanceRules = "factors";
for (const job of rules.jobs) {
  job.performance = {
    ...job.performance,
    factors: [
      { source: "attendance", key: "attendanceRatio", weight: 3 },
      { source: "need", key: "energy", weight: 1 },
      { source: "need", key: "stress", weight: -1 },
    ],
  };
}

const content = loadGameContent(solo, work);

it("reads money in the campaign's currency", () => {
  expect(cultureOf(solo.strings as Record<string, string>)).toEqual({ currency: "USD", locale: "en" });
  useCulture(cultureOf(work.strings as Record<string, string>));
  expect(money(-123_456)).toBe("−€1,234.56");
  useCulture(cultureOf(solo.strings as Record<string, string>));
  expect(money(35_000)).toBe("$350.00");
});

it("records a working week in which savings leave the bills short", async () => {
  const player = new Player("work-screens");
  for (let week = 0; week < 6; week++) playWeek(player, FOOD_SERVICE);
  // The next week may open with an event waiting, which would refuse everything else.
  player.answer();
  const games = new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: content.campaignId });
  await games.newGame("work-screens", {}, "test-work");
  for (const step of player.state.actionLog as unknown as { actionId: string; params?: Record<string, string | number> }[]) {
    await games.submit(step.actionId, step.params);
  }
  const view = async () => (await games.snapshot()).scene.view.kindView as View;
  const standing = await view();
  expect(standing.career.currentEmployment).toBeTruthy();
  expect(standing.planning.raise).toBeTruthy();
  expect(standing.planning.performance).toBeTruthy();

  const envelope = games.exportEnvelope();
  const cashCents = standing.finances.cashCents;
  const deposited = await games.submit("plan.add", { actionType: "deposit_savings", amountCents: cashCents });
  expect(deposited.errors).toEqual([]);
  const warning = (await view()).planning.forecast?.cashWarning;
  expect(warning).toMatchObject({ savingsCents: cashCents, savingsCover: true });

  mkdirSync(new URL("../test-data/campaigns/", import.meta.url), { recursive: true });
  writeFileSync(new URL("../test-data/campaigns/work.json", import.meta.url), JSON.stringify(work));
  writeFileSync(new URL("../test-data/work.json", import.meta.url), JSON.stringify({ envelope, cashCents, shortCents: warning!.shortCents }));
});
