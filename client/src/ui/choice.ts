/**
 * The new-game choice. Each campaign is one point in a few dimensions read from its own content,
 * and a dimension is asked only where the campaigns left still differ in it.
 */
import type { Campaign } from "../content.js";
import { t, type Key } from "./strings.js";
import { esc, humanize } from "./text.js";

type Rival = { displayNameKey: string };
type Difficulty = { id: string; labelKey?: string; rivalStartingAdvantages?: readonly { target: string; operation: string; value: number }[] };
type Scenario = { id: string; mode?: string; rivals?: readonly Rival[] };

const scenario = ({ content }: Campaign): Scenario | undefined => (content.scenarios as unknown as Scenario[]).find((s) => s.id === content.scenarioId);
const difficulty = ({ content }: Campaign): Difficulty | undefined => (content.difficulties as unknown as Difficulty[]).find((d) => d.id === content.difficultyId);
const text = (campaign: Campaign, key: string | undefined, fallback: string): string => (key ? campaign.strings[key] ?? fallback : fallback);

export const isRace = (campaign: Campaign): boolean => (scenario(campaign)?.rivals?.length ?? 0) > 0;

interface Dimension {
  name: string;
  label: Key;
  of: (campaign: Campaign) => string;
}

const DIMENSIONS: readonly Dimension[] = [
  { name: "setting", label: "choice.setting", of: (c) => c.strings["campaign.setting"] ?? t("choice.home") },
  { name: "mode", label: "choice.mode", of: (c) => t(isRace(c) ? "choice.race" : "choice.solo") },
  { name: "difficulty", label: "choice.difficulty", of: (c) => text(c, difficulty(c)?.labelKey, humanize((difficulty(c)?.id ?? "").replace(/^difficulty-/, ""))) },
  { name: "rival", label: "choice.rival", of: (c) => (scenario(c)?.rivals ?? []).map((r) => text(c, r.displayNameKey, r.displayNameKey)).join(", ") },
];

export type Picked = Record<string, string>;

/** The campaign the picks lead to, and the selects that led there. */
export function choose(campaigns: readonly Campaign[], picked: Picked): { campaign: Campaign; html: string } {
  let left = [...campaigns];
  let html = "";
  for (const { name, label, of } of DIMENSIONS) {
    const values = [...new Set(left.map(of))];
    const asked = picked[name];
    const value = asked !== undefined && values.includes(asked) ? asked : values[0]!;
    if (values.length > 1) {
      html += `<label>${t(label)} <select aria-label="${t(label)}" data-choice="${name}" data-key="choice:${name}">${values
        .map((v) => `<option${v === value ? " selected" : ""}>${esc(v)}</option>`)
        .join("")}</select></label>`;
    }
    left = left.filter((c) => of(c) === value);
  }
  return { campaign: left[0]!, html };
}

/** What a campaign is called where saves of several are listed. */
export const variantName = (campaigns: readonly Campaign[], campaign: Campaign): string =>
  DIMENSIONS.filter(({ of }) => new Set(campaigns.map(of)).size > 1)
    .map(({ of }) => of(campaign))
    .filter(Boolean)
    .join(", ");

export const advantageWords = (advantages: readonly { target: string; operation: string; value: number }[]): string =>
  advantages
    .map(({ target, operation, value }) => `${humanize(target.split(".").at(-1)!)} ${operation === "add" ? (value < 0 ? "−" : "+") : ""}${Math.abs(value)}`)
    .join(", ");

type Limited = { titleKey?: string; nameKey?: string; id: string; positionsAvailable?: number; unitsAvailable?: number };

/** The posts and homes only one actor can hold, said where a race is chosen. */
export function onePlace(campaign: Campaign): string {
  if (!isRace(campaign)) return "";
  const { jobs, housing } = campaign.content as unknown as { jobs: Limited[]; housing: Limited[] };
  const names = [...jobs.filter((j) => j.positionsAvailable === 1), ...housing.filter((h) => h.unitsAvailable === 1)]
    .map((d) => text(campaign, d.titleKey ?? d.nameKey, humanize(d.id)));
  return names.length ? t("choice.onePlace", { list: names.join(", ") }) : "";
}

/** What the rival of this campaign starts with, said before the game starts. */
export function disclosure(campaign: Campaign): string {
  if (!isRace(campaign)) return "";
  const advantages = difficulty(campaign)?.rivalStartingAdvantages ?? [];
  return advantages.length ? t("choice.advantages", { list: advantageWords(advantages) }) : t("choice.even");
}
