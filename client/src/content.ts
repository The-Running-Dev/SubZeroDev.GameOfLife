import { cultureOf, type Culture } from "./ui/money.js";
import {
  ENGINE_VERSION,
  buildValidatedContentRegistry,
  createEngine,
  fromPortable,
  simulationKind,
  type KindRegistry,
  type PortableCampaign,
  type SimulationCampaign,
} from "@the-running-dev/game-engine";

export interface Campaign {
  id: string;
  version: string;
  title: string;
  content: SimulationCampaign;
  /** The campaign's own English strings, for what is shown before a game is created. */
  strings: Record<string, string>;
  culture: Culture;
}

/** Builds the engine over the published portable JSON, the same files any other host fetches. */
export function loadGameContent(portable: PortableCampaign, ...others: PortableCampaign[]) {
  const loaded = [portable, ...others].map((source) => ({ source, built: fromPortable(source).built }));
  const kinds = { simulation: simulationKind } as unknown as KindRegistry;
  const registry = buildValidatedContentRegistry(loaded.map((c) => c.built), kinds);
  if (!registry.ok || !registry.value) {
    throw new Error(`The campaigns did not load: ${registry.errors.map((e) => e.code).join(", ")}`);
  }
  const campaigns: Campaign[] = loaded.map(({ source, built }) => ({
    id: built.campaign.id,
    version: built.campaign.version,
    title: (source.catalog as { title: string }).title,
    content: built.campaign.content as SimulationCampaign,
    strings: source.strings as Record<string, string>,
    culture: cultureOf(source.strings as Record<string, string>),
  }));
  const first = campaigns[0]!;
  return {
    engine: createEngine({ kinds, registry: registry.value }),
    registry: registry.value,
    campaigns,
    campaignId: first.id,
    campaignVersion: first.version,
    engineVersion: ENGINE_VERSION,
    content: first.content,
  };
}

export type GameContent = ReturnType<typeof loadGameContent>;
