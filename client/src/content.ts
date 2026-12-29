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

/** Builds the engine over the published portable JSON, the same file any other host fetches. */
export function loadGameContent(portable: PortableCampaign) {
  const { built } = fromPortable(portable);
  const kinds = { simulation: simulationKind } as unknown as KindRegistry;
  const registry = buildValidatedContentRegistry([built], kinds);
  if (!registry.ok || !registry.value) {
    throw new Error(`The campaign did not load: ${registry.errors.map((e) => e.code).join(", ")}`);
  }
  return {
    engine: createEngine({ kinds, registry: registry.value }),
    registry: registry.value,
    campaignId: built.campaign.id,
    campaignVersion: built.campaign.version,
    engineVersion: ENGINE_VERSION,
    content: built.campaign.content as SimulationCampaign,
  };
}

export type GameContent = ReturnType<typeof loadGameContent>;
