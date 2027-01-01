import { advantageWords } from "./choice.js";
import { currencySymbol } from "./money.js";
import { cashWarning, performanceCard, raiseCard } from "./work.js";
import {
  alreadyTaken, AMOUNT_ACTIONS, answerOption, choiceName, cost, courseLines, endWeekLines, entryWords, everOwned, forecastNotes, forecastRows, goalText,
  jobAsks, optionLabel, optionWords, reasons, reportRows, requirement, keptStanding, takenBy, thereWhy, type Condition,
} from "./words.js";
import type { PlanningOption as PlanOption, SimulationView } from "@the-running-dev/game-engine";
import type { GameContent } from "../content.js";
import type { GameSessions, SaveStatus, Snapshot } from "../platform/session.js";
import { t, term, type Key } from "./strings.js";
import { skinSelect } from "../skins/registry.js";
import { describeMessage, esc, holding, humanize, money, type Naming } from "./text.js";

export type View = SimulationView;
export { endWeekLines, requirement, type Condition };
export type Week = NonNullable<ReturnType<GameSessions["history"]>>[number];

export interface Model {
  snapshot: Snapshot;
  view: View;
  status: SaveStatus;
  /** The save is close to the largest there can be. */
  nearLimit?: boolean;
  history: Week[] | undefined;
  content: GameContent["content"];
  names: Naming;
  /** True from creating a game until another is opened. Loading a save does not set it. */
  started?: boolean;
}

const action = (name: string, data: Record<string, string>, label: string, extra = ""): string =>
  `<button type="button" data-do="${name}" ${Object.entries(data)
    .map(([k, v]) => `data-${k}="${esc(v)}"`)
    .join(" ")} ${extra}>${label}</button>`;

const described = (id: string, names: Naming): string => (names.about(id) ? `<p class="about">${esc(names.about(id))}</p>` : "");

/** Said before anything is planned for it, however far the player is from where it is offered. */
function takenCard(model: Model): string {
  const taken = model.view.planning.taken;
  if (!taken) return "";
  const rows = taken.map((p) => `<li>${esc(`${model.names.name(p.targetId)}: ${takenBy(p.kind, p.targetId, model)}`)}</li>`);
  return `<section class="card" aria-label="${t("taken.title")}"><h2>${t("taken.title")}</h2><ul>${rows.join("")}</ul></section>`;
}

function optionButton(option: PlanOption, model: Model, name?: string): string {
  const { label, fee, results, why, most } = optionWords(option, model, name);
  const data: Record<string, string> = { type: option.actionType };
  if (option.targetId) data["target"] = option.targetId;
  if (option.choiceId) data["choice"] = option.choiceId;
  const key = `${option.actionType}:${option.targetId ?? ""}:${option.choiceId ?? ""}`;
  const short = option.actionType === "withdraw_savings" ? model.view.planning.forecast?.cashWarning : undefined;
  const suggested = short?.savingsCover
    ? (short.shortCents / 100).toFixed(2)
    : most === undefined || most >= 10_000 ? "100" : (most / 100).toFixed(2);
  const amount =
    AMOUNT_ACTIONS.has(option.actionType) && option.available
      ? `<label class="amount">${esc(t("option.amount", { currency: currencySymbol() }))} <input type="number" min="0.01" step="0.01" inputmode="decimal" data-amount="${esc(option.actionType)}" data-key="amount:${esc(option.actionType)}" value="${suggested}"${most === undefined ? "" : ` max="${(most / 100).toFixed(2)}"`} /></label>${most === undefined ? "" : `<p class="result">${esc(t("option.upTo", { amount: money(most) }))}</p>`}`
      : "";
  const thing = option.actionType === "shop" && option.targetId ? described(option.targetId, model.names) : "";
  const brings = thing + results.map((line) => `<p class="result">${esc(line)}</p>`).join("");
  return `<li class="option">${amount}${action("plan", { ...data, key }, `<span>${esc(label)}</span><small>${esc(fee)}</small>`, option.available ? "" : 'aria-disabled="true"')}${brings}${why ? `<p class="why">${esc(why)}</p>` : ""}</li>`;
}

