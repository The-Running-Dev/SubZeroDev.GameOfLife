/**
 * "Stable Life" — the first scenario of Goose in the Bus Lane.
 *
 * **This is a seed, not the game.** It exists so the authoring path in this repository is
 * proven end to end: the spec set here builds a `SimulationCampaignSource`, the engine's
 * exported builder lifts it, Tier 1 validation accepts it, and `scripts/export-content.ts`
 * publishes portable JSON from it. Everything below is authored from
 * `docs/docs/games/03-game-design.md` and cited by section; nothing is invented here, and
 * nothing is copied from the engine's own `stable-life` regression fixture, which is
 * engine-owned and unpublished.
 *
 * What it deliberately does not yet carry: projects
 * and businesses (jobs, employers and skills were added by S15; 15 of §16.1's 30 events were
 * added by S16, the other 15 are S21; courses were added by S17; 20 purchasable items were
 * added by S19; 8 NPCs were added by S20; backgrounds and traits were added by S22). Each
 * remaining collection is its own authoring slice against §16.1's content targets. They are
 * present and empty rather than absent, because `SimulationCampaignSource` requires every one
 * of them and an empty one is an honest statement that the content is unwritten.
 *
 * **§12.3's NPC memories, authored for two of the eight (issue #110).**
 * `NPCDefinition.startingMemories` (`content.ts`) is copied into `NPCState.memories` once, at
 * creation (`initial.ts`), and `NPCDefinitionSource` carries it unchanged. `npc-diner-manager`
 * and `npc-old-friend` each carry one, chosen because their §12.2 description above already
 * names a specific remembered incident or history rather than a generic role; the other six
 * carry none, which is an authoring choice for a future pass, not an omission this file needs
 * to name under CP10. `NPCMemory.descriptionKey` is a plain `LocKey`, not `AuthoredText` (`03`
 * §12.3 gives no per-NPC guidance either way — `source.ts`'s header explains why this and a
 * few other deeply-nested fields stay plain), so its text is registered by hand alongside
 * `CAMPAIGN_TITLE` rather than collected automatically the way `name`/`description` are.
 *
 * **§12.1 states no numeric range for the four relationship dimensions, and the engine's own
 * regression suite confirms it deliberately** (`resolvers.test.ts`: "§6.11 declares no range
 * for the affective dimensions", exercising a negative `affinity` on purpose so an
 * adversarial relationship is not clamped to zero on first contact). Every `initialRelationship`
 * below is still authored within `0`–`100` — this campaign's own convention, matching the
 * `0`–`100` default `03` §3.2/§3.5 states for needs and skills and consistent with §11.3's
 * "any NPC with resentment above 50" example threshold — not a bound the corpus itself states
 * for relationships. A future NPC with a genuinely adversarial starting relationship is not
 * bound by this convention; the engine accepts negative values and this file would say so at
 * that NPC's own site.
 *
 * **Landlord attachment has no dedicated field either.** `HousingDefinitionSource` carries no
 * landlord reference (`HousingState.landlordNpcId` is runtime-only, set when a player moves
 * in), so the one landlord below names the housing tier it attaches to as a `tags` entry —
 * the same mechanism S15/S16 used for a schema field that does not exist. Employer attachment
 * does have a real field, `EmployerDefinition.npcIds`, and is used instead of a tag.
 *
 * **`BackgroundDefinition` carries no starting-items field** (`content.ts`) — §8.10's own
 * player-creation lifecycle text says starting inventory comes from `ScenarioDefinition`, not
 * the background. Not a CP10 omission: the corpus itself places starting inventory outside a
 * background (§8.10, S23.3), so there is nothing here to approximate or name as missing.
 *
 * **§10.2 names four item effects; since engine W109 they no longer share one cause, and one
 * pair is now authored.** `validateModifiers` (`validate.ts`) restricts every `Modifier.target`
 * to `player.needs.*`, `player.attributes.*`, `player.skills.*`, `player.reputation.*` and
 * `calendar.committedTimeUnits`. Clothing's "improves employability or prestige" is writable
 * as a `player.reputation.*` modifier since W105.1 and is now authored on `item-work-uniform`
 * and `item-secondhand-coat` (#108). A computer's "unlocks remote jobs and online education"
 * takes no engine change: the engine's decision of 2026-09-15 on #108 places it in job and
 * course requirements, via the `player.inventory` `exists` collection W111 already wired —
 * recorded as this item's resolution, still omitted below because no remote job or course
 * exists yet to carry the requirement. A vehicle's "reduces travel time" and tools' "improve
 * maintenance checks" were deferred by that same decision and have no writable field; they
 * stay omitted rather than approximated, per CP10. A vehicle's fuel, insurance and repair
 * expenses are levied by engine W112 (`endOfWeek.ts` charges `ItemDefinition.weeklyCostCents`
 * for every owned item with condition above zero); `item-used-bicycle` sets its figure below,
 * justified at its site (#140).
 *
 * **§16.3's "Education: certificate or better" is now a scenario requirement.** Engine #500
 * closed #494 by adding `player.education.credentials` to `exists`/`count` collection resolution.
 * `goal-stable-life` below accepts certificate, diploma, degree, or postgraduate credentials;
 * `stable-life.test.ts` proves that an empty or school-only credential list cannot satisfy it.
 *
 * **Six event conditions predated W111 and have been re-authored under issue #107.** §11.3
 * names collection quantifiers for events — "owns any item tagged formal_clothing", "any NPC
 * with resentment above 50". `event-job-interview-invitation` now gates on a `count` over
 * `player.career.pendingApplications`, `event-car-breakdown` on an `exists` over
 * `player.inventory` for the catalog's one vehicle item, and `event-landlord-inspection` and
 * `event-neighbor-borrows-again` on an `exists` over `player.relationships` for any NPC with
 * resentment above 50. `event-friend-needs-a-favor` now gates on an `exists` over
 * `player.relationships` for the asking NPC's own affinity, and
 * `event-tutor-offers-extra-session` on a `count` over `player.education.enrollments`
 * filtered on `status: "active"` — both had carried an aggregate `.length` gate that the
 * 2026-08-31 decision accepted because no per-item gate could then be written; that premise
 * lapsed at engine pin `b017f06`. §7.1's natural-key path —
 * `player.relationships.<npcId>.affinity` — still throws, because `resolveField`'s generic
 * per-segment walk cannot key an array by an id, so each per-NPC gate above is an `exists`
 * with a `where` on `npcId`, never that path.
 *
 * `event-credential-recognized` tests a *completed* course
 * (`player.education.completedCourseIds`, a `string[]` that `contains` resolves against), not
 * one in progress — it is unrelated to `event-tutor-offers-extra-session`'s gate and is left
 * unchanged.
 */

import {
  buildCampaign,
  buildSimulationCampaign,
  type SimulationCampaignSource,
} from "@the-running-dev/game-engine/authoring";
import type {
  BuiltCampaign,
  Campaign,
  CommandResult,
} from "@the-running-dev/game-engine";

import { NESTED_TEXT } from "./stable-life-text.js";

export const STABLE_LIFE_CAMPAIGN_ID = "life-in-the-fast-lane-stable-life";
export const STABLE_LIFE_CAMPAIGN_VERSION = "0.2.0";
export const STABLE_LIFE_SCENARIO_ID = "scenario-stable-life";

/** §16.4 — the provisional economic baseline, in cents. Provisional per §22.2 of the
 *  engine specification; these are here so the scenario is runnable, not because they are
 *  balanced. */
const DOLLARS = (amount: number): number => amount * 100;

/**
 * §16.2 — the eight starting locations and the map between them. Travel is priced by the
 * *destination's* `travelTimeUnits`, all connections are bidirectional, and there is no
 * pathfinding: a two-hop journey is two `travel` actions. The Department of Forms costs 2
 * to enter and sits two hops from Home, which is the joke the map itself tells.
 */
const locations: SimulationCampaignSource["locations"] = [
  {
    id: "home",
    name: { key: "stable-life.location.home.name", text: "Home" },
    description: {
      key: "stable-life.location.home.description",
      text: "Wherever you currently sleep. The hub of the map, and the only place four other places are one hop away from.",
    },
    connections: ["market", "employment-office", "recreation-area", "workplace"],
    travelTimeUnits: 1,
    actionTypes: ["travel", "rest", "study", "socialize", "respond_to_event", "move_housing", "maintain_item", "repair_item"],
  },
  {
    id: "workplace",
    name: { key: "stable-life.location.workplace.name", text: "Workplace" },
    description: {
      key: "stable-life.location.workplace.description",
      text: "Wherever the current job happens. Indistinguishable from the last one, down to the mug.",
    },
    connections: ["home", "market", "recreation-area"],
    travelTimeUnits: 1,
    actionTypes: ["travel", "work", "work_overtime", "negotiate_job_terms"],
  },
  {
    id: "market",
    name: { key: "stable-life.location.market.name", text: "Market" },
    description: {
      key: "stable-life.location.market.description",
      text: "Groceries, and the difference between the basic shop and the poor-quality one. The cabbages know which you are.",
    },
    connections: ["home", "workplace", "bank"],
    travelTimeUnits: 1,
    actionTypes: ["travel", "shop", "sell_item"],
  },
  {
    id: "bank",
    name: { key: "stable-life.location.bank.name", text: "Bank" },
    description: {
      key: "stable-life.location.bank.description",
      text: "Two hops from Home, which is exactly as far as money should be. The pens are chained for their own safety.",
    },
    connections: ["market", "employment-office"],
    travelTimeUnits: 1,
    actionTypes: ["travel", "borrow_money", "repay_debt", "pay_bills", "deposit_savings", "withdraw_savings"],
  },
  {
    id: "employment-office",
    name: { key: "stable-life.location.employment-office.name", text: "Employment Office" },
    description: {
      key: "stable-life.location.employment-office.description",
      text: "Where work is looked for, which is not the same as where work is found. A plant has been waiting since spring.",
    },
    connections: ["home", "bank", "department-of-forms"],
    travelTimeUnits: 1,
    actionTypes: ["travel", "search_for_work", "apply_for_job"],
  },
  {
    id: "recreation-area",
    name: { key: "stable-life.location.recreation-area.name", text: "Recreation Area" },
    description: {
      key: "stable-life.location.recreation-area.description",
      text: "Somewhere to exercise or to see people, and the first thing a full week deletes. The goose has a bench.",
    },
    connections: ["home", "workplace", "community-college"],
    travelTimeUnits: 1,
    actionTypes: ["travel", "exercise", "socialize"],
  },
  {
    id: "community-college",
    name: { key: "stable-life.location.community-college.name", text: "Community College" },
    description: {
      key: "stable-life.location.community-college.description",
      text: "Two hops from Home. The vending machine has tenure.",
    },
    connections: ["recreation-area", "department-of-forms"],
    travelTimeUnits: 1,
    actionTypes: ["travel", "attend_class", "enroll_course", "withdraw_course", "study"],
  },
  {
    id: "department-of-forms",
    name: { key: "stable-life.location.department-of-forms.name", text: "Department of Forms" },
    description: {
      key: "stable-life.location.department-of-forms.description",
      text: "Two hops from Home, and slow to get into. You have to genuinely want that form.",
    },
    connections: ["employment-office", "community-college"],
    travelTimeUnits: 2,
    actionTypes: ["travel", "respond_to_event"],
  },
];

/**
 * §9.1–§9.2, §16.1, §16.4 — four housing tiers, ascending along §9.2's progression from the
 * starting rented room through the cheap studio and decent apartment to the house.
 * `weeklyCostCents` rises strictly tier to tier (§18.2); comfort, safety, prestige and
 * storage rise with it, and `maintenanceRisk` — the damage-facing field §9.1 ties `damage`
 * accrual to — falls, on the premise that a better-built property needs less upkeep. None of
 * the four sets `quality`: §9.1 makes it a derived, read-only combination of comfort/safety
 * against current damage, and `HousingDefinition` (the engine's `content.ts`) carries no such
 * field to set.
 *
 * §16.4's five recurring weekly costs, by where each lands: **rent** is `weeklyCostCents`,
 * **utilities** `utilitiesCents` and **transport** `transportCents` below — engine W113 levies
 * all three as one combined charge in `endOfWeek.ts`'s `housing()` step, and waives transport
 * for any week the player owns an unbroken `"vehicle"`-tagged item, which is §16.4's own
 * "waived if the player owns a vehicle". Utilities are §16.4's $18 on the rented room; §16.4
 * says only that they scale with housing tier, so each higher tier carries $18 scaled by its
 * rent relative to the room's $95, rounded to the dollar — this file's convention, not a
 * figure the corpus states. Transport is a flat $15: no tier sets a `commuteModifier`, so
 * nothing here gives one tier a different commute.
 * **Groceries** and **poor-quality groceries** are out of this slice's scope — they are
 * items, and belong to S19.
 */
const housing: SimulationCampaignSource["housing"] = [
  {
    id: "housing-rented-room",
    name: { key: "stable-life.housing.rented-room.name", text: "Rented Room" },
    description: {
      key: "stable-life.housing.rented-room.description",
      text: "It is a room, and it is rented. The window faces another window, which is also not doing well.",
    },
    upfrontCostCents: 0,
    weeklyCostCents: DOLLARS(95),
    utilitiesCents: DOLLARS(18),
    transportCents: DOLLARS(15),
    capacity: 1,
    comfort: 30,
    safety: 45,
    prestige: 5,
    storage: 10,
    commuteModifier: 0,
    energyRecoveryModifier: 0,
    happinessModifier: 0,
    healthModifier: 0,
    maintenanceRisk: 20,
    requirements: [],
    tags: ["starting", "cheapest"],
  },
  {
    id: "housing-cheap-studio",
    name: { key: "stable-life.housing.cheap-studio.name", text: "Cheap Studio (Energy +5, Happiness +5 a week)" },
    description: {
      key: "stable-life.housing.cheap-studio.description",
      text: "One room, but it is the whole apartment, and you may argue with all of it.",
    },
    upfrontCostCents: DOLLARS(100),
    weeklyCostCents: DOLLARS(150),
    utilitiesCents: DOLLARS(28),
    transportCents: DOLLARS(15),
    capacity: 1,
    comfort: 45,
    safety: 55,
    prestige: 15,
    storage: 20,
    commuteModifier: 0,
    energyRecoveryModifier: 5,
    happinessModifier: 5,
    healthModifier: 0,
    maintenanceRisk: 15,
    requirements: [],
    tags: ["studio"],
  },
  {
    id: "housing-decent-apartment",
    name: { key: "stable-life.housing.decent-apartment.name", text: "Decent Apartment (Energy +10, Happiness +10, Health +5 a week)" },
    description: {
      key: "stable-life.housing.decent-apartment.description",
      text: "Enough rooms that guests no longer have to guess which pile is furniture. One room has not been explained.",
    },
    upfrontCostCents: DOLLARS(400),
    weeklyCostCents: DOLLARS(260),
    utilitiesCents: DOLLARS(49),
    transportCents: DOLLARS(15),
    capacity: 2,
    comfort: 60,
    safety: 70,
    prestige: 30,
    storage: 35,
    commuteModifier: 0,
    energyRecoveryModifier: 10,
    happinessModifier: 10,
    healthModifier: 5,
    maintenanceRisk: 10,
    requirements: [],
    tags: ["apartment"],
  },
  {
    id: "housing-house",
    name: { key: "stable-life.housing.house.name", text: "House (Energy +15, Happiness +15, Health +10 a week)" },
    description: {
      key: "stable-life.housing.house.description",
      text: "Four walls, several times over, and a lawn with opinions about you.",
    },
    upfrontCostCents: DOLLARS(800),
    weeklyCostCents: DOLLARS(420),
    utilitiesCents: DOLLARS(80),
    transportCents: DOLLARS(15),
    capacity: 4,
    comfort: 75,
    safety: 80,
    prestige: 50,
    storage: 55,
    commuteModifier: 0,
    energyRecoveryModifier: 15,
    happinessModifier: 15,
    healthModifier: 10,
    maintenanceRisk: 8,
    requirements: [],
    tags: ["house"],
  },
];

/**
 * §16.1/§10 — the twenty purchasable items, covering 10 of §10.1's twelve categories. Every
 * `effects` entry targets `player.needs.*`, `player.reputation.*` (#108) or
 * `calendar.committedTimeUnits` — the only writable `Modifier` targets `validate.ts` allows —
 * per §10.2; what §10.2 names that no such target reaches is omitted per CP10 and recorded in
 * the file header above.
 *
 * §16.4's two grocery lines are `consumable` in group `food`: each week one unit is used up and
 * restores satiety to full, and the poor kind costs 3 health.
 */
