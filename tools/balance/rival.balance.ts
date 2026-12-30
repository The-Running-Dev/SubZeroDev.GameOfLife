/**
 * Balance measurement for the AI rival and the premium-home contest. Not part of the suite:
 * it is skipped unless `BALANCE` is set.
 *
 *   BALANCE=all npm run balance:rival
 *   BALANCE=standard-steady npm run balance:rival   (one campaign)
 *
 * `BALANCE_SEEDS` is the number of seeds per strategy and seed set (12). `BALANCE_OUT` names a
 * file the lines are also appended to. All four campaigns take about 20 minutes. The same
 * engine, content and seeds give the same lines, so a before and an after are two runs.
 *
 * Each campaign is played on the seeds `rival-a-N` and `rival-b-N` by ten scripted players: for
 * each career, a study fund of $700; of $1,300; of $1,300 while wanting the decent apartment,
 * weighed two ways; and one that also saves, asks for raises and borrows. They rest on energy
 * or stress and plan a study week's shift, class and rest together.
 *
 * Every count is in games. `p` is the player and `r` the rival: `Took` a better home, `Evicted`,
 * `Warned`, `Lost` a job, `Cleared` a warning in the same job, `PostTaken` (an application or
 * promotion went to the other side), `Above` (reached a professional or senior post). The scripted
 * player aims no higher than skilled work, so it does not contest those posts. `pMustAnswer` had
 * an event waiting for the player's answer; all were answered. `lastWeekEvent` had an event in the
 * game's last week. `food…` and `clerical…` split the wins by career.
 *
 * `blocked` counts games in which, at some week's end, the player held a better home while the
 * rival met the conditions of 20-contract §7.18 for moving to it. It is computed here from the
 * state, so change `MOVE` with the planner.
 */

import { appendFileSync } from "node:fs";
import { describe, it } from "vitest";

import { buildClassicCampaign, CLASSIC_HOUSING, CLASSIC_VARIANTS, RIVAL_ID, type ClassicPersonality } from "../../src/campaigns/classic.js";
import { CLERICAL, FOOD_SERVICE, Player, type CareerPath } from "../../src/campaigns/stable-life.player.js";

const HOME = "housing-decent-apartment";
const BETTER_HOMES = [HOME, "housing-house"];
const NIGHT_CLASS = "course-night-class-supervision";
const SEED_SETS = ["rival-a", "rival-b"];
/** The rival's published terms for a move: the wage carries the weekly charge this many times,
 *  happiness is under the goal's floor plus `slack`, and `keep` is left afterwards. */
const MOVE: Record<ClassicPersonality, { wage: number; slack: number; keep: number }> = {
  steady: { wage: 1.2, slack: 40, keep: 100_000 },
  climber: { wage: 1.2, slack: 40, keep: 40_000 },
};
const HAPPINESS_FLOOR = 60;

interface Style {
  /** Saves, asks for raises and borrows. */
  money?: boolean;
  wish?: "comfort" | "prudent";
}
const STRATEGIES = [FOOD_SERVICE, CLERICAL].flatMap((path): { path: CareerPath; fund: number; style: Style }[] => [
  { path, fund: 70_000, style: {} },
  { path, fund: 130_000, style: {} },
  { path, fund: 130_000, style: { wish: "comfort" } },
  { path, fund: 130_000, style: { wish: "prudent" } },
  { path, fund: 130_000, style: { money: true } },
]);

const homeOf = (id: string) => CLASSIC_HOUSING.find((h) => h.id === id)!;
const chargeOf = (id: string) => {
  const home = homeOf(id);
  return home.weeklyCostCents + (home.utilitiesCents ?? 0) + (home.transportCents ?? 0);
};
const upfrontOf = (id: string) => homeOf(id).upfrontCostCents + (homeOf(id).depositCents ?? 0);

const owned = (player: Player, definitionId: string): number =>
  player.kind.player.inventory.filter((i) => i.definitionId === definitionId).reduce((sum, i) => sum + i.quantity, 0);
const savingsOf = (finances: object): number => (finances as { savingsCents?: number }).savingsCents ?? 0;
const tired = (player: Player): boolean => player.kind.player.needs.energy < 45 || player.kind.player.needs.stress > 30;

function apply(player: Player, jobId: string): void {
  if (!player.reach("employment-office", 1)) return;
  player.offer("search_for_work");
  player.offer("apply_for_job", jobId);
}