function events(model: Model): string {
  const { view, content, names } = model;
  if (view.pendingEventResponses.length === 0) return "";
  return view.pendingEventResponses
    .map((response) => {
      const event = content.events.find((e) => e.id === response.eventId) as
        | { titleKey?: string; descriptionKey?: string; choices?: { id: string; labelKey: string }[] }
        | undefined;
      const answered = view.plan.actions.some((a) => a.type === "respond_to_event" && a.targetId === response.id);
      const choices = response.availableChoiceIds.map((choiceId) =>
        optionButton(answerOption(response.id, choiceId, model), model, choiceName(response.id, choiceId, model)));
      const taken = alreadyTaken(response.id, model);
      return `<section class="card event" aria-label="${t("event.label")}">
        <h2>${esc(names.text(event?.titleKey, response.eventId))}</h2>
        <p>${esc(names.text(event?.descriptionKey, ""))}</p>
        ${!taken ? "" : `<p><strong>${esc(t("event.taken", { amount: money(taken) }))}</strong></p>`}
        ${answered ? `<p><strong>${t("event.answered")}</strong></p>` : `<ul class="options">${choices.join("")}</ul>`}
      </section>`;
    })
    .join("");
}

type Destination = View["planning"]["destinations"][number];

/** A neighbour is one travel entry. Farther away, the engine gives us the route. */
function travelAction(place: Destination): { verb: string; data: Record<string, string> } {
  const target = place.locationId;
  return place.route.length === 1
    ? { verb: "plan", data: { type: "travel", target, key: `travel:${target}:` } }
    : { verb: "route", data: { target, key: `route:${target}` } };
}

/** One other place: its whole cost, a click that plans the way there, and what it offers. */
function destination(place: Destination, model: Model): string {
  const name = model.names.name(place.locationId);
  const why = place.available
    ? ""
    : place.shortfallTimeUnits
      ? t("where.short", { count: place.shortfallTimeUnits })
      : place.route.length === 0
        ? t("where.noWay")
        : reasons(place, model);
  const { verb, data } = travelAction(place);
  const label = `<span>${esc(name)}</span><small>${esc(place.timeCost === undefined ? "" : cost(place.timeCost, place.moneyCostCents))}</small>`;
  const there = place.options
    .map((o) => `<li>${esc(optionLabel(o, model))} <small>${esc(cost(o.timeCost, o.moneyCostCents))}</small>${thereWhy(o, model) ? ` <span class="why">${esc(thereWhy(o, model))}</span>` : ""}</li>`)
    .join("");
  return `<li class="option">${action(verb, data, label, place.available ? "" : 'aria-disabled="true"')}${why ? `<p class="why">${esc(why)}</p>` : ""}${described(place.locationId, model.names)}
    ${there ? `<details data-key="there:${esc(place.locationId)}"><summary>${t("where.there")}<span class="visually-hidden"> ${esc(name)}</span></summary><ul>${there}</ul></details>` : ""}</li>`;
}

function options(model: Model): string {
  const planning = model.view.planning;
  const rest = planning.options.filter((o) => o.actionType !== "travel" && o.actionType !== "respond_to_event");
  const list = (items: PlanOption[], empty: string) =>
    `<ul class="options">${items.map((o) => optionButton(o, model)).join("") || `<li>${empty}</li>`}</ul>`;
  // The engine says why each is unavailable; the client only files them out of the way.
  const elsewhere = rest.filter((o) => !o.available && o.reasonCode === "wrong_location");
  const here = rest.filter((o) => !elsewhere.includes(o));
  const fold = (key: string, title: string, items: PlanOption[]) =>
    items.length ? `<details data-key="${key}"><summary>${title} (${items.length})</summary>${list(items, "")}</details>` : "";
  return `<section class="card where" aria-label="${t("where.label")}">
      <h2>${esc(model.names.name(planning.locationId))}</h2>${described(planning.locationId, model.names)}
      <div class="go"><h3>${t("where.go")}</h3><ul class="options">${planning.destinations.map((d) => destination(d, model)).join("") || `<li>${t("where.nowhere")}</li>`}</ul></div>
      <div class="do"><h3>${t("where.here")}</h3>${list(here.filter((o) => o.available), t("where.nothing"))}
      ${fold("blocked", t("where.blocked"), here.filter((o) => !o.available))}
      ${fold("elsewhere", t("where.elsewhere"), elsewhere)}</div>
    </section>`;
}

