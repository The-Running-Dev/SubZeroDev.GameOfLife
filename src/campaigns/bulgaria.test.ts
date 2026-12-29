/** The Bulgaria pack: content only, every amount in euros, language apart from prices. */

import { buildValidatedContentRegistry, simulationKind, type KindRegistry } from "@the-running-dev/game-engine";
import { describe, expect, it } from "vitest";

import { BULGARIA_PRICES } from "./bulgaria/prices.js";
import { buildBulgariaCampaign, ENGLISH } from "./bulgaria.js";
import { buildStableLifeCampaign } from "./stable-life.js";

/** Every amount of money in a campaign, by the dot path `prices.ts` keys it with. */
function amounts(node: unknown, at: string[] = [], out: string[] = []): string[] {
  if (Array.isArray(node)) node.forEach((entry, i) => amounts(entry, [...at, entry?.id ?? String(i)], out));
  else if (node && typeof node === "object") {
    const holder = node as Record<string, unknown>;
    const names = String(holder.field ?? holder.target ?? "");
    for (const [key, value] of Object.entries(holder)) {
      const money = key.includes("Cents") || (key === "value" && (names.endsWith("Cents") || holder.type === "money"));
      if (typeof value === "number" && money) out.push([...at, key].join("."));
      else amounts(value, [...at, key], out);
    }
  }
  return out;
}

const stableLife = buildStableLifeCampaign().value!;
const bulgaria = buildBulgariaCampaign().value!;

describe("Bulgaria pack", () => {
  it("validates, and prices every amount Stable Life has", () => {
    const kinds = { simulation: simulationKind } as unknown as KindRegistry;
    expect(buildValidatedContentRegistry([bulgaria], kinds).errors).toEqual([]);
    expect(amounts(stableLife.campaign.content).sort()).toEqual(Object.keys(BULGARIA_PRICES).sort());
  });

  it("loads beside Stable Life, under string keys of its own", () => {
    const kinds = { simulation: simulationKind } as unknown as KindRegistry;
    expect(buildValidatedContentRegistry([stableLife, bulgaria], kinds).errors).toEqual([]);
    expect(JSON.stringify(bulgaria.campaign)).not.toContain('"stable-life.');
    expect([...bulgaria.strings.keys()].filter((key) => key.startsWith("stable-life."))).toEqual([]);
  });

  it("names euros, a language and a setting of its own", () => {
    expect(bulgaria.strings.get("campaign.currency")).toBe("EUR");
    expect(bulgaria.strings.get("campaign.locale")).toBe("en");
    expect(bulgaria.strings.get("campaign.setting")).toBe("Sofia, Bulgaria");
  });

  it("leaves no dollars and no other city's people in the text", () => {
    const left = [...bulgaria.strings].filter(([, text]) =>
      /\$|dollar|Priya|Tomasz|Okafor|Alavi|Deb\b|Dinh|Marcus|Greasy|Civic|BrightMart|Department/.test(text));
    expect(left).toEqual([]);
  });

  it("takes another language without touching prices or mechanics", () => {
    const other = buildBulgariaCampaign({ locale: "bg", setting: "София", text: { "stable-life.npc.old-friend.name": "Радка" } }).value!;
    expect(other.campaign.content).toEqual(bulgaria.campaign.content);
    expect(other.strings.get("bulgaria.npc.old-friend.name")).toBe("Радка");
    expect(other.strings.get("campaign.currency")).toBe("EUR");
    expect(ENGLISH.locale).toBe("en");
  });

  it("leaves Stable Life in dollars", () => {
    expect(buildStableLifeCampaign().value!.campaign.content).toEqual(stableLife.campaign.content);
    expect(stableLife.strings.has("campaign.currency")).toBe(false);
  });
});
