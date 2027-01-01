import type { SessionActionResult, SimulationView, StateChange, StringTable } from "@the-running-dev/game-engine";
import type { GameContent } from "../content.js";
import { money } from "./money.js";
import { t, term, type Key } from "./strings.js";

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (value: unknown): string => String(value).replace(/[&<>"']/g, (c) => ESCAPES[c]!);

/**
 * The cents an amount field's text names, or `undefined` when it names none exactly. Read from
 * the digits, so nothing is rounded: whether the amount is allowed is the engine's to say.
 */
export function toCents(text: string): number | undefined {
  const match = /^(\d*)(?:\.(\d{0,2}))?$/.exec(text.trim());
  if (!match || !(match[1] || match[2])) return undefined;
  const cents = Number(match[1] || "0") * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents > 0 && Number.isSafeInteger(cents) ? cents : undefined;
}

export { money };

export const humanize = (id: string): string => {
  const words = id.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_\-.]+/g, " ").trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

type Named = { id: string; nameKey?: string; titleKey?: string; labelKey?: string; descriptionKey?: string };

export function naming(content: GameContent["content"], strings: StringTable) {
  const byId = new Map<string, Named>();
  const definitions = [content.jobs, content.courses, content.housing, content.items, content.events, content.npcs, content.locations, content.skills, content.employers, content.opportunities, content.goals, content.achievements] as unknown as Named[][];
  for (const list of definitions) for (const entry of list ?? []) byId.set(entry.id, entry);
  const text = (key: string | undefined, fallback: string): string => (key && strings[key]) || humanize(fallback);
  return {
    text,
    /** The line this job warns with for a reason: the engine's dismissal limits carry only the dismissal's. */
    warningKey: (jobId: string, code: string): string => {
      const job = byId.get(jobId) as { terminationRules?: { code: string; warningMessageKey?: string }[] } | undefined;
      const rule = job?.terminationRules?.find((r) => r.code === code);
      // The engine's own two lines, for a rule that names none and for work that is not good enough (10 §7.21).
      return rule?.warningMessageKey ?? (code === "performance_too_low" ? "simulation.reason.performance_warning" : "simulation.reason.termination_warning");
    },
    /** The campaign's description of a definition, or nothing. */
    about: (id: string): string => {
      const key = byId.get(id)?.descriptionKey;
      return (key && strings[key]) || "";
    },
    name: (id: string): string => {
      const entry = byId.get(id);
      return text(entry?.titleKey ?? entry?.nameKey ?? entry?.labelKey, id);
    },
  };
}

export type Naming = ReturnType<typeof naming> & {
  /** Who holds a taken post, where `holding` has been given the view that says. */
  holder?: (id: string) => string | undefined;
};

/** Names that can also say who holds a post, as far as the view gives it. */
export function holding(names: Naming, { planning, rivals }: Pick<SimulationView, "planning" | "rivals">): Naming {
  return {
    ...names,
    holder: (id) => {
      const by = planning.taken?.find((p) => p.kind === "job" && p.targetId === id)?.by ?? [];
      return by.map((actor) => names.text(rivals?.find((r) => r.id === actor)?.displayNameKey, actor)).join(", ") || undefined;
    },
  };
}

/** The post a change says went to someone else. */
const lostPost = ({ path, value }: StateChange): string | undefined =>
  value === "position_filled" ? /^player\.career\.(?:contests\.(.+)|(?:pendingApplications|promotion)\.(.+)\.outcome)$/.exec(path)?.slice(1).find(Boolean) : undefined;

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
  const lost = lostPost(change);
  const holder = lost ? names.holder?.(lost) : undefined;
  const line = (what: string, amount: string): Line => ({
    what,
    amount,
    why: holder ? t("change.heldBy", { who: holder }) : names.text(`simulation.reason.${change.reason}`, change.reason),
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
    return delta === 0 ? undefined : line(t(`need.${m[1]}` as Key), `${delta > 0 ? "+" : "−"}${Math.abs(delta)}`);
  }
  if (/^player\.(finances|housing)\.\w+Cents$/.test(path)) return line(humanize(last.replace(/Cents$/, "")), signed(money(Number(value))));
  if (path === "player.housing.evictionStage") return line(t("change.eviction"), term("eviction", String(value)));
  if (path === "player.housing.definitionId") return line(t("change.home"), names.name(String(value)));
  // What became of a promotion, naming the post: won, missed, held back or gone to the rival.
  const promotion = change.reason === "job_promoted" && path === "player.career.currentEmployment.jobId"
    ? { job: String(value), outcome: "won" }
    : { job: path.match(/^player\.career\.promotion\.(.+)\.outcome$/)?.[1], outcome: String(value) };
  if (promotion.job) {
    const what = promotion.outcome === "position_filled" ? "change.contest" : "change.promotion";
    const said = promotion.outcome === "position_filled" ? "change.taken" : `change.${promotion.outcome}` as Key;
    return line(t(what, { job: names.name(promotion.job) }), t(said));
  }
  if (path === "player.career.currentEmployment.jobId") return line(t("change.job"), value ? names.name(String(value)) : t("life.none"));
  if (path === "player.career.currentEmployment.weeklyPayCents") return line(t("change.pay"), signed(money(Number(value))));
  // A warning taken back arrives with the reason a warning is given for.
  if (path === "player.career.currentEmployment.warnings" && Number(value) < Number(previous)) {
    return { ...line(t("change.work", { what: humanize(last).toLowerCase() }), signed(String(value))), why: t("change.warningCleared") };
  }
  if (path === "player.career.currentEmployment.attendanceRatio") return line(t("change.attendance"), signed(String(value)));
  if (/^player\.career\.currentEmployment\.(performance|warnings)$/.test(path)) return line(t("change.work", { what: humanize(last).toLowerCase() }), signed(String(value)));
  if (path === "player.career.highestTierAchieved") return line(t("change.tier"), term("tier", String(value)));
  if ((m = path.match(/^player\.career\.history\.(.+)$/))) return line(t("change.leftJob"), names.name(m[1]!));
  if (/^player\.career\.pendingApplications\..+\.resolvesWeek$/.test(path)) return line(t("change.applied", { job: names.name(id) }), t("change.answer", { week: Number(value) }));
  if ((m = path.match(/^player\.career\.(?:contests\.(.+)|(?:pendingApplications|promotion)\.(.+)\.outcome)$/)) && value === "position_filled") {
    return line(t("change.contest", { job: names.name(m[1] ?? m[2]!) }), t("change.taken"));
  }
  if (/^player\.education\.enrollments\..+\.status$/.test(path)) return line(names.name(id), humanize(String(value)));
  if (/^player\.education\.enrollments\..+\.tuitionPaidCents$/.test(path)) return line(t("change.tuition", { course: names.name(id) }), money(Number(value)));
  if (path === "player.education.credentials") return line(t("change.qualification"), t("change.earned"));
  if ((m = path.match(/^player\.skills\.(.+)$/))) return line(t("change.skill", { skill: humanize(m[1]!.split(".").at(-1)!) }), signed(String(value)));
  if (/^player\.inventory\..+\.definitionId$/.test(path)) return line(t("change.acquired"), names.name(String(value)));
  if (path.startsWith("activeOpportunities.")) {
    return line(t(change.reason === "opportunity_expired" ? "change.gone" : "change.opportunity"), names.name(String(value)));
  }
  if ((m = path.match(/^achieved\.(.+)$/))) return line(t("change.achievement"), names.name(m[1]!));
  if ((m = path.match(/^checks\.([^.]+)/))) {
    const passed = change.reason === "check_succeeded";
    return { what: t("change.chance", { name: names.name(m[1]!) }), amount: t(passed ? "change.rollPassed" : "change.rollFailed"), why: t("change.rollWhy") };
  }
  if ((m = path.match(/^player\.relationships\.([^.]+)\.(affinity|trust)$/))) {
    const delta = Number(value) - Number(previous ?? value);
    const what = t(`change.${m[2] as "affinity" | "trust"}`, { who: names.name(m[1]!) });
    return delta === 0 ? undefined : line(what, `${delta > 0 ? "+" : "−"}${Math.abs(delta)} (${previous} → ${value})`);
  }
  if (path === "calendar.committedTimeUnits") return line(t("change.committed"), String(value));
  return undefined;
}

/** `changes` are the same week's: they say which post a lost place was, so its holder can be named. */
export const describeMessage = (message: SessionActionResult["messages"][number], names: Naming, changes: readonly StateChange[] = []): string => {
  if (message.key === "simulation.reason.position_filled") {
    const holders = [...new Set(changes.map(lostPost).map((post) => (post ? names.holder?.(post) : undefined)).filter(Boolean))];
    if (holders.length === 1) return t("change.heldBy", { who: holders[0]! });
  }
  return names.text(message.key, message.key.split(".").slice(-2).join(" "));
};
