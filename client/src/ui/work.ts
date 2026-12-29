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

export function raiseCard({ planning }: SimulationView): string {
  const raise = planning.raise;
  if (!raise) return "";
  const chance = planning.options.find((o) => o.actionType === "negotiate_job_terms")?.successChance;
  const row = (label: string, value: string) => `<dt>${label}</dt><dd>${esc(value)}</dd>`;
  const room = raise.raiseCents > 0;
  return `<section class="card" aria-label="${t("raise.title")}"><h2>${t("raise.title")}</h2><dl>
    ${row(t("raise.pay"), money(raise.weeklyPayCents))}
    ${row(t("raise.ceiling"), money(raise.ceilingWeeklyPayCents))}
    ${row(t("raise.adds"), room ? money(raise.raiseCents) : t("raise.none"))}
    ${row(t("raise.next"), t("raise.week", { week: raise.nextRequestWeek }))}
    ${chance === undefined || !room ? "" : row(t("raise.chance"), t("option.chanceNow", { chance }))}
  </dl></section>`;
}

/** Said wherever the week's end is on screen, where the week leaves no warning to spare. */
export function lastWarning({ performance }: Planning): string {
  if (!performance || performance.dismissed || !performance.limits.some((l) => l.warningsLeft === 0)) return "";
  return t("performance.lastChance");
}

/** For each reason this job can dismiss for, how many warnings are left once the week is over. */
export function limitLines({ performance }: Planning, names: Naming): string[] {
  if (!performance || performance.dismissed) return [];
  return performance.limits.map(({ code, messageKey, warningsLeft }) => {
    const why = names.text(messageKey, code);
    return warningsLeft === 0 ? t("performance.noneLeft", { why }) : t("performance.left", { count: warningsLeft, why });
  });
}

type Factor = NonNullable<Planning["performance"]>["factors"][number];

function factorName({ source, key }: Factor, names: Naming): string {
  if (source === "attendance") return t("performance.attendance");
  if (source === "item") return names.name(key);
  return source === "need" ? term("need", key) : humanize(key);
}

export function performanceCard({ planning }: SimulationView, names: Naming): string {
  const performance = planning.performance;
  if (!performance) return "";
  const factors = performance.factors
    .map((f) => {
      // A negative weight counts the factor backwards, so it is said which way is better.
      const note = f.weight < 0 ? ` (${t("performance.lowerBetter")})` : "";
      const weight = t("performance.weight", { weight: Math.abs(f.weight) });
      return `<li>${esc(`${factorName(f, names)}: ${f.value}${note}, ${weight}`)}</li>`;
    })
    .join("");
  const said = performance.warningCauses.map((code) => names.text(`simulation.reason.${code}`, code));
  const coming = performance.causes.map((c) => names.text(c.messageKey, c.code));
  const lines = [
    t("performance.now", { now: performance.performance, next: performance.nextPerformance }),
    t("performance.target", { target: performance.target, minimum: performance.minimumAcceptable }),
  ];
  const warnings = [
    performance.warnings ? t("performance.warnings", { count: performance.warnings, causes: said.join(" ") }) : t("performance.noWarnings"),
    coming.length ? t("performance.coming", { causes: coming.join(" ") }) : "",
    performance.recovering ? t("performance.recovering") : "",
    performance.dismissed ? t("performance.dismissed") : "",
  ].filter(Boolean);
  const paragraphs = (text: string[], bad = false) => text.map((line) => `<p${bad ? ' class="bad"' : ""}>${esc(line)}</p>`).join("");
  return `<section class="card" aria-label="${t("performance.title")}"><h2>${t("performance.title")}</h2>
    ${paragraphs(lines)}<ul>${factors}</ul>${paragraphs(warnings, performance.warnings > 0 || coming.length > 0)}
    ${lastWarning(planning) ? `<p class="banner" role="status">${esc(lastWarning(planning))}</p>` : ""}
    ${limitLines(planning, names).length ? `<ul>${limitLines(planning, names).map((line) => `<li>${esc(line)}</li>`).join("")}</ul>` : ""}
    <p><small>${t("performance.recovery")}</small></p></section>`;
}
