import type { PlanningOption as PlanOption, SimulationView } from "@the-running-dev/game-engine";
import type { GameContent } from "../content.js";
import type { GameSessions, SaveStatus, Snapshot } from "../platform/session.js";
import { ACTION_LABELS, describeChange, describeMessage, esc, humanize, money, type Naming } from "./text.js";

export type View = SimulationView;
export type Week = NonNullable<ReturnType<GameSessions["history"]>>[number];

export interface Model {
  snapshot: Snapshot;
  view: View;
  status: SaveStatus;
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

const cost = (timeCost: number, moneyCostCents: number): string =>
  [timeCost ? `${timeCost} time` : "", moneyCostCents ? money(moneyCostCents) : ""].filter(Boolean).join(" · ") || "free";

/** A target may be a definition, or an instance that points at one. */
function targetName(id: string, model: Model): string {
  const { inventory, activeOpportunities, pendingEventResponses } = model.view;
  const definition =
    inventory.find((i) => i.instanceId === id)?.definitionId ??
    activeOpportunities.find((o) => o.id === id)?.targetId ??
    pendingEventResponses.find((r) => r.id === id)?.eventId;
  return model.names.name(definition ?? id);
}

/** The actions that move an amount the player chooses. */
const AMOUNT_ACTIONS = new Set(["borrow_money", "repay_debt", "deposit_savings", "invest"]);

function optionLabel(option: PlanOption, model: Model): string {
  const verb = ACTION_LABELS[option.actionType] ?? humanize(option.actionType);
  if (!option.targetId) return verb;
  return `${verb} ${targetName(option.targetId, model)}`;
}

/** An unavailable option stays visible and focusable, with the engine's reason beside it. */
function optionButton(option: PlanOption, model: Model, label = optionLabel(option, model)): string {
  const why = option.available
    ? ""
    : [option.messageKey || option.reasonCode ? model.names.text(option.messageKey, option.reasonCode ?? "") : "Not available",
        ...(option.unmet ?? []).map((key) => model.names.text(key, key.split(".").at(-1)!))].join(". ");
  const data: Record<string, string> = { type: option.actionType };
  if (option.targetId) data["target"] = option.targetId;
  if (option.choiceId) data["choice"] = option.choiceId;
  const key = `${option.actionType}:${option.targetId ?? ""}:${option.choiceId ?? ""}`;
  const amount =
    AMOUNT_ACTIONS.has(option.actionType) && option.available
      ? `<label class="amount">Amount in dollars <input type="number" min="1" step="1" inputmode="numeric" data-amount="${esc(option.actionType)}" data-key="amount:${esc(option.actionType)}" value="100" /></label>`
      : "";
  const price = option.successChance === undefined ? cost(option.timeCost, option.moneyCostCents) : `${cost(option.timeCost, option.moneyCostCents)} · ${option.successChance}% chance`;
  // A chosen amount is priced once it is in the plan, not on the button.
  return `<li class="option">${amount}${action("plan", { ...data, key }, `<span>${esc(label)}</span><small>${esc(AMOUNT_ACTIONS.has(option.actionType) ? cost(option.timeCost, 0) : price)}</small>`, option.available ? "" : 'aria-disabled="true"')}${why ? `<p class="why">${esc(why)}</p>` : ""}</li>`;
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
      const choices = response.availableChoiceIds.map((choiceId) => {
        const option = view.planning.options.find(
          (o) => o.actionType === "respond_to_event" && o.targetId === response.id && o.choiceId === choiceId,
        ) ?? { actionType: "respond_to_event", targetId: response.id, choiceId, available: true, timeCost: 0, moneyCostCents: 0 };
        return optionButton(option, model, names.text(event?.choices?.find((c) => c.id === choiceId)?.labelKey, choiceId));
      });
      return `<section class="card event" aria-label="Event">
        <h2>${esc(names.text(event?.titleKey, response.eventId))}</h2>
        <p>${esc(names.text(event?.descriptionKey, ""))}</p>
        ${answered ? "<p><strong>Answered. End the week to see how it goes.</strong></p>" : `<ul class="options">${choices.join("")}</ul>`}
      </section>`;
    })
    .join("");
}

