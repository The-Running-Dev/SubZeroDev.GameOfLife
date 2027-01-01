/**
 * The text client's commands (docs/docs/games/05-text-client.md), over the same session layer as the
 * screens. It parses a line, asks the engine, and says what came back; it works nothing out.
 */
import type { ActionParams, ValidationError } from "@the-running-dev/game-engine";
import type { Campaign, GameContent } from "../content.js";
import type { GameSessions, Snapshot } from "../platform/session.js";
import { money, useCulture } from "../ui/money.js";
import { t, term } from "../ui/strings.js";
import { advantageWords } from "../ui/choice.js";
import { describeChange, describeMessage, holding, humanize, naming, toCents, type Naming } from "../ui/text.js";
import { cashWarning, lastWarning, limitLines, performanceLines, raiseRows } from "../ui/work.js";
import {
  alreadyTaken, answerOption, choiceName, courseLines, endWeekLines, entryWords, everOwned, forecastNotes, forecastRows, goalText, jobAsks,
  opportunityName, optionWords, reasons, reportRows, requirement, hiringJob, keptStanding, takenBy, thereWhy, type Condition, type View, type Words,
} from "../ui/words.js";

/** Named saves, as the host provides them: a folder of files here, a map in tests. */
export interface NamedSaves {
  write(name: string, envelope: string): Promise<void>;
  read(name: string): Promise<string | undefined>;
}

/** Each verb and the one action it asks for (05 §4.1). */
export const VERBS: Record<string, string> = {
  work: "work",
  overtime: "work_overtime",
  search: "search_for_work",
  apply: "apply_for_job",
  negotiate: "negotiate_job_terms",
  enroll: "enroll_course",
  attend: "attend_class",
  study: "study",
  drop: "withdraw_course",
  buy: "shop",
  eat: "eat",
  rest: "rest",
  exercise: "exercise",
  socialise: "socialize",
  go: "travel",
  maintain: "maintain_item",
  repair: "repair_item",
  sell: "sell_item",
  pay: "pay_bills",
  borrow: "borrow_money",
  repay: "repay_debt",
  deposit: "deposit_savings",
  withdraw: "withdraw_savings",
  invest: "invest",
  relocate: "move_housing",
  accept: "accept_opportunity",
  decline: "decline_opportunity",
};

const AMOUNTS = new Set(["borrow_money", "repay_debt", "deposit_savings", "withdraw_savings", "invest"]);

export class TextGame {
  constructor(
    private readonly content: GameContent,
    private readonly games: GameSessions,
    private readonly saves: NamedSaves,
  ) {}

  private latest: Pick<Snapshot, "previews"> = { previews: {} };

  private campaign(): Campaign {
    return this.content.campaigns.find((c) => c.id === this.games.campaignId)!;
  }

  private async read(): Promise<{ view: View; names: Naming; active: boolean }> {
    const { scene, strings, previews } = await this.games.snapshot();
    this.latest = { previews };
    const campaign = this.campaign();
    useCulture(campaign.culture);
    return { view: scene.view.kindView as View, names: holding(naming(campaign.content, strings), scene.view.kindView as View), active: scene.status === "active" };
  }

  /** One line in, what a player reads out. */
  async run(line: string): Promise<string> {
    const [verb = "", ...rest] = line.trim().split(/\s+/);
    if (!verb) return "";
    if (verb === "help") return t("text.help");
    if (verb === "campaigns") return this.content.campaigns.map((c) => `${c.id}  ${c.title}`).join("\n");
    if (verb === "new") {
      const [id = this.content.campaignId, seed] = rest;
      if (!this.content.campaigns.some((c) => c.id === id)) return t("text.noCampaign", { id });
      await this.games.newGame(seed, { discard: true }, id);
      return this.status();
    }
    if (verb === "load") {
      const envelope = await this.saves.read(rest[0] ?? "");
      if (envelope === undefined) return t("load.missing");
      await this.games.importEnvelope(envelope, { discard: true });
      return this.status();
    }
    if (!this.games.isOpen) return t("text.noGame");
    if (verb === "save") {
      if (!rest[0]) return t("text.needName");
      await this.saves.write(rest[0], this.games.exportEnvelope());
      return t("text.saved", { name: rest[0] });
    }
    const query = await this.query(verb, rest);
    return query ?? this.command(verb, rest);
  }

