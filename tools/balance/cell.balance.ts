/* One cell of the balance comparison: one campaign, career, strategy and setting over a run of
 * seeds. A scripted player, not a person. See README.md beside this file. */
import { mkdirSync, writeFileSync } from "node:fs";
import { it } from "vitest";
import { CLERICAL, FOOD_SERVICE, Player, type CareerPath } from "../../src/campaigns/stable-life.player.js";
import { buildStableLifeCampaign, STABLE_LIFE_CAMPAIGN_ID } from "../../src/campaigns/stable-life.js";
import { buildBulgariaCampaign, BULGARIA_CAMPAIGN_ID } from "../../src/campaigns/bulgaria.js";

/** campaign:career:strategy:setting:games */
const [WHICH, CAREER, STYLE, SETTING, GAMES] = process.env["CELL"]!.split(":") as [string, string, string, string, string];
const SCALE = WHICH === "sofia" ? 0.75 : 1;
/** Cash to hold before giving up full-time pay for the night class. */
const STUDY_FUND = 130_000 * SCALE;
const PREFIX = "rate";

/** Each setting changes one thing in the built campaign and nothing else. */
const SETTINGS: Record<string, (content: any) => void> = {
  current: () => {},
  /** Stress falls by 5 a week, as it did before this work. */
  "stress-recovery-5": (content) => { content.needDriftPerWeek.stress = -5; },
  /** Sofia's groceries at their first prices, €45 and €28. */
  "original-groceries": (content) => {
    for (const [id, cents] of [["item-groceries-basic", 4_500], ["item-groceries-poor", 2_800]] as const) {
      content.items.find((item: any) => item.id === id).purchasePriceCents = cents;
    }
  },
};

interface Style { ask?: boolean; save?: boolean; borrow?: boolean; tired?: boolean; heed?: boolean }
/** Every strategy plans the week's shift before anything optional. */
const STYLES: Record<string, Style> = {
  /** Plans shift, class and rest together; rests when tired or strained. */
  sensible: {},
  saves: { save: true }, asks: { ask: true }, borrows: { borrow: true },
  /** Never exercises, and rests only when almost out of energy. */
  "never-rests": { tired: true },
  /** The same until the first performance warning, sensible from then on. */
  "rests-after-warning": { tired: true, heed: true },
};
const owned = (player: Player, definitionId: string): number =>
  player.kind.player.inventory.filter((i) => i.definitionId === definitionId).reduce((sum, i) => sum + i.quantity, 0);
const NIGHT_CLASS = "course-night-class-supervision";


function apply(player: Player, jobId: string): void {
  if (!player.reach("employment-office", 1)) return;
  player.offer("search_for_work");
  player.offer("apply_for_job", jobId);
}

/** Food for one week while money is short, and for a month once it is not. Rent comes first. */
function shop(player: Player, path: CareerPath): void {
  const uniform = path.uniform && owned(player, "item-work-uniform") === 0 && player.cash >= (25_000 * SCALE);
  const comfort = player.cash >= (100_000 * SCALE) && player.kind.player.needs.happiness < 70
    ? ["item-secondhand-guitar", "item-threadbare-sofa", "item-paperback-novel"].find((id) => owned(player, id) === 0)
    : undefined;
  const food = owned(player, "item-groceries-basic") + owned(player, "item-groceries-poor");
  const hungry = player.kind.player.needs.satiety <= 25;
  if (!uniform && !comfort && (food >= 1 || (player.cash < (20_000 * SCALE) && !hungry))) return;
  if (!player.reach("market", 1)) return;
  if (uniform) player.offer("shop", "item-work-uniform");
  if (comfort) player.offer("shop", comfort);
  const target = player.cash >= (60_000 * SCALE) ? 6 : 1;
  const item = player.cash >= (20_000 * SCALE) ? "item-groceries-basic" : "item-groceries-poor";
  for (let n = food; n < target; n++) if (!player.offer("shop", item)) break;
}