const items: SimulationCampaignSource["items"] = [
  // --- Food (§10.1) ---------------------------------------------------------------------
  {
    id: "item-groceries-basic",
    name: { key: "stable-life.item.groceries-basic.name", text: "Basic Groceries" },
    description: {
      key: "stable-life.item.groceries-basic.description",
      text: "A week's worth of food, bought all at once so it is over with. One food is eaten at the end of each week, oldest first. This one fills you up before the week's hunger.",
    },
    category: "food",
    purchasePriceCents: DOLLARS(45),
    baseResaleValueCents: 0,
    effects: [],
    consumable: { group: "food", needDeltas: { satiety: 100 } },
    stacking: "refresh",
    requirements: [],
    tags: ["food", "consumable"],
  },
  {
    id: "item-groceries-poor",
    name: { key: "stable-life.item.groceries-poor.name", text: "Bargain-Bin Groceries" },
    description: {
      key: "stable-life.item.groceries-poor.description",
      text: "Cheaper, and it shows. Full all the same, eventually regretted. One tin has no label and will not say. One food is eaten at the end of each week, oldest first. This one fills you up before the week's hunger, and costs Health −3.",
    },
    category: "food",
    purchasePriceCents: DOLLARS(25),
    baseResaleValueCents: 0,
    effects: [],
    consumable: { group: "food", needDeltas: { satiety: 100, health: -3 } },
    stacking: "refresh",
    requirements: [],
    tags: ["food", "consumable"],
  },

  // --- Clothing (§10.1) — §10.2's employability/prestige boost, via `player.reputation.*`
  // (engine W105.1, #108) -------------------------------------------------------------------
  {
    id: "item-work-uniform",
    name: { key: "stable-life.item.work-uniform.name", text: "Work Uniform" },
    description: {
      key: "stable-life.item.work-uniform.description",
      text: "Looks the part, and will do so with or without you in it. Some jobs require it. Changes no figure.",
    },
    category: "clothing",
    purchasePriceCents: DOLLARS(60),
    baseResaleValueCents: DOLLARS(10),
    effects: [
      { target: "player.reputation.employability", operation: "add", value: 5, sourceId: "item-work-uniform" },
      { target: "player.reputation.prestige", operation: "add", value: 3, sourceId: "item-work-uniform" },
    ],
    stacking: "refresh",
    requirements: [],
    tags: ["clothing"],
  },
  {
    id: "item-secondhand-coat",
    name: { key: "stable-life.item.secondhand-coat.name", text: "Secondhand Coat" },
    description: {
      key: "stable-life.item.secondhand-coat.description",
      text: "Someone else's winter, worn a second time. The pockets remember a bus ticket. It is not a work uniform. Changes no figure.",
    },
    category: "clothing",
    purchasePriceCents: DOLLARS(22),
    baseResaleValueCents: DOLLARS(5),
    effects: [
      { target: "player.reputation.employability", operation: "add", value: 5, sourceId: "item-secondhand-coat" },
      { target: "player.reputation.prestige", operation: "add", value: 3, sourceId: "item-secondhand-coat" },
    ],
    stacking: "refresh",
    requirements: [],
    tags: ["clothing", "secondhand"],
  },

  // --- Furniture (§10.1) — §10.2's happiness/energy-recovery effect ------------------------
  {
    id: "item-secondhand-mattress",
    name: { key: "stable-life.item.secondhand-mattress.name", text: "Secondhand Mattress" },
    description: {
      key: "stable-life.item.secondhand-mattress.description",
      text: "An improvement over the floor, which was the previous mattress. Its history is not discussed. While you own it: Energy +4.",
    },
    category: "furniture",
    purchasePriceCents: DOLLARS(85),
    baseResaleValueCents: DOLLARS(15),
    effects: [{ target: "player.needs.energy", operation: "add", value: 4, sourceId: "item-secondhand-mattress" }],
    stacking: "refresh",
    requirements: [],
    tags: ["furniture"],
  },
  {
    id: "item-folding-desk",
    name: { key: "stable-life.item.folding-desk.name", text: "Folding Desk" },
    description: {
      key: "stable-life.item.folding-desk.description",
      text: "Somewhere to put things down that is not the floor. It folds, usually when asked. While you own it: Happiness +2.",
    },
    category: "furniture",
    purchasePriceCents: DOLLARS(45),
    baseResaleValueCents: DOLLARS(8),
    effects: [{ target: "player.needs.happiness", operation: "add", value: 2, sourceId: "item-folding-desk" }],
    stacking: "refresh",
    requirements: [],
    tags: ["furniture"],
  },
  {
    id: "item-threadbare-sofa",
    name: { key: "stable-life.item.threadbare-sofa.name", text: "Threadbare Sofa" },
    description: {
      key: "stable-life.item.threadbare-sofa.description",
      text: "Comfortable in the specific way that a chair someone gave up on is comfortable. While you own it: Happiness +4.",
    },
    category: "furniture",
    purchasePriceCents: DOLLARS(130),
    baseResaleValueCents: DOLLARS(20),
    effects: [{ target: "player.needs.happiness", operation: "add", value: 4, sourceId: "item-threadbare-sofa" }],
    stacking: "refresh",
    requirements: [],
    tags: ["furniture"],
  },

  // --- Appliances (§10.1) — §10.2's recurring-time-cost reduction --------------------------
  {
    id: "item-microwave",
    name: { key: "stable-life.item.microwave.name", text: "Microwave" },
    description: {
      key: "stable-life.item.microwave.description",
      text: "Cooking, in the sense that heating something up is cooking. While you own it: job and course time −1 a week.",
    },
    category: "appliances",
    purchasePriceCents: DOLLARS(55),
    baseResaleValueCents: DOLLARS(10),
    effects: [{ target: "calendar.committedTimeUnits", operation: "subtract", value: 1, sourceId: "item-microwave" }],
    stacking: "refresh",
    requirements: [],
    tags: ["appliance"],
  },
  {
    id: "item-washing-machine",
    name: { key: "stable-life.item.washing-machine.name", text: "Washing Machine" },
    description: {
      key: "stable-life.item.washing-machine.description",
      text: "The laundromat, but it stays home and takes your socks personally. While you own it: job and course time −1 a week.",
    },
    category: "appliances",
    purchasePriceCents: DOLLARS(220),
    baseResaleValueCents: DOLLARS(60),
    effects: [
      { target: "calendar.committedTimeUnits", operation: "subtract", value: 1, sourceId: "item-washing-machine" },
    ],
    stacking: "refresh",
    requirements: [],
    tags: ["appliance"],
  },

  // --- Electronics (§10.1) — §10.2's remote-jobs-and-online-education unlock: no engine
  // change needed (engine decision, 2026-09-15, #108) — `player.inventory` is a `Requirement`
  // `exists` collection since W111, so a remote job or course can gate on owning this item.
  // No remote job or course exists in this campaign yet to carry that requirement; recorded
  // here as this item's resolution, per CP10, until one is authored. -----------------------
  {
    id: "item-basic-computer",
    name: { key: "stable-life.item.basic-computer.name", text: "Basic Computer" },
    description: {
      key: "stable-life.item.basic-computer.description",
      text: "It computes, basically. It would like to be left out of anything advanced. Changes no figure.",
    },
    category: "electronics",
    purchasePriceCents: DOLLARS(300),
    baseResaleValueCents: DOLLARS(90),
    effects: [],
    stacking: "refresh",
    requirements: [],
    tags: ["electronics"],
  },
  {
    id: "item-prepaid-phone",
    name: { key: "stable-life.item.prepaid-phone.name", text: "Prepaid Phone" },
    description: {
      key: "stable-life.item.prepaid-phone.description",
      text: "Reachable. This was presented as a benefit. While you own it: Stress −2.",
    },
    category: "electronics",
    purchasePriceCents: DOLLARS(40),
    baseResaleValueCents: DOLLARS(10),
    effects: [{ target: "player.needs.stress", operation: "subtract", value: 2, sourceId: "item-prepaid-phone" }],
    stacking: "refresh",
    requirements: [],
    tags: ["electronics"],
  },

  // --- Vehicles (§10.1) — durability and §10.3 maintenance (S19.3). §10.2's travel-time
  // reduction is deferred, not amended — engine decision W105.1 (2026-09-07): no stored field
  // varies per-actor travel time, and one was deliberately not added on spec. ----------------
  {
    id: "item-used-bicycle",
    name: { key: "stable-life.item.used-bicycle.name", text: "Used Bicycle" },
    description: {
      key: "stable-life.item.used-bicycle.description",
      text: "It has had other owners and speaks well of one. It still needs oiling. While it works there is no $15 fare each week. It costs $2 a week to run, and $15 and 1 time every 4 weeks to maintain. Skipping that wears it out.",
    },
    category: "vehicles",
    purchasePriceCents: DOLLARS(180),
    baseResaleValueCents: DOLLARS(60),
    // §10.2's running expenses, chosen rather than read: neither §16.4 nor the corpus states a
    // figure (#140). A bicycle has no fuel or insurance, and its repairs are the 4-weekly $15
    // maintenance below (~$3.75 a week), so this covers consumables only — tubes, brake pads,
    // lights, a lock. $2 keeps its total upkeep (~$5.75) well under the $15 transport it
    // waives (engine W113), so the $120 it nets after resale still pays back in about 13 weeks.
    weeklyCostCents: DOLLARS(2),
    effects: [],
    stacking: "refresh",
    durability: 100,
    maintenanceRules: [
      {
        intervalWeeks: 4,
        costCents: DOLLARS(15),
        timeCost: 1,
        conditionLossIfSkipped: 20,
        breakageChanceAtZeroCondition: 15,
      },
    ],
    requirements: [],
    tags: ["vehicle", "maintained"],
  },

  // --- Tools (§10.1) — §10.2's maintenance-check improvement is deferred, not amended —
  // engine decision (2026-09-15, #108): `MaintenanceRule.skillCheck`/`CheckModifier` source
  // "item" are declared but no code evaluates a `CheckDefinition` yet, so maintenance cannot
  // currently be made easier because it cannot currently be hard. --------------------------
  {
    id: "item-basic-toolkit",
    name: { key: "stable-life.item.basic-toolkit.name", text: "Basic Toolkit" },
    description: {
      key: "stable-life.item.basic-toolkit.description",
      text: "A wrench, a screwdriver, and the confidence that comes from owning them without incident. Changes no figure.",
    },
    category: "tools",
    purchasePriceCents: DOLLARS(50),
    baseResaleValueCents: DOLLARS(15),
    effects: [],
    stacking: "refresh",
    requirements: [],
    tags: ["tools"],
  },
  {
    id: "item-sewing-kit",
    name: { key: "stable-life.item.sewing-kit.name", text: "Sewing Kit" },
    description: {
      key: "stable-life.item.sewing-kit.description",
      text: "A needle, thread, and one button that never finds its shirt again. It has stopped looking. Changes no figure.",
    },
    category: "tools",
    purchasePriceCents: DOLLARS(15),
    baseResaleValueCents: DOLLARS(3),
    effects: [],
    stacking: "refresh",
    requirements: [],
    tags: ["tools"],
  },

  // --- Medical items (§10.1) ----------------------------------------------------------------
  {
    id: "item-first-aid-kit",
    name: { key: "stable-life.item.first-aid-kit.name", text: "First Aid Kit" },
    description: {
      key: "stable-life.item.first-aid-kit.description",
      text: "Bandages, antiseptic, and one very small pair of scissors that believes it is a surgeon. While you own it: Health +3.",
    },
    category: "medical-items",
    purchasePriceCents: DOLLARS(20),
    baseResaleValueCents: 0,
    effects: [{ target: "player.needs.health", operation: "add", value: 3, sourceId: "item-first-aid-kit" }],
    stacking: "refresh",
    requirements: [],
    tags: ["medical"],
  },
  {
    id: "item-otc-medicine",
    name: { key: "stable-life.item.otc-medicine.name", text: "Over-the-Counter Medicine" },
    description: {
      key: "stable-life.item.otc-medicine.description",
      text: "Takes the edge off. Keeps the edge somewhere safe. While you own it: Health +2.",
    },
    category: "medical-items",
    purchasePriceCents: DOLLARS(12),
    baseResaleValueCents: 0,
    effects: [{ target: "player.needs.health", operation: "add", value: 2, sourceId: "item-otc-medicine" }],
    stacking: "refresh",
    requirements: [],
    tags: ["medical"],
  },

  // --- Entertainment (§10.1) ----------------------------------------------------------------
  {
    id: "item-paperback-novel",
    name: { key: "stable-life.item.paperback-novel.name", text: "Paperback Novel" },
    description: {
      key: "stable-life.item.paperback-novel.description",
      text: "Somebody else's problems, bound and portable. A goose appears on page ninety and is not mentioned again. While you own it: Happiness +2.",
    },
    category: "entertainment",
    purchasePriceCents: DOLLARS(8),
    baseResaleValueCents: DOLLARS(2),
    effects: [{ target: "player.needs.happiness", operation: "add", value: 2, sourceId: "item-paperback-novel" }],
    stacking: "refresh",
    requirements: [],
    tags: ["entertainment"],
  },
  {
    id: "item-secondhand-guitar",
    name: { key: "stable-life.item.secondhand-guitar.name", text: "Secondhand Acoustic Guitar" },
    description: {
      key: "stable-life.item.secondhand-guitar.description",
      text: "Three chords in, the neighbours already have opinions. The guitar agrees with them. While you own it: Happiness +5, Stress −2.",
    },
    category: "entertainment",
    purchasePriceCents: DOLLARS(70),
    baseResaleValueCents: DOLLARS(25),
    effects: [
      { target: "player.needs.happiness", operation: "add", value: 5, sourceId: "item-secondhand-guitar" },
      { target: "player.needs.stress", operation: "subtract", value: 2, sourceId: "item-secondhand-guitar" },
    ],
    stacking: "refresh",
    requirements: [],
    tags: ["entertainment"],
  },

  // --- Luxury goods (§10.1) — §10.2's "briefly improve happiness ... expensive clutter" -----
  {
    id: "item-impulse-espresso-machine",
    name: { key: "stable-life.item.impulse-espresso-machine.name", text: "Impulse-Bought Espresso Machine" },
    description: {
      key: "stable-life.item.impulse-espresso-machine.description",
      text: "Used twice. Beautiful. Taking up the whole counter and some of your future. While you own it: Happiness +6.",
    },
    category: "luxury-goods",
    purchasePriceCents: DOLLARS(150),
    baseResaleValueCents: DOLLARS(40),
    effects: [
      {
        target: "player.needs.happiness",
        operation: "add",
        value: 6,
        sourceId: "item-impulse-espresso-machine",
      },
    ],
    stacking: "refresh",
    requirements: [],
    tags: ["luxury", "clutter"],
  },
  {
    id: "item-novelty-neon-sign",
    name: { key: "stable-life.item.novelty-neon-sign.name", text: "Novelty Neon Sign" },
    description: {
      key: "stable-life.item.novelty-neon-sign.description",
      text: "Says something in cursive. Hums all night. Nobody has managed to read it. While you own it: Happiness +3.",
    },
    category: "luxury-goods",
    purchasePriceCents: DOLLARS(45),
    baseResaleValueCents: DOLLARS(10),
    effects: [{ target: "player.needs.happiness", operation: "add", value: 3, sourceId: "item-novelty-neon-sign" }],
    stacking: "refresh",
    requirements: [],
    tags: ["luxury", "clutter"],
  },
];

/**
 * §16.4's wage table, by tier. Cited once here rather than re-typed into each job's
 * `compensation`, so a rate change touches one place. Part-time pays 55% of the full-time
 * rate for 5 time units (§16.4); `JobDefinition` has no separate part-time variant, and
 * doubling the eight jobs S15.1 targets to author one would blow the §16.1 content count,
 * so the part-time figure stays a computed constant here rather than authored content.
 */
const WAGE_TABLE_CENTS: Record<"entry" | "skilled" | "professional" | "senior", number> = {
  entry: DOLLARS(210),
  skilled: DOLLARS(340),
  professional: DOLLARS(520),
  senior: DOLLARS(780),
};

/** §16.4 — part-time pays 55% of the entry full-time rate for 5 time units. */
const PART_TIME_PAY_CENTS = Math.round(WAGE_TABLE_CENTS.entry * 0.55);
const PART_TIME_UNITS = 5;

/** §6.5 — attendance is the one thing every job asks. With the four-week window below, one
 *  missed week reads 75, two read 56 (a warning) and three read 42 (the job ends). */
const attendanceRule: SimulationCampaignSource["jobs"][number]["terminationRules"][number] = {
  code: "attendance_too_low",
  condition: { field: "player.career.currentEmployment.attendanceRatio", operator: "less_than", value: 60 },
  warningsBeforeTermination: 1,
  messageKey: "stable-life.job.termination.attendance",
  warningMessageKey: "stable-life.job.warning.attendance",
};

/** §6.3 — the four things a job scores, weighted: turning up most, then its own skill, then the
 *  state the player arrives in, which weighs enough that never resting shows. Stress counts against, hence the negative weight. */