  private lastWeek(names: Naming, view: View): string {
    const week = this.games.history()?.at(-1);
    return week ? this.report(week, names, everOwned(this.games.history() ?? [], view.inventory)).join("\n") : "";
  }

  /** `lastWeek` is off where the week's report has just been said. */
  private async status(lastWeek = true): Promise<string> {
    const { view, names, active } = await this.read();
    const job = view.career.currentEmployment as { jobId?: string; warnings?: number } | undefined;
    const lines = [
      t("head.week", { week: view.calendar.currentWeek }),
      `${t("field.cashCents")} ${money(view.finances.cashCents)}   ${t("life.savings")} ${money(view.finances.savingsCents)}   ${t("life.debt")} ${money(view.finances.debtCents)}`,
      t("head.timeLeft", { count: view.planning.remainingTimeUnits }),
      (["health", "energy", "happiness", "satiety", "stress"] as const).map((need) => `${t(`need.${need}`)} ${view.needs[need]}`).join("   "),
      `${t("life.job")}: ${job?.jobId ? names.name(job.jobId) : t("life.none")}${job?.warnings ? `, ${t("life.warnings", { count: job.warnings })}` : ""}`,
      `${t("life.home")}: ${names.name(view.housing.definitionId)}${view.housing.overdueRentCents ? `, ${t("life.overdue", { cash: money(view.housing.overdueRentCents) })}` : ""}`,
      `${t("life.eviction")}: ${term("eviction", (view.housing as { evictionStage?: string }).evictionStage ?? "none")}`,
      `${names.name(view.planning.locationId)}`,
      cashWarning(view.planning),
      lastWarning(view.planning),
      ...(view.planning.taken ?? []).map((p) => `${names.name(p.targetId)}: ${takenBy(p.kind, p.targetId, { view, names })}`),
      active ? "" : this.ending(view, names),
      // A finished game says what its last week held, however it was opened.
      active || !lastWeek ? "" : this.lastWeek(names, view),
    ];
    return [lines.filter(Boolean).join("\n"), this.waiting(view, names)].filter(Boolean).join("\n\n");
  }

  private ending(view: View, names: Naming): string {
    const outcome = view.resolution;
    const winner = outcome?.resolution === "rival_won" ? view.rivals?.find((r) => r.id === outcome.winnerId) : undefined;
    if (winner) return t("ending.rival", { rival: names.text(winner.displayNameKey, winner.id) });
    return t(view.goals.some((g) => g.status === "completed") ? "ending.met" : "ending.missed");
  }

  /** Events asking for an answer, which nothing else gets past. */
  private waiting(view: View, names: Naming): string {
    const model = this.words(view, names);
    return view.pendingEventResponses
      .filter((r) => !view.plan.actions.some((a) => a.type === "respond_to_event" && a.targetId === r.id))
      .map((response) => {
        const event = model.content.events.find((e) => e.id === response.eventId) as { titleKey?: string; descriptionKey?: string } | undefined;
        const taken = alreadyTaken(response.id, model);
        // Each answer with all a player is told before choosing it.
        const choices = response.availableChoiceIds.flatMap((id) => {
          const { label, fee, results, why } = optionWords(answerOption(response.id, id, model), model, choiceName(response.id, id, model));
          return [`  ${id}  ${label} (${fee})`, ...[...results, why].filter(Boolean).map((line) => `      ${line}`)];
        });
        return [
          names.text(event?.titleKey, response.eventId),
          names.text(event?.descriptionKey, ""),
          taken ? t("event.taken", { amount: money(taken) }) : "",
          ...choices,
        ].filter(Boolean).join("\n");
      })
      .join("\n\n");
  }

  private words(view: View, names: Naming): Words {
    return { view, names, content: this.campaign().content, snapshot: this.latest };
  }

