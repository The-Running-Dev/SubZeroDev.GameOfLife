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

import { digestPortableCampaign } from "@the-running-dev/game-engine/authoring";

export interface Release {
  version: string;
  engineCommit: string;
  digest: string;
}

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (file: string) => JSON.parse(readFileSync(file, "utf8"));

/** What this checkout would publish. */
export function currentBuild(): Release {
  const [campaign] = readJson(path.join(root, "content", "manifest.json")).campaigns;
  const engineCommit = execFileSync("git", ["-C", path.join(root, "engine"), "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  return { version: campaign.version, engineCommit, digest: campaign.digest };
}

/** Why `build` may not be published, given the records under `releases`. Empty when it may. */
export function refusals(build: Release, releases = path.join(root, "releases")): string[] {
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
  ];
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const build = currentBuild();
  const reasons = refusals(build);
  for (const reason of reasons) console.error(`release refused: ${reason}`);
  if (reasons.length === 0) console.log(`${build.version} matches its release record`);
  process.exit(reasons.length === 0 ? 0 : 1);
}