/** Every job the campaign has, with what it asks and where the player stands against it. */
function jobs({ view, names }: Model): string {
  const rows = view.planning.jobs.map((job) => {
    const asks = jobAsks(job, names).map(({ met, text }) => `<li class="${met ? "good" : ""}">${met ? "✓" : "○"} ${esc(text)}</li>`).join("");
    return `<h3>${esc(names.name(job.jobId))} <small>${esc(takenBy("job", job.jobId, { view, names }) || t(job.open ? "jobs.open" : "jobs.closed"))}</small></h3>${described(job.jobId, names)}<p>${esc(t("jobs.pay", { pay: money(job.weeklyPayCents), hours: job.weeklyTimeUnits }))}</p>${keptStanding(job.jobId, { view, names }).map((line) => `<p class="bad">${esc(line)}</p>`).join("")}${asks ? `<ul class="checks">${asks}</ul>` : `<p>${t("jobs.none")}</p>`}`;
  });
  return `<section class="card" aria-label="${t("jobs.label")}"><details data-key="jobs"><summary>${t("jobs.title")}</summary>${rows.join("")}</details></section>`;
}

function courses({ view, names }: Model): string {
  if (view.planning.courses.length === 0) return "";
  const rows = view.planning.courses.map((c) => {
    const lines = courseLines(c).map(({ text, bad }) => `<li${bad === undefined ? "" : ` class="${bad ? "bad" : ""}"`}>${esc(text)}</li>`).join("");
    return `<h3>${esc(names.name(c.courseId))}</h3><p>${esc(t("course.length", { weeks: c.durationWeeks, study: c.studyUnitsPerWeek }))} ${t("course.asOf")}</p><ul>${lines}</ul>`;
  });
  return `<section class="card" aria-label="${t("course.label")}"><h2>${t("course.title")}</h2>${rows.join("")}</section>`;
}

function plan(model: Model): string {
  const { view } = model;
  const planning = view.planning;
  const entries = view.plan.actions.map((_, index) => {
    const { label, fee, odds, note, results } = entryWords(index, model);
    const why = [...odds, note].filter(Boolean).map((text) => `<p class="why">${esc(text)}</p>`).join("");
    const result = results.map((line) => `<p class="result">${esc(line)}</p>`).join("");
    return `<li><span>${esc(label)}</span><small>${esc(fee)}</small>
      ${action("remove", { index: String(index), key: `remove:${index}` }, t("plan.remove"), `aria-label="${esc(t("plan.removeLabel", { label }))}"`)}${why}${result}</li>`;
  });
  return `<section class="card" aria-label="${t("plan.label")}">
    <h2>${t("plan.title")}</h2>
    <ol class="plan">${entries.join("") || `<li>${t("plan.empty")}</li>`}</ol>
    <h3>${t("forecast.title")}</h3>${planning.forecast?.cashWarning ? `<p class="banner" role="status">${esc(cashWarning(planning))}</p>` : ""}${forecastList(model)}
    <div class="row">${action("clear", { key: "clear" }, t("plan.clear"))}${action("end", { key: "end" }, t("plan.end"), 'class="primary"')}</div>
  </section>`;
}

/** The engine's forecast, line by line. */
function forecastList(model: Model): string {
  const rows = forecastRows(model)
    .map(({ label, value, bad }) => `<dt>${label}</dt><dd${bad ? ' class="bad"' : ""}>${esc(value)}</dd>`)
    .join("");
  const notes = forecastNotes(model);
  if (!(model.view.planning.forecast as unknown)) return `<dl>${rows}</dl><p class="why">${notes[0]}</p>`;
  const baseline = notes.pop()!;
  return `<dl>${rows}</dl>
  ${notes.map((note) => `<p class="why">${note}</p>`).join("")}
  <p><small>${esc(baseline)}</small></p>`;
}

