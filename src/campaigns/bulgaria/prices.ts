/**
 * Culture: what things cost and pay in contemporary Sofia, in euro cents. Every money field of
 * Stable Life has a row here, keyed by where it sits in the campaign; `bulgaria.test.ts` fails when
 * one is missing, so no amount stays in dollars by accident. Sources and what is only an estimate:
 * `SOURCES.md`.
 */

const EUR = (amount: number): number => Math.round(amount * 100);

const JOB = (id: string) => `jobs.${id}.compensation.baseWeeklyPayCents`;
const COURSE = (id: string) => `courses.${id}.tuitionCents`;
const ITEM = (id: string, field = "purchasePriceCents") => `items.item-${id}.${field}`;
const RESALE = (id: string) => ITEM(id, "baseResaleValueCents");
const REWARD = (id: string) => `events.event-${id}.automaticOutcome.rewards.0.value`;
const CHOICE = (event: string, choice: string) => `events.event-${event}.choices.${choice}.moneyCostCents`;

/** Weekly take-home pay by tier. Part-time is 55% of entry, as in Stable Life. */
const ENTRY = EUR(150);
const SKILLED = EUR(250);
const PROFESSIONAL = EUR(380);
const SENIOR = EUR(580);
const PART_TIME = EUR(82.5);

/** Rent, utilities, transport and the money down, per home. */
const HOMES: Record<string, [number, number, number, number]> = {
  "housing-rented-room": [60, 10, 6, 0],
  "housing-cheap-studio": [110, 20, 6, 110],
  "housing-decent-apartment": [170, 26, 6, 300],
  "housing-house": [275, 45, 6, 600],
};

/** Price, then what it sells for second-hand. */
const ITEMS: Record<string, [number, number]> = {
  "groceries-basic": [45, 0],
  "groceries-poor": [28, 0],
  "work-uniform": [35, 6],
  "secondhand-coat": [20, 4],
  "secondhand-mattress": [60, 10],
  "folding-desk": [30, 5],
  "threadbare-sofa": [80, 12],
  microwave: [50, 9],
  "washing-machine": [180, 45],
  "basic-computer": [250, 70],
  "prepaid-phone": [35, 8],
  "used-bicycle": [120, 40],
  "basic-toolkit": [35, 10],
  "sewing-kit": [8, 1.5],
  "first-aid-kit": [14, 0],
  "otc-medicine": [9, 0],
  "paperback-novel": [8, 2],
  "secondhand-guitar": [60, 20],
  "impulse-espresso-machine": [90, 25],
  "novelty-neon-sign": [35, 8],
};

export const STARTING_CASH = EUR(250);
export const GOAL_SAVINGS = EUR(1500);
export const CUSHION = EUR(350);

/** What the event choices cost. The English text prints these same numbers. */
export const CHOICE_COSTS = {
  replaceFridge: EUR(30),
  fixMicrowave: EUR(15),
  buySale: EUR(15),
  repairShop: EUR(15),
  plumber: EUR(60),
  dentist: EUR(70),
} as const;

