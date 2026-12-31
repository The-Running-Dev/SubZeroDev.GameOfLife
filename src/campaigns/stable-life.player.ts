/** A scripted player that drives the published campaign through the engine's public calls. */

import { stableLifeSource } from "./stable-life.js";
import { expect } from "vitest";
import {
  buildValidatedContentRegistry,
  createCountingIds,
  createEngine,
  fromPortable,
  simulationKind,
  type GameState,
  type KindRegistry,
  type SimulationKindState,
  type SimulationView,
} from "@the-running-dev/game-engine";
import { toPortable } from "@the-running-dev/game-engine/authoring";

import { buildStableLifeCampaign, stableLifeCatalog, stableLifeMigration, STABLE_LIFE_CAMPAIGN_ID } from "./stable-life.js";

export const kinds = { simulation: simulationKind } as unknown as KindRegistry;

/** What `scripts/export-content.ts` writes, reloaded the way a host loads it. */
export function published(build = buildStableLifeCampaign) {
  const result = build();
  if (!result.ok || !result.value) throw new Error(JSON.stringify(result.errors));
  return JSON.parse(JSON.stringify(toPortable(result.value, stableLifeCatalog, stableLifeMigration))) as ReturnType<typeof toPortable>;
}

/** The published campaign, or a copy of it that a test has cut down to the situation it needs. */
export type Published = ReturnType<typeof published>;

/** For a case that borrows to set itself up, and is not about the limit. */
export function unlimited(portable: Published): void {
  delete (portable.campaign.content as unknown as { borrowing?: unknown }).borrowing;
}

export function register(portable: Published) {
  return buildValidatedContentRegistry([fromPortable(portable).built], kinds);
}

export function newEngine(change?: (portable: Published) => void, build = buildStableLifeCampaign) {
  const portable = published(build);
  change?.(portable);
  const registry = register(portable);
  if (!registry.ok || !registry.value) throw new Error(JSON.stringify(registry.errors));
  return createEngine({ kinds, registry: registry.value, ids: createCountingIds() });
}

export const CONNECTIONS = new Map(
  (published().campaign.content as unknown as { locations: { id: string; connections: string[] }[] })
    .locations.map((location) => [location.id, location.connections]),
);

const ENTRY_COST = new Map(
  (published().campaign.content as unknown as { locations: { id: string; travelTimeUnits: number }[] })
    .locations.map((location) => [location.id, location.travelTimeUnits]),
);

function route(from: string, to: string): string[] {
  const queue: string[][] = [[from]];
  const seen = new Set([from]);
  for (let path = queue.shift(); path; path = queue.shift()) {
    const here = path.at(-1)!;
    if (here === to) return path.slice(1);
    for (const next of CONNECTIONS.get(here) ?? []) {
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push([...path, next]);
    }
  }
  throw new Error(`no route from ${from} to ${to}`);
}

export class Player {
  readonly engine: ReturnType<typeof newEngine>;
  state: GameState;
  private plannedLocation: string;
  /** What this campaign asks for the better home, which Classic prices apart from Stable Life. */
  readonly premiumHome: (typeof stableLifeSource.housing)[number];

  /** `setup` cuts the published campaign down, or names another campaign to play. */
  constructor(seed = "playthrough", setup?: ((portable: Published) => void) | { id: string; build: typeof buildStableLifeCampaign }) {
    const campaign = typeof setup === "object" ? setup : { id: STABLE_LIFE_CAMPAIGN_ID, build: buildStableLifeCampaign };
    this.engine = newEngine(typeof setup === "function" ? setup : undefined, campaign.build);
    const created = this.engine.createGame({ campaignId: campaign.id, seed });
    if (!created.ok || !created.value) throw new Error(JSON.stringify(created.errors));
    this.state = created.value;
    this.plannedLocation = this.kind.player.currentLocationId;
    const content = campaign.build().value!.campaign.content as unknown as { housing: typeof stableLifeSource.housing };
    this.premiumHome = content.housing.find((h) => h.id === PREMIUM_HOME)!;
  }

  /** Takes up a saved game, from the state inside its envelope. */
  resume(envelope: string): this {
    const loaded = this.engine.deserialize(JSON.stringify((JSON.parse(envelope) as { state: unknown }).state));
    if (!loaded.ok || !loaded.value) throw new Error(JSON.stringify(loaded.errors));
    this.state = loaded.value;
    this.arrived();
    return this;
  }