  private async query(verb: string, rest: string[]): Promise<string | undefined> {
    const queries = ["status", "look", "goals", "offers", "map", "inventory", "who", "plan", "jobs", "courses", "work-standing", "rival", "history"];
    if (!queries.includes(verb)) return undefined;
    if (verb === "status") return this.status();
    const { view, names } = await this.read();
    const none = (lines: string[]) => lines.join("\n") || t("life.none");
    const planning = view.planning;
    switch (verb) {
      case "look":
        return [
          names.name(planning.locationId),
          names.about(planning.locationId),
          // Answers are listed with their event, below.
          ...planning.options.flatMap((o) => {
            const verbFor = Object.keys(VERBS).find((v) => VERBS[v] === o.actionType);
            if (!verbFor || o.actionType === "travel") return [];
            const { label, fee, results, why, most } = optionWords(o, this.words(view, names));
            return [
              `  ${verbFor}${o.targetId ? ` ${o.targetId}` : ""} — ${label} (${fee})`,
              ...[o.actionType === "shop" && o.targetId ? names.about(o.targetId) : "", ...results, most === undefined ? "" : t("option.upTo", { amount: money(most) }), why].filter(Boolean).map((line) => `      ${line}`),
            ];
          }),
          this.waiting(view, names),
        ].filter(Boolean).join("\n");
      case "goals":
        return none(view.goals.flatMap((goal) => {
          const definition = this.campaign().content.goals.find((g) => g.id === goal.definitionId) as { descriptionKey?: string; conditions?: { all?: Condition[] } } | undefined;
          return [
            `${names.name(goal.definitionId)}: ${term("goal", goal.status)}`,
            `  ${names.text(definition?.descriptionKey, "")}`,
            ...goal.progressNotes.map((n) => {
              const { satisfied, text } = goalText(definition?.conditions?.all?.[n.conditionIndex] ?? {}, n, { view });
              return `  ${satisfied ? "✓" : "○"} ${text}`;
            }),
            goal.requiredDurationWeeks ? `  ${t("goals.streak", { done: goal.consecutiveWeeksSatisfied, needed: goal.requiredDurationWeeks })}` : "",
          ].filter((line) => line.trim());
        }));
      case "offers":
        return none(view.activeOpportunities.flatMap((o) => [
          `${o.id}  ${opportunityName(o.id, this.words(view, names))}  ${t("text.until", { week: o.expiresAtWeek })}`,
          ...keptStanding(hiringJob({ actionType: "accept_opportunity", targetId: o.id }, { view }), { view, names }).map((line) => `    ${line}`),
        ]));
      case "map":
        return none(planning.destinations.flatMap((d) => {
          const why = d.available ? "" : d.shortfallTimeUnits ? t("where.short", { count: d.shortfallTimeUnits }) : d.route.length === 0 ? t("where.noWay") : reasons(d, this.words(view, names));
          return [
            `${d.locationId}  ${names.name(d.locationId)}${d.timeCost === undefined ? "" : `  ${t("cost.time", { count: d.timeCost })}`}${d.moneyCostCents ? `  ${money(d.moneyCostCents)}` : ""}`,
            ...(names.about(d.locationId) ? [`    ${names.about(d.locationId)}`] : []),
            ...(why ? [`    ${why}`] : []),
            ...d.options.map((o) => {
              const option = optionWords(o, this.words(view, names));
              const held = thereWhy(o, this.words(view, names));
              return `    ${option.label} (${option.fee})${held ? ` — ${held}` : ""}`;
            }),
          ];
        }));
      case "inventory":
        return none(view.inventory.map((i) => {
          const item = names.name(i.definitionId);
          const line = `${i.instanceId}  ${i.condition === 0 ? t("life.unusable", { item }) : i.broken ? t("life.broken", { item }) : item}`;
          return names.about(i.definitionId) ? `${line}\n    ${names.about(i.definitionId)}` : line;
        }));
      case "who":
        return none(view.relationships.map((r) => `${names.name(r.npcId)}  ${r.affinity}`));
      case "plan": {
        const model = this.words(view, names);
        return [
          none(view.plan.actions.flatMap((_, i) => {
            const { label, fee, odds, note, results } = entryWords(i, model);
            return [`${i + 1}. ${label}${fee ? ` (${fee})` : ""}`, ...[...odds, note, ...results].filter(Boolean).map((line) => `    ${line}`)];
          })),
          ...forecastRows(model).map(({ label, value }) => `${label}: ${value}`),
          ...forecastNotes(model),
          // What the screens ask the player to confirm, since `end week` here asks nothing.
          t("dialog.endTitle"),
          ...endWeekLines(view, names, model.content).map((line) => `  ${line}`),
        ].filter(Boolean).join("\n");
      }
      case "jobs":
        return none(planning.jobs.flatMap((j) => [
          `${j.jobId}  ${names.name(j.jobId)}  ${takenBy("job", j.jobId, { view, names }) || t(j.open ? "jobs.open" : "jobs.closed")}`,
          ...(names.about(j.jobId) ? [`    ${names.about(j.jobId)}`] : []),
          `    ${t("jobs.pay", { pay: money(j.weeklyPayCents), hours: j.weeklyTimeUnits })}`,
          ...keptStanding(j.jobId, { view, names }).map((line) => `    ${line}`),
          ...(j.requirements.length ? jobAsks(j, names).map(({ met, text }) => `    ${met ? "✓" : "○"} ${text}`) : [`    ${t("jobs.none")}`]),
        ]));
      case "courses":
        return none(planning.courses.flatMap((c) => [
          `${c.courseId}  ${names.name(c.courseId)}  ${t("course.length", { weeks: c.durationWeeks, study: c.studyUnitsPerWeek })} ${t("course.asOf")}`,
          ...courseLines(c).map(({ text }) => `    ${text}`),
        ]));
      case "work-standing": {
        const { performance } = planning;
        const { figures, factors, warnings } = performanceLines(view, names);
        return none([
          ...figures,
          ...factors.map((line) => `  ${line}`),
          ...warnings,
          lastWarning(planning),
          ...limitLines(view, names),
          performance ? t("performance.recovery") : "",
          ...raiseRows(view).map(({ label, value }) => `${label}: ${value}`),
        ].filter(Boolean));
      }
      case "rival":
        return none((view.rivals ?? []).flatMap((r) => [
          `${names.text(r.displayNameKey, r.id)}: ${t(`rival.status.${r.status}`)}`,
          `  ${t("life.job")}: ${r.jobId ? names.name(r.jobId) : t("life.none")}`,
          `  ${t("life.tier")}: ${term("tier", r.highestTierAchieved)}`,
          `  ${t("life.credentials")}: ${r.credentialLevels.map((l) => term("level", l)).join(", ") || t("life.none")}`,
          `  ${t("rival.startedWith")}: ${r.advantages.length ? advantageWords(r.advantages) : t("rival.nothingExtra")}`,
          `  ${t("rival.milestones")}: ${t("rival.count", { met: r.milestonesMet, total: r.milestonesTotal })}`,
          ...r.milestones.map(({ goalId, index, met }) => {
            const definition = this.campaign().content.goals.find((g) => g.id === goalId) as { conditions?: { all?: Condition[] } } | undefined;
            return `    ${met ? "✓" : "○"} ${requirement(definition?.conditions?.all?.[index] ?? {})} — ${t(met ? "rival.met" : "rival.notYet")}`;
          }),
        ]));
      default: {
        const weeks = this.games.history();
        if (!weeks) return t("journal.unavailable");
        const last = Number(rest[0] ?? weeks.length);
        return none(weeks.slice(-last).flatMap((week) => this.report(week, names, everOwned(weeks, view.inventory))));
      }
    }
  }