function scored(skill: string): SimulationCampaignSource["jobs"][number]["performance"] {
  return {
    factors: [
      { source: "attendance", key: "attendanceRatio", weight: 40 },
      { source: "skill", key: skill, weight: 30 },
      { source: "need", key: "energy", weight: 30 },
      { source: "need", key: "stress", weight: -30 },
    ],
    weeklyDriftToward: 50,
    // Above what a player who never rests scores, and below what one who does.
    minimumAcceptable: 55,
    warningsBeforeTermination: 2,
  };
}

/** §10.2 — skilled and higher clerical work requires owning the uniform. */
const uniformRequirement: SimulationCampaignSource["jobs"][number]["requirements"][number] = {
  type: "item",
  condition: {
    exists: {
      collection: "player.inventory",
      where: { field: "definitionId", operator: "equals", value: "item-work-uniform" },
    },
  },
  failureCode: "requirement_unmet",
  messageKey: "stable-life.job.requirement.uniform",
};

/**
 * §3.5 — skills referenced by the job requirements below. Only the three actually named by
 * a requirement are authored; the rest of §3.5's example list is unclaimed content, not an
 * omission. Ids are bare (`cooking`, not `skill-cooking`) because `player.skills.<id>`
 * (`derived.ts`) keys directly off `SkillDefinition.id` — a prefix here would desync the id
 * from the field every requirement below reads it through.
 */
const skills: SimulationCampaignSource["skills"] = [
  {
    id: "cooking",
    name: { key: "stable-life.skill.cooking.name", text: "Cooking" },
    category: "trade",
    decayPerWeek: 0,
  },
  {
    id: "management",
    name: { key: "stable-life.skill.management.name", text: "Management" },
    category: "administrative",
    decayPerWeek: 0,
  },
  {
    id: "programming",
    name: { key: "stable-life.skill.programming.name", text: "Programming" },
    category: "technical",
    decayPerWeek: 0,
  },
];

/**
 * §16.4's education-cost table, by duration tier. Cited once here rather than re-typed into
 * each course, the same reason `WAGE_TABLE_CENTS` above exists — a rate change touches one
 * place. `CourseDefinition` (content.ts) carries no tier field of its own; these three keys
 * are local to this file and exist only to group the six courses onto the table's three rows.
 */
const EDUCATION_COST_TABLE: Record<
  "short" | "vocational" | "degree",
  { tuitionCents: number; durationWeeks: number; weeklyTimeCost: number }
> = {
  short: { tuitionCents: DOLLARS(340), durationWeeks: 8, weeklyTimeCost: 3 },
  vocational: { tuitionCents: DOLLARS(900), durationWeeks: 16, weeklyTimeCost: 4 },
  degree: { tuitionCents: DOLLARS(1600), durationWeeks: 24, weeklyTimeCost: 5 },
};

/**
 * §7.1/§16.1 — the six courses, each a distinct §7.1 education type (carried as a tag, the
 * same mechanism S16.2 used for event types — `CourseDefinition` has no dedicated type
 * field). Every one prices from `EDUCATION_COST_TABLE` exactly (§16.4, S17.2); two courses
 * share the vocational tier and two share the short tier, the same way S15's jobs shared a
 * wage-table tier across career paths. `providerId` has no matching collection in
 * `SimulationCampaignSource` — it is a free descriptive string, not a foreign key.
 *
 * Where a reward references a skill, it is one S15 already authored (`cooking`,
 * `management`, `programming`) and its value is chosen to meaningfully close the gap toward
 * that skill's job or promotion requirement — §7.3's "job eligibility" reward, made concrete.
 */
const courses: SimulationCampaignSource["courses"] = [
  // §7.1 "High-school equivalency" — short tier.
  {
    id: "course-high-school-equivalency",
    name: {
      key: "stable-life.course.high-school-equivalency.name",
      text: "High-School Equivalency (Intelligence +5)",
    },
    description: {
      key: "stable-life.course.high-school-equivalency.description",
      text: "Eight weeks to a piece of paper the last one swears it sent.",
    },
    providerId: "provider-community-college",
    ...EDUCATION_COST_TABLE.short,
    difficulty: 25,
    requirements: [],
    rewards: [{ type: "attribute", target: "intelligence", value: 5 }],
    awardsCredential: "school",
    failureRules: {
      minimumAttendanceRatio: 70,
      minimumStudyUnitsPerWeek: 1,
      maximumMissedSessions: 3,
      tuitionGraceWeeks: 1,
      progressRetainedOnFailure: 40,
    },
    tags: ["high-school-equivalency"],
  },
  // §7.1 "Night classes" — short tier.
  {
    id: "course-night-class-supervision",
    name: {
      key: "stable-life.course.night-class-supervision.name",
      text: "Night Class: Basic Supervision (Management to at least 10, certificate)",
    },
    description: {
      key: "stable-life.course.night-class-supervision.description",
      text: "Two evenings a week, a whiteboard, and the beginnings of telling other people what to do. The whiteboard goes first.",
    },
    providerId: "provider-community-college",
    ...EDUCATION_COST_TABLE.short,
    difficulty: 20,
    requirements: [],
    rewards: [{ type: "skill", target: "management", value: 10 }],
    awardsCredential: "certificate",
    failureRules: {
      minimumAttendanceRatio: 70,
      minimumStudyUnitsPerWeek: 1,
      maximumMissedSessions: 3,
      tuitionGraceWeeks: 1,
      progressRetainedOnFailure: 40,
    },
    tags: ["night-classes"],
  },
  // §7.1 "Vocational certificates" — vocational tier. §6.2's cooking requirement for
  // job-line-cook is the same field this course's reward moves.
  {
    id: "course-vocational-certificate-culinary",
    name: {
      key: "stable-life.course.vocational-certificate-culinary.name",
      text: "Vocational Certificate: Culinary Trade (Cooking to at least 30, certificate)",
    },
    description: {
      key: "stable-life.course.vocational-certificate-culinary.description",
      text: "Sixteen weeks of a working kitchen, minus the part where anyone pays you for it. The onions are not marked.",
    },
    providerId: "provider-community-college",
    ...EDUCATION_COST_TABLE.vocational,
    difficulty: 45,
    requirements: [],
    rewards: [{ type: "skill", target: "cooking", value: 30 }],
    awardsCredential: "certificate",
    failureRules: {
      minimumAttendanceRatio: 75,
      minimumStudyUnitsPerWeek: 2,
      maximumMissedSessions: 4,
      tuitionGraceWeeks: 2,
      maximumStress: 80,
      progressRetainedOnFailure: 50,
    },
    tags: ["vocational-certificates"],
  },
  // §7.1 "Professional certifications" — vocational tier. §6.2's programming requirement
  // for job-systems-administrator is the same field this course's reward moves.
  {
    id: "course-professional-certification-it",
    name: {
      key: "stable-life.course.professional-certification-it.name",
      text: "Professional Certification: Entry IT (Programming to at least 30, certificate)",
    },
    description: {
      key: "stable-life.course.professional-certification-it.description",
      text: "Sixteen weeks, a proctored exam, and a proctor who has not blinked since week three.",
    },
    providerId: "provider-professional-institute",
    ...EDUCATION_COST_TABLE.vocational,
    difficulty: 50,
    requirements: [],
    rewards: [{ type: "skill", target: "programming", value: 30 }],
    awardsCredential: "certificate",
    failureRules: {
      minimumAttendanceRatio: 75,
      minimumStudyUnitsPerWeek: 2,
      maximumMissedSessions: 4,
      tuitionGraceWeeks: 2,
      maximumStress: 80,
      progressRetainedOnFailure: 50,
    },
    tags: ["professional-certifications"],
  },
  // §7.1 "University degrees" — degree tier, authored as one module per §16.4's own naming
  // ("Degree module"), not a full multi-year degree.
  {
    id: "course-university-degree-module-management",
    name: {
      key: "stable-life.course.university-degree-module-management.name",
      text: "University Degree Module: Management (Management to at least 45, degree)",
    },
    description: {
      key: "stable-life.course.university-degree-module-management.description",
      text: "Twenty-four weeks, one module of a longer degree, and the most expensive line item this scenario offers. The other modules are waiting. They can see you.",
    },
    providerId: "provider-state-university",
    ...EDUCATION_COST_TABLE.degree,
    difficulty: 65,
    requirements: [],
    rewards: [{ type: "skill", target: "management", value: 45 }],
    awardsCredential: "degree",
    failureRules: {
      minimumAttendanceRatio: 80,
      minimumStudyUnitsPerWeek: 3,
      maximumMissedSessions: 5,
      tuitionGraceWeeks: 3,
      maximumStress: 85,
      progressRetainedOnFailure: 55,
    },
    tags: ["university-degrees"],
  },
  // §7.1 "Questionable motivational seminars" — degree tier, priced and scheduled as the
  // corpus's own joke: the most expensive, longest-running course, and the one that grants
  // nothing a credential column can name.
  {
    id: "course-questionable-motivational-seminar",
    name: {
      key: "stable-life.course.questionable-motivational-seminar.name",
      text: "Peak Potential: A Twenty-Four-Week Journey (Charisma +5, no certificate)",
    },
    description: {
      key: "stable-life.course.questionable-motivational-seminar.description",
      text: "Nobody has ever explained what week nine covers. Week nine attendees have stopped asking. They seem very rested.",
    },
    providerId: "provider-peak-potential-seminars",
    ...EDUCATION_COST_TABLE.degree,
    difficulty: 10,
    requirements: [],
    rewards: [{ type: "attribute", target: "charisma", value: 5 }],
    failureRules: {
      minimumAttendanceRatio: 50,
      minimumStudyUnitsPerWeek: 1,
      maximumMissedSessions: 8,
      tuitionGraceWeeks: 0,
      progressRetainedOnFailure: 20,
    },
    tags: ["questionable-motivational-seminars"],
  },
];

/**
 * §16.1 — the eight jobs, in the three §16.1 career paths. Titles for two of the three
 * paths are §6.6's own worked examples verbatim (the third, `career-retail`, is its first
 * rung only — an eight-job budget across three paths does not stretch to all of every
 * example chain). Tiers are §6.1's four names; `professional`/`senior` postings are
 * `contested: true` per §6.4's "finite and competed for. See §14.3."
 */
const jobs: SimulationCampaignSource["jobs"] = [
  // career-food-service — §6.6's first example chain, first three rungs.
  {
    id: "job-dishwasher",
    title: { key: "stable-life.job.dishwasher.title", text: "Dishwasher" },
    description: {
      key: "stable-life.job.dishwasher.description",
      text: "There is a sink. It has seen four of you. No certificate is required, and none would survive.",
    },
    employerId: "employer-greasy-spoon-diner",
    careerPathId: "career-food-service",
    tier: "entry",
    schedule: { weeklyTimeCost: 10, flexibility: 10 },
    compensation: { baseWeeklyPayCents: WAGE_TABLE_CENTS.entry },
    requirements: [],
    performance: scored("cooking"),
    promotionPaths: [
      {
        toJobId: "job-line-cook",
        minimumWeeksInRole: 8,
        minimumPerformance: 40,
        requirements: [],
        contested: false,
        baseChance: 85,
      },
    ],
    terminationRules: [attendanceRule],
    contested: false,
    tags: ["career-food-service"],
  },
  {
    id: "job-line-cook",
    title: { key: "stable-life.job.line-cook.title", text: "Line Cook" },
    description: {
      key: "stable-life.job.line-cook.description",
      text: "Skilled work: you must be able to cook. The order printer never stops and has begun making requests of its own.",
    },
    employerId: "employer-greasy-spoon-diner",
    careerPathId: "career-food-service",
    tier: "skilled",
    schedule: { weeklyTimeCost: 9, flexibility: 20 },
    compensation: { baseWeeklyPayCents: WAGE_TABLE_CENTS.skilled },
    requirements: [
      {
        type: "skill",
        condition: { field: "player.skills.cooking", operator: "greater_or_equal", value: 25 },
        failureCode: "requirement_unmet",
        messageKey: "stable-life.job.line-cook.requirement.cooking",
      },
    ],
    performance: scored("cooking"),
    promotionPaths: [
      {
        toJobId: "job-shift-supervisor",
        minimumWeeksInRole: 12,
        minimumPerformance: 55,
        requirements: [
          {
            type: "skill",
            condition: { field: "player.skills.management", operator: "greater_or_equal", value: 40 },
            failureCode: "requirement_unmet",
            messageKey: "stable-life.job.shift-supervisor.requirement.management",
          },
        ],
        contested: true,
        baseChance: 50,
      },
    ],
    terminationRules: [attendanceRule],
    hiringCheck: { skill: "cooking", difficulty: 30 },
    contested: false,
    tags: ["career-food-service"],
  },
  {
    id: "job-shift-supervisor",
    title: { key: "stable-life.job.shift-supervisor.title", text: "Deputy Acting Supervisor of the Current Shift" },
    description: {
      key: "stable-life.job.shift-supervisor.description",
      text: "You are in charge until the shift ends, at which point nobody was. Places are few and others want them.",
    },
    employerId: "employer-greasy-spoon-diner",
    careerPathId: "career-food-service",
    tier: "professional",
    schedule: { weeklyTimeCost: 8, flexibility: 30 },
    compensation: { baseWeeklyPayCents: WAGE_TABLE_CENTS.professional },
    requirements: [
      {
        type: "skill",
        condition: { field: "player.skills.management", operator: "greater_or_equal", value: 40 },
        failureCode: "requirement_unmet",
        messageKey: "stable-life.job.shift-supervisor.requirement.management",
      },
    ],
    performance: scored("management"),
    promotionPaths: [],
    terminationRules: [attendanceRule],
    hiringCheck: { skill: "management", difficulty: 45 },
    contested: true,
    positionsAvailable: 2,
    tags: ["career-food-service"],
  },

  // career-clerical — §6.6's second example chain, in full, including its own joke title.
  {
    id: "job-data-entry-clerk",
    title: { key: "stable-life.job.data-entry-clerk.title", text: "Data Entry Clerk" },
    description: {
      key: "stable-life.job.data-entry-clerk.description",
      text: "No credential required. You type what is on the form into the box, and the form watches to see that you do.",
    },
    employerId: "employer-civic-data-office",
    careerPathId: "career-clerical",
    tier: "entry",
    schedule: { weeklyTimeCost: 10, flexibility: 10 },
    compensation: { baseWeeklyPayCents: WAGE_TABLE_CENTS.entry },
    requirements: [],
    performance: scored("programming"),
    promotionPaths: [
      {
        toJobId: "job-systems-administrator",
        minimumWeeksInRole: 8,
        minimumPerformance: 40,
        requirements: [uniformRequirement],
        contested: false,
        baseChance: 85,
      },
    ],
    terminationRules: [attendanceRule],
    contested: false,
    tags: ["career-clerical"],
  },
  {
    id: "job-systems-administrator",
    title: { key: "stable-life.job.systems-administrator.title", text: "Administrator of Systems, Some of Them Known" },
    description: {
      key: "stable-life.job.systems-administrator.description",
      text: "Skilled work. You turn things off and on again for people who are sure they already did.",
    },
    employerId: "employer-civic-data-office",
    careerPathId: "career-clerical",
    tier: "skilled",
    schedule: { weeklyTimeCost: 9, flexibility: 25 },
    compensation: { baseWeeklyPayCents: WAGE_TABLE_CENTS.skilled },
    requirements: [
      uniformRequirement,
      {
        type: "skill",
        condition: { field: "player.skills.programming", operator: "greater_or_equal", value: 25 },
        failureCode: "requirement_unmet",
        messageKey: "stable-life.job.systems-administrator.requirement.programming",
      },
    ],
    performance: scored("programming"),
    promotionPaths: [
      {
        toJobId: "job-infrastructure-engineer",
        minimumWeeksInRole: 12,
        minimumPerformance: 55,
        requirements: [
          uniformRequirement,
          {
            type: "skill",
            condition: { field: "player.skills.programming", operator: "greater_or_equal", value: 30 },
            failureCode: "requirement_unmet",
            messageKey: "stable-life.job.infrastructure-engineer.requirement.programming",
          },
        ],
        contested: true,
        baseChance: 55,
      },
    ],
    terminationRules: [attendanceRule],
    hiringCheck: { skill: "programming", difficulty: 30 },
    contested: false,
    tags: ["career-clerical"],
  },
  {
    id: "job-infrastructure-engineer",
    title: { key: "stable-life.job.infrastructure-engineer.title", text: "Load-Bearing Infrastructure Engineer" },
    description: {
      key: "stable-life.job.infrastructure-engineer.description",
      text: "Professional work, and places are few. Everything rests on you, including a printer that should not be there.",
    },
    employerId: "employer-civic-data-office",
    careerPathId: "career-clerical",
    tier: "professional",
    schedule: { weeklyTimeCost: 8, flexibility: 35 },
    compensation: { baseWeeklyPayCents: WAGE_TABLE_CENTS.professional },
    requirements: [
      uniformRequirement,
      {
        type: "skill",
        condition: { field: "player.skills.programming", operator: "greater_or_equal", value: 30 },
        failureCode: "requirement_unmet",
        messageKey: "stable-life.job.infrastructure-engineer.requirement.programming",
      },
    ],
    performance: scored("programming"),
    promotionPaths: [
      {
        toJobId: "job-wifi-scapegoat",
        minimumWeeksInRole: 16,
        minimumPerformance: 65,
        requirements: [
          uniformRequirement,
          {
            type: "skill",
            condition: { field: "player.skills.management", operator: "greater_or_equal", value: 45 },
            failureCode: "requirement_unmet",
            messageKey: "stable-life.job.wifi-scapegoat.requirement.management",
          },
        ],
        contested: true,
        baseChance: 35,
      },
    ],
    terminationRules: [attendanceRule],
    hiringCheck: { skill: "programming", difficulty: 60 },
    contested: true,
    positionsAvailable: 2,
    tags: ["career-clerical"],
  },
  {
    id: "job-wifi-scapegoat",
    title: { key: "stable-life.job.wifi-scapegoat.title", text: "Person Blamed When Wi-Fi Stops" },
    description: {
      key: "stable-life.job.wifi-scapegoat.description",
      text: "The most senior post there is, and rarely vacant. When the Wi-Fi stops, a room of adults turns slowly to look at you.",
    },
    employerId: "employer-civic-data-office",
    careerPathId: "career-clerical",
    tier: "senior",
    schedule: { weeklyTimeCost: 8, flexibility: 40 },
    compensation: { baseWeeklyPayCents: WAGE_TABLE_CENTS.senior },
    // "Track record plus reputation": the management a degree module gives, above what the
    // professional tier asks, and a check that usually says no.
    requirements: [
      uniformRequirement,
      {
        type: "skill",
        condition: { field: "player.skills.management", operator: "greater_or_equal", value: 45 },
        failureCode: "requirement_unmet",
        messageKey: "stable-life.job.wifi-scapegoat.requirement.management",
      },
    ],
    performance: scored("management"),
    promotionPaths: [],
    terminationRules: [attendanceRule],
    hiringCheck: { skill: "management", difficulty: 70 },
    contested: true,
    positionsAvailable: 1,
    tags: ["career-clerical"],
  },

  {
    id: "job-dishwasher-part-time",
    title: { key: "stable-life.job.dishwasher-part-time.title", text: "Dishwasher, Part-Time" },
    description: {
      key: "stable-life.job.dishwasher-part-time.description",
      text: "Half the sink, slightly more than half the pay, and the rest of the week to become someone else.",
    },
    employerId: "employer-greasy-spoon-diner",
    careerPathId: "career-food-service",
    tier: "entry",
    schedule: { weeklyTimeCost: PART_TIME_UNITS, flexibility: 40 },
    compensation: { baseWeeklyPayCents: PART_TIME_PAY_CENTS },
    requirements: [],
    performance: scored("cooking"),
    promotionPaths: [],
    terminationRules: [attendanceRule],
    contested: false,
    tags: ["career-food-service", "part-time"],
  },
  {
    id: "job-data-entry-clerk-part-time",
    title: { key: "stable-life.job.data-entry-clerk-part-time.title", text: "Data Entry Clerk, Part-Time" },
    description: {
      key: "stable-life.job.data-entry-clerk-part-time.description",
      text: "The same forms, fewer of them. The unentered ones will wait. They have experience.",
    },
    employerId: "employer-civic-data-office",
    careerPathId: "career-clerical",
    tier: "entry",
    schedule: { weeklyTimeCost: PART_TIME_UNITS, flexibility: 40 },
    compensation: { baseWeeklyPayCents: PART_TIME_PAY_CENTS },
    requirements: [],
    performance: scored("programming"),
    promotionPaths: [],
    terminationRules: [attendanceRule],
    contested: false,
    tags: ["career-clerical", "part-time"],
  },

  // career-retail — §6.6's third example chain, first rung only (see file-level note above).
  {
    id: "job-retail-associate",
    title: { key: "stable-life.job.retail-associate.title", text: "Associate of Retail" },
    description: {
      key: "stable-life.job.retail-associate.description",
      text: "No credential required. You will be associated with retail, and it will not be easy to disassociate you.",
    },
    employerId: "employer-bright-mart-retail",
    careerPathId: "career-retail",
    tier: "entry",
    schedule: { weeklyTimeCost: 10, flexibility: 15 },
    compensation: { baseWeeklyPayCents: WAGE_TABLE_CENTS.entry },
    requirements: [],
    performance: scored("management"),
    promotionPaths: [],
    terminationRules: [attendanceRule],
    contested: false,
    tags: ["career-retail"],
  },
];