  get kind(): SimulationKindState {
    return this.state.kindState as SimulationKindState;
  }

  submit(actionId: string, params?: Record<string, string | number>) {
    const result = this.engine.submitAction(this.state, actionId, params);
    if (result.ok && result.value) this.state = result.value;
    return result;
  }

  plan(actionType: string, targetId?: string, extra: Record<string, string | number> = {}): this {
    const result = this.submit("plan.add", { actionType, ...(targetId ? { targetId } : {}), ...extra });
    if (!result.ok) throw new Error(`plan ${actionType} ${targetId ?? ""}: ${JSON.stringify(result.errors)}`);
    return this;
  }

  goTo(locationId: string): this {
    for (const hop of route(this.plannedLocation, locationId)) this.plan("travel", hop);
    this.plannedLocation = locationId;
    return this;
  }

  /** Every choice's last option is free and takes no time, so this never blocks a week. An event
   *  already answered this week is left as it was. */
  answer(): this {
    for (const pending of this.kind.pendingEventResponses) {
      this.offer("respond_to_event", pending.id, { choiceId: pending.availableChoiceIds.at(-1)! });
    }
    return this;
  }

  /** Where travel is planned from, once a week has ended. */
  arrived(): void {
    this.plannedLocation = this.kind.player.currentLocationId;
  }

  tryEndWeek() {
    const result = this.submit("end_week");
    if (result.ok) this.arrived();
    return result;
  }

  endWeek(): this {
    const week = this.kind.calendar.currentWeek;
    const result = this.tryEndWeek();
    if (!result.ok) throw new Error(`week ${week}: ${JSON.stringify(result.errors)}`);
    return this;
  }

  get view(): SimulationView {
    return this.engine.view(this.state, "player").kindView as SimulationView;
  }

  /** Adds an action only if the engine would accept it now. */
  offer(actionType: string, targetId?: string, extra: Record<string, string | number> = {}): boolean {
    return this.submit("plan.add", { actionType, ...(targetId ? { targetId } : {}), ...extra }).ok;
  }

  /** Travels only if the whole journey, and `spare` units after it, fit in the week. */
  reach(locationId: string, spare = 0): boolean {
    const hops = route(this.plannedLocation, locationId);
    const time = hops.reduce((sum, hop) => sum + (ENTRY_COST.get(hop) ?? 0), 0);
    if (time + spare > this.view.planning.remainingTimeUnits) return false;
    this.goTo(locationId);
    return true;
  }

  get over(): boolean {
    return this.state.status !== "active";
  }

  get cash(): number {
    return this.kind.player.finances.cashCents;
  }

  get job(): string | undefined {
    return this.kind.player.career.currentEmployment?.jobId;
  }

  hire(jobId: string): this {
    this.answer().goTo("employment-office").plan("search_for_work").plan("apply_for_job", jobId).endWeek();
    for (let week = 0; week < 4 && this.job !== jobId; week++) this.answer().endWeek();
    expect(this.job).toBe(jobId);
    return this;
  }

  /** A week of work and nothing else, never resting. */
  shift(): this {
    this.answer();
    if (this.reach("workplace")) this.offer("work");
    return this.endWeek();
  }

  workWeek(): this {
    this.answer();
    if (this.kind.player.needs.energy < 45 && this.reach("home", 1)) this.offer("rest");
    // Work is refused in a week the job's hours did not fit.
    if (this.reach("workplace")) this.offer("work");
    return this.endWeek();
  }
}


export interface CareerPath {
  entryJob: string;
  partTimeJob: string;
  uniform: boolean;
}

export const FOOD_SERVICE: CareerPath = {
  entryJob: "job-dishwasher",
  partTimeJob: "job-dishwasher-part-time",
  uniform: false,
};

export const CLERICAL: CareerPath = {
  entryJob: "job-data-entry-clerk",
  partTimeJob: "job-data-entry-clerk-part-time",
  uniform: true,
};

const NIGHT_CLASS = "course-night-class-supervision";
/** Cash to hold before giving up full-time pay for the night class. */
const STUDY_FUND_CENTS = 130_000;
export const PREMIUM_HOME = "housing-decent-apartment";