/** Exhaustion takes seven units of the next week, so sleep is booked before anything else. */
function sleep(player: Player): void {
  if ((player.kind.player.needs.energy < 45 || player.kind.player.needs.stress > 30) && player.reach("home", 1)) player.offer("rest");
}

/** Done with whatever the week has left, after wages and food. */
function exercise(player: Player): void {
  const { happiness, health, energy } = player.kind.player.needs;
  if (happiness >= 75 && health >= 75) return;
  if (energy <= 20 || !player.reach("recreation-area", 1)) return;
  // Each session costs ten energy, which a later rest repays.
  for (let n = 0; n < 2 && player.offer("exercise"); n++);
}

/** The shift, the class and a rest in every order, by the shortest ways. The plan is left on the
 *  player where one order holds them all, and untouched where none does. */
function solve(player: Measured, mustRest: boolean, enrol: boolean): boolean {
  const start = player.state, from: string = (player as any).plannedLocation;
  const work = (): boolean => player.reach("workplace") && player.offer("work");
  const rest = (): boolean => player.reach("home") && player.offer("rest");
  // No class is held in the week of enrolling.
  const course = (): boolean => player.reach("community-college")
    && (enrol ? player.offer("enroll_course", NIGHT_CLASS) : player.offer("attend_class", NIGHT_CLASS) && player.offer("study", NIGHT_CLASS));
  const orders = mustRest
    ? [[rest, work, course], [rest, course, work], [work, rest, course], [course, rest, work], [work, course, rest], [course, work, rest]]
    : [[work, course], [course, work]];
  for (const order of orders) {
    player.state = start;
    (player as any).plannedLocation = from;
    if (order.every((step) => step())) return true;
  }
  player.state = start;
  (player as any).plannedLocation = from;
  return false;
}