function rivals(model: Model): string {
  const { view, content, names } = model;
  return (view.rivals ?? [])
    .map((rival) => {
      const name = names.text(rival.displayNameKey, rival.id);
      const row = (label: Key, value: string) => `<dt>${t(label)}</dt><dd>${value}</dd>`;
      const goalIds = [...new Set(rival.milestones.map((m) => m.goalId))];
      const milestones = goalIds
        .map((goalId) => {
          const definition = content.goals.find((g) => g.id === goalId) as { conditions?: { all?: Condition[] } } | undefined;
          const lines = rival.milestones
            .filter((m) => m.goalId === goalId)
            .map(({ index, met }) => `<li class="${met ? "good" : ""}">${met ? "✓" : "○"} ${esc(requirement(definition?.conditions?.all?.[index] ?? {}))} — ${t(met ? "rival.met" : "rival.notYet")}</li>`);
          return `<h3>${esc(names.name(goalId))}</h3><ul class="checks">${lines.join("")}</ul>`;
        })
        .join("");
      return `<section class="card" aria-label="${t("rival.title")}"><h2>${esc(name)}</h2><p>${t(`rival.status.${rival.status}`)}</p><dl>
        ${row("life.job", esc(rival.jobId ? names.name(rival.jobId) : t("life.none")))}
        ${row("life.tier", esc(term("tier", rival.highestTierAchieved)))}
        ${row("life.credentials", esc(rival.credentialLevels.map((l) => term("level", l)).join(", ") || t("life.none")))}
        ${row("rival.milestones", esc(t("rival.count", { met: rival.milestonesMet, total: rival.milestonesTotal })))}
        ${row("rival.startedWith", esc(rival.advantages.length ? advantageWords(rival.advantages) : t("rival.nothingExtra")))}
      </dl>${milestones}</section>`;
    })
    .join("");
}

function goalLine(condition: Condition, note: View["goals"][number]["progressNotes"][number], model: Model): string {
  const { satisfied, text } = goalText(condition, note, model);
  return `<li class="${satisfied ? "good" : ""}">${satisfied ? "✓" : "○"} ${esc(text)}</li>`;
}

function goals(model: Model): string {
  const { view, content, names } = model;
  return `<section class="card" aria-label="${t("goals.title")}"><h2>${t("goals.title")}</h2>${view.goals
    .map((goal) => {
      const definition = content.goals.find((g) => g.id === goal.definitionId) as
        | { descriptionKey?: string; conditions?: { all?: Condition[] } }
        | undefined;
      const notes = goal.progressNotes.map((note) => goalLine(definition?.conditions?.all?.[note.conditionIndex] ?? {}, note, model));
      const streak = goal.requiredDurationWeeks
        ? `<p>${esc(t("goals.streak", { done: goal.consecutiveWeeksSatisfied, needed: goal.requiredDurationWeeks }))}</p>`
        : "";
      return `<h3>${esc(names.name(goal.definitionId))}${goal.status === "active" ? "" : ` — ${esc(term("goal", goal.status))}`}</h3>
        <p>${esc(names.text(definition?.descriptionKey, ""))}</p><ul class="checks">${notes.join("")}</ul>${streak}`;
    })
    .join("")}</section>`;
}

function life(model: Model): string {
  const { view, names } = model;
  const { borrowing } = view.planning;
  const job = view.career.currentEmployment as { jobId?: string; performance?: number; warnings?: number } | undefined;
  const list = (items: string[]) => esc(items.join(", ") || t("life.none"));
  const studying = view.education.enrollments.filter((e) => e.status === "active").map((e) => names.name(e.courseId));
  const row = (label: Key, value: string) => `<dt>${t(label)}</dt><dd>${value}</dd>`;
  const works = job?.jobId
    ? `${esc(t("life.performance", { job: names.name(job.jobId), performance: job.performance ?? "–" }))}${job.warnings ? `, ${esc(t("life.warnings", { count: job.warnings }))}` : ""}`
    : t("life.none");
  const overdue = view.housing.overdueRentCents
    ? `, <span class="bad">${esc(t("life.overdue", { cash: money(view.housing.overdueRentCents) }))}</span>`
    : "";
  const belongings = view.inventory.map((i) => {
    const item = names.name(i.definitionId);
    const held = i.condition === 0 ? t("life.unusable", { item }) : i.broken ? t("life.broken", { item }) : item;
    return `<li>${esc(held)}${described(i.definitionId, names)}</li>`;
  });
  return `<section class="card" aria-label="${t("life.title")}"><h2>${t("life.title")}</h2><dl>
    ${row("life.job", works)}
    ${row("life.tier", esc(term("tier", view.career.highestTierAchieved)))}
    ${row("life.studying", list(studying))}
    ${row("life.credentials", list(view.education.credentials.map((c) => term("level", c.level))))}
    ${row("life.committed", esc(t("life.committedValue", { used: view.calendar.committedTimeUnits, total: view.calendar.totalTimeUnits })))}
    ${row("life.eviction", esc(term("eviction", (view.housing as { evictionStage?: string }).evictionStage ?? "none")))}
    ${row("life.home", `${esc(names.name(view.housing.definitionId))}${overdue}`)}
    ${view.planning.savingsCents === undefined ? "" : row("life.savings", money(view.finances.savingsCents) + (view.planning.savingsCents === view.finances.savingsCents ? "" : ` ${esc(t("head.afterPlan", { cash: money(view.planning.savingsCents) }))}`))}
    ${row("life.debt", money(view.finances.debtCents))}
    ${borrowing ? row("life.limit", money(borrowing.limitCents)) + row("life.available", money(borrowing.availableCents)) + row("life.recentPay", list(borrowing.recentPayCents.map(money))) : ""}
    ${row("life.belongings", belongings.length ? `<ul>${belongings.join("")}</ul>` : esc(t("life.none")))}
  </dl></section>`;
}

