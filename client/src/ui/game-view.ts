import { advantageWords } from "./choice.js";
import { currencySymbol } from "./money.js";
import { cashWarning, lastWarning, performanceCard, raiseCard } from "./work.js";
import type { PlanningOption as PlanOption, SimulationView } from "@the-running-dev/game-engine";
import type { GameContent } from "../content.js";
import type { GameSessions, SaveStatus, Snapshot } from "../platform/session.js";
import { t, term, type Key } from "./strings.js";
import { describeChange, describeMessage, esc, holding, humanize, money, type Naming } from "./text.js";

export type View = SimulationView;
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

const cost = (timeCost: number, moneyCostCents: number): string =>
  [timeCost ? t("cost.time", { count: timeCost }) : "", moneyCostCents ? money(moneyCostCents) : ""].filter(Boolean).join(" · ") || t("cost.free");

const actionWord = (type: string): string => term("action", type);

/** An offer is named for what is offered, "Tomasz Needs a Hand", not for who is asking. */
function opportunityName(id: string, model: Model): string | undefined {
  const offer = model.view.activeOpportunities.find((o) => o.id === id);
  if (!offer) return undefined;
  const offers = model.content.opportunities as unknown as { kind: string; targetId: string; nameKey: string }[];
  const definition = offers.find((o) => o.kind === offer.kind && o.targetId === offer.targetId);
  return definition ? model.names.text(definition.nameKey, offer.targetId) : model.names.name(offer.targetId);
}

/** A target may be a definition, or an instance that points at one. */
function targetName(id: string, model: Model): string {
  const { inventory, pendingEventResponses } = model.view;
  const offered = opportunityName(id, model);
  if (offered) return offered;
  const definition =
    inventory.find((i) => i.instanceId === id)?.definitionId ??
    plannedPurchase(id, model) ??
    pendingEventResponses.find((r) => r.id === id)?.eventId;
  return model.names.name(definition ?? id);
}

/** An item the plan has yet to buy is in no inventory: the engine's preview says what it will be. */
function plannedPurchase(instanceId: string, { view }: Model): string | undefined {
  const path = `player.inventory.${instanceId}.definitionId`;
  const changes = view.planning.entries.flatMap((e) => [...e.changes, ...e.conditionalChanges, ...(e.outcomes ?? []).flatMap((o) => o.changes)]);
  const bought = changes.find((c) => c.path === path);
  return bought ? String(bought.value) : undefined;
}

/** The actions whose target is one owned item. */
const ITEM_ACTIONS = new Set(["sell_item", "maintain_item", "repair_item"]);

/** The actions that move an amount the player chooses. */
const AMOUNT_ACTIONS = new Set(["borrow_money", "repay_debt", "deposit_savings", "withdraw_savings", "invest"]);

function optionLabel(option: PlanOption, model: Model): string {
  const verb = actionWord(option.actionType);
  if (!option.targetId) return verb;
  return `${verb} ${targetName(option.targetId, model)}`;
}

/** Who holds a post or home the engine says is taken, or `""`. */
function takenBy(kind: "job" | "home" | "course", targetId: string | undefined, { view, names }: Pick<Model, "view" | "names">): string {
  const place = view.planning.taken?.find((p) => p.kind === kind && p.targetId === targetId);
  if (!place) return "";
  const holders = place.by.map((id) => names.text(view.rivals?.find((r) => r.id === id)?.displayNameKey, id));
  return t("taken.by", { who: holders.join(", ") });
}

/** The kind of place an action would take. */
const TAKES: Partial<Record<string, "job" | "home" | "course">> = { apply_for_job: "job", move_housing: "home", enroll_course: "course" };

/** A place someone else holds has no chance to show, whatever odds the check would have had. */
const isTaken = ({ planning }: Pick<View, "planning">, actionType: string, targetId: string | undefined): boolean =>
  planning.taken?.some((p) => p.kind === TAKES[actionType] && p.targetId === targetId) ?? false;

