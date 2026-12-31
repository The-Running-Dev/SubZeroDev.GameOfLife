/**
 * Classic mode (design 03 §13.3): Stable Life raced against a rival. Each campaign here is
 * Stable Life with one difficulty and one rival personality, chosen separately, so there is a
 * campaign for each pair. The rival plays by the player's rules; the difficulty's `rivalStartingAdvantages` are the only
 * thing it is given that the player is not.
 */

import type { SimulationCampaignSource } from "@the-running-dev/game-engine/authoring";
import type { BuiltCampaign, CommandResult } from "@the-running-dev/game-engine";

import { buildStableLifeVariant, stableLifeCatalog, stableLifeSource } from "./stable-life.js";

export const RIVAL_ID = "rival";

export type ClassicDifficulty = "standard" | "hard";
/** An engine personality: `steady` saves and studies, `climber` holds the full-time job. */
export type ClassicPersonality = "steady" | "climber";

const HARD: SimulationCampaignSource["difficulties"][number] = {
  id: "difficulty-hard",
  label: { key: "stable-life.difficulty.hard.label", text: "Hard" },
  economyModifiers: [],
  needDriftModifiers: [],
  checkDifficultyOffset: 0,
  rivalInformationAccess: "standard",
  // What the rival arrives knowing. It gets no money, time or exemption.
  rivalStartingAdvantages: [
    { target: "player.skills.cooking", operation: "add", value: 30, sourceId: "difficulty-hard" },
    { target: "player.skills.programming", operation: "add", value: 30, sourceId: "difficulty-hard" },
    { target: "player.attributes.discipline", operation: "add", value: 30, sourceId: "difficulty-hard" },
  ],
};

const DIFFICULTIES: Record<ClassicDifficulty, { id: string; name: string }> = {
  standard: { id: "difficulty-standard", name: "Standard" },
  hard: { id: "difficulty-hard", name: "Hard" },
};

/** The home worth fighting over. A rented room and a studio stay open to both. */
const PREMIUM_HOUSING = ["housing-decent-apartment", "housing-house"];

/** Classic asks less for the apartment than Stable Life does alone ($219 a week, not $260), so
 *  that the race for it is one on Standard too. */
const APARTMENT_RENT_CENTS = 21_900;

export const CLASSIC_HOUSING: SimulationCampaignSource["housing"] = stableLifeSource.housing.map((home) => ({
  ...home,
  ...(home.id === "housing-decent-apartment" ? { weeklyCostCents: APARTMENT_RENT_CENTS } : {}),
  ...(PREMIUM_HOUSING.includes(home.id) ? { unitsAvailable: 1 } : {}),
}));

const RIVALS: Record<ClassicPersonality, { key: string; text: string }> = {
  steady: { key: "stable-life.rival.steady.name", text: "Gordon Pell, Who Has a Plan" },
  climber: { key: "stable-life.rival.climber.name", text: "Vivian Stahl, Already Early" },
};

export interface ClassicVariant {
  id: string;
  difficulty: ClassicDifficulty;
  personality: ClassicPersonality;
  rivalName: { key: string; text: string };
}

export const classicCampaignId = (difficulty: ClassicDifficulty, personality: ClassicPersonality): string =>
  `life-in-the-fast-lane-classic-${difficulty}-${personality}`;

export const CLASSIC_VARIANTS: readonly ClassicVariant[] = (["standard", "hard"] as const).flatMap((difficulty) =>
  (["steady", "climber"] as const).map((personality) => ({
    id: classicCampaignId(difficulty, personality),
    difficulty,
    personality,
    rivalName: RIVALS[personality],
  })));

function sourceFor({ difficulty, personality }: ClassicVariant): SimulationCampaignSource {
  return {
    ...stableLifeSource,
    difficulties: [...stableLifeSource.difficulties, HARD],
    difficultyId: DIFFICULTIES[difficulty].id,
    // The rival lives the week by the player's rules, and contested promotions are rolled.
    rivalRules: "full",
    // The better posts and homes have one place each. Entry and skilled work, the cheaper homes
    // and every course are as open as they are alone.
    jobs: stableLifeSource.jobs.map((job) =>
      job.tier === "professional" || job.tier === "senior" ? { ...job, contested: true, positionsAvailable: 1 } : job),
    housing: CLASSIC_HOUSING,
    scenarios: stableLifeSource.scenarios.map((scenario) => ({
      ...scenario,
      // Only a classic scenario can be ended by a rival.
      mode: "classic",
      rivals: [{
        agentId: RIVAL_ID,
        strategyId: personality,
        // The engine reads the name from this key; the text travels with the campaign.
        displayNameKey: RIVALS[personality].key,
        startingBackgroundId: "background-kitchen-hand",
      }],
    })),
  };
}

const titleOf = ({ difficulty, personality }: ClassicVariant) => ({
  key: `stable-life.classic-${difficulty}-${personality}.title`,
  text: `Goose in the Bus Lane — Classic (${DIFFICULTIES[difficulty].name}, ${RIVALS[personality].text.split(" ")[0]})`,
});

export const classicCatalog = (variant: ClassicVariant) => ({
  ...stableLifeCatalog,
  title: titleOf(variant).text,
  description: `Stable Life, raced against ${RIVALS[variant.personality].text}.`,
});

export const buildClassicCampaign = (variant: ClassicVariant): CommandResult<BuiltCampaign> =>
  buildStableLifeVariant(variant.id, titleOf(variant), sourceFor(variant), [RIVALS[variant.personality]]);