const owned = (player: Player, definitionId: string): number =>
  player.kind.player.inventory.filter((i) => i.definitionId === definitionId)
    .reduce((sum, i) => sum + i.quantity, 0);

function apply(player: Player, jobId: string): void {
  if (!player.reach("employment-office", 1)) return;
  player.offer("search_for_work");
  player.offer("apply_for_job", jobId);
}

/** Food for one week while money is short, and for a month once it is not. Rent comes first. */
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

/** Exhaustion takes seven units of the next week, so sleep is booked before anything else. */
function sleep(player: Player): void {
  if (player.kind.player.needs.energy < 45 && player.reach("home", 1)) player.offer("rest");
}

/** Done with whatever the week has left, after wages and food. */
function exercise(player: Player): void {
  const { happiness, health, energy } = player.kind.player.needs;
  if (happiness >= 75 && health >= 75) return;
  if (energy <= 20 || !player.reach("recreation-area", 1)) return;
  // Each session costs ten energy, which a later rest repays.
  for (let n = 0; n < 2 && player.offer("exercise"); n++);
}

/** How a player weighs the better home against its published price. */
export type HomeWish = "comfort" | "prudent";

/** Both want a wage that covers what the home charges each week. `comfort` then moves with two
 *  weeks' charge in hand while happiness is short of full; `prudent` waits for the certificate
 *  and six weeks' charge. */
function takeHome(player: Player, certified: boolean, wish: HomeWish): void {
  const { housing, needs, career } = player.kind.player;
  if (housing.definitionId === PREMIUM_HOME) return;
  const home = player.premiumHome;
  const charge = home.weeklyCostCents + (home.utilitiesCents ?? 0) + (home.transportCents ?? 0);
  const upfront = home.upfrontCostCents + (home.depositCents ?? 0);
  const wage = career.currentEmployment?.weeklyPayCents ?? 0;
  const wanted = wage >= charge && (wish === "comfort"
    ? needs.happiness < 85 && player.cash >= upfront + 2 * charge
    : certified && player.cash >= upfront + 6 * charge);
  if (wanted && player.reach("home")) player.offer("move_housing", PREMIUM_HOME);
}

/** One week of the route: climb to skilled, take the short certificate, then save. */
export function playWeek(
  player: Player,
  path: CareerPath,
  { study = true, studyFundCents = STUDY_FUND_CENTS, wish = undefined as HomeWish | undefined } = {},
): void {
  player.answer();
  const { overdueRentCents } = player.kind.player.housing;
  // Arrears are cleared at the bank before anything else: they are how a room is lost.
  if (overdueRentCents > 0 && player.cash >= overdueRentCents && player.reach("bank")) player.offer("pay_bills");
  sleep(player);
  const { career, education } = player.kind.player;
  const certified = education.completedCourseIds.includes(NIGHT_CLASS);
  const studying = education.enrollments.some((e) => e.status === "active");
  const skilled = career.highestTierAchieved !== "entry" && career.highestTierAchieved !== undefined;
  const goStudy = study && skilled && !certified && (studying || player.cash >= studyFundCents);
  // With the money made, the hours are better spent getting well.
  // A player after the better home keeps the full-time wage, which its rent needs.
  const recover = wish === undefined && certified && player.cash >= 205_000;
  const wanted = goStudy || recover ? path.partTimeJob : path.entryJob;
  // Signed at home, before the week's travel.
  if (wish) takeHome(player, certified, wish);
  const holdsFullTime = player.job !== undefined && player.job !== path.partTimeJob;

  const partTime = goStudy || recover;
  if (player.job === undefined || (partTime && holdsFullTime) || (!partTime && player.job === path.partTimeJob)) {
    apply(player, wanted);
  }
  if (goStudy) {
    if (!studying && player.reach("community-college")) player.offer("enroll_course", NIGHT_CLASS);
    if (player.reach("community-college")) {
      player.offer("attend_class", NIGHT_CLASS);
      player.offer("study", NIGHT_CLASS);
    }
  }
  if (player.job !== undefined && player.reach("workplace")) player.offer("work");
  shop(player, path);
  exercise(player);
  if (player.reach("home", 1) && player.kind.player.needs.energy < 70) player.offer("rest");
  player.reach("home");
  player.endWeek();
}
