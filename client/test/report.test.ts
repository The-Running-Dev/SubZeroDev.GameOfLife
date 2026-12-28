/** A whole scripted year's weekly reports contain the player's words and no engine identifiers. */
import { expect, it } from "vitest";

import { FOOD_SERVICE, Player, playWeek } from "../../src/campaigns/stable-life.player.js";
import { loadGameContent } from "../src/content.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions } from "../src/platform/session.js";
import { describeChange, naming } from "../src/ui/text.js";
import type { PortableCampaign, StateChange } from "@the-running-dev/game-engine";
import { readFileSync } from "node:fs";

const content = loadGameContent(
  JSON.parse(readFileSync(new URL("../../content/stable-life.json", import.meta.url), "utf8")) as PortableCampaign,
);

it("describes a year without internal names", async () => {
  const session = new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: content.campaignId });
  await session.newGame("six");
  const player = new Player("six");
  const names = naming(content.content, (await session.snapshot()).strings);
  const submit = player.submit.bind(player);
  const lines: string[] = [];
  player.submit = (id, params) => {
    const result = submit(id, params);
    if (id === "end_week" && result.ok) {
      for (const change of result.changes.filter((c) => c.visible)) {
        const line = describeChange(change, names);
        if (line) lines.push(`${line.what} | ${line.amount}`);
      }
    }
    return result;
  };
  while (!player.over) playWeek(player, FOOD_SERVICE);
  expect(lines.length).toBeGreaterThan(100);
  // Hyphenated ids, humanized ids ("Item 0"), and the bookkeeping the engine also marks visible.
  expect(lines.filter((l) => /\b(item|job|course|event|opportunity|npc|achievement)-[a-z0-9]|\b(Item|Job|Course|Event|Inv action) \w|time units|location id|posted week|strangeness|headline/.test(l))).toEqual([]);
});

it("P-1, P-2: words a cleared warning and a lost job", () => {
  const names = naming(content.content, {});
  const change = (path: string, value: unknown, previous: unknown, reason: string) => ({ path, op: "set", value, previous, reason, visible: true }) as StateChange;
  expect(describeChange(change("player.career.currentEmployment.warnings", 0, 1, "termination_warning"), names)?.why).toBe("A warning was cleared.");
  expect(describeChange(change("player.career.currentEmployment.jobId", null, "job-dishwasher", "dismissed"), names)?.amount).toBe("none");
});
