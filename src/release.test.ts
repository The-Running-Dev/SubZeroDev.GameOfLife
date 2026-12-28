/**
 * The release rule (`design/40-initial-release.md`, case S5). A build's rules are its engine commit
 * and its exported content, and a published campaign version names exactly one such pair.
 *
 * `releases/<version>.json` records that pair. Add one in the change that publishes a version; from
 * then on a different engine or content under the same version fails here.
 */

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

interface Release {
  version: string;
  engineCommit: string;
  digest: string;
}

const path = (relative: string) => fileURLToPath(new URL(`../${relative}`, import.meta.url));
const read = (relative: string) => JSON.parse(readFileSync(path(relative), "utf8"));

/** What differs between a build and the record for its version. Unpublished versions owe nothing. */
function differences(build: Release, recorded: readonly Release[]): string[] {
  const release = recorded.find((r) => r.version === build.version);
  if (!release) return [];
  return (["engineCommit", "digest"] as const).filter((key) => release[key] !== build[key]);
}

const recorded: Release[] = readdirSync(path("releases")).map((file) => read(`releases/${file}`));

const [campaign] = read("content/manifest.json").campaigns as [{ version: string; digest: string }];
const build: Release = {
  version: campaign.version,
  engineCommit: execFileSync("git", ["-C", path("engine"), "rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  digest: campaign.digest,
};

describe("a published campaign version keeps its engine and content (S5)", () => {
  it("matches the record for its version, where it has been published", () => {
    expect(differences(build, recorded)).toEqual([]);
  });

  it("fails a build whose engine commit or content differs under a recorded version", () => {
    expect(differences(build, [build])).toEqual([]);
    expect(differences({ ...build, engineCommit: "0".repeat(40) }, [build])).toEqual(["engineCommit"]);
    expect(differences({ ...build, digest: "sha-256:0" }, [build])).toEqual(["digest"]);
  });

  it("keeps a record of every published version under its own name", () => {
    expect(existsSync(path("releases/0.1.0.json"))).toBe(true);
    for (const release of recorded) expect(existsSync(path(`releases/${release.version}.json`)), release.version).toBe(true);
  });
});