export const BULGARIA_PRICES: Readonly<Record<string, number>> = {
  [JOB("job-dishwasher")]: ENTRY,
  [JOB("job-line-cook")]: SKILLED,
  [JOB("job-shift-supervisor")]: PROFESSIONAL,
  [JOB("job-data-entry-clerk")]: ENTRY,
  [JOB("job-systems-administrator")]: SKILLED,
  [JOB("job-infrastructure-engineer")]: PROFESSIONAL,
  [JOB("job-wifi-scapegoat")]: SENIOR,
  [JOB("job-dishwasher-part-time")]: PART_TIME,
  [JOB("job-data-entry-clerk-part-time")]: PART_TIME,
  [JOB("job-retail-associate")]: ENTRY,

  [COURSE("course-high-school-equivalency")]: EUR(150),
  [COURSE("course-night-class-supervision")]: EUR(150),
  [COURSE("course-vocational-certificate-culinary")]: EUR(600),
  [COURSE("course-professional-certification-it")]: EUR(700),
  [COURSE("course-university-degree-module-management")]: EUR(1000),
  [COURSE("course-questionable-motivational-seminar")]: EUR(1000),

  ...Object.fromEntries(Object.entries(HOMES).flatMap(([id, [rent, utilities, transport, upfront]]) => [
    [`housing.${id}.weeklyCostCents`, EUR(rent)],
    [`housing.${id}.utilitiesCents`, EUR(utilities)],
    [`housing.${id}.transportCents`, EUR(transport)],
    [`housing.${id}.upfrontCostCents`, EUR(upfront)],
  ])),

  ...Object.fromEntries(Object.entries(ITEMS).flatMap(([id, [price, resale]]) => [
    [ITEM(id), EUR(price)],
    [RESALE(id), EUR(resale)],
  ])),
  [ITEM("used-bicycle", "weeklyCostCents")]: EUR(1.5),
  "items.item-used-bicycle.maintenanceRules.0.costCents": EUR(10),

  [REWARD("shift-schedule-cut")]: -EUR(30),
  [REWARD("surprise-bonus")]: EUR(35),
  [REWARD("inflation-adjustment")]: -EUR(10),
  "events.event-hardship-relief-payment.conditions.value": EUR(35),
  [REWARD("hardship-relief-payment")]: EUR(55),
  [CHOICE("appliance-breaks", "replace-it")]: CHOICE_COSTS.replaceFridge,
  [CHOICE("microwave-objects", "get-it-fixed")]: CHOICE_COSTS.fixMicrowave,
  [CHOICE("limited-time-sale", "buy-now")]: CHOICE_COSTS.buySale,
  "events.event-pickpocketed.conditions.value": 0,
  [REWARD("pickpocketed")]: -EUR(15),
  "events.event-pickpocketed.choices.report-it.outcomes.0.outcome.rewards.0.value": EUR(9),
  "events.event-pickpocketed.choices.report-it.outcomes.0.outcome.rewards.0.parameters.keepCents": EUR(6),
  [REWARD("mugging-attempt")]: -EUR(20),
  "events.event-mugging-attempt.choices.run-away.outcomes.0.outcome.rewards.0.value": EUR(20),
  [REWARD("tax-penalty-assessment")]: -EUR(35),
  [REWARD("bus-fare-increase")]: -EUR(4),
  [CHOICE("car-breakdown", "pay-the-shop")]: CHOICE_COSTS.repairShop,
  [REWARD("employee-of-the-month")]: EUR(60),
  [CHOICE("boiler-gives-up", "call-a-plumber")]: CHOICE_COSTS.plumber,
  [REWARD("storm-repair-bill")]: -EUR(110),
  [CHOICE("dental-emergency", "pay-for-treatment")]: CHOICE_COSTS.dentist,
  "events.event-overtime-offered.choices.take-the-shift.outcomes.0.outcome.rewards.0.value": EUR(55),

  "goals.goal-stable-life.conditions.all.0.value": GOAL_SAVINGS,
  // "Nothing overdue": these stay at zero in every currency.
  "goals.goal-stable-life.conditions.all.5.value": 0,
  "goals.goal-stable-life.conditions.all.6.value": 0,
  "scenarios.scenario-stable-life.startingCashCents": STARTING_CASH,
  "opportunities.opportunity-market-stall.acceptRewards.0.value": EUR(30),
  "opportunities.opportunity-focus-group.acceptRewards.0.value": EUR(40),
  "opportunities.opportunity-neighbor-errand.acceptRewards.0.value": EUR(15),
  "achievements.achievement-financial-cushion.condition.value": CUSHION,
  "backgrounds.background-kitchen-hand.startingCashModifierCents": 0,
  "backgrounds.background-office-temp.startingCashModifierCents": EUR(15),
  "backgrounds.background-overqualified-graduate.startingCashModifierCents": -EUR(35),
};