/** §6 names no field this pinned engine cannot express — `Requirement`, `PerformanceFactor`,
 *  `PromotionPath` and `TerminationRule` already cover §6.2–§6.5 in full. Nothing is omitted
 *  here under CP10; the empty `performance.factors` and `terminationRules` above are this
 *  slice's own scope choice (S16 is where weeks, and job outcomes within them, start going
 *  wrong on their own), not an engine gap. */

/**
 * §16.1/§6 — the three employers the eight jobs above name. `npcIds` now names the S20 NPCs
 * attached to each; `employer-bright-mart-retail` stays empty — not every employer needs one.
 */
const employers: SimulationCampaignSource["employers"] = [
  {
    id: "employer-greasy-spoon-diner",
    name: { key: "stable-life.employer.greasy-spoon-diner.name", text: "The Greasy Spoon Diner" },
    sector: "food-service",
    reputation: 40,
    jobIds: ["job-dishwasher", "job-dishwasher-part-time", "job-line-cook", "job-shift-supervisor"],
    npcIds: ["npc-diner-manager"],
  },
  {
    id: "employer-civic-data-office",
    name: { key: "stable-life.employer.civic-data-office.name", text: "Civic Data Office" },
    sector: "clerical",
    reputation: 55,
    jobIds: ["job-data-entry-clerk", "job-data-entry-clerk-part-time", "job-systems-administrator", "job-infrastructure-engineer", "job-wifi-scapegoat"],
    npcIds: ["npc-civic-office-coworker"],
  },
  {
    id: "employer-bright-mart-retail",
    name: { key: "stable-life.employer.bright-mart-retail.name", text: "BrightMart Retail" },
    sector: "retail",
    reputation: 50,
    jobIds: ["job-retail-associate"],
    npcIds: [],
  },
];

/**
 * §12.3 starting memories (issue #110) — two NPCs, chosen because their §12.2 description
 * below already names a specific remembered incident or history rather than a generic role.
 * `NPCMemory.descriptionKey` is one of `source.ts`'s deeply-nested plain-`LocKey` fields (the
 * file header's "§12.3's NPC memories" note explains why `take()` never sees it), so unlike
 * `name`/`description` above it registers no text on its own — these two constants are added
 * to `buildStableLifeCampaign`'s `buildCampaign` call by hand, the same way `CAMPAIGN_TITLE` is.
 */
const DEB_DOUBLE_SHIFT_MEMORY = {
  key: "stable-life.npc.diner-manager.memory.double-shift",
  text: "Showed up for the double shift when the schedule fell apart.",
};
const PRIYA_KNOWN_BEFORE_MEMORY = {
  key: "stable-life.npc.old-friend.memory.known-before",
  text: "Knew you before any of this started.",
};

/**
 * §12/§16.1 — the eight NPCs, covering 7 of §12.2's fourteen roles (manager, coworker,
 * landlord, teacher, friend, lender, government employee — one over S20.1's target of 6).
 * Every `initialRelationship` is authored within `0`–`100`; the file header above explains
 * why that is this campaign's own convention rather than a number `03` §12.1 states.
 * `availability` places each at one of §16.2's eight locations. Every id below is bare
 * (`npc-<descriptor>`), matching the natural-key convention every other collection uses.
 */
const npcs: SimulationCampaignSource["npcs"] = [
  // §12.2 "Managers" — attached to employer-greasy-spoon-diner via its npcIds above.
  {
    id: "npc-diner-manager",
    name: { key: "stable-life.npc.diner-manager.name", text: "Deb" },
    description: {
      key: "stable-life.npc.diner-manager.description",
      text: "Runs the floor at the Greasy Spoon. Can hear a shift being swapped from across the street.",
    },
    defaultRole: "manager",
    initialRelationship: { affinity: 40, trust: 35, respect: 30, resentment: 10 },
    availability: [{ locationId: "workplace" }],
    startingMemories: [
      {
        id: "memory-diner-manager-double-shift",
        aboutActorId: "player",
        week: 0,
        category: "loyalty",
        magnitude: 15,
        descriptionKey: DEB_DOUBLE_SHIFT_MEMORY.key,
      },
    ],
    tags: [],
  },
  // §12.2 "Coworkers" — attached to employer-civic-data-office via its npcIds above.
  {
    id: "npc-civic-office-coworker",
    name: { key: "stable-life.npc.civic-office-coworker.name", text: "Marcus" },
    description: {
      key: "stable-life.npc.civic-office-coworker.description",
      text: "Two desks over at the Civic Data Office. Has been at lunch in a technical sense since April.",
    },
    defaultRole: "coworker",
    initialRelationship: { affinity: 55, trust: 50, respect: 45, resentment: 5 },
    availability: [{ locationId: "workplace" }],
    tags: [],
  },
  // §12.2 "Landlords" — attached to housing-rented-room by tag; see the file header for why
  // this is a tag rather than a field.
  {
    id: "npc-landlord-rented-room",
    name: { key: "stable-life.npc.landlord-rented-room.name", text: "Mrs. Okafor" },
    description: {
      key: "stable-life.npc.landlord-rented-room.description",
      text: "Owns the rented room and three others like it. Collects rent in person, on principle, and sometimes the principle.",
    },
    defaultRole: "landlord",
    initialRelationship: { affinity: 25, trust: 30, respect: 20, resentment: 15 },
    availability: [{ locationId: "home" }],
    tags: ["housing-rented-room"],
  },
  // §12.2 "Teachers".
  {
    id: "npc-community-college-teacher",
    name: { key: "stable-life.npc.community-college-teacher.name", text: "Mr. Alavi" },
    description: {
      key: "stable-life.npc.community-college-teacher.description",
      text: "Teaches whichever course is short a room. Grades on attendance more than he admits, including his own.",
    },
    defaultRole: "teacher",
    initialRelationship: { affinity: 45, trust: 40, respect: 50, resentment: 0 },
    availability: [{ locationId: "community-college" }],
    tags: [],
  },
  // §12.2 "Friends".
  {
    id: "npc-old-friend",
    name: { key: "stable-life.npc.old-friend.name", text: "Priya" },
    description: {
      key: "stable-life.npc.old-friend.description",
      text: "Known since before any of this started. Still shows up at the recreation area on a bad week with two of something.",
    },
    defaultRole: "friend",
    initialRelationship: { affinity: 70, trust: 65, respect: 55, resentment: 0 },
    availability: [{ locationId: "recreation-area" }],
    startingMemories: [
      {
        id: "memory-old-friend-known-before",
        aboutActorId: "player",
        week: 0,
        category: "history",
        magnitude: 20,
        descriptionKey: PRIYA_KNOWN_BEFORE_MEMORY.key,
      },
    ],
    tags: [],
  },
  // §12.2 "Lenders".
  {
    id: "npc-bank-loan-officer",
    name: { key: "stable-life.npc.bank-loan-officer.name", text: "Mr. Petrov" },
    description: {
      key: "stable-life.npc.bank-loan-officer.description",
      text: "Approves the borrowing and reviews the repaying. Reads the fine print aloud, slowly, doing the voices.",
    },
    defaultRole: "lender",
    initialRelationship: { affinity: 20, trust: 25, respect: 20, resentment: 5 },
    availability: [{ locationId: "bank" }],
    tags: [],
  },
  // §12.2 "Government employees".
  {
    id: "npc-forms-clerk",
    name: { key: "stable-life.npc.forms-clerk.name", text: "Ms. Dinh" },
    description: {
      key: "stable-life.npc.forms-clerk.description",
      text: "Stamps the forms at the Department of Forms. Has seen every version of this form fail before, and kept souvenirs.",
    },
    defaultRole: "government-employee",
    initialRelationship: { affinity: 15, trust: 20, respect: 15, resentment: 10 },
    availability: [{ locationId: "department-of-forms" }],
    tags: [],
  },
  // §12.2 "Neighbors".
  {
    id: "npc-next-door-neighbor",
    name: { key: "stable-life.npc.next-door-neighbor.name", text: "Tomasz" },
    description: {
      key: "stable-life.npc.next-door-neighbor.description",
      text: "Lives one door down. Borrows things and, to be fair, returns most of them, or close relatives.",
    },
    defaultRole: "neighbor",
    initialRelationship: { affinity: 35, trust: 30, respect: 25, resentment: 5 },
    availability: [{ locationId: "home" }],
    tags: [],
  },
];

/**
 * §16.1's random events — all 30 targeted. The first 15 (S16) are drawn from seven of
 * `03` §11.1's fourteen categories: employment, economy, purchases, crime, bureaucracy,
 * transportation, business. The 15 after them (S21) are drawn from the remaining seven:
 * housing, health, relationships, education, weather, opportunity, pure absurdity. Every
 * one of the fourteen appears at least once (S16.1, S21.1, S21.2).
 *
 * §11.2 names ten event *types*, but `EventDefinition` (`content.ts`) has no dedicated type
 * field — the closest fit already in the schema is `tags`, the same mechanism S15 used to
 * carry a job's career path outside its own strict schema. Every event below carries exactly
 * one type tag, kebab-cased from §11.2 (S16.2).
 *
 * `Modifier.target` is restricted at validation time to `player.needs.*`,
 * `player.attributes.*`, `player.skills.*`, `player.reputation.*`, and
 * `calendar.committedTimeUnits` (`validate.ts`'s `WRITABLE_TARGET_PREFIXES`) — every cash
 * effect below is therefore a
 * `Reward` of type `"money"`, never a `Modifier`, since `player.finances.cashCents` is not a
 * writable Modifier target.
 */