function playWeek(player: Measured, path: CareerPath, style: Style, studyFundCents: number): void {
  player.answer();
  const warnedNow = player.view.planning.performance?.warningCauses.some((c) => String(c).startsWith("performance")) ?? false;
  // Heeding the first warning, for good.
  if (style.heed === true && warnedNow) player.heeded = true;
  const tired = style.tired === true && player.heeded !== true;
  const { overdueRentCents } = player.kind.player.housing;
  if (overdueRentCents > 0 && player.cash >= overdueRentCents && player.reach("bank")) player.offer("pay_bills");
  if (tired) { if (player.kind.player.needs.energy < 15 && player.reach("home", 1)) player.offer("rest"); }
  const { career, education } = player.kind.player;
  const certified = education.completedCourseIds.includes(NIGHT_CLASS);
  const studying = education.enrollments.some((e) => e.status === "active");
  const skilled = career.highestTierAchieved !== "entry" && career.highestTierAchieved !== undefined;
  const goStudy = skilled && !certified && (studying || player.cash >= studyFundCents);
  const recover = certified && player.cash >= (205_000 * SCALE);
  const wanted = goStudy || recover ? path.partTimeJob : path.entryJob;
  const holdsFullTime = player.job !== undefined && player.job !== path.partTimeJob;
  const partTime = goStudy || recover;
  // A careful player takes a step only where the week's shift still fits after it. A change of job
  // may cost the shift, but only when a week off brings no warning.
  const attendance = player.kind.player.career.currentEmployment?.attendanceRatio ?? 100;
  const change = player.job === undefined || (partTime && holdsFullTime) || (!partTime && player.job === path.partTimeJob);
  const keep = (step: () => void): void => {
    if (player.job === undefined) return step();
    const at = () => [player.state, (player as any).plannedLocation] as const;
    const back = ([state, location]: ReturnType<typeof at>) => { player.state = state; (player as any).plannedLocation = location; };
    const before = at();
    step();
    const after = at();
    const fits = player.reach("workplace") && player.offer("work");
    back(fits ? after : before);
  };
  if (change) { if (attendance >= 80) apply(player, wanted); else keep(() => apply(player, wanted)); }
  const partHeld = player.job === path.partTimeJob;
  const enrolled = player.kind.player.education.enrollments.some((e) => e.status === "active");
  if (goStudy && (partHeld || enrolled)) {
    // Plans the whole week: the shift, the class and, where energy asks for it, a rest.
    const tiredNow = !tired && (player.kind.player.needs.energy < 45 || player.kind.player.needs.stress > 30);
    const found = (tiredNow && solve(player, true, !enrolled)) || solve(player, false, !enrolled);
    if (!found && player.job !== undefined && player.reach("workplace")) player.offer("work");
  } else {
    if (!tired) sleep(player);
    if (player.job !== undefined && player.reach("workplace")) player.offer("work");
  }
  // Asked when a request would be heard and there is something to win; money is handled before leisure.
  const raise = player.job === undefined ? undefined : player.view.planning.raise;
  if (style.ask && raise && raise.raiseCents > 0 && raise.nextRequestWeek <= player.kind.calendar.currentWeek && player.reach("workplace", 1)) player.offer("negotiate_job_terms");
  shop(player, path);
  const finances = player.kind.player.finances as { savingsCents?: number; debtCents: number };
  if (style.save) {
    const savings = finances.savingsCents ?? 0;
    if (savings > 0 && player.cash < 40_000 * SCALE && player.reach("bank", 1)) player.offer("withdraw_savings", undefined, { amountCents: savings });
    // Before the certificate the course fund stays in hand.
    const [over, keep] = certified ? [80_000, 60_000] : [200_000, 150_000];
    if (player.cash > over * SCALE && player.reach("bank", 1)) player.offer("deposit_savings", undefined, { amountCents: player.cash - keep * SCALE });
  }
  if (style.borrow) {
    const debt = finances.debtCents;
    if (debt > 0 && player.cash >= debt + 40_000 * SCALE && player.reach("bank", 1)) player.offer("repay_debt", undefined, { amountCents: debt });
    else if (player.job !== undefined && player.cash < 20_000 * SCALE && player.reach("bank", 1)) {
      const available = player.view.planning.borrowing?.availableCents ?? 0;
      if (available > 0) player.offer("borrow_money", undefined, { amountCents: available });
    }
  }
  if (!tired) {
    exercise(player);
    if (player.reach("home", 1) && (player.kind.player.needs.energy < 70 || player.kind.player.needs.stress > 20)) player.offer("rest");
  }
  player.reach("home");
  player.endWeek();
}

class Measured extends Player {
  heeded = false;
  lastWeek: { key: string }[] = [];
  override tryEndWeek() {
    const result = super.tryEndWeek();
    this.lastWeek = result.ok ? result.messages : [];
    return result;
  }
}

const bump = (into: Record<string, number>, key: string) => { into[key] = (into[key] ?? 0) + 1; };

