/**
 * The words for what a player is shown before committing, from `view.planning` and content. The
 * screens and the text client both say these, so neither can say less than the other.
 */
import type { PlanningOption as PlanOption, SimulationView, StateChange } from "@the-running-dev/game-engine";
import type { GameContent } from "../content.js";
import { previewKey, type Preview, type Snapshot } from "../platform/session.js";
import { money } from "./money.js";
import { t, term, type Key } from "./strings.js";
import { describeChange, humanize, type Line, type Naming } from "./text.js";
import { cashWarning, lastWarning } from "./work.js";

export type View = SimulationView;

export interface Words {
  view: View;
  content: GameContent["content"];
  names: Naming;
  snapshot?: Pick<Snapshot, "previews">;
}

export const cost = (timeCost: number, moneyCostCents: number): string =>
  [timeCost ? t("cost.time", { count: timeCost }) : "", moneyCostCents ? money(moneyCostCents) : ""].filter(Boolean).join(" · ") || t("cost.free");

export const actionWord = (type: string): string => term("action", type);

/** An offer is named for what is offered, "Tomasz Needs a Hand", not for who is asking. */
export function opportunityName(id: string, model: Words): string | undefined {
  const offer = model.view.activeOpportunities.find((o) => o.id === id);
  if (!offer) return undefined;
  const offers = model.content.opportunities as unknown as { kind: string; targetId: string; nameKey: string }[];
  const definition = offers.find((o) => o.kind === offer.kind && o.targetId === offer.targetId);
  return definition ? model.names.text(definition.nameKey, offer.targetId) : model.names.name(offer.targetId);
}

