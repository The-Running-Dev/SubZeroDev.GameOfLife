/** Every campaign the export publishes, loaded as the build loads them. */
import { readFileSync } from "node:fs";
import type { PortableCampaign, PortableManifest } from "@the-running-dev/game-engine";

import { loadGameContent } from "../src/content.js";
import type { GameSessions } from "../src/platform/session.js";
import type { View } from "../src/ui/game-view.js";

const read = <T>(file: string): T => JSON.parse(readFileSync(new URL(`../../content/${file}`, import.meta.url), "utf8")) as T;

export const portable = read<PortableManifest>("manifest.json").campaigns.map((entry) => read<PortableCampaign>(entry.file));
export const content = loadGameContent(...(portable as [PortableCampaign, ...PortableCampaign[]]));

/** To wherever the engine says an action is offered, by the engine's own route. */
export async function goWhere(games: GameSessions, actionType: string, add: (targetId: string) => Promise<void>): Promise<void> {
  const { planning } = (await games.snapshot()).scene.view.kindView as View;
  const option = planning.options.find((o) => o.actionType === actionType);
  if (!option || option.available) return;
  const place = option.offeredAt?.find((p) => p.reachableNow)?.locationId;
  for (const targetId of planning.destinations.find((d) => d.locationId === place)?.route ?? []) await add(targetId);
}
