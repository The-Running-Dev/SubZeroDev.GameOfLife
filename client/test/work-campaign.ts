/**
 * A copy of Stable Life with savings, raises and scored work turned on and euros for money. No
 * published campaign has these yet, so the tests make one.
 */
import { readFileSync } from "node:fs";
import type { PortableCampaign } from "@the-running-dev/game-engine";

import { loadGameContent } from "../src/content.js";

export const solo = JSON.parse(readFileSync(new URL("../../content/stable-life.json", import.meta.url), "utf8")) as PortableCampaign;

interface Editable {
  locations: { actionTypes: string[] }[];
  raises?: unknown;
  performanceRules?: unknown;
  jobs: { performance: Record<string, unknown> }[];
}

export const work = structuredClone(solo);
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

export const content = loadGameContent(solo, work);