const events: SimulationCampaignSource["events"] = [
  // --- Employment ---------------------------------------------------------------------
  {
    id: "event-shift-schedule-cut",
    category: "employment",
    title: { key: "stable-life.event.shift-schedule-cut.title", text: "Shift Cut Short" },
    description: {
      key: "stable-life.event.shift-schedule-cut.description",
      text: "The schedule changes and a shift disappears from under you. The rent does not follow suit.",
    },
    weight: 12,
    cooldownWeeks: 8,
    // S16.3 — conditional on a job the player holds. Comparing the whole optional
    // `currentEmployment` object against `value: undefined` (documented in
    // `core/condition/types.ts`) reads it in one hop; walking to `.jobId` beyond it would
    // throw on an unemployed player, per `conditions.ts`'s generic per-segment walk.
    conditions: { field: "player.career.currentEmployment", operator: "not_equals", value: undefined },
    automaticOutcome: {
      effects: [
        { target: "player.needs.stress", operation: "add", value: 6, sourceId: "event-shift-schedule-cut" },
      ],
      rewards: [{ type: "money", target: "player.finances.cashCents", value: -DOLLARS(40) }],
      messages: [
        { key: "stable-life.event.shift-schedule-cut.outcome.message", visible: true, tone: "negative" },
      ],
    },
    tags: ["conditional"],
  },
  {
    id: "event-surprise-bonus",
    category: "employment",
    title: { key: "stable-life.event.surprise-bonus.title", text: "Surprise Bonus" },
    description: {
      key: "stable-life.event.surprise-bonus.description",
      text: "The till balanced for once. It was so startled that some of the difference lands in your pay.",
    },
    weight: 6,
    cooldownWeeks: 10,
    // S16.3 — the second example of the job-held condition (S16.3 only requires one; this
    // is a second, unforced instance).
    conditions: { field: "player.career.currentEmployment", operator: "not_equals", value: undefined },
    automaticOutcome: {
      effects: [
        { target: "player.needs.happiness", operation: "add", value: 8, sourceId: "event-surprise-bonus" },
      ],
      rewards: [{ type: "money", target: "player.finances.cashCents", value: DOLLARS(50) }],
      messages: [{ key: "stable-life.event.surprise-bonus.outcome.message", visible: true, tone: "positive" }],
    },
    tags: ["conditional"],
  },
  {
    id: "event-job-interview-invitation",
    category: "employment",
    title: { key: "stable-life.event.job-interview-invitation.title", text: "Interview Invitation" },
    description: {
      key: "stable-life.event.job-interview-invitation.description",
      text: "Someone read your application to the end. They would like to see who did this.",
    },
    weight: 10,
    cooldownWeeks: 6,
    // Re-authored under issue #107 (S16.5): a `count` over `player.career.pendingApplications`
    // — has the player actually applied anywhere? — now that engine W111 makes the quantifier
    // expressible, replacing the "currently unemployed" stand-in this predates.
    conditions: {
      count: { collection: "player.career.pendingApplications", where: { all: [] } },
      operator: "greater_than",
      value: 0,
    },
    choices: [
      {
        id: "attend-interview",
        labelKey: "stable-life.event.job-interview-invitation.choice.attend-interview",
        timeCost: 3,
        check: { attribute: "charisma", difficulty: 40 },
        outcomes: [
          {
            onDegree: ["success", "critical"],
            outcome: {
              effects: [{ target: "player.needs.stress", operation: "add", value: 2, sourceId: "event-job-interview-invitation" }],
              rewards: [{ type: "reputation", target: "employability", value: 3 }],
              messages: [{ key: "stable-life.event.job-interview-invitation.outcome.attended", visible: true, tone: "positive" }],
            },
          },
          {
            onDegree: ["failure", "critical_failure"],
            outcome: {
              effects: [{ target: "player.needs.stress", operation: "add", value: 6, sourceId: "event-job-interview-invitation" }],
              rewards: [],
              messages: [{ key: "stable-life.event.job-interview-invitation.outcome.stumbled", visible: true, tone: "negative" }],
            },
          },
        ],
      },
      {
        id: "skip-interview",
        labelKey: "stable-life.event.job-interview-invitation.choice.skip-interview",
        outcomes: [
          {
            outcome: {
              effects: [],
              rewards: [],
              messages: [
                {
                  key: "stable-life.event.job-interview-invitation.outcome.skipped",
                  visible: true,
                  tone: "neutral",
                },
              ],
            },
          },
        ],
      },
    ],
    tags: ["conditional"],
  },

  // --- Economy -------------------------------------------------------------------------
  {
    id: "event-inflation-adjustment",
    category: "economy",
    title: { key: "stable-life.event.inflation-adjustment.title", text: "Prices Creep Up" },
    description: {
      key: "stable-life.event.inflation-adjustment.description",
      text: "Nothing on the shelf changed except the number under it. The beans stand taller, knowing what they are worth.",
    },
    weight: 15,
    cooldownWeeks: 8,
    conditions: { all: [] },
    automaticOutcome: {
      effects: [
        { target: "player.needs.stress", operation: "add", value: 3, sourceId: "event-inflation-adjustment" },
      ],
      rewards: [{ type: "money", target: "player.finances.cashCents", value: -DOLLARS(15) }],
      messages: [
        { key: "stable-life.event.inflation-adjustment.outcome.message", visible: true, tone: "negative" },
      ],
    },
    tags: ["world-triggered"],
  },
  {
    id: "event-hardship-relief-payment",
    category: "economy",
    title: { key: "stable-life.event.hardship-relief-payment.title", text: "Hardship Relief Payment" },
    description: {
      key: "stable-life.event.hardship-relief-payment.description",
      text: "A form filed months ago has crawled out of the far end of the system, thinner but alive.",
    },
    weight: 5,
    unique: true,
    // S16.3 — conditional on the player's cash.
    conditions: { field: "player.finances.cashCents", operator: "less_than", value: DOLLARS(50) },
    automaticOutcome: {
      effects: [
        {
          target: "player.needs.happiness",
          operation: "add",
          value: 5,
          sourceId: "event-hardship-relief-payment",
        },
      ],
      rewards: [{ type: "money", target: "player.finances.cashCents", value: DOLLARS(80) }],
      messages: [
        { key: "stable-life.event.hardship-relief-payment.outcome.message", visible: true, tone: "positive" },
      ],
    },
    tags: ["unique"],
  },

  // --- Purchases -----------------------------------------------------------------------
  {
    id: "event-appliance-breaks",
    category: "purchases",
    title: { key: "stable-life.event.appliance-breaks.title", text: "The Fridge Passes On" },
    description: {
      key: "stable-life.event.appliance-breaks.description",
      text: "It gives one last hum, forgives no one, and stops. The yoghurt has assumed command. The loss is already felt. A replacement would make up for some of it.",
    },
    weight: 10,
    cooldownWeeks: 12,
    conditions: { all: [] },
    automaticOutcome: {
      effects: [
        { target: "player.needs.happiness", operation: "subtract", value: 3, sourceId: "event-appliance-breaks" },
      ],
      rewards: [],
      messages: [{ key: "stable-life.event.appliance-breaks.arrival", visible: true, tone: "negative" }],
    },
    choices: [
      {
        id: "replace-it",
        labelKey: "stable-life.event.appliance-breaks.choice.replace-it",
        moneyCostCents: DOLLARS(35),
        outcomes: [
          {
            outcome: {
              effects: [
                { target: "player.needs.stress", operation: "subtract", value: 2, sourceId: "event-appliance-breaks" },
                { target: "player.needs.happiness", operation: "add", value: 3, sourceId: "event-appliance-breaks" },
              ],
              rewards: [],
              messages: [{ key: "stable-life.event.appliance-breaks.outcome.replaced", visible: true, tone: "neutral" }],
            },
          },
        ],
      },
      {
        id: "live-without",
        labelKey: "stable-life.event.appliance-breaks.choice.live-without",
        outcomes: [
          {
            outcome: {
              effects: [
                { target: "player.needs.stress", operation: "add", value: 4, sourceId: "event-appliance-breaks" },
              ],
              rewards: [],
              messages: [{ key: "stable-life.event.appliance-breaks.outcome.lived-without", visible: true, tone: "negative" }],
            },
          },
        ],
      },
    ],
    tags: ["immediate"],
  },
  // Only an owned microwave can misbehave: the third purchase with an event of its own, beside
  // the bicycle and the neon sign (`design/41` O25). Added rather than gating an existing event,
  // so a player who never buys one plays exactly the same year.
  {
    id: "event-microwave-objects",
    category: "purchases",
    title: { key: "stable-life.event.microwave-objects.title", text: "The Microwave Objects" },
    description: {
      key: "stable-life.event.microwave-objects.description",
      text: "It now stops halfway through, with a hum that sounds personal. It would like to talk about what you have been putting in it.",
    },
    weight: 6,
    cooldownWeeks: 12,
    conditions: {
      exists: { collection: "player.inventory", where: { field: "definitionId", operator: "equals", value: "item-microwave" } },
    },
    choices: [
      {
        id: "get-it-fixed",
        labelKey: "stable-life.event.microwave-objects.choice.get-it-fixed",
        moneyCostCents: DOLLARS(20),
        outcomes: [
          {
            outcome: {
              effects: [{ target: "player.needs.stress", operation: "subtract", value: 2, sourceId: "event-microwave-objects" }],
              rewards: [],
              messages: [{ key: "stable-life.event.microwave-objects.outcome.fixed", visible: true, tone: "neutral" }],
            },
          },
        ],
      },
      {
        id: "put-up-with-it",
        labelKey: "stable-life.event.microwave-objects.choice.put-up-with-it",
        outcomes: [
          {
            outcome: {
              effects: [{ target: "player.needs.stress", operation: "add", value: 3, sourceId: "event-microwave-objects" }],
              rewards: [],
              messages: [{ key: "stable-life.event.microwave-objects.outcome.endured", visible: true, tone: "absurd" }],
            },
          },
        ],
      },
    ],
    tags: ["immediate"],
  },
  {
    id: "event-limited-time-sale",
    category: "purchases",
    title: { key: "stable-life.event.limited-time-sale.title", text: "Limited-Time Sale" },
    description: {
      key: "stable-life.event.limited-time-sale.description",
      text: "A sign in the window insists this will never happen again. It said so last month, with the same tears.",
    },
    weight: 8,
    cooldownWeeks: 6,
    conditions: { all: [] },
    choices: [
      {
        id: "buy-now",
        labelKey: "stable-life.event.limited-time-sale.choice.buy-now",
        moneyCostCents: DOLLARS(20),
        outcomes: [
          {
            outcome: {
              effects: [
                {
                  target: "player.needs.happiness",
                  operation: "add",
                  value: 4,
                  sourceId: "event-limited-time-sale",
                },
              ],
              rewards: [],
              messages: [
                { key: "stable-life.event.limited-time-sale.outcome.bought", visible: true, tone: "positive" },
              ],
            },
          },
        ],
      },
      {
        id: "skip-sale",
        labelKey: "stable-life.event.limited-time-sale.choice.skip-sale",
        outcomes: [
          {
            outcome: {
              effects: [],
              rewards: [],
              messages: [
                { key: "stable-life.event.limited-time-sale.outcome.skipped", visible: true, tone: "neutral" },
              ],
            },
          },
        ],
      },
    ],
    tags: ["repeatable"],
  },

  // --- Crime ---------------------------------------------------------------------------
  {
    id: "event-pickpocketed",
    category: "crime",
    title: { key: "stable-life.event.pickpocketed.title", text: "Pickpocketed" },
    description: {
      key: "stable-life.event.pickpocketed.description",
      text: "A crowd, a jostle, and a lighter pocket than you started the day with.",
    },
    weight: 6,
    cooldownWeeks: 10,
    // S16.3 — a second, distinct example of a cash-conditional event (S16.3 only requires
    // one; this one gates on cash being present at all rather than below a threshold).
    conditions: { field: "player.finances.cashCents", operator: "greater_than", value: 0 },
    // The theft happens as the event fires, before the goals are judged, so later spending cannot
    // change what was taken and a last week cannot lose it. Reporting then recovers all but $8
    // (`keepCents`), which is the mitigation `design/41` O14 asks for.
    automaticOutcome: {
      effects: [{ target: "player.needs.stress", operation: "add", value: 8, sourceId: "event-pickpocketed" }],
      rewards: [{ type: "money", target: "player.finances.cashCents", value: -DOLLARS(20) }],
      messages: [{ key: "stable-life.event.pickpocketed.outcome.message", visible: true, tone: "negative" }],
    },
    choices: [
      {
        id: "report-it",
        labelKey: "stable-life.event.pickpocketed.choice.report-it",
        timeCost: 1,
        outcomes: [
          {
            outcome: {
              effects: [{ target: "player.needs.stress", operation: "subtract", value: 4, sourceId: "event-pickpocketed" }],
              rewards: [{
                type: "money",
                target: "player.finances.cashCents",
                value: DOLLARS(12),
                parameters: { keepCents: DOLLARS(8) },
              }],
              messages: [{ key: "stable-life.event.pickpocketed.outcome.reported", visible: true, tone: "neutral" }],
            },
          },
        ],
      },
      {
        id: "write-it-off",
        labelKey: "stable-life.event.pickpocketed.choice.write-it-off",
        outcomes: [
          {
            outcome: {
              effects: [],
              rewards: [],
              messages: [{ key: "stable-life.event.pickpocketed.outcome.written-off", visible: true, tone: "neutral" }],
            },
          },
        ],
      },
    ],
    tags: ["conditional"],
  },
  {
    id: "event-mugging-attempt",
    category: "crime",
    title: { key: "stable-life.event.mugging-attempt.title", text: "Mugging Attempt" },
    description: {
      key: "stable-life.event.mugging-attempt.description",
      text: "Someone blocks the alley shortcut and asks, not very politely, for your wallet. A goose behind them appears to be supervising.",
    },
    weight: 4,
    cooldownWeeks: 12,
    conditions: { all: [] },
    // As with the pickpocket, the wallet goes as the event fires; running well brings it back.
    automaticOutcome: {
      effects: [{ target: "player.needs.stress", operation: "add", value: 10, sourceId: "event-mugging-attempt" }],
      rewards: [{ type: "money", target: "player.finances.cashCents", value: -DOLLARS(30) }],
      messages: [{ key: "stable-life.event.mugging-attempt.outcome.taken", visible: true, tone: "negative" }],
    },
    choices: [
      {
        id: "hand-over-wallet",
        labelKey: "stable-life.event.mugging-attempt.choice.hand-over-wallet",
        outcomes: [
          {
            outcome: {
              effects: [],
              rewards: [],
              messages: [
                {
                  key: "stable-life.event.mugging-attempt.outcome.handed-over",
                  visible: true,
                  tone: "negative",
                },
              ],
            },
          },
        ],
      },
      {
        id: "run-away",
        labelKey: "stable-life.event.mugging-attempt.choice.run-away",
        check: { attribute: "luck", difficulty: 20 },
        outcomes: [
          {
            onDegree: ["success", "critical"],
            outcome: {
              effects: [
                { target: "player.needs.stress", operation: "subtract", value: 10, sourceId: "event-mugging-attempt" },
                { target: "player.needs.energy", operation: "subtract", value: 5, sourceId: "event-mugging-attempt" },
              ],
              rewards: [{ type: "money", target: "player.finances.cashCents", value: DOLLARS(30) }],
              messages: [{ key: "stable-life.event.mugging-attempt.outcome.ran-away", visible: true, tone: "neutral" }],
            },
          },
          {
            onDegree: ["failure", "critical_failure"],
            outcome: {
              effects: [{ target: "player.needs.energy", operation: "subtract", value: 5, sourceId: "event-mugging-attempt" }],
              rewards: [],
              messages: [{ key: "stable-life.event.mugging-attempt.outcome.caught", visible: true, tone: "negative" }],
            },
          },
        ],
      },
    ],
    tags: ["world-triggered"],
  },

  // --- Bureaucracy — a two-step chain (03 §11.6) ----------------------------------------
  {
    id: "event-late-tax-filing-notice",
    category: "bureaucracy",
    title: { key: "stable-life.event.late-tax-filing-notice.title", text: "Late Filing Notice" },
    description: {
      key: "stable-life.event.late-tax-filing-notice.description",
      text: "A form due last season is due again. It has let itself in and is sitting on the bed.",
    },
    weight: 7,
    cooldownWeeks: 16,
    conditions: { all: [] },
    chainId: "tax-filing-chain",
    chainStep: 1,
    choices: [
      {
        id: "file-now",
        labelKey: "stable-life.event.late-tax-filing-notice.choice.file-now",
        timeCost: 2,
        outcomes: [
          {
            outcome: {
              effects: [{ target: "player.needs.stress", operation: "subtract", value: 2, sourceId: "event-late-tax-filing-notice" }],
              rewards: [],
              messages: [{ key: "stable-life.event.late-tax-filing-notice.outcome.filed", visible: true, tone: "neutral" }],
              endsChain: true,
            },
          },
        ],
      },
      {
        id: "put-it-in-a-drawer",
        labelKey: "stable-life.event.late-tax-filing-notice.choice.put-it-in-a-drawer",
        check: { attribute: "luck", difficulty: 40 },
        outcomes: [
          {
            onDegree: ["success", "critical"],
            outcome: {
              effects: [{ target: "player.needs.happiness", operation: "add", value: 3, sourceId: "event-late-tax-filing-notice" }],
              rewards: [],
              messages: [{ key: "stable-life.event.late-tax-filing-notice.outcome.forgotten", visible: true, tone: "absurd" }],
              endsChain: true,
            },
          },
          {
            onDegree: ["failure", "critical_failure"],
            outcome: {
              effects: [{ target: "player.needs.stress", operation: "add", value: 5, sourceId: "event-late-tax-filing-notice" }],
              rewards: [],
              messages: [{ key: "stable-life.event.late-tax-filing-notice.outcome.drawer", visible: true, tone: "negative" }],
              scheduledEvents: [{ eventId: "event-tax-penalty-assessment", inWeeks: 2 }],
              advancesChain: true,
            },
          },
        ],
      },
    ],
    tags: ["chained"],
  },
  {
    id: "event-tax-penalty-assessment",
    category: "bureaucracy",
    title: { key: "stable-life.event.tax-penalty-assessment.title", text: "Penalty Assessment" },
    description: {
      key: "stable-life.event.tax-penalty-assessment.description",
      text: "The tone from two weeks ago becomes a number. The number has a tone.",
    },
    // `weight: 0` — reachable only via the `scheduledEvents` link above, never by random
    // draw. `endOfWeek.ts`'s own `drawable()` comment names this as the intended way to
    // author a schedule-only event; scheduled firing also ignores `conditions` entirely
    // (same file), so the trivial condition below is never actually evaluated for this one.
    weight: 0,
    conditions: { all: [] },
    chainId: "tax-filing-chain",
    chainStep: 2,
    automaticOutcome: {
      effects: [],
      rewards: [{ type: "money", target: "player.finances.cashCents", value: -DOLLARS(45) }],
      messages: [
        { key: "stable-life.event.tax-penalty-assessment.outcome.message", visible: true, tone: "negative" },
      ],
      endsChain: true,
    },
    tags: ["chained"],
  },

  // --- Transportation --------------------------------------------------------------------
  {
    id: "event-bus-fare-increase",
    category: "transportation",
    title: { key: "stable-life.event.bus-fare-increase.title", text: "Fare Goes Up Again" },
    description: {
      key: "stable-life.event.bus-fare-increase.description",
      text: "The board votes on a Tuesday that nobody is allowed to attend. The fare box votes every day after.",
    },
    weight: 12,
    cooldownWeeks: 8,
    conditions: { all: [] },
    automaticOutcome: {
      effects: [
        { target: "player.needs.stress", operation: "add", value: 2, sourceId: "event-bus-fare-increase" },
      ],
      rewards: [{ type: "money", target: "player.finances.cashCents", value: -DOLLARS(5) }],
      messages: [{ key: "stable-life.event.bus-fare-increase.outcome.message", visible: true, tone: "negative" }],
    },
    tags: ["recurring"],
  },
  {
    id: "event-car-breakdown",
    category: "transportation",
    title: { key: "stable-life.event.car-breakdown.title", text: "The Bicycle Objects" },
    description: {
      key: "stable-life.event.car-breakdown.description",
      text: "The chain has come off and lies there, considering its options.",
    },
    weight: 3,
    cooldownWeeks: 8,
    // Re-authored under issue #107 (S16.5): an `exists` over `player.inventory` for an owned
    // vehicle, now that engine W111 makes the quantifier expressible. A `where` over an
    // inventory item sees its `definitionId`, not a category or tag, so this names the
    // catalog's one vehicle item directly rather than a category it does not carry.
    // `stable-life.test.ts` pins this id list to every vehicle in the catalog, so a second
    // vehicle cannot fall outside the gate without failing the build (CP10).
    conditions: {
      exists: { collection: "player.inventory", where: { field: "definitionId", operator: "equals", value: "item-used-bicycle" } },
    },
    choices: [
      {
        id: "pay-the-shop",
        labelKey: "stable-life.event.car-breakdown.choice.pay-the-shop",
        moneyCostCents: DOLLARS(25),
        outcomes: [
          {
            outcome: {
              effects: [{ target: "player.needs.stress", operation: "subtract", value: 2, sourceId: "event-car-breakdown" }],
              rewards: [],
              messages: [{ key: "stable-life.event.car-breakdown.outcome.repaired", visible: true, tone: "neutral" }],
            },
          },
        ],
      },
      {
        id: "walk-for-a-week",
        labelKey: "stable-life.event.car-breakdown.choice.walk-for-a-week",
        outcomes: [
          {
            outcome: {
              effects: [{ target: "player.needs.energy", operation: "subtract", value: 7, sourceId: "event-car-breakdown" }, { target: "player.needs.stress", operation: "add", value: 7, sourceId: "event-car-breakdown" }],
              rewards: [],
              messages: [{ key: "stable-life.event.car-breakdown.outcome.walked", visible: true, tone: "negative" }],
            },
          },
        ],
      },
    ],
    tags: ["world-triggered"],
  },

  // --- Business ----------------------------------------------------------------------
  {
    id: "event-team-morale-day",
    category: "business",
    title: { key: "stable-life.event.team-morale-day.title", text: "Team Morale Day" },
    description: {
      key: "stable-life.event.team-morale-day.description",
      text: "Someone brought a cake. There is a rota for looking at it.",
    },
    weight: 9,
    cooldownWeeks: 8,
    conditions: { all: [] },
    automaticOutcome: {
      effects: [
        { target: "player.needs.happiness", operation: "add", value: 6, sourceId: "event-team-morale-day" },
      ],
      rewards: [],
      messages: [{ key: "stable-life.event.team-morale-day.outcome.message", visible: true, tone: "positive" }],
    },
    tags: ["world-triggered"],
  },
  {
    id: "event-employee-of-the-month",
    category: "business",
    title: { key: "stable-life.event.employee-of-the-month.title", text: "Employee of the Month" },
    description: {
      key: "stable-life.event.employee-of-the-month.description",
      text: "A laminated certificate and a small cash bonus. The lamination is considered the main award.",
    },
    weight: 4,
    unique: true,
    // S16.3 — a third example of the job-held condition.
    conditions: { field: "player.career.currentEmployment", operator: "not_equals", value: undefined },
    automaticOutcome: {
      effects: [
        {
          target: "player.needs.happiness",
          operation: "add",
          value: 10,
          sourceId: "event-employee-of-the-month",
        },
      ],
      rewards: [{ type: "money", target: "player.finances.cashCents", value: DOLLARS(100) }],
      messages: [
        { key: "stable-life.event.employee-of-the-month.outcome.message", visible: true, tone: "positive" },
      ],
    },
    tags: ["unique"],
  },

  // ===================================================================================
  // S21 — the remaining seven `03` §11.1 categories. Same rules as the fifteen above:
  // one §11.2 type tag each, cash as a `Reward` rather than a `Modifier`.
  // ===================================================================================

  // --- Housing -----------------------------------------------------------------------
  {
    id: "event-boiler-gives-up",
    category: "housing",
    title: { key: "stable-life.event.boiler-gives-up.title", text: "The Boiler Gives Up" },
    description: {
      key: "stable-life.event.boiler-gives-up.description",
      text: "It had been making the noise for weeks. The noise has stopped, which is worse. It left no forwarding address. The cold is already in. Heat would chase some of it out.",
    },
    weight: 8,
    cooldownWeeks: 40,
    // Gated on the week: nothing in the engine or this campaign raises `player.housing.damage`,
    // so a damage threshold could never pass.
    conditions: { field: "calendar.currentWeek", operator: "greater_than", value: 8 },
    automaticOutcome: {
      effects: [
        { target: "player.needs.health", operation: "subtract", value: 4, sourceId: "event-boiler-gives-up" },
      ],
      rewards: [],
      messages: [{ key: "stable-life.event.boiler-gives-up.arrival", visible: true, tone: "negative" }],
    },
    choices: [
      {
        id: "call-a-plumber",
        labelKey: "stable-life.event.boiler-gives-up.choice.call-a-plumber",
        moneyCostCents: DOLLARS(120),
        outcomes: [
          {
            outcome: {
              effects: [
                { target: "player.needs.stress", operation: "subtract", value: 2, sourceId: "event-boiler-gives-up" },
                { target: "player.needs.health", operation: "add", value: 4, sourceId: "event-boiler-gives-up" },
              ],
              rewards: [],
              messages: [{ key: "stable-life.event.boiler-gives-up.outcome.repaired", visible: true, tone: "neutral" }],
            },
          },
        ],
      },
      {
        id: "wear-a-coat",
        labelKey: "stable-life.event.boiler-gives-up.choice.wear-a-coat",
        outcomes: [
          {
            outcome: {
              effects: [
                { target: "player.needs.stress", operation: "add", value: 8, sourceId: "event-boiler-gives-up" },
              ],
              rewards: [],
              messages: [{ key: "stable-life.event.boiler-gives-up.outcome.coat", visible: true, tone: "negative" }],
            },
          },
        ],
      },
    ],
    tags: ["conditional"],
  },
  {
    id: "event-landlord-inspection",
    category: "housing",
    title: { key: "stable-life.event.landlord-inspection.title", text: "Routine Inspection" },
    description: {
      key: "stable-life.event.landlord-inspection.description",
      text: "Two days' notice, delivered one day ago. Mrs. Okafor has brought a torch, though it is noon.",
    },
    weight: 7,
    cooldownWeeks: 40,
    // Gated on where and when: nothing raises resentment, so §11.3's "resentment above 50"
    // could never pass. It is the rented room's landlord who inspects.
    conditions: {
      all: [
        { field: "player.housing.definitionId", operator: "equals", value: "housing-rented-room" },
        { field: "calendar.currentWeek", operator: "greater_than", value: 4 },
      ],
    },
    choices: [
      {
        id: "tidy-first",
        labelKey: "stable-life.event.landlord-inspection.choice.tidy-first",
        timeCost: 2,
        outcomes: [
          {
            outcome: {
              effects: [{ target: "player.needs.energy", operation: "subtract", value: 5, sourceId: "event-landlord-inspection" }],
              rewards: [{ type: "relationship", target: "npc-landlord-rented-room", value: 4 }],
              messages: [{ key: "stable-life.event.landlord-inspection.outcome.tidied", visible: true, tone: "positive" }],
            },
          },
        ],
      },
      {
        id: "open-the-door",
        labelKey: "stable-life.event.landlord-inspection.choice.open-the-door",
        outcomes: [
          {
            outcome: {
              effects: [{ target: "player.needs.stress", operation: "add", value: 5, sourceId: "event-landlord-inspection" }],
              rewards: [],
              messages: [{ key: "stable-life.event.landlord-inspection.outcome.as-is", visible: true, tone: "neutral" }],
            },
          },
        ],
      },
    ],
    tags: ["conditional"],
  },
  {
    id: "event-storm-repair-bill",
    category: "housing",
    title: { key: "stable-life.event.storm-repair-bill.title", text: "The Repair Bill" },
    description: {
      key: "stable-life.event.storm-repair-bill.description",
      text: "The roof is fixed. The invoice explains, at length, why it took three weeks. There is a chapter about the roofer's childhood.",
    },
    // Scheduled by `event-storm-damages-roof` only, so no bill arrives without a storm.
    weight: 0,
    conditions: { all: [] },
    chainId: "storm-damage-chain",
    chainStep: 2,
    automaticOutcome: {
      effects: [
        { target: "player.needs.stress", operation: "add", value: 4, sourceId: "event-storm-repair-bill" },
      ],
      rewards: [{ type: "money", target: "player.finances.cashCents", value: -DOLLARS(180) }],
      messages: [
        { key: "stable-life.event.storm-repair-bill.outcome.message", visible: true, tone: "negative" },
      ],
      endsChain: true,
    },
    tags: ["chained"],
  },

  // --- Health ------------------------------------------------------------------------
  {
    id: "event-winter-flu",
    category: "health",
    title: { key: "stable-life.event.winter-flu.title", text: "Winter Flu" },
    description: {
      key: "stable-life.event.winter-flu.description",
      text: "Everyone at work had it. Now it is your turn, and it has brought luggage. It has already helped itself to your health. Bed would win some of that back.",
    },
    weight: 11,
    cooldownWeeks: 12,
    // §11.3 — a plain scalar comparison on a derived need. `player.needs.health` resolves
    // through `resolveEffectiveField`, so this reads the same value the player is shown.
    conditions: { field: "player.needs.health", operator: "less_than", value: 70 },
    automaticOutcome: {
      effects: [
        { target: "player.needs.health", operation: "subtract", value: 10, sourceId: "event-winter-flu" },
        { target: "player.needs.energy", operation: "subtract", value: 4, sourceId: "event-winter-flu" },
      ],
      rewards: [],
      messages: [{ key: "stable-life.event.winter-flu.arrival", visible: true, tone: "negative" }],
    },
    choices: [
      {
        id: "stay-in-bed",
        labelKey: "stable-life.event.winter-flu.choice.stay-in-bed",
        timeCost: 3,
        outcomes: [
          {
            outcome: {
              effects: [
                { target: "player.needs.health", operation: "add", value: 7, sourceId: "event-winter-flu" },
              ],
              rewards: [],
              messages: [{ key: "stable-life.event.winter-flu.outcome.rested", visible: true, tone: "neutral" }],
            },
          },
        ],
      },
      {
        id: "power-through",
        labelKey: "stable-life.event.winter-flu.choice.power-through",
        outcomes: [
          {
            outcome: {
              effects: [
                { target: "player.needs.energy", operation: "subtract", value: 8, sourceId: "event-winter-flu" },
              ],
              rewards: [],
              messages: [{ key: "stable-life.event.winter-flu.outcome.powered-through", visible: true, tone: "negative" }],
            },
          },
        ],
      },
    ],
    tags: ["conditional"],
  },
  {
    id: "event-dental-emergency",
    category: "health",
    title: { key: "stable-life.event.dental-emergency.title", text: "The Tooth Resigns" },
    description: {
      key: "stable-life.event.dental-emergency.description",
      text: "A tooth has handed in its notice after years of quiet service. It already hurts. Treatment would undo the damage, and then some.",
    },
    weight: 4,
    cooldownWeeks: 20,
    conditions: { all: [] },
    automaticOutcome: {
      effects: [
        { target: "player.needs.health", operation: "subtract", value: 6, sourceId: "event-dental-emergency" },
      ],
      rewards: [],
      messages: [{ key: "stable-life.event.dental-emergency.arrival", visible: true, tone: "negative" }],
    },
    choices: [
      {
        id: "pay-for-treatment",
        labelKey: "stable-life.event.dental-emergency.choice.pay-for-treatment",
        timeCost: 2,
        moneyCostCents: DOLLARS(150),
        outcomes: [
          {
            outcome: {
              effects: [
                { target: "player.needs.health", operation: "add", value: 14, sourceId: "event-dental-emergency" },
              ],
              rewards: [],
              messages: [
                { key: "stable-life.event.dental-emergency.outcome.treated", visible: true, tone: "positive" },
              ],
            },
          },
        ],
      },
      {
        id: "endure-it",
        labelKey: "stable-life.event.dental-emergency.choice.endure-it",
        outcomes: [
          {
            outcome: {
              effects: [
                { target: "player.needs.stress", operation: "add", value: 9, sourceId: "event-dental-emergency" },
              ],
              rewards: [],
              messages: [
                { key: "stable-life.event.dental-emergency.outcome.endured", visible: true, tone: "negative" },
              ],
            },
          },
        ],
      },
    ],
    tags: ["player-triggered"],
  },

  // --- Relationships -----------------------------------------------------------------
  {
    id: "event-friend-needs-a-favor",
    category: "relationships",
    title: { key: "stable-life.event.friend-needs-a-favor.title", text: "A Friend Needs a Favor" },
    description: {
      key: "stable-life.event.friend-needs-a-favor.description",
      text: "Priya asks for a Saturday. She has never asked for a whole one, with the afternoon still in it. You already feel bad at the thought of saying no.",
    },
    weight: 9,
    cooldownWeeks: 6,
    // Re-authored under issue #107 (S21.3/S21.5): the asking NPC's own affinity toward the
    // player, as an `exists` over `player.relationships` with a `where` on `npcId` and
    // `affinity`, now that engine W111 makes the quantifier expressible. Replaces the
    // aggregate `player.relationships.length` stand-in this predates.
    conditions: {
      exists: {
        collection: "player.relationships",
        where: {
          all: [
            { field: "npcId", operator: "equals", value: "npc-old-friend" },
            { field: "affinity", operator: "greater_than", value: 0 },
          ],
        },
      },
    },
    automaticOutcome: {
      effects: [
        { target: "player.needs.happiness", operation: "subtract", value: 4, sourceId: "event-friend-needs-a-favor" },
      ],
      rewards: [],
      messages: [{ key: "stable-life.event.friend-needs-a-favor.arrival", visible: true, tone: "negative" }],
    },
    choices: [
      {
        id: "help-out",
        labelKey: "stable-life.event.friend-needs-a-favor.choice.help-out",
        timeCost: 4,
        outcomes: [
          {
            outcome: {
              effects: [
                { target: "player.needs.happiness", operation: "add", value: 11, sourceId: "event-friend-needs-a-favor" },
                { target: "player.needs.energy", operation: "subtract", value: 8, sourceId: "event-friend-needs-a-favor" },
              ],
              rewards: [{ type: "relationship", target: "npc-old-friend", value: 6 }],
              messages: [
                { key: "stable-life.event.friend-needs-a-favor.outcome.helped", visible: true, tone: "positive" },
              ],
            },
          },
        ],
      },
      {
        id: "beg-off",
        labelKey: "stable-life.event.friend-needs-a-favor.choice.beg-off",
        outcomes: [
          {
            outcome: {
              effects: [],
              rewards: [{ type: "relationship", target: "npc-old-friend", value: -4 }],
              messages: [
                { key: "stable-life.event.friend-needs-a-favor.outcome.declined", visible: true, tone: "negative" },
              ],
            },
          },
        ],
      },
    ],
    tags: ["npc-triggered"],
  },
  {
    id: "event-neighbor-borrows-again",
    category: "relationships",
    title: { key: "stable-life.event.neighbor-borrows-again.title", text: "Borrowed, Again" },
    description: {
      key: "stable-life.event.neighbor-borrows-again.description",
      text: "Tomasz needs to borrow something. He has not said what. He has brought a trolley.",
    },
    weight: 8,
    cooldownWeeks: 40,
    // Gated on the week: nothing raises resentment, so §11.3's "resentment above 50" could
    // never pass.
    conditions: { field: "calendar.currentWeek", operator: "greater_than", value: 6 },
    choices: [
      {
        id: "lend-it",
        labelKey: "stable-life.event.neighbor-borrows-again.choice.lend-it",
        outcomes: [
          {
            outcome: {
              effects: [{ target: "player.needs.happiness", operation: "subtract", value: 3, sourceId: "event-neighbor-borrows-again" }],
              rewards: [{ type: "relationship", target: "npc-next-door-neighbor", value: 3 }],
              messages: [{ key: "stable-life.event.neighbor-borrows-again.outcome.lent", visible: true, tone: "neutral" }],
            },
          },
        ],
      },
      {
        id: "refuse",
        labelKey: "stable-life.event.neighbor-borrows-again.choice.refuse",
        outcomes: [
          {
            outcome: {
              effects: [{ target: "player.needs.stress", operation: "add", value: 3, sourceId: "event-neighbor-borrows-again" }],
              rewards: [{ type: "relationship", target: "npc-next-door-neighbor", value: -3 }],
              messages: [{ key: "stable-life.event.neighbor-borrows-again.outcome.refused", visible: true, tone: "neutral" }],
            },
          },
        ],
      },
    ],
    tags: ["repeatable"],
  },

  // --- Education ---------------------------------------------------------------------
  {
    id: "event-tutor-offers-extra-session",
    category: "education",
    title: { key: "stable-life.event.tutor-offers-extra-session.title", text: "An Extra Session" },
    description: {
      key: "stable-life.event.tutor-offers-extra-session.description",
      text: "Mr. Alavi has a free hour and a strong opinion about how you should spend it. He has already drawn it.",
    },
    weight: 7,
    cooldownWeeks: 6,
    // Re-authored under issue #107 (S21.3/S21.5): a course currently in progress, as a
    // `count` over `player.education.enrollments` filtered on `status: "active"`, now that
    // engine W111 makes the filtered quantifier expressible. Replaces the aggregate
    // `player.education.enrollments.length` stand-in this predates, which matched a
    // completed or failed enrollment too (only `withdraw_course` removes an entry).
    conditions: {
      count: {
        collection: "player.education.enrollments",
        where: { field: "status", operator: "equals", value: "active" },
      },
      operator: "greater_than",
      value: 0,
    },
    choices: [
      {
        id: "attend",
        labelKey: "stable-life.event.tutor-offers-extra-session.choice.attend",
        timeCost: 2,
        outcomes: [
          {
            outcome: {
              effects: [{ target: "player.needs.energy", operation: "subtract", value: 5, sourceId: "event-tutor-offers-extra-session" }],
              rewards: [{ type: "relationship", target: "npc-community-college-teacher", value: 4 }],
              messages: [{ key: "stable-life.event.tutor-offers-extra-session.outcome.attended", visible: true, tone: "positive" }],
            },
          },
        ],
      },
      {
        id: "decline",
        labelKey: "stable-life.event.tutor-offers-extra-session.choice.decline",
        outcomes: [
          {
            outcome: {
              effects: [],
              rewards: [],
              messages: [{ key: "stable-life.event.tutor-offers-extra-session.outcome.declined", visible: true, tone: "neutral" }],
            },
          },
        ],
      },
    ],
    tags: ["npc-triggered"],
  },
  {
    id: "event-credential-recognized",
    category: "education",
    title: { key: "stable-life.event.credential-recognized.title", text: "Someone Noticed" },
    description: {
      key: "stable-life.event.credential-recognized.description",
      text: "The equivalency certificate comes up in conversation and, for once, does not have to bring itself up.",
    },
    weight: 6,
    unique: true,
    // `player.education.completedCourseIds` is a `string[]` on `EducationState`, so
    // `contains` resolves against it directly — no collection quantifier needed. This is a
    // *completed*-course condition, which is a different question from the in-progress one
    // `event-tutor-offers-extra-session` had to omit; it is not a substitute for it.
    conditions: {
      field: "player.education.completedCourseIds",
      operator: "contains",
      value: "course-high-school-equivalency",
    },
    automaticOutcome: {
      effects: [
        {
          target: "player.needs.happiness",
          operation: "add",
          value: 9,
          sourceId: "event-credential-recognized",
        },
      ],
      rewards: [],
      messages: [
        { key: "stable-life.event.credential-recognized.outcome.message", visible: true, tone: "positive" },
      ],
    },
    tags: ["unique"],
  },

  // --- Weather -----------------------------------------------------------------------
  {
    id: "event-heatwave",
    category: "weather",
    title: { key: "stable-life.event.heatwave.title", text: "Heatwave" },
    description: {
      key: "stable-life.event.heatwave.description",
      text: "The city holds the heat overnight and gives it back at eight in the morning, with interest.",
    },
    weight: 10,
    cooldownWeeks: 10,
    conditions: { all: [] },
    automaticOutcome: {
      effects: [
        { target: "player.needs.energy", operation: "subtract", value: 7, sourceId: "event-heatwave" },
        { target: "player.needs.stress", operation: "add", value: 3, sourceId: "event-heatwave" },
      ],
      rewards: [],
      messages: [{ key: "stable-life.event.heatwave.outcome.message", visible: true, tone: "negative" }],
    },
    tags: ["recurring"],
  },
  {
    id: "event-storm-damages-roof",
    category: "weather",
    title: { key: "stable-life.event.storm-damages-roof.title", text: "The Storm Finds the Roof" },
    description: {
      key: "stable-life.event.storm-damages-roof.description",
      text: "Wind overnight, and by morning a stain on the ceiling shaped like somewhere you cannot afford to visit.",
    },
    weight: 5,
    cooldownWeeks: 12,
    conditions: { all: [] },
    chainId: "storm-damage-chain",
    chainStep: 1,
    automaticOutcome: {
      effects: [
        { target: "player.needs.stress", operation: "add", value: 6, sourceId: "event-storm-damages-roof" },
      ],
      rewards: [],
      messages: [
        { key: "stable-life.event.storm-damages-roof.outcome.message", visible: true, tone: "negative" },
      ],
      // S21.4 — the id below must name a real event in this same collection.
      scheduledEvents: [{ eventId: "event-storm-repair-bill", inWeeks: 3 }],
      advancesChain: true,
    },
    tags: ["chained"],
  },

  // --- Opportunity -------------------------------------------------------------------
  {
    id: "event-overtime-offered",
    category: "opportunity",
    title: { key: "stable-life.event.overtime-offered.title", text: "Overtime Offered" },
    description: {
      key: "stable-life.event.overtime-offered.description",
      text: "Someone called in sick. Their hours are loose in the building, and they are not good hours.",
    },
    weight: 12,
    cooldownWeeks: 4,
    // The same job-held scalar comparison S16 established — `currentEmployment` compared
    // whole against `undefined`, never walked into, so an unemployed player does not throw.
    conditions: { field: "player.career.currentEmployment", operator: "not_equals", value: undefined },
    choices: [
      {
        id: "take-the-shift",
        labelKey: "stable-life.event.overtime-offered.choice.take-the-shift",
        timeCost: 6,
        outcomes: [
          {
            outcome: {
              effects: [
                { target: "player.needs.energy", operation: "subtract", value: 10, sourceId: "event-overtime-offered" },
                { target: "player.needs.stress", operation: "add", value: 6, sourceId: "event-overtime-offered" },
              ],
              rewards: [{ type: "money", target: "player.finances.cashCents", value: DOLLARS(85) }],
              messages: [
                { key: "stable-life.event.overtime-offered.outcome.took-it", visible: true, tone: "neutral" },
              ],
            },
          },
        ],
      },
      {
        id: "decline-the-shift",
        labelKey: "stable-life.event.overtime-offered.choice.decline-the-shift",
        outcomes: [
          {
            outcome: {
              effects: [],
              rewards: [],
              messages: [
                { key: "stable-life.event.overtime-offered.outcome.declined", visible: true, tone: "neutral" },
              ],
            },
          },
        ],
      },
    ],
    tags: ["player-triggered"],
  },
  {
    id: "event-apartment-viewing-offered",
    category: "opportunity",
    title: { key: "stable-life.event.apartment-viewing-offered.title", text: "A Studio Comes Free" },
    description: {
      key: "stable-life.event.apartment-viewing-offered.description",
      text: "A studio on the next street is between tenants. The last one left to find themselves and took the shelves. It will not be free for long.",
    },
    weight: 6,
    cooldownWeeks: 12,
    conditions: { all: [] },
    automaticOutcome: {
      effects: [
        {
          target: "player.needs.happiness",
          operation: "add",
          value: 3,
          sourceId: "event-apartment-viewing-offered",
        },
      ],
      rewards: [],
      messages: [
        { key: "stable-life.event.apartment-viewing-offered.outcome.message", visible: true, tone: "positive" },
      ],
    },
    // The housing tier this opportunity concerns, carried as a tag: `EventDefinition` has no
    // field for the content a §11.1 "Opportunity" event points at, the same schema gap S20's
    // landlord met when naming its housing tier. The §11.2 type tag is the first entry.
    tags: ["world-triggered", "housing-cheap-studio"],
  },

  // --- Pure absurdity ----------------------------------------------------------------
  {
    id: "event-pigeon-territorial-dispute",
    category: "pure-absurdity",
    title: { key: "stable-life.event.pigeon-territorial-dispute.title", text: "Territorial Dispute" },
    description: {
      key: "stable-life.event.pigeon-territorial-dispute.description",
      text: "A pigeon has decided the bicycle is its bicycle. It has brought documentation and a smaller pigeon to hold it.",
    },
    weight: 3,
    cooldownWeeks: 8,
    conditions: {
      exists: { collection: "player.inventory", where: { field: "definitionId", operator: "equals", value: "item-used-bicycle" } },
    },
    choices: [
      {
        id: "negotiate",
        labelKey: "stable-life.event.pigeon-territorial-dispute.choice.negotiate",
        timeCost: 1,
        outcomes: [
          {
            outcome: {
              effects: [{ target: "player.needs.happiness", operation: "add", value: 4, sourceId: "event-pigeon-territorial-dispute" }],
              rewards: [],
              messages: [{ key: "stable-life.event.pigeon-territorial-dispute.outcome.negotiated", visible: true, tone: "absurd" }],
            },
          },
        ],
      },
      {
        id: "concede",
        labelKey: "stable-life.event.pigeon-territorial-dispute.choice.concede",
        outcomes: [
          {
            outcome: {
              effects: [{ target: "player.needs.stress", operation: "add", value: 2, sourceId: "event-pigeon-territorial-dispute" }],
              rewards: [],
              messages: [{ key: "stable-life.event.pigeon-territorial-dispute.outcome.conceded", visible: true, tone: "absurd" }],
            },
          },
        ],
      },
    ],
    tags: ["repeatable"],
  },
  {
    id: "event-neon-sign-misunderstanding",
    category: "pure-absurdity",
    title: { key: "stable-life.event.neon-sign-misunderstanding.title", text: "A Municipal Misunderstanding" },
    description: {
      key: "stable-life.event.neon-sign-misunderstanding.description",
      text: "The neon sign in the window has been mistaken for a business. A form has been sent, addressed to the sign.",
    },
    weight: 2,
    unique: true,
    conditions: {
      exists: { collection: "player.inventory", where: { field: "definitionId", operator: "equals", value: "item-novelty-neon-sign" } },
    },
    automaticOutcome: {
      effects: [
        {
          target: "player.needs.stress",
          operation: "add",
          value: 4,
          sourceId: "event-neon-sign-misunderstanding",
        },
        {
          target: "player.needs.happiness",
          operation: "add",
          value: 6,
          sourceId: "event-neon-sign-misunderstanding",
        },
      ],
      rewards: [],
      messages: [
        { key: "stable-life.event.neon-sign-misunderstanding.outcome.message", visible: true, tone: "absurd" },
      ],
    },
    tags: ["unique"],
  },
];