function options(model: Model): string {
  const planning = model.view.planning;
  const travel = planning.options.filter((o) => o.actionType === "travel");
  const rest = planning.options.filter((o) => o.actionType !== "travel" && o.actionType !== "respond_to_event");
  const list = (items: PlanOption[], empty: string) =>
    `<ul class="options">${items.map((o) => optionButton(o, model)).join("") || `<li>${empty}</li>`}</ul>`;
  // The engine says why each is unavailable; the client only files them out of the way.
  const elsewhere = rest.filter((o) => !o.available && o.reasonCode === "wrong_location");
  const here = rest.filter((o) => !elsewhere.includes(o));
  const fold = (key: string, title: string, items: PlanOption[]) =>
    items.length ? `<details data-key="${key}"><summary>${title} (${items.length})</summary>${list(items, "")}</details>` : "";
  return `<section class="card" aria-label="Where to go">
      <h2>${esc(model.names.name(planning.locationId))}</h2>
      <h3>Go somewhere</h3><ul class="options">${travel.map((o) => optionButton(o, model, model.names.name(o.targetId!))).join("") || "<li>Nowhere from here.</li>"}</ul>
      <h3>Do something here</h3>${list(here.filter((o) => o.available), "Nothing to do here.")}
      ${fold("blocked", "Not possible yet", here.filter((o) => !o.available))}
      ${fold("elsewhere", "Only somewhere else", elsewhere)}
    </section>`;
}

const chanceNote = (chance: number): string =>
  chance >= 100 ? "Certain to succeed." : `${chance}% chance. This preview shows what happens if it fails.`;

/** What the player is told before ending the week. */
export function endWeekLines({ planning }: View, names: Naming): string[] {
  const refused = planning.entries.filter((e) => !e.ok).length;
  return [
    planning.remainingTimeUnits ? `${planning.remainingTimeUnits} time units are unused.` : "",
    planning.forecast?.shortfallCents ? "The forecast leaves you short for your housing." : "",
    planning.forecast?.dismissed ? "The forecast shows you losing your job." : "",
    refused ? `${refused} planned item(s) will be refused; remove them first.` : "",
    ...planning.entries.flatMap((e) =>
      e.successChance === undefined ? [] : [`${ACTION_LABELS[e.actionType] ?? humanize(e.actionType)}${e.targetId ? ` ${names.name(e.targetId)}` : ""}: ${chanceNote(e.successChance)}`],
    ),
  ].filter(Boolean);
}

function plan(model: Model): string {
  const { view, names } = model;
  const planning = view.planning;
  const entries = view.plan.actions.map((planned, index) => {
    const preview = planning.entries.find((e) => e.index === index);
    const amount = (planned.parameters as { amountCents?: number }).amountCents;
    const target = planned.targetId ? targetName(planned.targetId, model) : amount ? money(amount) : "";
    const label = `${ACTION_LABELS[planned.type] ?? humanize(planned.type)} ${target}`.trim();
    const odds = [
      preview?.successChance === undefined ? "" : chanceNote(preview.successChance),
      preview?.certainty === "conditional" ? "Depends on how an earlier chance turns out." : "",
    ].filter(Boolean).map((text) => `<p class="why">${esc(text)}</p>`).join("");
    const note = preview && !preview.ok ? `<p class="why">Will be refused: ${esc(names.text(preview.messageKey, preview.reasonCode ?? "not possible"))}</p>` : "";
    return `<li><span>${esc(label)}</span><small>${preview ? esc(cost(preview.timeCost, preview.moneyCostCents)) : ""}</small>
      ${action("remove", { index: String(index), key: `remove:${index}` }, "Remove", `aria-label="Remove ${esc(label)}"`)}${odds}${note}</li>`;
  });
  const forecast = planning.forecast;
  return `<section class="card" aria-label="This week">
    <h2>This week's plan</h2>
    <ol class="plan">${entries.join("") || "<li>Nothing planned yet.</li>"}</ol>
    <h3>Forecast if you end the week now</h3>${forecastList(model)}
    <div class="row">${action("clear", { key: "clear" }, "Clear")}${action("end", { key: "end" }, "End week", 'class="primary"')}</div>
  </section>`;
}