/** Food for one week while money is short, and for a month once it is not. */
function shop(player: Player, path: CareerPath): void {
  const uniform = path.uniform && owned(player, "item-work-uniform") === 0 && player.cash >= 25_000;
  const comfort = player.cash >= 100_000 && player.kind.player.needs.happiness < 70
    ? ["item-secondhand-guitar", "item-threadbare-sofa", "item-paperback-novel"].find((id) => owned(player, id) === 0)
    : undefined;
  const food = owned(player, "item-groceries-basic") + owned(player, "item-groceries-poor");
  const hungry = player.kind.player.needs.satiety <= 25;
  if (!uniform && !comfort && (food >= 1 || (player.cash < 20_000 && !hungry))) return;
  if (!player.reach("market", 1)) return;
  if (uniform) player.offer("shop", "item-work-uniform");
  if (comfort) player.offer("shop", comfort);
  const target = player.cash >= 60_000 ? 6 : 1;
  const item = player.cash >= 20_000 ? "item-groceries-basic" : "item-groceries-poor";
  for (let n = food; n < target; n++) if (!player.offer("shop", item)) break;
}

function rest(player: Player): void {
  if (tired(player) && player.reach("home", 1)) player.offer("rest");
}

function exercise(player: Player): void {
  const { happiness, health, energy } = player.kind.player.needs;
  if (happiness >= 75 && health >= 75) return;
  if (energy <= 20 || !player.reach("recreation-area", 1)) return;
  for (let n = 0; n < 2 && player.offer("exercise"); n++);
}

/** The shift, the class and a rest in every order, taking the first order that holds them all. */
function planStudyWeek(player: Player, mustRest: boolean, enrol: boolean): boolean {
  const scripted = player as unknown as { plannedLocation: string };
  const start = player.state;
  const from = scripted.plannedLocation;
  const undo = (): void => {
    player.state = start;
    scripted.plannedLocation = from;
  };
  const work = (): boolean => player.reach("workplace") && player.offer("work");
  const sleep = (): boolean => player.reach("home") && player.offer("rest");
  // No class is held in the week of enrolling.
  const course = (): boolean => player.reach("community-college")
    && (enrol ? player.offer("enroll_course", NIGHT_CLASS)
      : player.offer("attend_class", NIGHT_CLASS) && player.offer("study", NIGHT_CLASS));
  const orders = mustRest
    ? [[sleep, work, course], [sleep, course, work], [work, sleep, course], [course, sleep, work], [work, course, sleep], [course, work, sleep]]
    : [[work, course], [course, work]];
  for (const order of orders) {
    undo();
    if (order.every((step) => step())) return true;
  }
  undo();
  return false;
}

/** `comfort` moves with two weeks' charge in hand while happiness is short of full; `prudent`
 *  waits for the certificate and six weeks' charge. Both want a wage that covers the charge.
 *  Returns whether the rival's tenancy stopped the move. */
function takeHome(player: Player, certified: boolean, wish: "comfort" | "prudent"): boolean {
  const { housing, needs, career } = player.kind.player;
  if (housing.definitionId === HOME) return false;
  const wage = career.currentEmployment?.weeklyPayCents ?? 0;
  const wanted = wage >= chargeOf(HOME) && (wish === "comfort"
    ? needs.happiness < 85 && player.cash >= upfrontOf(HOME) + 2 * chargeOf(HOME)
    : certified && player.cash >= upfrontOf(HOME) + 6 * chargeOf(HOME));
  if (!wanted || !player.reach("home") || player.offer("move_housing", HOME)) return false;
  return player.kind.world.agents.some((a) => a.actor.housing.definitionId === HOME);
}