/**
 * §16.3's completion requirements. `highestTierAchieved` is a string, so "skilled or better"
 * is authored as the explicit set rather than an ordering comparison — the tier union has no
 * numeric rank the evaluator could compare against. Credentials have the same non-numeric
 * representation, so "certificate or better" is likewise the explicit set Engine #500 made
 * queryable.
 *
 * **One goal, deliberately.** A goal that is still active keeps the game from resolving, so a
 * scenario holding four would require all four. The other three are achievements below.
 */
const goals: SimulationCampaignSource["goals"] = [
  {
    id: "goal-stable-life",
    label: { key: "stable-life.goal.stable-life.label", text: "A Stable Life" },
    description: {
      key: "stable-life.goal.stable-life.description",
      text: "Two thousand dollars, a certificate, skilled work, sixty happiness, sixty health, and nothing overdue. Twelve months.",
    },
    category: "scenario",
    conditions: {
      all: [
        { field: "player.finances.cashAndSavingsCents", operator: "greater_or_equal", value: DOLLARS(2000) },
        {
          any: [
            { field: "player.career.highestTierAchieved", operator: "equals", value: "skilled" },
            { field: "player.career.highestTierAchieved", operator: "equals", value: "professional" },
            { field: "player.career.highestTierAchieved", operator: "equals", value: "senior" },
          ],
        },
        {
          exists: {
            collection: "player.education.credentials",
            where: {
              field: "level",
              operator: "in",
              value: ["certificate", "diploma", "degree", "postgraduate"],
            },
          },
        },
        { field: "player.needs.happiness", operator: "greater_or_equal", value: 60 },
        { field: "player.needs.health", operator: "greater_or_equal", value: 60 },
        // Rent arrears live on the housing record; `finances.overdueBalanceCents` is never written.
        { field: "player.housing.overdueRentCents", operator: "equals", value: 0 },
        // Borrowed money is not a cash reserve.
        { field: "player.finances.debtCents", operator: "equals", value: 0 },
      ],
    },
    failureConditions: {
      any: [
        { field: "player.housing.evictionStage", operator: "equals", value: "evicted" },
        { field: "player.needs.health", operator: "less_or_equal", value: 0 },
      ],
    },
  },
];

