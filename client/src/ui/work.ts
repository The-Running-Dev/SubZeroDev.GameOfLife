/** Savings, raises and how the job is going: what `view.planning` says of each, and nothing worked out here. */
import type { SimulationView } from "@the-running-dev/game-engine";
import { money } from "./money.js";
import { t, term } from "./strings.js";
import { esc, humanize, type Naming } from "./text.js";

type Planning = SimulationView["planning"];

/** Bills never draw on savings, so this is said wherever the week's end is on screen. */
export function cashWarning({ forecast }: Planning): string {
  const warning = forecast?.cashWarning;
  if (!warning) return "";
  const figures = { short: money(warning.shortCents), savings: money(warning.savingsCents) };
  return t(warning.savingsCover ? "cash.covered" : "cash.notCovered", figures);
}

/** What asking for a raise would come to, each figure with its name. */
export function raiseRows({ planning }: SimulationView): { label: string; value: string }[] {
  const raise = planning.raise;
  if (!raise) return [];
  const chance = planning.options.find((o) => o.actionType === "negotiate_job_terms")?.successChance;
  const row = (label: string, value: string) => ({ label, value });
  const room = raise.raiseCents > 0;
  return [
    row(t("raise.pay"), money(raise.weeklyPayCents)),
    row(t("raise.ceiling"), money(raise.ceilingWeeklyPayCents)),
    row(t("raise.adds"), room ? money(raise.raiseCents) : t("raise.none")),
    row(t("raise.next"), t("raise.week", { week: raise.nextRequestWeek })),
    ...(chance === undefined || !room ? [] : [row(t("raise.chance"), t("option.chanceNow", { chance }))]),
  ];
}

export function raiseCard(view: SimulationView): string {
  const rows = raiseRows(view).map(({ label, value }) => `<dt>${label}</dt><dd>${esc(value)}</dd>`);
  if (!rows.length) return "";
  return `<section class="card" aria-label="${t("raise.title")}"><h2>${t("raise.title")}</h2><dl>
    ${rows.join("\n    ")}
  </dl></section>`;
}

/** Said wherever the week's end is on screen, where the week leaves no warning to spare. */
export function lastWarning({ performance }: Planning): string {
  if (!performance || performance.dismissed || !performance.limits.some((l) => l.warningsLeft === 0)) return "";
  return t("performance.lastChance");
}

/** For each reason this job can dismiss for, how many warnings are left once the week is over. */
export function limitLines({ planning, career }: SimulationView, names: Naming): string[] {
  const { performance } = planning;
  if (!performance || performance.dismissed) return [];
  const jobId = (career.currentEmployment as { jobId?: string } | undefined)?.jobId ?? "";
  return performance.limits.map(({ code, warningsLeft }) => {
    // What the warning says, never what the dismissal would: nobody has been let go.
    const why = names.text(names.warningKey(jobId, code), code);
    return warningsLeft === 0 ? t("performance.noneLeft", { why }) : t("performance.left", { count: warningsLeft, why });
  });
}

type Factor = NonNullable<Planning["performance"]>["factors"][number];

function factorName({ source, key }: Factor, names: Naming): string {
  // The stress meter's name already says which way is better, and the factor's note says it again.
  if (source === "need" && key === "stress") return t("need.stress").replace(/ \(.*\)$/, "");
  if (source === "attendance") return t("performance.attendance");
  if (source === "item") return names.name(key);
  return source === "need" ? term("need", key) : humanize(key);
}

/** How the job is judged: the figures, what counts, and every warning given or coming. */
export function performanceLines({ planning, career }: SimulationView, names: Naming): { figures: string[]; factors: string[]; warnings: string[] } {
  const performance = planning.performance;
  if (!performance) return { figures: [], factors: [], warnings: [] };
  const factors = performance.factors.map((f) => {
    // A negative weight counts the factor backwards, so it is said which way is better.
    const note = f.weight < 0 ? ` (${t("performance.lowerBetter")})` : "";
    const weight = t("performance.weight", { weight: Math.abs(f.weight) });
    return `${factorName(f, names)}: ${f.value}${note}, ${weight}`;
  });
  // A cause already warned for is said as the warning, not as the dismissal that shares its code.
  const jobId = (career.currentEmployment as { jobId?: string } | undefined)?.jobId ?? "";
  const said = performance.warningCauses.map((code) => names.text(names.warningKey(jobId, code), code));
  const coming = performance.causes.map((c) => names.text(c.messageKey, c.code));
  return {
    figures: [
      t("performance.now", { now: performance.performance, next: performance.nextPerformance }),
      t("performance.target", { target: performance.target, minimum: performance.minimumAcceptable }),
    ],
    factors,
    warnings: [
      performance.warnings ? t("performance.warnings", { count: performance.warnings, causes: said.join(" ") }) : t("performance.noWarnings"),
      coming.length ? t("performance.coming", { causes: coming.join(" ") }) : "",
      performance.recovering ? t("performance.recovering") : "",
      performance.dismissed ? t("performance.dismissed") : "",
    ].filter(Boolean),
  };
}

export function performanceCard(view: SimulationView, names: Naming): string {
  const { planning } = view;
  const performance = planning.performance;
  if (!performance) return "";
  const { figures, factors, warnings } = performanceLines(view, names);
  const paragraphs = (text: string[], bad = false) => text.map((line) => `<p${bad ? ' class="bad"' : ""}>${esc(line)}</p>`).join("");
  const list = (items: string[]) => items.map((line) => `<li>${esc(line)}</li>`).join("");
  const limits = limitLines(view, names);
  return `<section class="card" aria-label="${t("performance.title")}"><h2>${t("performance.title")}</h2>
    ${paragraphs(figures)}<ul>${list(factors)}</ul>${paragraphs(warnings, performance.warnings > 0 || performance.causes.length > 0)}
    ${lastWarning(planning) ? `<p class="banner" role="status">${esc(lastWarning(planning))}</p>` : ""}
    ${limits.length ? `<ul>${list(limits)}</ul>` : ""}
    <p><small>${t("performance.recovery")}</small></p></section>`;
}
