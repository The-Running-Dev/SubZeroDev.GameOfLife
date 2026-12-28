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

type Named = { id: string; nameKey?: string; titleKey?: string };

export function naming(content: GameContent["content"], strings: StringTable) {
  const byId = new Map<string, Named>();
  const definitions = [content.jobs, content.courses, content.housing, content.items, content.events, content.npcs, content.locations, content.skills, content.employers, content.opportunities, content.goals] as unknown as Named[][];
  for (const list of definitions) for (const entry of list ?? []) byId.set(entry.id, entry);
  const text = (key: string | undefined, fallback: string): string => (key && strings[key]) || humanize(fallback);
  return {
    text,
    name: (id: string): string => {
      const entry = byId.get(id);
      return text(entry?.titleKey ?? entry?.nameKey, id);
    },
  };
}

export type Naming = ReturnType<typeof naming>;

/** One line of a week's report: what changed, by how much, and why. */
export function describeChange(change: StateChange, names: Naming): { what: string; amount: string; why: string } {
  const segments = change.path.split(".");
  const last = segments.at(-1)!;
  const what = humanize(last.replace(/Cents$/, ""));
  const subject = segments.length > 2 ? names.name(segments.at(-2)!) : "";
  const show = (value: StateChange["value"]): string =>
    typeof value === "number" && /Cents$/.test(last) ? money(value) : typeof value === "string" ? names.name(value) : String(value);
  const amount =
    change.op === "increment"
      ? `+${show(change.value)}`
      : change.op === "decrement"
        ? `−${show(change.value)}`
        : change.previous === undefined
          ? show(change.value)
          : `${show(change.previous)} → ${show(change.value)}`;
  const personal = subject && !["Finances", "Needs", "Player"].includes(humanize(segments.at(-2)!));
  return {
    what: personal ? `${subject}: ${what.toLowerCase()}` : what,
    amount,
    why: names.text(`simulation.reason.${change.reason}`, change.reason),
  };
}

export const describeMessage = (message: SessionActionResult["messages"][number], names: Naming): string =>
  names.text(message.key, message.key.split(".").slice(-2).join(" "));