/** `design/40-initial-release.md` §4: milestones that do not decide the game. */
const achievements: SimulationCampaignSource["achievements"] = [
  {
    id: "achievement-financial-cushion",
    name: { key: "stable-life.achievement.financial-cushion.name", text: "Financially Less Concerning" },
    description: { key: "stable-life.achievement.financial-cushion.description", text: "Held five hundred dollars at the end of a week. Nothing took it. Several things looked." },
    condition: { field: "player.finances.cashAndSavingsCents", operator: "greater_or_equal", value: DOLLARS(500) },
    hidden: false,
    scope: "profile",
  },
  {
    id: "achievement-career-advancement",
    name: { key: "stable-life.achievement.career-advancement.name", text: "They Seem To Like You" },
    description: { key: "stable-life.achievement.career-advancement.description", text: "Reached professional work, or better." },
    condition: {
      any: [
        { field: "player.career.highestTierAchieved", operator: "equals", value: "professional" },
        { field: "player.career.highestTierAchieved", operator: "equals", value: "senior" },
      ],
    },
    hidden: false,
    scope: "profile",
  },
  {
    id: "achievement-certified-professional",
    name: { key: "stable-life.achievement.certified-professional.name", text: "Frame Sold Separately" },
    description: { key: "stable-life.achievement.certified-professional.description", text: "Finished the entry IT certification. The certificate seems relieved." },
    condition: {
      field: "player.education.completedCourseIds",
      operator: "contains",
      value: "course-professional-certification-it",
    },
    hidden: false,
    scope: "profile",
  },
];

/** `02-narrative-voice.md`, *Random Weekly News*: one a week, no gameplay effect. The stranger
 *  ones wait for `world.strangeness` to rise. */
const headlines: SimulationCampaignSource["headlines"] = [
  {
    id: "headline-meeting",
    text: { key: "stable-life.headline.meeting", text: "Meeting Concludes Early; Attendees Held for Questioning" },
    tags: [],
  },
  {
    id: "headline-rent",
    text: { key: "stable-life.headline.rent", text: "Rents Described as Stable by People Who Collect Them" },
    tags: [],
  },
  {
    id: "headline-bus",
    text: { key: "stable-life.headline.bus", text: "Bus Arrives On Time, Passengers Refuse to Board on Principle" },
    tags: [],
  },
  {
    id: "headline-study",
    text: { key: "stable-life.headline.study", text: "Study Finds Most Studies Were Also Very Tired" },
    tags: [],
  },
  {
    id: "headline-queue",
    text: { key: "stable-life.headline.queue", text: "Department of Forms Opens Queue for Queue Applications" },
    tags: [],
  },
  {
    id: "headline-diner",
    text: { key: "stable-life.headline.diner", text: "Diner Soup Celebrates Eleventh Consecutive Day, Asks for Privacy" },
    tags: [],
  },
  {
    id: "headline-bank",
    text: { key: "stable-life.headline.bank", text: "Bank Unveils Self-Service Fee; Customers Now Charge Themselves" },
    tags: [],
  },
  {
    id: "headline-weather",
    text: { key: "stable-life.headline.weather", text: "Weather to Continue; Goose Seen Holding Umbrella Nobody Gave It" },
    tags: [],
  },
  {
    id: "headline-work",
    text: { key: "stable-life.headline.work", text: "Area Employer Seeks Entry-Level Candidate With Nine Years of Entering" },
    tags: [],
  },
  {
    id: "headline-neighbour",
    text: { key: "stable-life.headline.neighbour", text: "Neighbor Returns Borrowed Item; Item Has Changed, Say Family" },
    tags: [],
  },
  {
    id: "headline-council",
    text: { key: "stable-life.headline.council", text: "Council Approves Plan to Discuss Approving Plans; Plan Disputes This" },
    tags: [],
  },
  {
    id: "headline-grocer",
    text: { key: "stable-life.headline.grocer", text: "Bargain Groceries Now Nine Percent More Bargain Than Grocery" },
    tags: [],
  },
  {
    id: "headline-pigeon",
    text: { key: "stable-life.headline.pigeon", text: "Pigeon Files for Planning Permission, Gets It Before You Would" },
    minStrangeness: 20,
    tags: [],
  },
  {
    id: "headline-form",
    text: { key: "stable-life.headline.form", text: "Form B-17 Sighted Near Community College; Do Not Approach or Complete" },
    minStrangeness: 20,
    tags: [],
  },
  {
    id: "headline-stairs",
    text: { key: "stable-life.headline.stairs", text: "Staircase Adds Extra Step, Cites Personal Growth" },
    minStrangeness: 40,
    tags: [],
  },
  {
    id: "headline-goose",
    text: { key: "stable-life.headline.goose", text: "Goose Declines to Comment, Again, From Larger Office" },
    minStrangeness: 40,
    tags: [],
  },
];