export function report(week: Week, number: number, names: Naming, owned: View["inventory"] = [], cashChange?: number): string {
  const rows = reportRows(week, names, owned).map(({ what, amount, why }) =>
    `<tr role="row"><th scope="row" role="rowheader">${esc(what)}</th><td role="cell">${esc(amount)}</td><td class="report-reason" role="cell">${esc(why)}</td></tr>`);
  const summary = cashChange === undefined ? "" : `<p class="report-summary">${esc(t("report.cash"))} <strong>${esc(`${cashChange > 0 ? "+" : ""}${money(cashChange)}`)}</strong></p>`;
  return `<h3>${t("report.week", { week: number })}</h3>
    ${summary}
    ${week.messages.map((m) => `<p>${esc(describeMessage(m, names, week.changes))}</p>`).join("")}
    ${rows.length ? `<table class="report-changes" role="table"><thead role="rowgroup"><tr role="row"><th scope="col">${t("report.what")}</th><th scope="col">${t("report.change")}</th><th scope="col">${t("report.why")}</th></tr></thead><tbody role="rowgroup">${rows.join("")}</tbody></table>` : `<p>${t("report.nothing")}</p>`}`;
}

/** What happened in the week that ended the game, said beside the ending and not only in the journal. */
function lastWeek({ history, names, view }: Model): string {
  const week = history?.at(-1);
  return week ? report(week, history!.length, names, everOwned(history!, view.inventory)) : "";
}

function journal(model: Model): string {
  if (!model.history) return `<details class="card" data-key="journal"><summary>${t("journal.title")}</summary><p>${t("journal.unavailable")}</p></details>`;
  const owned = everOwned(model.history, model.view.inventory);
  const weeks = model.history.map((week, i) => report(week, i + 1, model.names, owned)).reverse();
  return `<details class="card" data-key="journal"><summary>${t("journal.weeks", { count: weeks.length })}</summary>${weeks.join("") || `<p>${t("journal.empty")}</p>`}</details>`;
}

function banner({ status, nearLimit }: Model): string {
  if (status === "saved") return nearLimit ? `<p class="banner" role="status">${t("banner.nearLimit")}</p>` : "";
  const fix =
    status === "failed"
      ? action("retry", { key: "retry" }, t("banner.retry"))
      : status === "damaged" ? action("keep", { key: "keep" }, t("banner.keep")) : `${action("keep", { key: "keep" }, t("banner.keep"))}${action("reload", { key: "reload" }, t("banner.reload"))}`;
  return `<div class="banner" role="alert"><p>${t(`banner.${status}`)}</p>
    <div class="row">${fix}${action("export", { key: "export-unsaved" }, t("banner.export"))}</div></div>`;
}

/** The cards a skin arranges its own way. Each says what it says on the plain screen. */
export const cards = { banner, events, options, optionButton, plan, courses, goals, rivals, takenCard, jobs, life, journal, lastWeek, ending, notices, firstMove };

