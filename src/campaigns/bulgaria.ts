/**
 * The Bulgaria culture pack: Stable Life's mechanics with Sofia's prices (`bulgaria/prices.ts`) and
 * setting (`bulgaria/text.en.ts`). It swaps content only, so it needs nothing from the engine.
 * The language table and the prices are chosen separately.
 */

import type { BuiltCampaign, CommandResult } from "@the-running-dev/game-engine";

import { BULGARIA_PRICES } from "./bulgaria/prices.js";
import { BULGARIA_TEXT_EN } from "./bulgaria/text.en.js";
import { buildStableLifeVariant, stableLifeCatalog, stableLifeSource } from "./stable-life.js";

export const BULGARIA_CAMPAIGN_ID = "life-in-the-fast-lane-bulgaria";

export const bulgariaCatalog = {
  ...stableLifeCatalog,
  title: BULGARIA_TEXT_EN["stable-life.campaign.title"]!,
  description: "Stable Life in contemporary Sofia, priced in euros.",
};

/** A language: its BCP 47 tag, what it calls the setting, and its text by Stable Life key. */
export interface Language {
  readonly locale: string;
  readonly setting: string;
  readonly text: Readonly<Record<string, string>>;
}

export const ENGLISH: Language = { locale: "en", setting: "Sofia, Bulgaria", text: BULGARIA_TEXT_EN };

/** Writes `value` at a dot path, where a list is entered by an entry's `id` or its index. */
function write(root: unknown, at: string, value: number): void {
  const parts = at.split(".");
  const last = parts.pop()!;
  let node = root as any; // eslint-disable-line @typescript-eslint/no-explicit-any
  for (const part of parts) {
    node = Array.isArray(node) ? (node.find((entry) => entry?.id === part) ?? node[Number(part)]) : node?.[part];
    if (node === undefined) throw new Error(`bulgaria: ${at} is not in the campaign`);
  }
  if (typeof node[last] !== "number") throw new Error(`bulgaria: ${at} is not an amount in the campaign`);
  node[last] = value;
}

/**
 * A host loads every campaign into one string table, so the pack's strings cannot keep Stable
 * Life's keys: `stable-life.*` becomes `bulgaria.*`, in the table and wherever content names a key.
 */
const own = (key: string): string => key.replace(/^stable-life\./, "bulgaria.");

function rekey<T>(node: T, keys: ReadonlySet<string>): T {
  if (typeof node === "string") return (keys.has(node) ? own(node) : node) as T;
  if (Array.isArray(node)) return node.map((entry) => rekey(entry, keys)) as T;
  if (!node || typeof node !== "object") return node;
  return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, rekey(value, keys)])) as T;
}

export function buildBulgariaCampaign(language: Language = ENGLISH): CommandResult<BuiltCampaign> {
  const base = buildStableLifeVariant(
    BULGARIA_CAMPAIGN_ID,
    { key: "stable-life.campaign.title", text: BULGARIA_TEXT_EN["stable-life.campaign.title"]! },
    stableLifeSource,
  );
  if (!base.ok || !base.value) return base;

  const content = structuredClone(base.value.campaign.content);
  for (const [at, value] of Object.entries(BULGARIA_PRICES)) write(content, at, value);

  const strings = new Map(base.value.strings);
  for (const [key, text] of Object.entries(language.text)) {
    if (!strings.has(key)) throw new Error(`bulgaria: ${key} is not a string of the campaign`);
    strings.set(key, text);
  }
  const keys = new Set<string>(strings.keys());
  const renamed = new Map([...strings].map(([key, text]) => [own(key), text]));
  renamed.set("campaign.currency", "EUR");
  renamed.set("campaign.locale", language.locale);
  renamed.set("campaign.setting", language.setting);

  return { ...base, value: { campaign: rekey({ ...base.value.campaign, content }, keys), strings: renamed } };
}