const UNCERTAIN: Record<string, string> = {
  events: "events",
  opportunities: "hiring, promotion and other offers",
  checks: "anything left to chance",
  rivals: "your rival",
};

/** The engine's forecast, line by line. A charge of nothing is left out. */
function forecastList({ view, names }: Model): string {
  const { plannedTimeUnits, remainingTimeUnits } = view.planning;
  // The engine leaves the forecast out when it cannot work out how the week would end.
  const forecast = view.planning.forecast as typeof view.planning.forecast | undefined;
  const row = (label: string, value: string, bad = false) => `<dt>${label}</dt><dd${bad ? ' class="bad"' : ""}>${esc(value)}</dd>`;
  const charge = (label: string, cents: number, bad = false) => (cents ? row(label, money(cents), bad) : "");
  if (!forecast) {
    return `<dl>${row("Time used", `${plannedTimeUnits}, ${remainingTimeUnits} left`)}</dl><p class="why">No forecast is available for this week.</p>`;
  }
  const used = forecast.consumption.map((c) => (c.definitionId ? names.name(c.definitionId) : `no ${c.group}`)).join(", ");
  const wontFit = forecast.nextUncommitted.map((c) => (c === "job" ? "your job" : names.name(c.replace(/^course:/, "")))).join(", ");
  // Condition 0 is what stops an item working; `broken` is a stored flag that wear does not set.
  const wear = forecast.wear
    .map((w) => {
      const item = view.inventory.find((i) => i.instanceId === w.instanceId);
      const name = item ? names.name(item.definitionId) : "An item";
      return w.condition === 0 ? `${name} stops working` : `${name} down to condition ${w.condition}`;
    })
    .join(", ");
  const unknown = forecast.uncertain.map((u) => UNCERTAIN[u] ?? humanize(u).toLowerCase()).join(", ");
  return `<dl>
    ${row("Time used", `${plannedTimeUnits}, ${remainingTimeUnits} left`)}
    ${row("Wages", money(forecast.wageCents))}
    ${charge("Severance", forecast.severanceCents)}
    ${row("Housing and bills", money(forecast.housingChargeCents))}
    ${charge("Running costs", forecast.runningCostCents)}
    ${charge("Late fee", forecast.lateFeeCents, true)}
    ${charge("Interest on debt", forecast.interestCents)}
    ${charge("Short by", forecast.shortfallCents, true)}
    ${row("Cash next week", money(forecast.cashCents))}
    ${charge("Debt next week", forecast.debtCents)}
    ${charge("Rent overdue", forecast.overdueRentCents, true)}
    ${row("Used up", used || "nothing")}
    ${forecast.nextCommittedTimeUnits ? row("Hours taken next week", String(forecast.nextCommittedTimeUnits)) : ""}
    ${wear ? row("Wear", wear) : ""}
    ${wontFit ? row("Will not fit next week", wontFit, true) : ""}
  </dl>
  ${forecast.dismissed ? '<p class="why">The forecast shows you losing your job this week.</p>' : ""}
  <p><small>A baseline, not the outcome: anything left to chance is counted at its worst.${unknown ? ` Not counted: ${esc(unknown)}.` : ""}</small></p>`;
}