  private report(happened: { changes: Parameters<typeof describeChange>[0][]; messages: Parameters<typeof describeMessage>[0][] }, names: Naming, owned: View["inventory"]): string[] {
    const changes = happened.changes.filter((c) => c.visible);
    return [
      ...happened.messages.filter((m) => m.visible).map((m) => describeMessage(m, names, happened.changes)),
      ...reportRows({ changes }, names, owned).map(({ what, amount, why }) => `${what} ${amount} (${why})`),
    ];
  }

  private refusal(errors: readonly ValidationError[], names: Naming): string {
    return errors.map((e) => names.text(e.messageKey, humanize(e.code))).join("\n");
  }

  private async submit(actionId: string, params?: ActionParams): Promise<{ ok: boolean; text: string }> {
    // What was owned before the week ran, to name what it used up.
    const owned = (await this.read()).view.inventory;
    const result = await this.games.submit(actionId, params);
    const { view, names } = await this.read();
    if (!result.ok) return { ok: false, text: this.refusal(result.errors, names) };
    const said = actionId === "end_week"
      ? [...this.report(result, names, owned), "", await this.status(false)]
      : [cashWarning(view.planning), lastWarning(view.planning), this.waiting(view, names)];
    return { ok: true, text: said.filter((line, i) => line || actionId === "end_week" && i > 0).join("\n") || t("text.done") };
  }