/** Said before anything is planned for it, however far the player is from where it is offered. */
function takenCard(model: Model): string {
  const taken = model.view.planning.taken;
  if (!taken) return "";
  const rows = taken.map((p) => `<li>${esc(`${model.names.name(p.targetId)}: ${takenBy(p.kind, p.targetId, model)}`)}</li>`);
  return `<section class="card" aria-label="${t("taken.title")}"><h2>${t("taken.title")}</h2><ul>${rows.join("")}</ul></section>`;
}

/** An unavailable option stays visible and focusable, with the engine's reason beside it. */
function reasons(option: { messageKey?: string; reasonCode?: string; unmet?: string[] }, model: Model): string {
  // The reason is often also the first unmet requirement, so each is said once, as a sentence.
  const all = [
    option.messageKey || option.reasonCode ? model.names.text(option.messageKey, option.reasonCode ?? "") : t("option.unavailable"),
    ...(option.unmet ?? []).map((key) => model.names.text(key, key.split(".").at(-1)!)),
  ];
  return [...new Set(all)].map((r) => (/[.!?]$/.test(r) ? r : `${r}.`)).join(" ");
}

/** Where else an action is offered, in the engine's order, nearest first. */
function offered(option: PlanOption, model: Model): string {
  if (option.available || !option.offeredAt) return "";
  const places = option.offeredAt.map((place) => {
    const name = model.names.name(place.locationId);
    // Where it is, and why this week no longer allows the way, both as the engine says.
    return place.reachableNow ? name : `${name} (${reasons(place, model).replace(/\.$/, "")})`;
  });
  return places.length ? t("where.at", { places: places.join(", ") }) : t("where.atNowhere");
}

type Answer = NonNullable<PlanOption["answer"]>;
type AnswerEffect = Answer["sure"][number];

function effectWords({ kind, target, operation, value }: AnswerEffect): string {
  // A loss takes no more than the cash held when the week ends; a recovery is exact.
  if (kind !== "need") return t(`answer.${kind}`, { amount: money(value) });
  const need = t(`need.${target.split(".").at(-1)!}` as Key);
  return t(`answer.${operation}`, { need, value });
}

/** What an answer brings, as the engine has it: what is certain, then each way it could come out. */
function answerLines(answer: Answer): string[] {
  const list = (effects: AnswerEffect[]) => effects.map(effectWords).join(", ") || t("plan.nothingMore");
  // After a loss already taken, an answer that changes nothing says so rather than saying nothing.
  if (answer.takenCents !== undefined && !answer.sure.length && !answer.results.length) return [t("answer.none")];
  return [
    answer.sure.length ? t("answer.sure", { what: list(answer.sure) }) : "",
    ...answer.results.map((r) => t(r.result === "success" ? "plan.works" : r.result === "failure" ? "plan.fails" : "answer.maybe", { what: list(r.effects) })),
  ].filter(Boolean);
}

/** The fee for choosing. A choice that costs money another way does not read as free. */
function price(item: { timeCost: number; moneyCostCents: number; answer?: Answer }): string {
  const loses = [...(item.answer?.sure ?? []), ...(item.answer?.results.flatMap((r) => r.effects) ?? [])].some((e) => e.kind === "loss");
  return loses && !item.timeCost && !item.moneyCostCents ? t("cost.noFee") : cost(item.timeCost, item.moneyCostCents);
}

/** Some checks are settled as the week ends, so the figure now is not a promise. */
const odds = (option: PlanOption, chance: number): string =>
  t(option.chanceMayChange ? "option.chanceNow" : "option.chance", { chance });