function goals(model: Model): string {
  const { view, content, names } = model;
  return `<section class="card" aria-label="Goals"><h2>Goals</h2>${view.goals
    .map((goal) => {
      const definition = content.goals.find((g) => g.id === goal.definitionId) as
        | { nameKey?: string; descriptionKey?: string; conditions?: { all?: unknown[] } }
        | undefined;
      // The engine says which conditions hold; the definition only names them.
      const notes = goal.progressNotes.map((note) => {
        const condition = definition?.conditions?.all?.[note.conditionIndex];
        const field = JSON.stringify(condition ?? {}).match(/"(?:field|collection)":"([^"]+)"/)?.[1] ?? "condition";
        const last = field.split(".").at(-1)!;
        const show = (v: unknown) => (typeof v === "number" && /Cents$/.test(last) ? money(v) : typeof v === "string" ? humanize(v) : typeof v === "number" ? String(v) : "");
        const detail = show(note.currentValue) && show(note.targetValue) ? ` (${show(note.currentValue)} of ${show(note.targetValue)})` : "";
        return `<li class="${note.satisfied ? "good" : ""}">${note.satisfied ? "✓" : "○"} ${esc(humanize(last.replace(/Cents$/, "")))}${esc(detail)}</li>`;
      });
      return `<h3>${esc(names.name(goal.definitionId))}${goal.status === "active" ? "" : ` — ${esc(goal.status)}`}</h3>
        <p>${esc(names.text(definition?.descriptionKey, ""))}</p><ul class="checks">${notes.join("")}</ul>`;
    })
    .join("")}</section>`;
}

function life(model: Model): string {
  const { view, names } = model;
  const job = view.career.currentEmployment as { jobId?: string; performance?: number; warnings?: number } | undefined;
  const list = (items: string[]) => esc(items.join(", ") || "none");
  return `<section class="card" aria-label="Your life"><h2>Your life</h2><dl>
    <dt>Job</dt><dd>${job?.jobId ? `${esc(names.name(job.jobId))}, performance ${job.performance ?? "–"}${job.warnings ? `, ${job.warnings} warnings` : ""}` : "none"}</dd>
    <dt>Highest career tier</dt><dd>${esc(humanize(view.career.highestTierAchieved))}</dd>
    <dt>Studying</dt><dd>${list(view.education.enrollments.filter((e) => e.status === "active").map((e) => names.name(e.courseId)))}</dd>
    <dt>Qualifications</dt><dd>${list(view.education.credentials.map((c) => humanize(c.level)))}</dd>
    <dt>Hours already committed</dt><dd>${view.calendar.committedTimeUnits} of ${view.calendar.totalTimeUnits}</dd>
    <dt>Eviction notice</dt><dd>${esc(humanize((view.housing as { evictionStage?: string }).evictionStage ?? "none"))}</dd>
    <dt>Home</dt><dd>${esc(names.name(view.housing.definitionId))}${view.housing.overdueRentCents ? `, <span class="bad">${money(view.housing.overdueRentCents)} overdue</span>` : ""}</dd>
    <dt>Debt</dt><dd>${money(view.finances.debtCents)}</dd>
    <dt>Belongings</dt><dd>${list(view.inventory.map((i) => `${names.name(i.definitionId)}${i.condition === 0 ? " (unusable)" : i.broken ? " (broken)" : ""}`))}</dd>
  </dl></section>`;
}

export function report(week: Week, number: number, names: Naming): string {
  const rows = week.changes.flatMap((change) => describeChange(change, names) ?? []).map(({ what, amount, why }) => {
    return `<tr><th scope="row">${esc(what)}</th><td>${esc(amount)}</td><td>${esc(why)}</td></tr>`;
  });
  return `<h3>Week ${number}</h3>
    ${week.messages.map((m) => `<p>${esc(describeMessage(m, names))}</p>`).join("")}
    ${rows.length ? `<table><thead><tr><th>What</th><th>Change</th><th>Why</th></tr></thead><tbody>${rows.join("")}</tbody></table>` : "<p>Nothing changed.</p>"}`;
}

