/**
 * Every campaign the build carries: what `content/manifest.json` lists, in its order. A campaign
 * added to the export appears here, and in the new-game choice, with no change to the client.
 */
import type { PortableCampaign, PortableManifest } from "@the-running-dev/game-engine";
import manifest from "../../content/manifest.json";

const published = import.meta.glob<PortableCampaign>("../../content/*.json", { eager: true, import: "default" });

/** Campaigns awaiting export, made by `test/campaigns.test.ts`. Present only in a test build. */
const pending = import.meta.env["VITE_TEST_CAMPAIGNS"]
  ? import.meta.glob<PortableCampaign>("../test-data/campaigns/*.json", { eager: true, import: "default" })
  : {};

export const portableCampaigns: PortableCampaign[] = [
  ...(manifest as unknown as PortableManifest).campaigns.map((entry) => published[`../../content/${entry.file}`]!),
  ...Object.keys(pending).sort().map((path) => pending[path]!),
];