function optionButton(option: PlanOption, model: Model, label = optionLabel(option, model)): string {
  const kind = TAKES[option.actionType];
  const holder = kind ? takenBy(kind, option.targetId, model) : "";
  const why = [holder, option.available ? "" : reasons(option, model), offered(option, model)].filter(Boolean).join(" ");
  const data: Record<string, string> = { type: option.actionType };
  if (option.targetId) data["target"] = option.targetId;
  if (option.choiceId) data["choice"] = option.choiceId;
  const key = `${option.actionType}:${option.targetId ?? ""}:${option.choiceId ?? ""}`;
  // The most a loan accepts, as the engine has it.
  const most = option.actionType === "borrow_money" ? model.view.planning.borrowing?.availableCents : undefined;
  const short = option.actionType === "withdraw_savings" ? model.view.planning.forecast?.cashWarning : undefined;
  const suggested = short?.savingsCover
    ? (short.shortCents / 100).toFixed(2)
    : most === undefined || most >= 10_000 ? "100" : (most / 100).toFixed(2);
  const amount =
    AMOUNT_ACTIONS.has(option.actionType) && option.available
      ? `<label class="amount">${esc(t("option.amount", { currency: currencySymbol() }))} <input type="number" min="0.01" step="0.01" inputmode="decimal" data-amount="${esc(option.actionType)}" data-key="amount:${esc(option.actionType)}" value="${suggested}"${most === undefined ? "" : ` max="${(most / 100).toFixed(2)}"`} /></label>${most === undefined ? "" : `<p class="result">${esc(t("option.upTo", { amount: money(most) }))}</p>`}`
      : "";
  const fee = option.successChance === undefined || holder ? price(option) : `${price(option)} · ${odds(option, option.successChance)}`;
  const brings = (option.answer ? answerLines(option.answer) : []).map((line) => `<p class="result">${esc(line)}</p>`).join("");
  // A chosen amount is priced once it is in the plan, not on the button.
  return `<li class="option">${amount}${action("plan", { ...data, key }, `<span>${esc(label)}</span><small>${esc(AMOUNT_ACTIONS.has(option.actionType) ? cost(option.timeCost, 0) : fee)}</small>`, option.available ? "" : 'aria-disabled="true"')}${brings}${why ? `<p class="why">${esc(why)}</p>` : ""}</li>`;
}

function choiceName(responseId: string, choiceId: string, { view, content, names }: Model): string {
  const eventId = view.pendingEventResponses.find((r) => r.id === responseId)?.eventId;
  const event = content.events.find((e) => e.id === eventId) as { choices?: { id: string; labelKey: string }[] } | undefined;
  return names.text(event?.choices?.find((c) => c.id === choiceId)?.labelKey, choiceId);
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
        return optionButton(option, model, choiceName(response.id, choiceId, model));
      });
      // Already gone when the event asks, so it is said once and is no choice's price.
      const taken = [...view.planning.options, ...view.planning.entries.map((e) => ({ ...e, targetId: view.plan.actions[e.index]?.targetId }))]
        .find((o) => o.targetId === response.id && o.answer?.takenCents !== undefined)?.answer?.takenCents;
      return `<section class="card event" aria-label="${t("event.label")}">
        <h2>${esc(names.text(event?.titleKey, response.eventId))}</h2>
        <p>${esc(names.text(event?.descriptionKey, ""))}</p>
        ${!taken ? "" : `<p><strong>${esc(t("event.taken", { amount: money(taken) }))}</strong></p>`}
        ${answered ? `<p><strong>${t("event.answered")}</strong></p>` : `<ul class="options">${choices.join("")}</ul>`}
      </section>`;
    })
    .join("");
}