function ending(model: Model): string {
  const { view, names } = model;
  const met = view.goals.some((g) => g.status === "completed");
  // The engine's own outcome: a year failed in the week a rival finishes is not a loss to the rival.
  const outcome = view.resolution;
  const winner = outcome?.resolution === "rival_won" ? view.rivals?.find((r) => r.id === outcome.winnerId) : undefined;
  const said = winner ? t("ending.rival", { rival: names.text(winner.displayNameKey, winner.id) }) : t(met ? "ending.met" : "ending.missed");
  return `<section class="card"><h2 id="ending" tabindex="-1">${esc(said)}</h2>${lastWeek(model)}</section>`;
}

function firstMove({ view, names }: Model): string {
  if (view.calendar.currentWeek !== 1 || view.plan.actions.length || view.career.currentEmployment) return "";
  const office = view.planning.destinations.find((d) => d.locationId === "employment-office" && d.available);
  if (!office) return "";
  const { verb, data } = travelAction(office);
  const fare = office.timeCost === undefined ? "" : ` <small>${esc(cost(office.timeCost, office.moneyCostCents))}</small>`;
  return `<section class="card hint first-move" aria-labelledby="first-move-title">
    <div><h2 id="first-move-title">${t("hint.first")}</h2><p>${t("hint.plan")}</p></div>
    ${action(verb, { ...data, key: "first-move" }, `${esc(t("hint.go", { place: names.name(office.locationId) }))}${fare}`, 'class="first-move-button"')}
  </section>`;
}

/** What the traits did when this game started. */
function notices(model: Model): string {
  const { view } = model;
  // The engine announces traits only when a game is created, so this does too. The view's
  // applied effects say which: a trait with no effect is listed in `traits` but was not applied.
  const traits = view.activeEffects.filter((e) => e.sourceKind === "trait").map((e) => model.names.text(e.descriptionKey, e.id));
  const shaped = model.started && view.calendar.currentWeek === 1 && traits.length
    ? `<p class="card hint" role="status">${esc(model.names.text("simulation.reason.trait_applied", t("hint.traits")))} ${esc(traits.join(", "))}.</p>`
    : "";
  return shaped;
}

export function gameView(given: Model): string {
  const model = { ...given, names: holding(given.names, given.view) };
  const { view, snapshot, content } = model;
  const needs = (["health", "energy", "happiness", "satiety", "stress"] as const)
    .map((need) => `<label>${t(`need.${need}`)}<meter min="0" max="100" value="${view.needs[need]}" ${need === "stress" ? 'low="40" high="80" optimum="0"' : 'low="20" high="60" optimum="100"'}></meter><span>${view.needs[need]}</span></label>`)
    .join("");
  const weekLimit = content.scenarios.find((s) => s.id === content.scenarioId)?.weekLimit;
  const planning = view.planning;
  // A year lost on the limit leaves the calendar one week past it.
  const week = weekLimit ? Math.min(view.calendar.currentWeek, weekLimit) : view.calendar.currentWeek;
  const head = `<header class="card">
    <div class="row"><h1>${weekLimit ? t("head.weekOf", { week, limit: weekLimit }) : t("head.week", { week })}</h1>
      <p class="figure">${money(view.finances.cashCents)}${planning.cashCents !== view.finances.cashCents ? ` <small>${t("head.afterPlan", { cash: money(planning.cashCents) })}</small>` : ""}</p>
      <p class="figure">${t("head.timeLeft", { count: planning.remainingTimeUnits })}</p>
      <div class="row menu">${action("copy", { key: "copy" }, t("head.copy"))}${action("export", { key: "export" }, t("head.export"))}${action("menu", { key: "menu" }, t("head.menu"))}${skinSelect()}</div></div>
    <p><small>${esc(view.rivals?.length ? t("head.race", { rival: view.rivals.map((r) => model.names.text(r.displayNameKey, r.id)).join(", ") }) : t("head.mode"))}</small></p>
    <div class="needs">${needs}</div>
  </header>`;

  if (snapshot.scene.status !== "active") {
    return `${banner(model)}${head}${ending(model)}${rivals(model)}${goals(model)}${life(model)}${journal(model)}`;
  }
  return `${banner(model)}${head}${firstMove(model)}${notices(model)}${events(model)}<div class="columns"><div>${options(model)}</div><div>${plan(model)}${courses(model)}${goals(model)}${rivals(model)}${takenCard(model)}${jobs(model)}${raiseCard(view)}${performanceCard(view, model.names)}${life(model)}</div></div>${journal(model)}`;
}