/** One week. Returns whether the player was refused a home the rival holds. */
function playWeek(player: Player, path: CareerPath, style: Style, studyFundCents: number): boolean {
  player.answer();
  const certifiedNow = player.kind.player.education.completedCourseIds.includes(NIGHT_CLASS);
  const refused = style.wish ? takeHome(player, certifiedNow, style.wish) : false;
  const { overdueRentCents } = player.kind.player.housing;
  if (overdueRentCents > 0 && player.cash >= overdueRentCents && player.reach("bank")) player.offer("pay_bills");

  const { career, education } = player.kind.player;
  const certified = education.completedCourseIds.includes(NIGHT_CLASS);
  const studying = education.enrollments.some((e) => e.status === "active");
  const skilled = career.highestTierAchieved !== "entry" && career.highestTierAchieved !== undefined;
  const goStudy = skilled && !certified && (studying || player.cash >= studyFundCents);
  const recover = !style.wish && certified && player.cash >= 205_000;
  const partTime = goStudy || recover;
  const wanted = partTime ? path.partTimeJob : path.entryJob;
  const holdsFullTime = player.job !== undefined && player.job !== path.partTimeJob;
  const change = player.job === undefined || (partTime && holdsFullTime) || (!partTime && player.job === path.partTimeJob);
  if (change) {
    // A change of job may cost the shift only when a week off brings no warning.
    const attendance = player.kind.player.career.currentEmployment?.attendanceRatio ?? 100;
    if (attendance >= 80 || player.job === undefined) apply(player, wanted);
    else {
      const scripted = player as unknown as { plannedLocation: string };
      const before = [player.state, scripted.plannedLocation] as const;
      apply(player, wanted);
      const after = [player.state, scripted.plannedLocation] as const;
      const fits = player.reach("workplace") && player.offer("work");
      [player.state, scripted.plannedLocation] = fits ? after : before;
    }
  }
  const enrolled = player.kind.player.education.enrollments.some((e) => e.status === "active");
  if (goStudy && (player.job === path.partTimeJob || enrolled)) {
    const found = (tired(player) && planStudyWeek(player, true, !enrolled)) || planStudyWeek(player, false, !enrolled);
    if (!found && player.job !== undefined && player.reach("workplace")) player.offer("work");
  } else {
    rest(player);
    if (player.job !== undefined && player.reach("workplace")) player.offer("work");
  }

  const raise = player.job === undefined ? undefined : player.view.planning.raise;
  if (style.money && raise && raise.raiseCents > 0 && raise.nextRequestWeek <= player.kind.calendar.currentWeek
    && player.reach("workplace", 1)) player.offer("negotiate_job_terms");
  shop(player, path);
  if (style.money) {
    const savings = savingsOf(player.kind.player.finances);
    if (savings > 0 && player.cash < 40_000 && player.reach("bank", 1)) {
      player.offer("withdraw_savings", undefined, { amountCents: savings });
    }
    // Before the certificate the course fund stays in hand.
    const [over, keep] = certified ? [80_000, 60_000] : [200_000, 150_000];
    if (player.cash > over && player.reach("bank", 1)) {
      player.offer("deposit_savings", undefined, { amountCents: player.cash - keep });
    }
    const debt = player.kind.player.finances.debtCents;
    if (debt > 0 && player.cash >= debt + 40_000 && player.reach("bank", 1)) {
      player.offer("repay_debt", undefined, { amountCents: debt });
    } else if (player.job !== undefined && player.cash < 20_000 && player.reach("bank", 1)) {
      const available = (player.view.planning as { borrowing?: { availableCents: number } }).borrowing?.availableCents ?? 0;
      if (available > 0) player.offer("borrow_money", undefined, { amountCents: available });
    }
  }
  exercise(player);
  if (player.reach("home", 1) && (player.kind.player.needs.energy < 70 || player.kind.player.needs.stress > 20)) {
    player.offer("rest");
  }
  player.reach("home");
  player.endWeek();
  return refused;
}

const EVENTS = ["pTook", "rTook", "pEvicted", "rEvicted", "pWarned", "rWarned", "pLost", "rLost", "refused", "blocked",
  // A warning cleared in the same job; an application or promotion that went to the other side;
  // a professional or senior post reached; an event that waited for the player's answer; an event
  // in the game's last week.
  "pCleared", "rCleared", "pPostTaken", "rPostTaken", "pAbove", "rAbove", "pMustAnswer", "lastWeekEvent"] as const;
type Event = (typeof EVENTS)[number];

const postTaken = (career: object): boolean => {
  const { pendingApplications, promotion } = career as Record<string, Record<string, { outcome?: string }> | undefined>;
  return [pendingApplications, promotion].some((all) => Object.values(all ?? {}).some((one) => one.outcome === "position_filled"));
};
const above = (tier: string | undefined): boolean => tier === "professional" || tier === "senior";

class Heard extends Player {
  lastWeek: { key: string }[] = [];
  override tryEndWeek() {
    const result = super.tryEndWeek();
    this.lastWeek = result.ok ? result.messages : [];
    return result;
  }
}