/** One other place: its whole cost, a click that plans the way there, and what it offers. */
function destination(place: View["planning"]["destinations"][number], model: Model): string {
  const name = model.names.name(place.locationId);
  const why = place.available
    ? ""
    : place.shortfallTimeUnits
      ? t("where.short", { count: place.shortfallTimeUnits })
      : place.route.length === 0
        ? t("where.noWay")
        : reasons(place, model);
  // A neighbour is one `travel` entry; anywhere farther is the engine's route, added in order.
  const data: Record<string, string> =
    place.route.length === 1
      ? { do: "plan", type: "travel", target: place.locationId, key: `travel:${place.locationId}:` }
      : { do: "route", target: place.locationId, key: `route:${place.locationId}` };
  const attributes = Object.entries(data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(" ");
  const there = place.options
    .map((o) => `<li>${esc(optionLabel(o, model))} <small>${esc(cost(o.timeCost, o.moneyCostCents))}</small>${o.available ? "" : ` <span class="why">${esc(reasons(o, model))}</span>`}</li>`)
    .join("");
  return `<li class="option"><button type="button" ${attributes} ${place.available ? "" : 'aria-disabled="true"'}><span>${esc(name)}</span><small>${esc(place.timeCost === undefined ? "" : cost(place.timeCost, place.moneyCostCents))}</small></button>${why ? `<p class="why">${esc(why)}</p>` : ""}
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
  return `<section class="card" aria-label="${t("where.label")}">
      <h2>${esc(model.names.name(planning.locationId))}</h2>
      <h3>${t("where.go")}</h3><ul class="options">${planning.destinations.map((d) => destination(d, model)).join("") || `<li>${t("where.nowhere")}</li>`}</ul>
      <h3>${t("where.here")}</h3>${list(here.filter((o) => o.available), t("where.nothing"))}
      ${fold("blocked", t("where.blocked"), here.filter((o) => !o.available))}
      ${fold("elsewhere", t("where.elsewhere"), elsewhere)}
    </section>`;
}

/** Every job the campaign has, with what it asks and where the player stands against it. */
function jobs({ view, names }: Model): string {
  const show = (v: unknown) => (typeof v === "string" ? humanize(v) : String(v));
  const keys = { greater_or_equal: "goals.atLeast", less_or_equal: "goals.atMost" } as const;
  const rows = view.planning.jobs.map((job) => {
    const asks = job.requirements
      .map((r) => {
        const key: Key = keys[r.operator as keyof typeof keys] ?? "goals.values";
        const figures = r.targetValue === undefined ? "" : ` (${t(key, { current: show(r.currentValue ?? t("goals.none")), target: show(r.targetValue) })})`;
        return `<li class="${r.met ? "good" : ""}">${r.met ? "✓" : "○"} ${esc(names.text(r.messageKey, r.type) + figures)}</li>`;
      })
      .join("");
    return `<h3>${esc(names.name(job.jobId))} <small>${esc(takenBy("job", job.jobId, { view, names }) || t(job.open ? "jobs.open" : "jobs.closed"))}</small></h3><p>${esc(t("jobs.pay", { pay: money(job.weeklyPayCents), hours: job.weeklyTimeUnits }))}</p>${asks ? `<ul class="checks">${asks}</ul>` : `<p>${t("jobs.none")}</p>`}`;
  });
  return `<section class="card" aria-label="${t("jobs.label")}"><details data-key="jobs"><summary>${t("jobs.title")}</summary>${rows.join("")}</details></section>`;
}

function courses({ view, names }: Model): string {
  if (view.planning.courses.length === 0) return "";
  const rows = view.planning.courses.map((c) => {
    const because = c.risks.length ? ` ${t("risk.why", { what: c.risks.map((r) => term("risk", r)).join(", ") })}` : "";
    // The engine gives these as the week will end, so the card says so.
    return `<h3>${esc(names.name(c.courseId))}</h3><p>${esc(t("course.length", { weeks: c.durationWeeks, study: c.studyUnitsPerWeek }))} ${t("course.asOf")}</p><ul>
      <li>${esc(t("course.weeks", { count: c.weeksLeft }))}</li>
      <li>${esc(t("course.attendance", { attendance: c.attendancePercent, needed: c.minimumAttendancePercent }))}</li>
      <li>${esc(t("course.missed", { missed: c.missedSessions, allowed: c.maximumMissedSessions }))}</li>
      ${c.weekOutcome === "continues" && c.risk !== "certain" ? `<li>${esc(t("course.missesLeft", { count: c.missesLeft }))}</li>` : ""}
      <li>${esc(t("course.study", { done: c.studyUnits, needed: c.requiredStudyUnits }))}</li>
      <li>${esc(t("course.class", { state: term("class", c.classThisWeek) }))}</li>
      ${c.studySessionsNeeded ? `<li>${esc(t("course.studyMore", { count: c.studySessionsNeeded }))}</li>` : ""}
      <li class="${c.risk === "none" ? "" : "bad"}">${esc(t(c.weekOutcome === "continues" ? `risk.${c.risk}` : `risk.${c.weekOutcome}`) + because)}</li></ul>`;
  });
  return `<section class="card" aria-label="${t("course.label")}"><h2>${t("course.title")}</h2>${rows.join("")}</section>`;
}

type Entry = View["planning"]["entries"][number];

/** An entry that will run, with a chance and no outcomes of its own, is decided with the week. */
function chanceNote({ successChance: chance = 0, ok, outcomes, chanceMayChange }: Entry): string {
  if (chanceMayChange && ok) return t("chance.mayChange", { chance });
  if (chance >= 100) return t("chance.certain");
  if (chance <= 0) return t("chance.none");
  return t(ok && !outcomes ? "chance.atEnd" : "chance.some", { chance });
}

/**
 * What the entry would change, kept apart by what each list rests on. None of it has happened, so
 * none of it borrows the weekly report's reasons.
 */
function effects(preview: Entry, names: Naming): string[] {
  const list = (changes: Entry["changes"]) =>
    changes.flatMap((change) => describeChange(change, names) ?? []).map(({ what, amount }) => `${what} ${amount}`).join(", ");
  const sure = list(preview.changes);
  const conditional = list(preview.conditionalChanges);
  return [
    sure ? t("plan.sure", { what: sure }) : "",
    ...(preview.outcomes ?? []).map((o) => t(o.result === "success" ? "plan.works" : "plan.fails", { what: list(o.changes) || t("plan.nothingMore") })),
    conditional ? t("plan.conditional", { what: conditional }) : "",
  ].filter(Boolean);
}

/** What the player is told before ending the week: what is due, what is eaten, what is wasted. */
export function endWeekLines({ planning }: View, names: Naming): string[] {
  const refused = planning.entries.filter((e) => !e.ok).length;
  const forecast = planning.forecast;
  const eaten = (forecast?.consumption ?? []).map((c) => (c.definitionId ? names.name(c.definitionId) : t("forecast.noGroup", { group: c.group })));
  return [
    cashWarning(planning),
    lastWarning(planning),
    forecast ? t("end.rent", { cash: money(forecast.housingChargeCents) }) : "",
    forecast ? (eaten.length ? t("end.food", { food: eaten.join(", ") }) : t("end.noFood")) : "",
    planning.remainingTimeUnits ? t("end.unused", { count: planning.remainingTimeUnits }) : "",
    forecast?.shortfallCents ? t("end.short") : "",
    forecast?.dismissed ? t("end.dismissed") : "",
    refused ? t("end.refused", { count: refused }) : "",
    ...planning.entries.flatMap((e) =>
      e.successChance === undefined || isTaken({ planning }, e.actionType, e.targetId) ? [] : [`${actionWord(e.actionType)}${e.targetId ? ` ${names.name(e.targetId)}` : ""}: ${chanceNote(e)}`],
    ),
  ].filter(Boolean);
}

function plan(model: Model): string {
  const { view, names } = model;
  const planning = view.planning;
  const entries = view.plan.actions.map((planned, index) => {
    const preview = planning.entries.find((e) => e.index === index);
    const amount = (planned.parameters as { amountCents?: number }).amountCents;
    // An entry for an item whose purchase was since removed has nothing left to name it by.
    const orphan = ITEM_ACTIONS.has(planned.type) && !view.inventory.some((i) => i.instanceId === planned.targetId) && !plannedPurchase(planned.targetId!, model);
    const target = orphan ? t("forecast.anItem") : planned.targetId ? targetName(planned.targetId, model) : amount ? money(amount) : "";
    // An answer names its choice, so two events of one kind do not read alike.
    const choiceId = (planned.parameters as { choiceId?: string }).choiceId;
    const label = `${actionWord(planned.type)} ${target}`.trim() + (choiceId ? `: ${choiceName(planned.targetId!, choiceId, model)}` : "");
    const odds = [
      preview?.successChance === undefined || isTaken(view, planned.type, planned.targetId) ? "" : chanceNote(preview),
      preview?.certainty === "conditional" ? t("plan.depends") : "",
    ].filter(Boolean).map((text) => `<p class="why">${esc(text)}</p>`).join("");
    const note = preview && !preview.ok ? `<p class="why">${esc(t("plan.refused", { reason: names.text(preview.messageKey, preview.reasonCode ?? t("plan.notPossible")) }))}</p>` : "";
    // Time and money left assume every draw before this point fails.
    const drawn = planning.entries.some((e) => e.index <= index && e.outcomes);
    const result = preview?.ok
      ? [...effects(preview, names), ...(preview.answer ? answerLines(preview.answer) : []), t(drawn ? "plan.leftIfFails" : "plan.left", { count: preview.remainingTimeUnits })]
          .map((line) => `<p class="result">${esc(line)}</p>`)
          .join("")
      : "";
    return `<li><span>${esc(label)}</span><small>${preview ? esc(price(preview)) : ""}</small>
      ${action("remove", { index: String(index), key: `remove:${index}` }, t("plan.remove"), `aria-label="${esc(t("plan.removeLabel", { label }))}"`)}${odds}${note}${result}</li>`;
  });
  const forecast = planning.forecast;
  return `<section class="card" aria-label="${t("plan.label")}">
    <h2>${t("plan.title")}</h2>
    <ol class="plan">${entries.join("") || `<li>${t("plan.empty")}</li>`}</ol>
    <h3>${t("forecast.title")}</h3>${planning.forecast?.cashWarning ? `<p class="banner" role="status">${esc(cashWarning(planning))}</p>` : ""}${forecastList(model)}
    <div class="row">${action("clear", { key: "clear" }, t("plan.clear"))}${action("end", { key: "end" }, t("plan.end"), 'class="primary"')}</div>
  </section>`;
}

/** The engine's forecast, line by line. A charge of nothing is left out. */
function forecastList(model: Model): string {
  const { view, names } = model;
  const { plannedTimeUnits, remainingTimeUnits } = view.planning;
  // The engine leaves the forecast out when it cannot work out how the week would end.
  const forecast = view.planning.forecast as typeof view.planning.forecast | undefined;
  const row = (label: string, value: string, bad = false) => `<dt>${label}</dt><dd${bad ? ' class="bad"' : ""}>${esc(value)}</dd>`;
  const charge = (label: string, cents: number, bad = false) => (cents ? row(label, money(cents), bad) : "");
  if (!forecast) {
    return `<dl>${row(t("forecast.timeUsed"), t("forecast.timeValue", { used: plannedTimeUnits, left: remainingTimeUnits }))}</dl><p class="why">${t("forecast.none")}</p>`;
  }
  const used = forecast.consumption.map((c) => (c.definitionId ? names.name(c.definitionId) : t("forecast.noGroup", { group: c.group }))).join(", ");
  const wontFit = forecast.nextUncommitted.map((c) => (c === "job" ? t("forecast.yourJob") : names.name(c.replace(/^course:/, "")))).join(", ");
  // `unusable` is what stops an item working; `broken` is a stored flag that wear does not set.
  const wear = forecast.wear
    .map((w) => {
      const definition = view.inventory.find((i) => i.instanceId === w.instanceId)?.definitionId ?? plannedPurchase(w.instanceId, model);
      const name = definition ? names.name(definition) : t("forecast.anItem");
      return w.unusable ? t("forecast.stops", { item: name }) : t("forecast.wears", { item: name, condition: w.condition });
    })
    .join(", ");
  const unknown = forecast.uncertain.map((u) => term("uncertain", u)).join(", ");
  return `<dl>
    ${row(t("forecast.timeUsed"), t("forecast.timeValue", { used: plannedTimeUnits, left: remainingTimeUnits }))}
    ${row(t("forecast.wages"), money(forecast.wageCents))}
    ${charge(t("forecast.severance"), forecast.severanceCents)}
    ${row(t("forecast.housing"), money(forecast.housingChargeCents))}
    ${charge(t("forecast.running"), forecast.runningCostCents)}
    ${charge(t("forecast.lateFee"), forecast.lateFeeCents, true)}
    ${charge(t("forecast.interest"), forecast.interestCents)}
    ${charge(t("forecast.short"), forecast.shortfallCents, true)}
    ${row(t("forecast.cash"), money(forecast.cashCents))}
    ${charge(t("forecast.debt"), forecast.debtCents)}
    ${charge(t("forecast.overdue"), forecast.overdueRentCents, true)}
    ${row(t("forecast.used"), used || t("forecast.nothing"))}
    ${forecast.nextCommittedTimeUnits ? row(t("forecast.committed"), String(forecast.nextCommittedTimeUnits)) : ""}
    ${wear ? row(t("forecast.wear"), wear) : ""}
    ${wontFit ? row(t("forecast.wontFit"), wontFit, true) : ""}
  </dl>
  ${forecast.dismissed ? `<p class="why">${t("forecast.dismissed")}</p>` : ""}
  <p><small>${t("forecast.baseline")}${unknown ? ` ${esc(t("forecast.uncounted", { what: unknown }))}` : ""}</small></p>`;
}

/** A goal condition as content states it. Read only to name what is shown; the engine judges it. */
export interface Condition {
  field?: string;
  operator?: string;
  value?: unknown;
  any?: Condition[];
  exists?: { collection: string; where?: Condition };
}

/** A goal condition's first test, and the name of the field it asks about. */
function asked(condition: Condition): { first: Condition; last: string } {
  const first = condition.any?.[0] ?? condition.exists?.where ?? condition;
  const field = condition.exists?.collection ?? first.field ?? "condition";
  return { first, last: field.split(".").at(-1)! };
}

const comparison = ({ operator }: Condition): Key => (operator === "greater_or_equal" ? "goals.atLeast" : operator === "less_or_equal" ? "goals.atMost" : "goals.values");

/** What a condition asks for, with no one's current figure: a rival's are not public. */
export function requirement(condition: Condition): string {
  const { first, last } = asked(condition);
  const value = (v: unknown): string => (typeof v === "number" ? (/Cents$/.test(last) ? money(v) : String(v)) : typeof v === "string" ? humanize(v) : "");
  const wanted = condition.any
    ? condition.any.map((c) => term("tier", String(c.value))).join(", ")
    : condition.exists
      ? [condition.exists.where?.value].flat().map((v) => term("level", String(v))).join(", ")
      : value(first.value);
  const key = condition.any || condition.exists ? "rival.oneOf" : `rival.${comparison(first).split(".")[1]}`;
  return `${term("field", last)}${wanted ? ` (${t(key as Key, { target: wanted })})` : ""}`;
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
  const { first, last } = asked(condition);
  const show = (v: unknown): string =>
    typeof v === "number" ? (/Cents$/.test(last) ? money(v) : String(v)) : typeof v === "string" ? humanize(v) : "";
  // For a choice of values or a member of a list the engine gives no figure, so the current one
  // is the view's own field and the wanted ones are content's.
  let current = show(note.currentValue);
  let target = show(note.targetValue);
  let key: Key = comparison(first);
  if (condition.any) {
    current = term("tier", model.view.career.highestTierAchieved);
    target = condition.any.map((c) => term("tier", String(c.value))).join(", ");
    key = "goals.oneOf";
  } else if (condition.exists) {
    current = model.view.education.credentials.map((c) => term("level", c.level)).join(", ");
    target = [condition.exists.where?.value].flat().map((v) => term("level", String(v))).join(", ");
    key = "goals.oneOf";
  }
  const detail = target ? ` (${t(key, { current: current || t("goals.none"), target })})` : "";
  return `<li class="${note.satisfied ? "good" : ""}">${note.satisfied ? "✓" : "○"} ${esc(term("field", last))}${esc(detail)}</li>`;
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
    return i.condition === 0 ? t("life.unusable", { item }) : i.broken ? t("life.broken", { item }) : item;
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
    ${row("life.belongings", list(belongings))}
  </dl></section>`;
}

export function report(week: Week, number: number, names: Naming, owned: View["inventory"] = []): string {
  // "You used something up" follows the item's quantity change, which carries only its instance.
  const item = (instanceId: string): string | undefined => {
    const bought = week.changes.find((c) => c.path === `player.inventory.${instanceId}.definitionId`);
    const definition = bought ? String(bought.value) : owned.find((i) => i.instanceId === instanceId)?.definitionId;
    return definition ? names.name(definition) : undefined;
  };
  let used: string | undefined;
  const rows = week.changes.flatMap((change) => {
    const consumed = change.reason === "item_consumed" ? change.path.match(/^player\.inventory\.(.+)\.quantity$/) : null;
    if (consumed) used = item(consumed[1]!);
    else if (change.reason !== "item_consumed") used = undefined;
    const line = describeChange(change, names);
    return line ? [used && change.reason === "item_consumed" ? { ...line, why: t("change.used", { item: used }) } : line] : [];
  }).map(({ what, amount, why }) => {
    return `<tr><th scope="row">${esc(what)}</th><td>${esc(amount)}</td><td>${esc(why)}</td></tr>`;
  });
  return `<h3>${t("report.week", { week: number })}</h3>
    ${week.messages.map((m) => `<p>${esc(describeMessage(m, names, week.changes))}</p>`).join("")}
    ${rows.length ? `<table><thead><tr><th>${t("report.what")}</th><th>${t("report.change")}</th><th>${t("report.why")}</th></tr></thead><tbody>${rows.join("")}</tbody></table>` : `<p>${t("report.nothing")}</p>`}`;
}

/** What happened in the week that ended the game, said beside the ending and not only in the journal. */
function lastWeek({ history, names, view }: Model): string {
  const week = history?.at(-1);
  return week ? report(week, history!.length, names, view.inventory) : "";
}

function journal(model: Model): string {
  if (!model.history) return `<details class="card" data-key="journal"><summary>${t("journal.title")}</summary><p>${t("journal.unavailable")}</p></details>`;
  const weeks = model.history.map((week, i) => report(week, i + 1, model.names, model.view.inventory)).reverse();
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
      <div class="row menu">${action("copy", { key: "copy" }, t("head.copy"))}${action("export", { key: "export" }, t("head.export"))}${action("menu", { key: "menu" }, t("head.menu"))}</div></div>
    <p><small>${esc(view.rivals?.length ? t("head.race", { rival: view.rivals.map((r) => model.names.text(r.displayNameKey, r.id)).join(", ") }) : t("head.mode"))}</small></p>
    <div class="needs">${needs}</div>
  </header>`;

  if (snapshot.scene.status !== "active") {
    const met = view.goals.some((g) => g.status === "completed");
    // The engine's own outcome: a year failed in the week a rival finishes is not a loss to the rival.
    const outcome = view.resolution;
    const winner = outcome?.resolution === "rival_won" ? view.rivals?.find((r) => r.id === outcome.winnerId) : undefined;
    const ending = winner ? t("ending.rival", { rival: model.names.text(winner.displayNameKey, winner.id) }) : t(met ? "ending.met" : "ending.missed");
    return `${banner(model)}${head}<section class="card"><h2 id="ending" tabindex="-1">${esc(ending)}</h2>${lastWeek(model)}</section>${rivals(model)}${goals(model)}${life(model)}${journal(model)}`;
  }
  const hint =
    view.calendar.currentWeek === 1 && view.plan.actions.length === 0 && !view.career.currentEmployment
      ? `<p class="card hint">${t("hint.first")}</p>`
      : "";
  // The engine announces traits only when a game is created, so this does too. The view's
  // applied effects say which: a trait with no effect is listed in `traits` but was not applied.
  const traits = view.activeEffects.filter((e) => e.sourceKind === "trait").map((e) => model.names.text(e.descriptionKey, e.id));
  const shaped = model.started && view.calendar.currentWeek === 1 && traits.length
    ? `<p class="card hint" role="status">${esc(model.names.text("simulation.reason.trait_applied", t("hint.traits")))} ${esc(traits.join(", "))}.</p>`
    : "";
  return `${banner(model)}${head}${shaped}${hint}${events(model)}<div class="columns"><div>${options(model)}</div><div>${plan(model)}${courses(model)}${goals(model)}${rivals(model)}${takenCard(model)}${jobs(model)}${raiseCard(view)}${performanceCard(view, model.names)}${life(model)}</div></div>${journal(model)}`;
}