  private async command(verb: string, rest: string[]): Promise<string> {
    if (verb === "end" && rest[0] === "week") return (await this.submit("end_week")).text;
    if (verb === "clear") return (await this.submit("plan.clear")).text;
    const { view, names } = await this.read();
    const actions = view.plan.actions;
    if (verb === "undo" || verb === "remove") {
      const index = verb === "undo" ? actions.length - 1 : Number(rest[0]) - 1;
      return (await this.submit("plan.remove", { index })).text;
    }
    if (verb === "move") return this.move(Number(rest[0]) - 1, Number(rest[1]) - 1);
    if (verb === "respond") {
      // Only what is still unanswered: two events can offer a choice of the same name.
      const open = view.pendingEventResponses.filter((r) => !view.plan.actions.some((a) => a.type === "respond_to_event" && a.targetId === r.id));
      const [first, second] = rest;
      const targetId = second ? first : open.find((r) => r.availableChoiceIds.includes(first ?? ""))?.id;
      const choiceId = second ?? first;
      if (!targetId || !choiceId) return this.waiting(view, names) || t("text.nothingToAnswer");
      return (await this.submit("plan.add", { actionType: "respond_to_event", targetId, choiceId })).text;
    }
    const actionType = VERBS[verb];
    if (!actionType) return `${t("text.unknown", { verb })}\n${t("text.help")}`;
    const params: Record<string, string | number> = { actionType };
    if (AMOUNTS.has(actionType)) {
      const cents = toCents(rest[0] ?? "");
      if (cents === undefined) return t("dialog.amount");
      params["amountCents"] = cents;
    } else if (rest[0] && !(verb === "pay" && rest[0] === "rent")) {
      params["targetId"] = rest[0];
    }
    if (actionType === "travel") {
      // Anywhere farther than next door is the engine's own route, added in order.
      const route = view.planning.destinations.find((d) => d.locationId === rest[0])?.route;
      if (route && route.length > 1) {
        for (const targetId of route.slice(0, -1)) {
          const step = await this.submit("plan.add", { actionType, targetId });
          if (!step.ok) return step.text;
        }
        params["targetId"] = route.at(-1)!;
      }
    }
    return (await this.submit("plan.add", params)).text;
  }

  /** The engine has no reorder, so the plan from the first moved place is taken out and added again. */
  private async move(from: number, to: number): Promise<string> {
    const { view } = await this.read();
    const actions = [...view.plan.actions];
    if (!actions[from] || !actions[to]) return t("text.noEntry");
    const start = Math.min(from, to);
    const order = [...actions];
    order.splice(to, 0, ...order.splice(from, 1));
    for (let index = actions.length - 1; index >= start; index--) {
      const removed = await this.submit("plan.remove", { index });
      if (!removed.ok) return removed.text;
    }
    let text = t("text.done");
    for (const action of order.slice(start)) {
      const added = await this.submit("plan.add", {
        ...(action.parameters as Record<string, string | number>),
        actionType: action.type,
        ...(action.targetId ? { targetId: action.targetId } : {}),
      });
      if (!added.ok) return added.text;
      text = added.text;
    }
    return text;
  }
}