it("measures", () => {
  const campaign = WHICH === "sofia"
    ? { id: BULGARIA_CAMPAIGN_ID, build: buildBulgariaCampaign }
    : { id: STABLE_LIFE_CAMPAIGN_ID, build: buildStableLifeCampaign };
  const change = SETTINGS[SETTING];
  const style = STYLES[STYLE];
  if (!change || !style || !["sofia", "stable-life"].includes(WHICH)) throw new Error(`no cell ${process.env["CELL"]}`);
  const changed = { id: campaign.id, build: () => {
    const built = campaign.build();
    change(built.value!.campaign.content);
    return built;
  } };
  const path = CAREER === "food" ? FOOD_SERVICE : CLERICAL;
  const ends: Record<string, number> = {};
  const unmet: Record<string, number> = {};
  const tiers: Record<string, number> = {};
  const spells: Record<string, number> = {};
  const dismissals: Record<string, number> = {};
  const games = {
    warned: 0, dismissed: 0, certified: 0, stress80: 0,
    /** Games with an eviction, a granted raise, money put by, money borrowed. */
    evicted: 0, raised: 0, saved: 0, borrowed: 0,
    /** Games in which an event waited for an answer, and in which the last week had an event. */
    mustAnswer: 0, lastWeekEvent: 0,
  };
  const won: number[] = [];
  for (let n = 0; n < Number(GAMES); n++) {
    const player = new Measured(`${PREFIX}-${n}`, changed);
    let warned = false, dismissed = false, peak = 0;
    let evicted = false, raised = false, saved = false, borrowed = false, mustAnswer = false;
    let open: string | undefined;
    for (let week = 0; week < 60 && !player.over; week++) {
      const before = player.kind.player.career.currentEmployment;
      playWeek(player, path, style, STUDY_FUND);
      const after = player.kind.player.career.currentEmployment;
      peak = Math.max(peak, player.kind.player.needs.stress);
      const { housing, finances: money } = player.kind.player;
      evicted ||= housing.evictionStage === "evicted";
      raised ||= after !== undefined && before?.jobId === after.jobId && after.weeklyPayCents > before.weeklyPayCents;
      saved ||= ((money as { savingsCents?: number }).savingsCents ?? 0) > 0;
      borrowed ||= money.debtCents > 0;
      mustAnswer ||= player.kind.pendingEventResponses.length > 0;
      // What the week's end said, from the journal of the last action.
      const said = player.lastWeek.map((m) => m.key);
      const cause = said.some((k) => k.endsWith("performance_too_low")) ? "performance"
        : said.some((k) => k.endsWith("job.termination.attendance")) ? "attendance" : undefined;
      if (cause) { bump(dismissals, cause); bump(spells, "dismissed"); dismissed = true; open = undefined; }
      if (after && after.warnings > 0) { warned = true; open = after.jobId; }
      else if (open && !cause) {
        bump(spells, after?.jobId === open ? "cleared" : "left");
        open = undefined;
      }
    }
    if (open) bump(spells, "open-at-end");
    const { finances, needs, education, career } = player.kind.player;
    const certified = education.completedCourseIds.includes(NIGHT_CLASS);
    bump(ends, player.kind.resolution?.resolution ?? player.state.status);
    bump(tiers, career.highestTierAchieved ?? "none");
    if (warned) games.warned++;
    if (dismissed) games.dismissed++;
    if (certified) games.certified++;
    if (peak >= 80) games.stress80++;
    if (evicted) games.evicted++;
    if (raised) games.raised++;
    if (saved) games.saved++;
    if (borrowed) games.borrowed++;
    if (mustAnswer) games.mustAnswer++;
    if (player.lastWeek.some((m) => m.key.includes(".event."))) games.lastWeekEvent++;
    if (player.kind.resolution?.resolution === "goals_met") { won.push(player.kind.resolution.resolvedAtWeek); continue; }
    const total = player.cash + ((finances as { savingsCents?: number }).savingsCents ?? 0);
    if (total < (WHICH === "sofia" ? 150_000 : 200_000)) bump(unmet, "money");
    if (!certified) bump(unmet, "certificate");
    if (needs.health < 60) bump(unmet, "health");
    if (needs.happiness < 60) bump(unmet, "happiness");
    if (career.highestTierAchieved === "entry") bump(unmet, "job");
  }
  const out = new URL(`../../design/measure/balance/${process.env["RESULTS"] ?? "results"}/`, import.meta.url);
  mkdirSync(out, { recursive: true });
  writeFileSync(new URL(`${process.env["CELL"]!.replaceAll(":", "_")}.json`, out), JSON.stringify({
    cell: process.env["CELL"], games: Number(GAMES), ends, ...games, spells, dismissals, tiers, unmet,
    medianWinWeek: won.sort((a, b) => a - b)[Math.floor(won.length / 2)],
  }) + "\n");
}, 7_200_000);
