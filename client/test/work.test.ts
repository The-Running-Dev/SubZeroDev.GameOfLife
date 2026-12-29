/** Savings, raises and scored work in the published solo campaign, and the money of the Bulgaria pack. */
import { mkdirSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";

import { FOOD_SERVICE, Player, playWeek } from "../../src/campaigns/stable-life.player.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions } from "../src/platform/session.js";
import type { View } from "../src/ui/game-view.js";
import { money, useCulture } from "../src/ui/money.js";
import { content, goWhere } from "./published.js";

it("reads money in the campaign's currency", () => {
  const [solo, sofia] = [content.campaignId, "life-in-the-fast-lane-bulgaria"].map((id) => content.campaigns.find((c) => c.id === id)!);
  expect(solo!.culture).toEqual({ currency: "USD", locale: "en" });
  useCulture(sofia!.culture);
  expect(money(-123_456)).toBe("−€1,234.56");
  useCulture(solo!.culture);
  expect(money(35_000)).toBe("$350.00");
});

it("records a working week in which savings leave the bills short", async () => {
  const player = new Player("work-screens");
  for (let week = 0; week < 6; week++) playWeek(player, FOOD_SERVICE);
  // The next week may open with an event waiting, which would refuse everything else.
  player.answer();
  const games = new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: content.campaignId });
  await games.newGame("work-screens");
  for (const step of player.state.actionLog as unknown as { actionId: string; params?: Record<string, string | number> }[]) {
    await games.submit(step.actionId, step.params);
  }
  const view = async () => (await games.snapshot()).scene.view.kindView as View;
  const standing = await view();
  expect(standing.career.currentEmployment).toBeTruthy();
  expect(standing.planning.raise).toBeTruthy();
  expect(standing.planning.performance).toBeTruthy();

  // The browser starts from here, already where savings are handled.
  await goWhere(games, "deposit_savings", async (targetId) => void expect((await games.submit("plan.add", { actionType: "travel", targetId })).errors).toEqual([]));

  const envelope = games.exportEnvelope();
  const cashCents = (await view()).planning.cashCents;
  const deposited = await games.submit("plan.add", { actionType: "deposit_savings", amountCents: cashCents });
  expect(deposited.errors).toEqual([]);
  const warning = (await view()).planning.forecast?.cashWarning;
  expect(warning).toMatchObject({ savingsCents: cashCents, savingsCover: true });

  mkdirSync(new URL("../test-data/", import.meta.url), { recursive: true });
  writeFileSync(new URL("../test-data/work.json", import.meta.url), JSON.stringify({ envelope, cashCents, shortCents: warning!.shortCents }));
});
