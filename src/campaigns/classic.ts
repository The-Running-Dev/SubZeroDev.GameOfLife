/**
 * Classic mode (design 03 §13.3): Stable Life raced against a rival. Each campaign here is
 * Stable Life with one rival and one difficulty, so choosing a campaign chooses both. The
 * rival plays by the player's rules; the difficulty's `rivalStartingAdvantages` are the only
 * thing it is given that the player is not.
 */

import type { SimulationCampaignSource } from "@the-running-dev/game-engine/authoring";
import type { BuiltCampaign, CommandResult } from "@the-running-dev/game-engine";

import { buildStableLifeVariant, stableLifeCatalog, stableLifeSource } from "./stable-life.js";

export const CLASSIC_CAMPAIGN_ID = "life-in-the-fast-lane-classic";
export const CLASSIC_HARD_CAMPAIGN_ID = "life-in-the-fast-lane-classic-hard";
export const RIVAL_ID = "rival";

interface Variant {
  id: string;
  title: { key: string; text: string };
  difficultyId: string;
  /** An engine personality: `steady` saves and studies, `climber` holds the full-time job. */
  strategyId: "steady" | "climber";
  rivalName: { key: string; text: string };
}

const HARD: SimulationCampaignSource["difficulties"][number] = {
  id: "difficulty-hard",
  label: { key: "stable-life.difficulty.hard.label", text: "Hard" },
  economyModifiers: [],
  needDriftModifiers: [],
  checkDifficultyOffset: 0,
  rivalInformationAccess: "standard",
  // What the rival arrives knowing. It gets no money, time or exemption.
  rivalStartingAdvantages: [
    { target: "player.skills.cooking", operation: "add", value: 10, sourceId: "difficulty-hard" },
    { target: "player.skills.programming", operation: "add", value: 15, sourceId: "difficulty-hard" },
    { target: "player.attributes.discipline", operation: "add", value: 10, sourceId: "difficulty-hard" },
  ],
};

const CLASSIC: Variant = {
  id: CLASSIC_CAMPAIGN_ID,
  title: { key: "stable-life.classic.title", text: "Life in the Fast Lane — Classic" },
  difficultyId: "difficulty-standard",
  strategyId: "steady",
  rivalName: { key: "stable-life.rival.steady.name", text: "Gordon Pell, Who Has a Plan" },
};

const CLASSIC_HARD: Variant = {
  id: CLASSIC_HARD_CAMPAIGN_ID,
  title: { key: "stable-life.classic-hard.title", text: "Life in the Fast Lane — Classic (Hard)" },
  difficultyId: "difficulty-hard",
  strategyId: "climber",
  rivalName: { key: "stable-life.rival.climber.name", text: "Vivian Stahl, Already Early" },
};

function sourceFor(variant: Variant): SimulationCampaignSource {
  return {
    ...stableLifeSource,
    difficulties: [...stableLifeSource.difficulties, HARD],
    difficultyId: variant.difficultyId,
    // The rival lives the week by the player's rules, and contested promotions are rolled.
    rivalRules: "full",
    scenarios: stableLifeSource.scenarios.map((scenario) => ({
      ...scenario,
      // Only a classic scenario can be ended by a rival.
      mode: "classic",
      rivals: [{
        agentId: RIVAL_ID,
        strategyId: variant.strategyId,
        // The engine reads the name from this key; the text travels with the campaign.
        displayNameKey: variant.rivalName.key,
        startingBackgroundId: "background-kitchen-hand",
      }],
    })),
  };
}

export const classicCatalog = {
  ...stableLifeCatalog,
  title: CLASSIC.title.text,
  description: "Stable Life, raced against someone who wants the same things by the same Friday.",
} as const;

export const classicHardCatalog = {
  ...stableLifeCatalog,
  title: CLASSIC_HARD.title.text,
  description: "The race again, against a rival who arrived knowing things.",
} as const;

function build(variant: Variant): CommandResult<BuiltCampaign> {
  return buildStableLifeVariant(variant.id, variant.title, sourceFor(variant), [variant.rivalName]);
}

export const buildClassicCampaign = (): CommandResult<BuiltCampaign> => build(CLASSIC);
export const buildClassicHardCampaign = (): CommandResult<BuiltCampaign> => build(CLASSIC_HARD);