/**
 * §16.3 — twelve months to establish a stable life. `startingBackgroundIds` names
 * `background-kitchen-hand` (S23.3): of S22's three, it is the one whose
 * `startingCashModifierCents` is `0` (`initial.ts` sums every listed background's modifier
 * into `scenario.startingCashCents`), so the player's starting cash is §16.3's figure exactly.
 * That figure covers the two rents and the food that fall due before a first wage. `startingInventory` is §16.3's "one week of food"
 * (`item-groceries-poor`, matching the scenario's tight-budget framing over the pricier
 * `item-groceries-basic`) plus one of "minimal possessions" (`item-secondhand-coat`), both
 * from S19's items.
 */
const scenarios: SimulationCampaignSource["scenarios"] = [
  {
    id: STABLE_LIFE_SCENARIO_ID,
    name: { key: "stable-life.scenario.name", text: "Stable Life" },
    description: {
      key: "stable-life.scenario.description",
      text: "Three hundred and fifty dollars, no job, basic education, a rented room, one week of food, and fifty-two weeks.",
    },
    startingBackgroundIds: ["background-kitchen-hand"],
    startingCashCents: DOLLARS(350),
    startingHousingId: "housing-rented-room",
    startingLocationId: "home",
    startingInventory: [
      { definitionId: "item-groceries-poor", quantity: 1 },
      { definitionId: "item-secondhand-coat", quantity: 1 },
    ],
    goalIds: ["goal-stable-life"],
    weekLimit: 52,
    mode: "challenge",
    goalFailurePrecedence: "goals_win",
  },
];

/** One difficulty, carrying no modifiers — the baseline the §16.4 numbers already describe.
 *  Harder and easier settings are a balance decision and are not invented here. */
const difficulties: SimulationCampaignSource["difficulties"] = [
  {
    id: "difficulty-standard",
    label: { key: "stable-life.difficulty.standard.label", text: "Standard" },
    economyModifiers: [],
    needDriftModifiers: [],
    checkDifficultyOffset: 0,
    rivalInformationAccess: "standard",
    rivalStartingAdvantages: [],
  },
];

/**
 * §3.1/§3.4 — three traits, each granted by exactly one background below (S22.4). Every
 * `effects` entry targets a writable `Modifier` field (§10.2's restriction, the same one
 * `items` and `events` are bound by) since `validateModifiers` accepts nothing else; a trait's
 * effects apply as a permanent `StatusEffect` while the trait is possessed (`04` §5.4.3), not
 * a one-off. `trait-thick-skinned` and `trait-perfectionist` name each other in
 * `conflictsWith` — a corpus-plausible pairing (unbothered vs. anxious about small errors),
 * not a mechanic this slice's acceptance criteria require.
 */
const traits: SimulationCampaignSource["traits"] = [
  {
    id: "trait-thick-skinned",
    name: { key: "stable-life.trait.thick-skinned.name", text: "Thick-Skinned" },
    description: {
      key: "stable-life.trait.thick-skinned.description",
      text: "Bad days roll off. A useful trait, in a scenario built almost entirely from bad days.",
    },
    effects: [{ target: "player.needs.stress", operation: "subtract", value: 2, sourceId: "trait-thick-skinned" }],
    conflictsWith: ["trait-perfectionist"],
  },
  {
    id: "trait-organized",
    name: { key: "stable-life.trait.organized.name", text: "Organized" },
    description: {
      key: "stable-life.trait.organized.description",
      text: "Everything has a place, including the week itself, which has been told to stay there.",
    },
    effects: [
      { target: "calendar.committedTimeUnits", operation: "subtract", value: 1, sourceId: "trait-organized" },
    ],
    conflictsWith: [],
  },
  {
    id: "trait-perfectionist",
    name: { key: "stable-life.trait.perfectionist.name", text: "Perfectionist" },
    description: {
      key: "stable-life.trait.perfectionist.description",
      text: "Careful work, and a running commentary on everything not yet careful enough.",
    },
    effects: [
      { target: "player.attributes.discipline", operation: "add", value: 3, sourceId: "trait-perfectionist" },
      { target: "player.needs.stress", operation: "add", value: 2, sourceId: "trait-perfectionist" },
    ],
    conflictsWith: ["trait-thick-skinned"],
  },
];

/**
 * §3.1/§16.1 — the three starting backgrounds, one per career path S15 authored
 * (food-service, clerical, retail's own path stays unclaimed — an eight-job budget across
 * three paths does not stretch to a fourth background), each granted its path's early skill
 * per §3.5 and one trait from above. §3.4's seven `AttributeState` fields (`03` §3.1's mirror
 * of the type) are set on every entry; none differs enough to matter mechanically, since §3.4
 * says attributes "should not increase through trivial repetition" and a background is a
 * one-time grant, not a repeated action. `startingCredentials` and `startingSkills` are what
 * S22.2 differentiates the three on.
 */
const backgrounds: SimulationCampaignSource["backgrounds"] = [
  {
    id: "background-kitchen-hand",
    name: { key: "stable-life.background.kitchen-hand.name", text: "Kitchen Hand" },
    description: {
      key: "stable-life.background.kitchen-hand.description",
      text: "A run of short-order jobs, none of them long enough to learn which drawer had the spoons.",
    },
    startingAttributes: {
      intelligence: 40, discipline: 45, charisma: 40, creativity: 35, resilience: 55, wisdom: 35, luck: 20,
    },
    startingSkills: { cooking: 15 },
    startingCredentials: ["none"],
    startingTraits: ["trait-thick-skinned"],
    startingCashModifierCents: 0,
  },
  {
    id: "background-office-temp",
    name: { key: "stable-life.background.office-temp.name", text: "Office Temp" },
    description: {
      key: "stable-life.background.office-temp.description",
      text: "Two years of filling in for whoever was out. Some of them came back to find you were them.",
    },
    startingAttributes: {
      intelligence: 45, discipline: 55, charisma: 40, creativity: 35, resilience: 40, wisdom: 40, luck: 20,
    },
    startingSkills: { programming: 10 },
    startingCredentials: ["school"],
    startingTraits: ["trait-organized"],
    startingCashModifierCents: DOLLARS(20),
  },
  {
    id: "background-overqualified-graduate",
    name: { key: "stable-life.background.overqualified-graduate.name", text: "Overqualified Graduate" },
    description: {
      key: "stable-life.background.overqualified-graduate.description",
      text: "A certificate, a debt that attended every lecture, and a job market that has not read either.",
    },
    startingAttributes: {
      intelligence: 55, discipline: 45, charisma: 40, creativity: 45, resilience: 35, wisdom: 40, luck: 20,
    },
    startingSkills: { management: 10 },
    startingCredentials: ["certificate"],
    startingTraits: ["trait-perfectionist"],
    startingCashModifierCents: -DOLLARS(50),
  },
];

/** §2.3 — offers that stand for a fortnight. Accepting is free; refusing is always possible. */
const opportunities: SimulationCampaignSource["opportunities"] = [
  {
    id: "opportunity-cook-wanted",
    kind: "job_offer",
    targetId: "job-line-cook",
    name: { key: "stable-life.opportunity.cook-wanted.name", text: "The Cook Has Left (you become a Line Cook)" },
    description: { key: "stable-life.opportunity.cook-wanted.description", text: "The diner needs a line cook by Monday. Your qualification is that you are already in the building." },
    durationWeeks: 2,
    weight: 1,
    conditions: { field: "player.career.currentEmployment.jobId", operator: "equals", value: "job-dishwasher" },
    contested: false,
    tags: [],
  },
  {
    id: "opportunity-systems-wanted",
    kind: "job_offer",
    targetId: "job-systems-administrator",
    name: { key: "stable-life.opportunity.systems-wanted.name", text: "Someone Must Restart It (you become Administrator of Systems, Some of Them Known)" },
    description: { key: "stable-life.opportunity.systems-wanted.description", text: "The Civic Data Office has lost the person who knew where the switch was. The switch is not helping." },
    durationWeeks: 2,
    weight: 1,
    conditions: { field: "player.career.currentEmployment.jobId", operator: "equals", value: "job-data-entry-clerk" },
    requirements: [uniformRequirement],
    contested: false,
    tags: [],
  },
  {
    id: "opportunity-market-stall",
    kind: "social",
    targetId: "npc-old-friend",
    name: { key: "stable-life.opportunity.market-stall.name", text: "A Table at the Weekend Market" },
    description: { key: "stable-life.opportunity.market-stall.description", text: "Someone cannot use their stall. You have things. Some of the things have been hoping for this." },
    durationWeeks: 2,
    weight: 3,
    acceptRewards: [{ type: "money", target: "player.finances.cashCents", value: DOLLARS(40) }],
    contested: false,
    tags: [],
  },
  {
    id: "opportunity-focus-group",
    kind: "social",
    targetId: "npc-forms-clerk",
    name: { key: "stable-life.opportunity.focus-group.name", text: "Focus Group" },
    description: { key: "stable-life.opportunity.focus-group.description", text: "The Department would like your opinion on a form. It pays, which suggests the form is very bad." },
    durationWeeks: 2,
    weight: 2,
    acceptRewards: [{ type: "money", target: "player.finances.cashCents", value: DOLLARS(60) }],
    contested: false,
    tags: [],
  },
  {
    id: "opportunity-neighbor-errand",
    kind: "social",
    targetId: "npc-next-door-neighbor",
    name: { key: "stable-life.opportunity.neighbor-errand.name", text: "Tomasz Needs a Hand (Tomasz thinks more of you: +5)" },
    description: { key: "stable-life.opportunity.neighbor-errand.description", text: "It is one sofa and four flights of stairs. He describes this as a small thing. The sofa disagrees." },
    durationWeeks: 2,
    weight: 3,
    acceptRewards: [
      { type: "money", target: "player.finances.cashCents", value: DOLLARS(25) },
      { type: "relationship", target: "npc-next-door-neighbor", value: 5 },
    ],
    contested: false,
    tags: [],
  },
];

export const stableLifeSource: SimulationCampaignSource = {
  description: {
    key: "stable-life.campaign.description",
    text: "Goose in the Bus Lane — the Stable Life scenario. Fifty-two weeks to turn three hundred and fifty dollars and a rented room into something that survives a bad month. There is a goose. It is doing fine.",
  },

  jobs,
  courses,
  housing,
  items,
  events,
  // Both chains belong to this life and cannot follow the player into the next one — the
  // eviction-ladder case in `04-engine-specification.md` §5.3.2, not the goose.
  eventChains: [
    { id: "tax-filing-chain", scope: "game" },
    { id: "storm-damage-chain", scope: "game" },
  ],
  npcs,
  goals,
  scenarios,
  difficulties,
  // Engine W101 made both required. Goose in the Bus Lane authors no projects or
  // businesses yet, so both are empty — the same declaration the engine's own
  // simulation campaigns make.
  projects: [],
  businesses: [],
  opportunities,
  achievements,
  headlines,
  employers,
  locations,
  backgrounds,
  traits,
  skills,

  scenarioId: STABLE_LIFE_SCENARIO_ID,
  goalFailurePrecedence: "goals_win",

  emptyPlanPolicy: "permit",
  attendanceTracking: { windowWeeks: 4 },
  // `03` §3.3.
  needDriftPerWeek: { health: 0, energy: -10, happiness: -2, satiety: -25, stress: -2 },
  // `03` §2.2.
  actionTimeCosts: { rest: 1, study: 1, search_for_work: 1, apply_for_job: 1, exercise: 1, socialize: 1 },
  needThresholds: [
    { need: "satiety", atOrBelow: 0, needDeltas: { health: -8 } },
    { need: "energy", atOrBelow: 0, committedTimeUnits: 7 },
    { need: "stress", atOrAbove: 80, needDeltas: { health: -4, happiness: -4 } },
    { need: "happiness", atOrBelow: 19, needDeltas: { stress: 5 } },
  ],
  employmentRules: { commitsTime: true, payRequiresAttendance: true, allowJobChange: true, enforceTermination: true },
  eventEffects: "once",
  performanceRules: "factors",
  // Once in eight weeks, won or lost, and never past 15% above the job's own wage.
  raises: { waitWeeks: 8, ceilingBasisPoints: 1500, charismaPercent: 50, performancePercent: 50 },
  rentShortfall: "arrears",
  corrections: "apply",
  // Enough to reach Home from anywhere and rest.
  minimumFreeTimeUnits: 3,
  checks: "roll",
  rewards: "all",
  planValidation: "strict",
  housingEffects: "weekly",
  traitEffects: "apply",
  // One per cent a week. Provisional, like the rest of §16.4.
  debtInterestBasisPointsPerWeek: 100,
  // The bank lends against pay actually received: half of the last four weeks' wages, less what is
  // already owed, and nothing to someone with none.
  borrowing: { payWeeks: 4, percentOfPay: 50 },
  // No location lists `eat`, so food is bought; `rest` is listed at Home.
  locationGatedActions: ["eat", "rest"],

  sceneTemplate: {
    key: "stable-life.scene",
    text: "Week {week}. {location}.",
  },
  actionLabels: {
    planAdd: { key: "stable-life.action.plan-add", text: "Plan" },
    planRemove: { key: "stable-life.action.plan-remove", text: "Unplan" },
    planClear: { key: "stable-life.action.plan-clear", text: "Clear the week" },
    endWeek: { key: "stable-life.action.end-week", text: "End the week" },
  },
};

const CAMPAIGN_TITLE = {
  key: "stable-life.campaign.title",
  text: "Goose in the Bus Lane — Stable Life",
};

/**
 * The catalog card that travels with the published campaign. `contentNotice` says plainly
 * that this is a seed — a player reaching it from a catalog should not be told it is the
 * game while any of its required content collections is empty.
 *
 * It names what is *missing* rather than enumerating what is authored, and that is a
 * staleness decision rather than a style one. An enumeration has to be revised by every
 * slice that fills a collection, and was not: it read "15 of 30 random events" through four
 * merged slices after all 30 were written, in the one sentence a host shows a player before
 * loading. The set of empty collections only ever shrinks, `stable-life.test.ts` already
 * asserts exactly what is in it, and this sentence is checked against that same set.
 */
/**
 * Carries a `0.1.0` save into this version. `0.2.0` keeps only `goal-stable-life`; the other three
 * goals are now achievements. Every other id is unchanged, which the `require` steps hold to.
 */
export const stableLifeMigration = {
  fromVersion: "0.1.0",
  steps: [
    {
      op: "remove" as const,
      domain: "goal" as const,
      ids: ["goal-financial-cushion", "goal-career-advancement", "goal-certified-professional"],
    },
    ...(["goal", "job", "course", "housing", "item", "event"] as const).map((domain) => ({
      op: "require" as const,
      domain,
    })),
  ],
};

export const stableLifeCatalog = {
  title: "Goose in the Bus Lane — Stable Life",
  description:
    "Fifty-two weeks to turn three hundred and fifty dollars and a rented room into something that survives a bad month.",
  duration: "52 weeks",
  contentNotice:
    "In development. Projects and businesses are not yet written; the rest of the scenario is authored.",
  featured: false,
  hidden: true,
} as const;

/** Stable Life as published, or a variant of it under another id and title. */
export function buildStableLifeVariant(
  id: string,
  title: { key: string; text: string },
  source: SimulationCampaignSource,
  extraText: readonly { key: string; text: string }[] = [],
): CommandResult<BuiltCampaign> {
  const { content, authoredText } = buildSimulationCampaign(source);
  const campaign: Campaign = {
    id,
    kindId: "simulation",
    version: STABLE_LIFE_CAMPAIGN_VERSION,
    titleKey: title.key,
    content,
  };
  return buildCampaign(
    campaign,
    [title, DEB_DOUBLE_SHIFT_MEMORY, PRIYA_KNOWN_BEFORE_MEMORY, ...NESTED_TEXT, ...extraText, ...authoredText],
  );
}

export function buildStableLifeCampaign(): CommandResult<BuiltCampaign> {
  return buildStableLifeVariant(STABLE_LIFE_CAMPAIGN_ID, CAMPAIGN_TITLE, stableLifeSource);
}
