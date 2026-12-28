import type { SessionActionResult, StateChange, StringTable } from "@the-running-dev/game-engine";
import type { GameContent } from "../content.js";

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (value: unknown): string => String(value).replace(/[&<>"']/g, (c) => ESCAPES[c]!);

export const money = (cents: number): string =>
  `${cents < 0 ? "−" : ""}$${(Math.abs(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;

export const humanize = (id: string): string => {
  const words = id.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_\-.]+/g, " ").trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** How the player reads each engine action. Presentation only; which ones exist is the engine's call. */
export const ACTION_LABELS: Record<string, string> = {
  work: "Go to work",
  work_overtime: "Work overtime",
  search_for_work: "Look for work",
  apply_for_job: "Apply",
  enroll_course: "Enrol",
  attend_class: "Attend class",
  study: "Study",
  withdraw_course: "Withdraw",
  shop: "Buy",
  rest: "Rest",
  exercise: "Exercise",
  socialize: "Socialise",
  travel: "Travel to",
  maintain_item: "Maintain",
  repair_item: "Repair",
  sell_item: "Sell",
  pay_bills: "Pay bills",
  borrow_money: "Borrow",
  repay_debt: "Repay",
  move_housing: "Move to",
  respond_to_event: "Respond",
  accept_opportunity: "Accept",
  decline_opportunity: "Decline",
};

type Named = { id: string; nameKey?: string; titleKey?: string; labelKey?: string };

export function naming(content: GameContent["content"], strings: StringTable) {
  const byId = new Map<string, Named>();
  const definitions = [content.jobs, content.courses, content.housing, content.items, content.events, content.npcs, content.locations, content.skills, content.employers, content.opportunities, content.goals, content.achievements] as unknown as Named[][];
  for (const list of definitions) for (const entry of list ?? []) byId.set(entry.id, entry);
  const text = (key: string | undefined, fallback: string): string => (key && strings[key]) || humanize(fallback);
  return {
    text,
    name: (id: string): string => {
      const entry = byId.get(id);
      return text(entry?.titleKey ?? entry?.nameKey ?? entry?.labelKey, id);
    },
  };
}

export type Naming = ReturnType<typeof naming>;

export interface Line {
  what: string;
  amount: string;
  why: string;
}

/**
 * One line of a week's report, or `undefined` for a change that is the engine's own bookkeeping.
 * Only what is listed here is shown, so a new kind of state stays out until it is given words.
 */
export function describeChange(change: StateChange, names: Naming): Line | undefined {
  const { path, value, previous, op } = change;
  const line = (what: string, amount: string): Line => ({
    what,
    amount,
    why: names.text(`simulation.reason.${change.reason}`, change.reason),
  });
  const segments = path.split(".");
  const last = segments.at(-1)!;
  const id = segments.at(-2) ?? "";
  const before = previous === undefined ? "" : `${/Cents$/.test(last) ? money(Number(previous)) : humanize(String(previous))} → `;
  const signed = (amount: string) => (op === "increment" ? `+${amount}` : op === "decrement" ? `−${amount}` : `${before}${amount}`);
  let m: RegExpMatchArray | null;

  if ((m = path.match(/^player\.needs\.(\w+)$/))) {
    // The change only: the meters include belongings and traits, so totals here would disagree.
    const delta = op === "set" ? Number(value) - Number(previous ?? value) : op === "decrement" ? -Number(value) : Number(value);
    return delta === 0 ? undefined : line(humanize(m[1]!), `${delta > 0 ? "+" : "−"}${Math.abs(delta)}`);
  }
  if (/^player\.(finances|housing)\.\w+Cents$/.test(path)) return line(humanize(last.replace(/Cents$/, "")), signed(money(Number(value))));
  if (path === "player.housing.evictionStage") return line("Eviction notice", humanize(String(value)));
  if (path === "player.housing.definitionId") return line("Home", names.name(String(value)));
  if (path === "player.career.currentEmployment.jobId") return line("Job", names.name(String(value)));
  if (/^player\.career\.currentEmployment\.(performance|attendanceRatio|warnings)$/.test(path)) return line(`Work ${humanize(last).toLowerCase()}`, signed(String(value)));
  if (path === "player.career.highestTierAchieved") return line("Career tier", humanize(String(value)));
  if ((m = path.match(/^player\.career\.history\.(.+)$/))) return line("Left job", names.name(m[1]!));
  if (/^player\.career\.pendingApplications\..+\.resolvesWeek$/.test(path)) return line(`Applied: ${names.name(id)}`, `answer in week ${value}`);
  if (/^player\.education\.enrollments\..+\.status$/.test(path)) return line(names.name(id), humanize(String(value)));
  if (/^player\.education\.enrollments\..+\.tuitionPaidCents$/.test(path)) return line(`Tuition: ${names.name(id)}`, money(Number(value)));
  if (path === "player.education.credentials") return line("Qualification", "earned");
  if ((m = path.match(/^player\.skills\.(.+)$/))) return line(`Skill: ${humanize(m[1]!.split(".").at(-1)!)}`, signed(String(value)));
  if (/^player\.inventory\..+\.definitionId$/.test(path)) return line("Acquired", names.name(String(value)));
  if (path.startsWith("activeOpportunities.")) {
    return line(change.reason === "opportunity_expired" ? "Opportunity gone" : "Opportunity", names.name(String(value)));
  }
  if ((m = path.match(/^achieved\.(.+)$/))) return line("Achievement", names.name(m[1]!));
  if ((m = path.match(/^checks\.([^.]+)/))) return line(`Chance: ${names.name(m[1]!)}`, humanize(String(value)));
  if (path === "calendar.committedTimeUnits") return line("Hours committed this week", String(value));
  return undefined;
}

export const describeMessage = (message: SessionActionResult["messages"][number], names: Naming): string =>
  names.text(message.key, message.key.split(".").slice(-2).join(" "));