/** A target may be a definition, or an instance that points at one. */
export function targetName(id: string, model: Words): string {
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
export function plannedPurchase(instanceId: string, { view }: Words): string | undefined {
  const path = `player.inventory.${instanceId}.definitionId`;
  const changes = view.planning.entries.flatMap((e) => [...e.changes, ...e.conditionalChanges, ...(e.outcomes ?? []).flatMap((o) => o.changes)]);
  const bought = changes.find((c) => c.path === path);
  return bought ? String(bought.value) : undefined;
}

/** Who holds a post or home the engine says is taken, or `""`. */
export function takenBy(kind: "job" | "home" | "course", targetId: string | undefined, { view, names }: Pick<Words, "view" | "names">): string {
  const place = view.planning.taken?.find((p) => p.kind === kind && p.targetId === targetId);
  if (!place) return "";
  const holders = place.by.map((id) => names.text(view.rivals?.find((r) => r.id === id)?.displayNameKey, id));
  return t("taken.by", { who: holders.join(", ") });
}

/** The kind of place an action would take. */
/** The actions whose target is one owned item. */
export const ITEM_ACTIONS = new Set(["sell_item", "maintain_item", "repair_item"]);

/** The actions that move an amount the player chooses. */
export const AMOUNT_ACTIONS = new Set(["borrow_money", "repay_debt", "deposit_savings", "withdraw_savings", "invest"]);

/** What an option is called where nothing better names it. */
export function optionLabel(option: PlanOption, model: Words): string {
  const verb = actionWord(option.actionType);
  if (!option.targetId) return verb;
  const label = `${verb} ${targetName(option.targetId, model)}`;
  // One event offers several answers, so each is told apart wherever it is listed.
  return option.choiceId ? `${label}: ${choiceName(option.targetId, option.choiceId, model)}` : label;
}

export const TAKES: Partial<Record<string, "job" | "home" | "course">> = { apply_for_job: "job", move_housing: "home", enroll_course: "course" };

/** A place someone else holds has no chance to show, whatever odds the check would have had. */
export const isTaken = ({ planning }: Pick<View, "planning">, actionType: string, targetId: string | undefined): boolean =>
  planning.taken?.some((p) => p.kind === TAKES[actionType] && p.targetId === targetId) ?? false;

/** An unavailable option stays visible and focusable, with the engine's reason beside it. */
export function reasons(option: { messageKey?: string; reasonCode?: string; unmet?: string[] }, model: Words): string {
  // The reason is often also the first unmet requirement, so each is said once, as a sentence.
  const all = [
    option.messageKey || option.reasonCode ? model.names.text(option.messageKey, option.reasonCode ?? "") : t("option.unavailable"),
    ...(option.unmet ?? []).map((key) => model.names.text(key, key.split(".").at(-1)!)),
  ];
  return [...new Set(all)].map((r) => (/[.!?]$/.test(r) ? r : `${r}.`)).join(" ");
}

/** Where else an action is offered, in the engine's order, nearest first. */
export function offered(option: PlanOption, model: Words): string {
  if (option.available || !option.offeredAt) return "";
  const places = option.offeredAt.map((place) => {
    const name = model.names.name(place.locationId);
    // Where it is, and why this week no longer allows the way, both as the engine says.
    return place.reachableNow ? name : `${name} (${reasons(place, model).replace(/\.$/, "")})`;
  });
  return places.length ? t("where.at", { places: places.join(", ") }) : t("where.atNowhere");
}

export type Answer = NonNullable<PlanOption["answer"]>;

export type AnswerEffect = Answer["sure"][number];

export function effectWords({ kind, target, operation, value }: AnswerEffect): string {
  // A loss takes no more than the cash held when the week ends; a recovery is exact.
  if (kind !== "need") return t(`answer.${kind}`, { amount: money(value) });
  const need = t(`need.${target.split(".").at(-1)!}` as Key);
  return t(`answer.${operation}`, { need, value });
}

/** What an answer brings, as the engine has it: what is certain, then each way it could come out. */
export function answerLines(answer: Answer): string[] {
  const list = (effects: AnswerEffect[]) => effects.map(effectWords).join(", ") || t("plan.nothingMore");
  // After a loss already taken, an answer that changes nothing says so rather than saying nothing.
  if (answer.takenCents !== undefined && !answer.sure.length && !answer.results.length) return [t("answer.none")];
  return [
    answer.sure.length ? t("answer.sure", { what: list(answer.sure) }) : "",
    ...answer.results.map((r) => t(r.result === "success" ? "plan.works" : r.result === "failure" ? "plan.fails" : "answer.maybe", { what: list(r.effects) })),
  ].filter(Boolean);
}

/** The fee for choosing. A choice that costs money another way does not read as free. */
export function price(item: { timeCost: number; moneyCostCents: number; answer?: Answer }): string {
  const loses = [...(item.answer?.sure ?? []), ...(item.answer?.results.flatMap((r) => r.effects) ?? [])].some((e) => e.kind === "loss");
  return loses && !item.timeCost && !item.moneyCostCents ? t("cost.noFee") : cost(item.timeCost, item.moneyCostCents);
}

/** Some checks are settled as the week ends, so the figure now is not a promise. */
export const odds = (option: PlanOption, chance: number): string =>
  t(option.chanceMayChange ? "option.chanceNow" : "option.chance", { chance });

export function choiceName(responseId: string, choiceId: string, { view, content, names }: Words): string {
  const eventId = view.pendingEventResponses.find((r) => r.id === responseId)?.eventId;
  const event = content.events.find((e) => e.id === eventId) as { choices?: { id: string; labelKey: string }[] } | undefined;
  return names.text(event?.choices?.find((c) => c.id === choiceId)?.labelKey, choiceId);
}

export type Entry = View["planning"]["entries"][number];

/** An entry that will run, with a chance and no outcomes of its own, is decided with the week. */
export function chanceNote({ successChance: chance = 0, ok, outcomes, chanceMayChange }: Entry): string {
  if (chanceMayChange && ok) return t("chance.mayChange", { chance });
  if (chance >= 100) return t("chance.certain");
  if (chance <= 0) return t("chance.none");
  return t(ok && !outcomes ? "chance.atEnd" : "chance.some", { chance });
}

/**
 * What the entry would change, kept apart by what each list rests on. None of it has happened, so
 * none of it borrows the weekly report's reasons.
 */
export function effects(preview: Entry, names: Naming): string[] {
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
export function endWeekLines(view: View, names: Naming, content: GameContent["content"]): string[] {
  const { planning } = view;
  const model = { view, names, content };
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
      e.successChance === undefined || isTaken({ planning }, e.actionType, e.targetId) ? [] : [`${entryLabel(e.index, model)}: ${chanceNote(e)}`],
    ),
  ].filter(Boolean);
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
export function asked(condition: Condition): { first: Condition; last: string } {
  const first = condition.any?.[0] ?? condition.exists?.where ?? condition;
  const field = condition.exists?.collection ?? first.field ?? "condition";
  return { first, last: field.split(".").at(-1)! };
}

export const comparison = ({ operator }: Condition): Key => (operator === "greater_or_equal" ? "goals.atLeast" : operator === "less_or_equal" ? "goals.atMost" : "goals.values");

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

/** A planned entry, named: an answer says which event and which choice. */
export function entryLabel(index: number, model: Words): string {
  const planned = model.view.plan.actions[index];
  if (!planned) return "";
  const amount = (planned.parameters as { amountCents?: number }).amountCents;
  // An entry for an item whose purchase was since removed has nothing left to name it by.
  const orphan = ITEM_ACTIONS.has(planned.type) && !model.view.inventory.some((i) => i.instanceId === planned.targetId) && !plannedPurchase(planned.targetId!, model);
  const target = orphan ? t("forecast.anItem") : planned.targetId ? targetName(planned.targetId, model) : amount ? money(amount) : "";
  // An answer names its choice, so two events of one kind do not read alike.
  const choiceId = (planned.parameters as { choiceId?: string }).choiceId;
  const label = `${actionWord(planned.type)} ${target}`.trim();
  return choiceId ? `${label}: ${choiceName(planned.targetId!, choiceId, model)}` : label;
}

/** What the plan's preview says of one entry. */
export function entryWords(index: number, model: Words) {
  const { view, names } = model;
  const { planning } = view;
  const planned = view.plan.actions[index]!;
  const preview = planning.entries.find((e) => e.index === index);
  const odds = [
    preview?.successChance === undefined || isTaken(view, planned.type, planned.targetId) ? "" : chanceNote(preview),
    preview?.certainty === "conditional" ? t("plan.depends") : "",
  ].filter(Boolean);
  const note = preview && !preview.ok ? t("plan.refused", { reason: names.text(preview.messageKey, preview.reasonCode ?? t("plan.notPossible")) }) : "";
  // Time and money left assume every draw before this point fails.
  const drawn = planning.entries.some((e) => e.index <= index && e.outcomes);
  const results = preview?.ok
    ? [...effects(preview, names), ...(preview.answer ? answerLines(preview.answer) : []), t(drawn ? "plan.leftIfFails" : "plan.left", { count: preview.remainingTimeUnits })]
    : [];
  return { label: entryLabel(index, model), fee: preview ? price(preview) : "", odds, note, results };
}

/** What being hired back into a job would bring with it, where that is worse than starting it new. */
export function keptStanding(jobId: string | undefined, { view, names }: Pick<Words, "view" | "names">): string[] {
  const kept = view.career.formerStandings?.find((s) => s.jobId === jobId);
  // Being hired back leaves the old record on file, and it says nothing about the job now held.
  const held = view.career.currentEmployment as { jobId?: string } | undefined;
  if (!kept || held?.jobId === jobId) return [];
  const { performance, warnings = 0, attendanceRatio = 100, warningCauses = [] } = kept;
  if (!warnings && performance >= 50 && attendanceRatio >= 100) return [];
  const causes = warningCauses.map((code) => names.text(names.warningKey(kept.jobId, code), code)).join(" ");
  return [
    t("kept.standing", { score: performance, attendance: attendanceRatio }),
    ...(warnings ? [t("kept.warnings", { count: warnings, causes }).trim()] : []),
  ];
}

/** The job a choice would put the player in: the one applied for, or the one an offer is of. */
export function hiringJob(option: Pick<PlanOption, "actionType" | "targetId">, { view }: Pick<Words, "view">): string | undefined {
  if (option.actionType === "apply_for_job") return option.targetId;
  if (option.actionType !== "accept_opportunity") return undefined;
  const offer = view.activeOpportunities.find((o) => o.id === option.targetId);
  return offer?.kind === "job_offer" || offer?.kind === "promotion" ? offer.targetId : undefined;
}

/** What a choice is, what it costs, its odds, what it brings and why it cannot be taken. */
export function optionWords(option: PlanOption, model: Words, label = optionLabel(option, model)) {
  const kind = TAKES[option.actionType];
  const holder = kind ? takenBy(kind, option.targetId, model) : "";
  const why = [holder, option.available ? "" : reasons(option, model), offered(option, model)].filter(Boolean).join(" ");
  // A chosen amount is priced once it is in the plan.
  const fee = AMOUNT_ACTIONS.has(option.actionType)
    ? cost(option.timeCost, 0)
    : option.successChance === undefined || holder ? price(option) : `${price(option)} · ${odds(option, option.successChance)}`;
  // The most a loan accepts, as the engine has it.
  const most = option.actionType === "borrow_money" ? model.view.planning.borrowing?.availableCents : undefined;
  const results = option.answer ? answerLines(option.answer) : [...keptStanding(hiringJob(option, model), model), ...consequences(option, model)];
  return { label, fee, results, why, most };
}

/** What committing to an offer does beyond its price, said before it is committed to. */
export function consequences(option: PlanOption, model: Words): string[] {
  const { view, names, content } = model;
  if (option.actionType === "withdraw_course") {
    // Enrolling planned this week has not reached the record yet; its entry has the payment.
    const planned = view.planning.entries.flatMap((e) => e.changes).find((c) => c.path === `player.education.enrollments.${option.targetId}.tuitionPaidCents`);
    const paid = view.education.enrollments.find((e) => e.courseId === option.targetId)?.tuitionPaidCents ?? Number(planned?.value ?? 0);
    return paid ? [t("preview.tuition", { amount: money(paid) })] : [];
  }
  const preview: Preview | undefined = model.snapshot?.previews[previewKey(option)];
  if (!preview) return [];
  if (option.actionType === "socialize") {
    const lines = preview.changes.filter((c) => c.path.startsWith("player.relationships."))
      .flatMap((c) => describeChange(c, names) ?? []).map(({ what, amount }) => `${what} ${amount}`);
    return lines.length ? lines : [t("preview.noChange")];
  }
  const charge = (field: "weeklyCostCents" | "utilitiesCents" | "transportCents") =>
    Number(preview.changes.find((c) => c.path === `player.housing.${field}`)?.value ?? view.housing[field]);
  const [rent, utilities, transport] = [charge("weeklyCostCents"), charge("utilitiesCents"), charge("transportCents")];
  const total = preview.housingChargeCents ?? rent + utilities + transport;
  // The engine's total says whether transport is charged; the vehicle is only named.
  const waived = transport > 0 && total === rent + utilities;
  const owned = view.inventory.filter((i) => i.condition > 0).map((i) => i.definitionId);
  const bought = view.plan.actions.flatMap((a) => (a.type === "shop" && a.targetId ? [a.targetId] : []));
  const vehicle = [...owned, ...bought].find((id) => content.items.find((d) => d.id === id)?.tags.includes("vehicle"));
  return [
    option.moneyCostCents ? t("preview.upfront", { amount: money(option.moneyCostCents) }) : t("preview.noUpfront"),
    t("preview.rent", { amount: money(rent) }),
    t("preview.utilities", { amount: money(utilities) }),
    waived
      ? t("preview.transportWaived", { amount: money(transport), vehicle: vehicle ? names.name(vehicle) : t("preview.vehicle") })
      : t("preview.transport", { amount: money(transport) }),
    t("preview.weekly", { amount: money(total) }),
    t("preview.from", { week: view.calendar.currentWeek }),
  ];
}

/** What has already gone when an event asks: said once, and no choice's price. */
export function alreadyTaken(responseId: string, { view }: Words): number | undefined {
  const { planning, plan } = view;
  return [...planning.options, ...planning.entries.map((e) => ({ ...e, targetId: plan.actions[e.index]?.targetId }))]
    .find((o) => o.targetId === responseId && o.answer?.takenCents !== undefined)?.answer?.takenCents;
}

/** An answer on offer, as the engine lists it, or bare where it lists none. */
export const answerOption = (responseId: string, choiceId: string, { view }: Words): PlanOption =>
  view.planning.options.find((o) => o.actionType === "respond_to_event" && o.targetId === responseId && o.choiceId === choiceId) ??
  { actionType: "respond_to_event", targetId: responseId, choiceId, available: true, timeCost: 0, moneyCostCents: 0 };

export interface Row {
  label: string;
  value: string;
  bad?: boolean;
}

/** The engine's forecast, line by line. A charge of nothing is left out. */
export function forecastRows(model: Words): Row[] {
  const { view, names } = model;
  const { plannedTimeUnits, remainingTimeUnits } = view.planning;
  // The engine leaves the forecast out when it cannot work out how the week would end.
  const forecast = view.planning.forecast as typeof view.planning.forecast | undefined;
  const row = (label: string, value: string, bad = false): Row => ({ label, value, bad });
  const charge = (label: string, cents: number, bad = false) => (cents ? [row(label, money(cents), bad)] : []);
  const time = row(t("forecast.timeUsed"), t("forecast.timeValue", { used: plannedTimeUnits, left: remainingTimeUnits }));
  if (!forecast) return [time];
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
  return [
    time,
    row(t("forecast.wages"), money(forecast.wageCents)),
    ...charge(t("forecast.severance"), forecast.severanceCents),
    row(t("forecast.housing"), money(forecast.housingChargeCents)),
    ...charge(t("forecast.running"), forecast.runningCostCents),
    ...charge(t("forecast.lateFee"), forecast.lateFeeCents, true),
    ...charge(t("forecast.interest"), forecast.interestCents),
    ...charge(t("forecast.short"), forecast.shortfallCents, true),
    row(t("forecast.cash"), money(forecast.cashCents)),
    ...charge(t("forecast.debt"), forecast.debtCents),
    ...charge(t("forecast.overdue"), forecast.overdueRentCents, true),
    row(t("forecast.used"), used || t("forecast.nothing")),
    ...(forecast.nextCommittedTimeUnits ? [row(t("forecast.committed"), String(forecast.nextCommittedTimeUnits))] : []),
    ...(wear ? [row(t("forecast.wear"), wear)] : []),
    ...(wontFit ? [row(t("forecast.wontFit"), wontFit, true)] : []),
  ];
}

/** What the forecast leaves to say beside its figures. */
export function forecastNotes({ view }: Words): string[] {
  const forecast = view.planning.forecast as typeof view.planning.forecast | undefined;
  if (!forecast) return [t("forecast.none")];
  const unknown = forecast.uncertain.map((u) => term("uncertain", u)).join(", ");
  return [
    forecast.dismissed ? t("forecast.dismissed") : "",
    `${t("forecast.baseline")}${unknown ? ` ${t("forecast.uncounted", { what: unknown })}` : ""}`,
  ].filter(Boolean);
}

/** What a job asks for, each with where the player stands. */
export function jobAsks(job: View["planning"]["jobs"][number], names: Naming): { met: boolean; text: string }[] {
  const show = (v: unknown) => (typeof v === "string" ? humanize(v) : String(v));
  const keys = { greater_or_equal: "goals.atLeast", less_or_equal: "goals.atMost" } as const;
  return job.requirements.map((r) => {
    const key: Key = keys[r.operator as keyof typeof keys] ?? "goals.values";
    const figures = r.targetValue === undefined ? "" : ` (${t(key, { current: show(r.currentValue ?? t("goals.none")), target: show(r.targetValue) })})`;
    return { met: r.met, text: names.text(r.messageKey, r.type) + figures };
  });
}

/** Where a course stands. The engine gives these as the week will end. */
export function courseLines(c: View["planning"]["courses"][number]): { text: string; bad?: boolean }[] {
  const because = c.risks.length ? ` ${t("risk.why", { what: c.risks.map((r) => term("risk", r)).join(", ") })}` : "";
  return [
    { text: t("course.weeks", { count: c.weeksLeft }) },
    { text: t("course.attendance", { attendance: c.attendancePercent, needed: c.minimumAttendancePercent }) },
    { text: t("course.missed", { missed: c.missedSessions, allowed: c.maximumMissedSessions }) },
    ...(c.weekOutcome === "continues" && c.risk !== "certain" ? [{ text: t("course.missesLeft", { count: c.missesLeft }) }] : []),
    { text: t("course.study", { done: c.studyUnits, needed: c.requiredStudyUnits }) },
    { text: t("course.class", { state: term("class", c.classThisWeek) }) },
    ...(c.studySessionsNeeded ? [{ text: t("course.studyMore", { count: c.studySessionsNeeded }) }] : []),
    { text: t(c.weekOutcome === "continues" ? `risk.${c.risk}` : `risk.${c.weekOutcome}`) + because, bad: c.risk !== "none" },
  ];
}

/** A goal condition with where the player stands against it. */
export function goalText(condition: Condition, note: View["goals"][number]["progressNotes"][number], { view }: Pick<Words, "view">): { satisfied: boolean; text: string } {
  const { first, last } = asked(condition);
  const show = (v: unknown): string =>
    typeof v === "number" ? (/Cents$/.test(last) ? money(v) : String(v)) : typeof v === "string" ? humanize(v) : "";
  // For a choice of values or a member of a list the engine gives no figure, so the current one
  // is the view's own field and the wanted ones are content's.
  let current = show(note.currentValue);
  let target = show(note.targetValue);
  let key: Key = comparison(first);
  if (condition.any) {
    current = term("tier", view.career.highestTierAchieved);
    target = condition.any.map((c) => term("tier", String(c.value))).join(", ");
    key = "goals.oneOf";
  } else if (condition.exists) {
    current = view.education.credentials.map((c) => term("level", c.level)).join(", ");
    target = [condition.exists.where?.value].flat().map((v) => term("level", String(v))).join(", ");
    key = "goals.oneOf";
  }
  const detail = target ? ` (${t(key, { current: current || t("goals.none"), target })})` : "";
  return { satisfied: note.satisfied, text: `${term("field", last)}${detail}` };
}

/** Why something listed somewhere else cannot be taken, naming who holds it if someone does. */
export function thereWhy(option: PlanOption, model: Words): string {
  const kind = TAKES[option.actionType];
  return [kind ? takenBy(kind, option.targetId, model) : "", option.available ? "" : reasons(option, model)].filter(Boolean).join(" ");
}

/** A week's changes as lines. "You used something up" names the item, which the change does not. */
export function reportRows(week: { changes: readonly StateChange[] }, names: Naming, owned: View["inventory"] = []): Line[] {
  // It follows the item's quantity change, which carries only its instance.
  const item = (instanceId: string): string | undefined => {
    const bought = week.changes.find((c) => c.path === `player.inventory.${instanceId}.definitionId`);
    const definition = bought ? String(bought.value) : owned.find((i) => i.instanceId === instanceId)?.definitionId;
    return definition ? names.name(definition) : undefined;
  };
  let used: string | undefined;
  return week.changes.flatMap((change) => {
    const consumed = change.reason === "item_consumed" ? change.path.match(/^player\.inventory\.(.+)\.quantity$/) : null;
    if (consumed) used = item(consumed[1]!);
    else if (change.reason !== "item_consumed") used = undefined;
    const line = describeChange(change, names);
    return line ? [used && change.reason === "item_consumed" ? { ...line, why: t("change.used", { item: used }) } : line] : [];
  });
}

/** Every item the record names, held now or since used up or sold, so that a past week can name it. */
export function everOwned(history: readonly { changes: readonly StateChange[] }[], inventory: View["inventory"]): View["inventory"] {
  const bought = history.flatMap((week) => week.changes.flatMap((c) => {
    const instanceId = /^player\.inventory\.(.+)\.definitionId$/.exec(c.path)?.[1];
    return instanceId ? [{ instanceId, definitionId: String(c.value) } as View["inventory"][number]] : [];
  }));
  return [...inventory, ...bought];
}
