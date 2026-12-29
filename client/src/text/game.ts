/**
 * The text client's commands (docs/docs/games/05-text-client.md), over the same session layer as the
 * screens. It parses a line, asks the engine, and says what came back; it works nothing out.
 */
import type { ActionParams, ValidationError } from "@the-running-dev/game-engine";
import type { Campaign, GameContent } from "../content.js";
import type { GameSessions } from "../platform/session.js";
import { money, useCulture } from "../ui/money.js";
import { t, term } from "../ui/strings.js";
import { describeChange, describeMessage, holding, humanize, naming, toCents, type Naming } from "../ui/text.js";
import { cashWarning, lastWarning, limitLines } from "../ui/work.js";
import { requirement, type Condition, type View } from "../ui/game-view.js";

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

  private campaign(): Campaign {
    return this.content.campaigns.find((c) => c.id === this.games.campaignId)!;
  }

  private async read(): Promise<{ view: View; names: Naming; active: boolean }> {
    const { scene, strings } = await this.games.snapshot();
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

  private lastWeek(names: Naming): string {
    const week = this.games.history()?.at(-1);
    return week ? this.report(week, names).join("\n") : "";
  }

  /** `lastWeek` is off where the week's report has just been said. */
  private async status(lastWeek = true): Promise<string> {
    const { view, names, active } = await this.read();
    const job = view.career.currentEmployment as { jobId?: string } | undefined;
    const lines = [
      t("head.week", { week: view.calendar.currentWeek }),
      `${t("field.cashCents")} ${money(view.finances.cashCents)}   ${t("life.savings")} ${money(view.finances.savingsCents)}   ${t("life.debt")} ${money(view.finances.debtCents)}`,
      t("head.timeLeft", { count: view.planning.remainingTimeUnits }),
      (["health", "energy", "happiness", "satiety", "stress"] as const).map((need) => `${t(`need.${need}`)} ${view.needs[need]}`).join("   "),
      `${t("life.job")}: ${job?.jobId ? names.name(job.jobId) : t("life.none")}`,
      `${t("life.home")}: ${names.name(view.housing.definitionId)}`,
      `${names.name(view.planning.locationId)}`,
      cashWarning(view.planning),
      lastWarning(view.planning),
      ...(view.planning.taken ?? []).map((p) => `${names.name(p.targetId)}: ${this.takenBy(p.kind, p.targetId, view, names)}`),
      active ? "" : this.ending(view, names),
      // A finished game says what its last week held, however it was opened.
      active || !lastWeek ? "" : this.lastWeek(names),
    ];
    return [lines.filter(Boolean).join("\n"), this.waiting(view, names)].filter(Boolean).join("\n\n");
  }

  private ending(view: View, names: Naming): string {
    const outcome = view.resolution;
    const winner = outcome?.resolution === "rival_won" ? view.rivals?.find((r) => r.id === outcome.winnerId) : undefined;
    if (winner) return t("ending.rival", { rival: names.text(winner.displayNameKey, winner.id) });
    return t(view.goals.some((g) => g.status === "completed") ? "ending.met" : "ending.missed");
  }

  private takenBy(kind: string, targetId: string, view: View, names: Naming): string {
    const place = view.planning.taken?.find((p) => p.kind === kind && p.targetId === targetId);
    if (!place) return "";
    return t("taken.by", { who: place.by.map((id) => names.text(view.rivals?.find((r) => r.id === id)?.displayNameKey, id)).join(", ") });
  }

  /** Events asking for an answer, which nothing else gets past. */
  private waiting(view: View, names: Naming): string {
    return view.pendingEventResponses
      .filter((r) => !view.plan.actions.some((a) => a.type === "respond_to_event" && a.targetId === r.id))
      .map((response) => {
        const event = this.campaign().content.events.find((e) => e.id === response.eventId) as
          | { titleKey?: string; descriptionKey?: string; choices?: { id: string; labelKey: string }[] }
          | undefined;
        const choices = response.availableChoiceIds.map((id) => `  ${id}  ${names.text(event?.choices?.find((c) => c.id === id)?.labelKey, id)}`);
        return [names.text(event?.titleKey, response.eventId), names.text(event?.descriptionKey, ""), ...choices].join("\n");
      })
      .join("\n\n");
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
          ...planning.options.map((o) => {
            const verbFor = Object.keys(VERBS).find((v) => VERBS[v] === o.actionType);
            if (!verbFor) return "";
            const why = o.available ? "" : ` — ${names.text(o.messageKey, o.reasonCode ?? "")}`;
            return `  ${verbFor}${o.targetId ? ` ${o.targetId}` : ""}${why}`;
          }),
        ].filter(Boolean).join("\n");
      case "goals":
        return none(view.goals.flatMap((goal) => {
          const definition = this.campaign().content.goals.find((g) => g.id === goal.definitionId) as { conditions?: { all?: Condition[] } } | undefined;
          return [
            `${names.name(goal.definitionId)}: ${term("goal", goal.status)}`,
            ...goal.progressNotes.map((n) => `  ${n.satisfied ? "✓" : "○"} ${requirement(definition?.conditions?.all?.[n.conditionIndex] ?? {})}`),
          ];
        }));
      case "offers":
        return none(view.activeOpportunities.map((o) => `${o.id}  ${names.name(o.targetId)}  ${t("text.until", { week: o.expiresAtWeek })}`));
      case "map":
        return none(planning.destinations.map((d) => `${d.locationId}  ${names.name(d.locationId)}${d.timeCost === undefined ? "" : `  ${t("cost.time", { count: d.timeCost })}`}`));
      case "inventory":
        return none(view.inventory.map((i) => `${i.instanceId}  ${names.name(i.definitionId)}`));
      case "who":
        return none(view.relationships.map((r) => `${names.name(r.npcId)}  ${r.affinity}`));
      case "plan":
        return [
          none(view.plan.actions.map((a, i) => {
            const amount = (a.parameters as { amountCents?: number }).amountCents;
            return `${i + 1}. ${term("action", a.type)}${a.targetId ? ` ${names.name(a.targetId)}` : ""}${amount ? ` ${money(amount)}` : ""}`;
          })),
          cashWarning(planning),
          lastWarning(planning),
        ].filter(Boolean).join("\n");
      case "jobs":
        return none(planning.jobs.map((j) => `${j.jobId}  ${names.name(j.jobId)}  ${money(j.weeklyPayCents)}  ${this.takenBy("job", j.jobId, view, names) || t(j.open ? "jobs.open" : "jobs.closed")}`));
      case "courses":
        return none(planning.courses.map((c) => `${c.courseId}  ${names.name(c.courseId)}  ${t("course.weeks", { count: c.weeksLeft })}`));
      case "work-standing": {
        const { performance, raise } = planning;
        return none([
          ...(performance ? [
            t("performance.now", { now: performance.performance, next: performance.nextPerformance }),
            t("performance.target", { target: performance.target, minimum: performance.minimumAcceptable }),
            performance.warnings ? t("performance.warnings", { count: performance.warnings, causes: performance.warningCauses.map((c) => names.text(`simulation.reason.${c}`, c)).join(" ") }) : t("performance.noWarnings"),
            lastWarning(planning),
            ...limitLines(planning, names),
          ] : []),
          ...(raise ? [
            `${t("raise.pay")} ${money(raise.weeklyPayCents)}   ${t("raise.ceiling")} ${money(raise.ceilingWeeklyPayCents)}   ${t("raise.next")} ${t("raise.week", { week: raise.nextRequestWeek })}`,
          ] : []),
        ]);
      }
      case "rival":
        return none((view.rivals ?? []).map((r) =>
          `${names.text(r.displayNameKey, r.id)}: ${t(`rival.status.${r.status}`)} ${r.jobId ? names.name(r.jobId) : t("life.none")}, ${term("tier", r.highestTierAchieved)}, ${t("rival.count", { met: r.milestonesMet, total: r.milestonesTotal })}`));
      default: {
        const weeks = this.games.history();
        if (!weeks) return t("journal.unavailable");
        const last = Number(rest[0] ?? weeks.length);
        return none(weeks.slice(-last).flatMap((week) => this.report(week, names)));
      }
    }
  }

  private report(happened: { changes: Parameters<typeof describeChange>[0][]; messages: Parameters<typeof describeMessage>[0][] }, names: Naming): string[] {
    return [
      ...happened.messages.filter((m) => m.visible).map((m) => describeMessage(m, names, happened.changes)),
      ...happened.changes.filter((c) => c.visible).flatMap((change) => {
        const line = describeChange(change, names);
        return line ? [`${line.what} ${line.amount} (${line.why})`] : [];
      }),
    ];
  }

  private refusal(errors: readonly ValidationError[], names: Naming): string {
    return errors.map((e) => names.text(e.messageKey, humanize(e.code))).join("\n");
  }

  private async submit(actionId: string, params?: ActionParams): Promise<{ ok: boolean; text: string }> {
    const result = await this.games.submit(actionId, params);
    const { view, names } = await this.read();
    if (!result.ok) return { ok: false, text: this.refusal(result.errors, names) };
    const said = actionId === "end_week"
      ? [...this.report(result, names), "", await this.status(false)]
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

