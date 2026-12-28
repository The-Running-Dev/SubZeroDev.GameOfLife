/**
 * The release rule (`design/40-initial-release.md`). A published campaign version names one engine
 * commit and one exported campaign. `releases/<version>/` keeps that pair (`release.json`) with the
 * campaign (`campaign.json`) and a save written by that build (`save.json`, whose seed and action
 * log are the replay evidence).
 *
 * `npm run release:check` is what a publish step runs first. It fails closed: a version with no
 * complete record does not publish. Development versions have no record and are not given one.
 */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

import {
  buildValidatedContentRegistry,
  createCountingIds,
  createEngine,
  createSessionLayer,
  fromPortable,
  simulationKind,
  type KindRegistry,
  type SessionPersistence,
} from "@the-running-dev/game-engine";
import { digestPortableCampaign } from "@the-running-dev/game-engine/authoring";

export interface Release {
  version: string;
  engineCommit: string;
  digest: string;
}

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (file: string) => JSON.parse(readFileSync(file, "utf8"));

/** What this checkout would publish. The digest is computed from the campaign file itself. */
export function currentBuild(content = path.join(root, "content")): Release {
  const [entry] = readJson(path.join(content, "manifest.json")).campaigns;
  const campaign = readJson(path.join(content, entry.file));
  const digest = digestPortableCampaign(campaign);
  if (digest !== entry.digest) throw new Error(`${entry.file} differs from the digest in manifest.json`);
  const engineCommit = execFileSync("git", ["-C", path.join(root, "engine"), "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  return { version: campaign.campaign.version, engineCommit, digest };
}

/** True when the kept save loads on the kept campaign and its action log replays to the saved state. */
async function replays(folder: string, version: string): Promise<boolean> {
  try {
    const blob = readFileSync(path.join(folder, "save.json"), "utf8");
    const { state } = JSON.parse(blob);
    const kinds = { simulation: simulationKind } as unknown as KindRegistry;
    const built = buildValidatedContentRegistry([fromPortable(readJson(path.join(folder, "campaign.json"))).built], kinds);
    const registry = built.value!;
    const engine = createEngine({ kinds, registry, ids: createCountingIds() });
    type SaveRecord = Parameters<SessionPersistence["saves"]["put"]>[0];
    const record: SaveRecord = {
      saveId: "kept", campaignId: state.campaignId, blob, savedAt: new Date(0).toISOString(), savedAtSeq: 0, audience: "player",
    };
    const layer = createSessionLayer({
      engine,
      registry,
      persistence: {
        sessions: { get: async () => undefined, put: async () => {}, delete: async () => {} },
        saves: { get: async () => record, put: async () => {}, listByProfile: async () => [], delete: async () => {} },
      },
    });
    await layer.loadGame("kept");

    let replayed = engine.createGame({ campaignId: state.campaignId, seed: state.seed }).value!;
    for (const { actionId, params } of state.actionLog) {
      const result = engine.submitAction(replayed, actionId, params);
      if (!result.ok) return false;
      replayed = result.value!;
    }
    return state.campaignVersion === version && isDeepStrictEqual(replayed.kindState, state.kindState);
  } catch {
    return false;
  }
}

/** Why `build` may not be published, given the records under `releases`. Empty when it may. */
export async function refusals(build: Release, releases = path.join(root, "releases")): Promise<string[]> {
  const folder = path.join(releases, build.version);
  const missing = ["release.json", "campaign.json", "save.json"].filter((file) => !existsSync(path.join(folder, file)));
  if (missing.length > 0) return missing.map((file) => `${build.version} has no ${file}`);

  const release: Release = readJson(path.join(folder, "release.json"));
  const kept = digestPortableCampaign(readJson(path.join(folder, "campaign.json")));
  return [
    ...(release.version === build.version ? [] : ["release.json names another version"]),
    ...(release.engineCommit === build.engineCommit ? [] : ["the engine commit differs from the published one"]),
    ...(release.digest === build.digest ? [] : ["the content differs from the published content"]),
    ...(release.digest === kept ? [] : ["the kept campaign is not the one the record names"]),
    ...((await replays(folder, build.version)) ? [] : ["the kept save does not load and replay on the kept campaign"]),
  ];
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const build = currentBuild();
  const reasons = await refusals(build);
  for (const reason of reasons) console.error(`release refused: ${reason}`);
  if (reasons.length === 0) console.log(`${build.version} matches its release record`);
  process.exit(reasons.length === 0 ? 0 : 1);
}