function measure(which: number, set: string, seeds: number): Record<string, number> {
  const variant = CLASSIC_VARIANTS[which]!;
  const campaign = { id: variant.id, build: () => buildClassicCampaign(variant) };
  const terms = MOVE[variant.personality];
  const total: Record<string, number> = { games: 0, rivalWon: 0, playerWon: 0 };
  for (const event of EVENTS) total[event] = 0;
  for (const { path, fund, style } of STRATEGIES) {
    for (let n = 0; n < seeds; n++) {
      const player = new Heard(`${set}-${n}`, campaign);
      const rival = () => player.kind.world.agents.find((a) => a.id === RIVAL_ID)!.actor;
      const seen = new Set<Event>();
      const note = (event: Event, is: boolean): void => {
        if (is) seen.add(event);
      };
      for (let week = 0; week < 60 && !player.over; week++) {
        const employed = [player.kind.player.career.currentEmployment, rival().career.currentEmployment];
        note("refused", playWeek(player, path, style, fund));
        const mine = player.kind.player;
        const its = rival();
        const job = its.career.currentEmployment;
        note("pTook", BETTER_HOMES.includes(mine.housing.definitionId));
        note("rTook", BETTER_HOMES.includes(its.housing.definitionId));
        note("pEvicted", mine.housing.evictionStage === "evicted");
        note("rEvicted", its.housing.evictionStage === "evicted");
        note("pWarned", (mine.career.currentEmployment?.warnings ?? 0) > 0);
        note("rWarned", (job?.warnings ?? 0) > 0);
        note("pLost", employed[0] !== undefined && mine.career.currentEmployment === undefined);
        note("rLost", employed[1] !== undefined && job === undefined);
        const cash = its.finances.cashCents;
        note("pCleared", employed[0]?.jobId === mine.career.currentEmployment?.jobId && (employed[0]?.warnings ?? 0) > 0
          && mine.career.currentEmployment?.warnings === 0);
        note("rCleared", employed[1]?.jobId === job?.jobId && (employed[1]?.warnings ?? 0) > 0 && job?.warnings === 0);
        note("pPostTaken", postTaken(mine.career));
        note("rPostTaken", postTaken(its.career));
        note("pAbove", above(mine.career.highestTierAchieved));
        note("rAbove", above(its.career.highestTierAchieved));
        note("pMustAnswer", player.kind.pendingEventResponses.length > 0);
        note("blocked", BETTER_HOMES.includes(mine.housing.definitionId)
          && !BETTER_HOMES.includes(its.housing.definitionId)
          && job !== undefined
          && its.education.credentials.length > 0
          && !its.education.enrollments.some((e) => e.status === "active")
          && its.housing.overdueRentCents === 0
          && its.needs.happiness < HAPPINESS_FLOOR + terms.slack
          && job.weeklyPayCents >= terms.wage * chargeOf(mine.housing.definitionId)
          && cash >= upfrontOf(mine.housing.definitionId)
          && cash + savingsOf(its.finances) - upfrontOf(mine.housing.definitionId) >= terms.keep);
      }
      total["games"]!++;
      const resolution = player.kind.resolution?.resolution;
      note("lastWeekEvent", player.lastWeek.some((m) => m.key.includes(".event.")));
      const career = path === FOOD_SERVICE ? "food" : "clerical";
      total[`${career}Games`] = (total[`${career}Games`] ?? 0) + 1;
      if (resolution === "rival_won") total[`${career}RivalWon`] = (total[`${career}RivalWon`] ?? 0) + 1;
      if (resolution === "goals_met") total[`${career}PlayerWon`] = (total[`${career}PlayerWon`] ?? 0) + 1;
      if (resolution === "rival_won") total["rivalWon"]!++;
      if (resolution === "goals_met") total["playerWon"]!++;
      for (const event of seen) total[event]!++;
    }
  }
  return total;
}

const chosen = process.env["BALANCE"];
const seeds = Number(process.env["BALANCE_SEEDS"] ?? 12);

describe.skipIf(!chosen)("rival balance measurement", () => {
  const variants = CLASSIC_VARIANTS.map((v, which) => ({ which, name: `${v.difficulty}-${v.personality}` }))
    .filter((v) => chosen === "all" || chosen === v.name);

  it.each(variants)("$name", ({ which, name }) => {
    for (const set of SEED_SETS) {
      const line = `${name} ${set} ${JSON.stringify(measure(which, set, seeds))}\n`;
      process.stdout.write(line);
      if (process.env["BALANCE_OUT"]) appendFileSync(process.env["BALANCE_OUT"], line);
    }
  }, 7_200_000);
});