function journal(model: Model): string {
  if (!model.history) return `<details class="card" data-key="journal"><summary>Journal and ledger</summary><p>History is unavailable for this save. Play is not affected.</p></details>`;
  const weeks = model.history.map((week, i) => report(week, i + 1, model.names)).reverse();
  return `<details class="card" data-key="journal"><summary>Journal and ledger (${weeks.length} weeks)</summary>${weeks.join("") || "<p>Finish a week to start the record.</p>"}</details>`;
}

function banner(status: SaveStatus): string {
  if (status === "saved") return "";
  const fix =
    status === "failed"
      ? action("retry", { key: "retry" }, "Try saving again")
      : status === "damaged" ? action("keep", { key: "keep" }, "Keep this game in a new slot") : `${action("keep", { key: "keep" }, "Keep this game in a new slot")}${action("reload", { key: "reload" }, "Load the other one")}`;
  return `<div class="banner" role="alert"><p>${status === "failed" ? "Not saved. Nothing else can be done until it is." : status === "damaged" ? "The save file for this game is damaged. It has been left as it is." : "This saved game was changed in another window."}</p>
    <div class="row">${fix}${action("export", { key: "export-unsaved" }, "Export this game")}</div></div>`;
}

export function gameView(model: Model): string {
  const { view, snapshot, content } = model;
  const needs = (["health", "energy", "happiness", "satiety", "stress"] as const)
    .map((need) => `<label>${humanize(need)}${need === "stress" ? " (lower is better)" : ""}<meter min="0" max="100" value="${view.needs[need]}" ${need === "stress" ? 'low="40" high="80" optimum="0"' : 'low="20" high="60" optimum="100"'}></meter><span>${view.needs[need]}</span></label>`)
    .join("");
  const weekLimit = content.scenarios.find((s) => s.id === content.scenarioId)?.weekLimit;
  const planning = view.planning;
  const head = `<header class="card">
    <div class="row"><h1>Week ${view.calendar.currentWeek}${weekLimit ? ` of ${weekLimit}` : ""}</h1>
      <p class="figure">${money(view.finances.cashCents)}${planning.cashCents !== view.finances.cashCents ? ` <small>→ ${money(planning.cashCents)} after plan</small>` : ""}</p>
      <p class="figure">${planning.remainingTimeUnits} time left</p>
      <div class="row menu">${action("copy", { key: "copy" }, "Save a copy")}${action("export", { key: "export" }, "Export")}${action("menu", { key: "menu" }, "Menu")}</div></div>
    <div class="needs">${needs}</div>
  </header>`;

  if (snapshot.scene.status !== "active") {
    const met = view.goals.some((g) => g.status === "completed");
    return `${banner(model.status)}${head}<section class="card"><h2 id="ending" tabindex="-1">${met ? "You made it." : "The year did not go to plan."}</h2></section>${goals(model)}${life(model)}${journal(model)}`;
  }
  const hint =
    view.calendar.currentWeek === 1 && view.plan.actions.length === 0 && !view.career.currentEmployment
      ? `<p class="card hint">First step: travel to the employment office and apply for a job. Nothing happens until you end the week.</p>`
      : "";
  // The engine announces traits only when a game is created, so this does too. The view's
  // applied effects say which: a trait with no effect is listed in `traits` but was not applied.
  const traits = view.activeEffects.filter((e) => e.sourceKind === "trait").map((e) => model.names.text(e.descriptionKey, e.id));
  const shaped = model.started && view.calendar.currentWeek === 1 && traits.length
    ? `<p class="card hint" role="status">${esc(model.names.text("simulation.reason.trait_applied", "Your character shaped where you start."))} ${esc(traits.join(", "))}.</p>`
    : "";
  return `${banner(model.status)}${head}${shaped}${hint}${events(model)}<div class="columns"><div>${options(model)}</div><div>${plan(model)}${goals(model)}${life(model)}</div></div>${journal(model)}`;
}
