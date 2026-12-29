/** The release rule and its kept evidence (`design/42` cases S5 and S7). */

import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { digestManifestResolution } from "@the-running-dev/game-engine/authoring";
import { describe, expect, it } from "vitest";

import { host } from "./campaigns/stable-life.host.js";
import { currentBuild, refusals, type Build, type Release } from "../scripts/check-release.js";
import { entries, exportContent } from "../scripts/export-content.js";

const releases = fileURLToPath(new URL("../releases", import.meta.url));
const read = (file: string) => JSON.parse(readFileSync(path.join(releases, file), "utf8"));

/** Written here a second time, so a published record cannot change without this file changing. */
const PUBLISHED: Release[] = [
  {
    version: "0.1.0",
    engineCommit: "b7f9925f260959ec02fa874555a45482eb63ab49",
    digest: "sha-256:e05c663ec7fccebd424aa9bcfc4d23206c874bb444dd5167606deb4d1a7120a1",
  },
];

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** A fresh export in a folder of its own, so no test reads or edits `content/` directly. */
async function withContent(run: (folder: string) => void): Promise<void> {
  const copy = mkdtempSync(path.join(tmpdir(), "content-"));
  try {
    await exportContent(entries, copy);
    run(copy);
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
}

describe("releases", () => {
  it("keeps every published record as it was, with a save that replays", async () => {
    expect(readdirSync(releases).sort()).toEqual(PUBLISHED.map((r) => r.version));
    for (const release of PUBLISHED) {
      expect(read(`${release.version}/release.json`)).toEqual(release);
      expect(await refusals(release), release.version).toEqual([]);
    }
  });

  it("refuses to publish a version with no record", async () => {
    expect(await refusals({ ...PUBLISHED[0]!, version: "9.9.9" })).toHaveLength(3);
  });

  it("S5: refuses a changed engine or content under a published version", async () => {
    const [published] = PUBLISHED as [Release];
    expect(await refusals({ ...published, engineCommit: "0".repeat(40) })).toEqual(["the engine commit differs from the published one"]);
    expect(await refusals({ ...published, digest: "sha-256:0" })).toEqual(["the content differs from the published content"]);
  });

  it("refuses a record whose kept campaign or save was edited, or is missing", async () => {
    const copy = mkdtempSync(path.join(tmpdir(), "releases-"));
    try {
      cpSync(releases, copy, { recursive: true });
      const file = path.join(copy, "0.1.0", "campaign.json");
      const edited = read("0.1.0/campaign.json");
      edited.campaign.content.scenarios[0].startingCashCents += 1;
      writeFileSync(file, JSON.stringify(edited));
      expect(await refusals(PUBLISHED[0]!, copy)).toContain("the kept campaign is not the one the record names");
      cpSync(path.join(releases, "0.1.0", "campaign.json"), file);

      const save = path.join(copy, "0.1.0", "save.json");
      const unreplayable = ["the kept save does not load and replay on the kept campaign"];
      writeFileSync(save, "garbage");
      expect(await refusals(PUBLISHED[0]!, copy)).toEqual(unreplayable);
      const altered = read("0.1.0/save.json");
      altered.state.kindState.calendar.currentWeek += 1;
      writeFileSync(save, JSON.stringify(altered));
      expect(await refusals(PUBLISHED[0]!, copy)).toEqual(unreplayable);

      rmSync(file);
      expect(await refusals(PUBLISHED[0]!, copy)).toEqual(["0.1.0 has no campaign.json"]);
    } finally {
      rmSync(copy, { recursive: true, force: true });
    }
  });

  it("accepts the committed export", () => {
    expect(() => currentBuild()).not.toThrow();
  });

  type Manifest = { formatVersion: unknown; campaigns: Json[]; resolution: string };
  /** A change that keeps the resolution digest right, so only the fault under test remains. */
  const resolved = (change: (m: Manifest) => void) => (m: Manifest) => {
    change(m);
    m.resolution = digestManifestResolution(m.campaigns);
  };

  it.each<[string, (m: Manifest) => void, string]>([
    ["another format", (m) => (m.formatVersion = 1), "not format version 2"],
    ["no entries", resolved((m) => (m.campaigns = [])), "at least one campaign"],
    ["an entry twice", resolved((m) => m.campaigns.push({ ...m.campaigns[0] })), "exported campaign files"],
    ["an entry that is not an object", (m) => (m.campaigns = [null]), "without its file"],
    ["no id", resolved((m) => delete m.campaigns[0].id), "without its id"],
    ["a numeric version", (m) => (m.campaigns[0].version = 2), "without its version"],
    ["another file", resolved((m) => (m.campaigns[0].file = "../stable-life.json")), "exported campaign files"],
    ["another identity", resolved((m) => (m.campaigns[0].id = "someone-else")), "another campaign"],
    ["another version", resolved((m) => (m.campaigns[0].version = "0.1.0")), "another version"],
    ["another digest", resolved((m) => (m.campaigns[0].digest = "sha-256:0")), "another digest"],
    ["a stale resolution", (m) => (m.resolution = "sha-256:0"), "resolution digest"],
  ])("refuses a manifest with %s", async (_name, change, reason) => {
    await withContent((folder) => {
      const file = path.join(folder, "manifest.json");
      const manifest = JSON.parse(readFileSync(file, "utf8"));
      change(manifest);
      writeFileSync(file, JSON.stringify(manifest));
      expect(() => currentBuild(folder)).toThrow(reason);
    });
  });

  it("refuses an export edited without its manifest, or with a file the manifest omits", async () => {
    await withContent((folder) => {
      const file = path.join(folder, "stable-life.json");
      const edited = JSON.parse(readFileSync(file, "utf8"));
      edited.campaign.content.scenarios[0].startingCashCents += 1;
      writeFileSync(file, JSON.stringify(edited));
      expect(() => currentBuild(folder)).toThrow("another digest");
    });
    await withContent((folder) => {
      writeFileSync(path.join(folder, "extra.json"), "{}");
      expect(() => currentBuild(folder)).toThrow("exported campaign files");
    });
  });

  it("as a command, refuses a bad release and passes a complete one", { timeout: 60_000 }, async () => {
    const scratch = mkdtempSync(path.join(tmpdir(), "release-check-"));
    const script = fileURLToPath(new URL("../scripts/check-release.ts", import.meta.url));
    const run = (content: string) =>
      spawnSync(process.execPath, ["--import", "tsx", script, scratch, content], {
        cwd: fileURLToPath(new URL("..", import.meta.url)), encoding: "utf8",
      });
    try {
      await exportContent(entries, path.join(scratch, "content"));
      const builds = currentBuild(path.join(scratch, "content"));
      expect(builds).toHaveLength(entries.length);
      const [first] = builds as [Build];

      const unrecorded = run(path.join(scratch, "content"));
      expect(unrecorded.status).toBe(1);
      expect(unrecorded.stderr).toContain(`release refused: ${first.version} has no release.json`);

      const folderOf = (id: string) => path.join(scratch, first.version, id === first.id ? "" : id);
      for (const [index, { id, version, engineCommit, digest }] of builds.entries()) {
        const exported = path.join(scratch, "content", entries[index]!.file);
        const { layer, save, endWeek } = host(JSON.parse(readFileSync(exported, "utf8")));
        const { sessionId } = await layer.createSession({ campaignId: id, seed: "release" });
        await endWeek(sessionId);
        mkdirSync(folderOf(id), { recursive: true });
        writeFileSync(path.join(folderOf(id), "release.json"), JSON.stringify({ version, engineCommit, digest }));
        cpSync(exported, path.join(folderOf(id), "campaign.json"));
        writeFileSync(path.join(folderOf(id), "save.json"), await save(sessionId));
      }
      const complete = run(path.join(scratch, "content"));
      expect(complete.stderr).toBe("");
      expect(complete.status).toBe(0);
      for (const { id, version } of builds) expect(complete.stdout).toContain(`${version} matches its release record (${id})`);

      // One campaign that moved stops the publish, and is named.
      const last = builds.at(-1)!;
      writeFileSync(path.join(folderOf(last.id), "release.json"), JSON.stringify({ ...last, engineCommit: "0".repeat(40) }));
      const moved = run(path.join(scratch, "content"));
      expect(moved.status).toBe(1);
      expect(moved.stderr).toContain(`release refused: the engine commit differs from the published one (${last.id})`);
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  });

  it("runs the whole check before the release check in the publishing workflow", () => {
    const workflow = readFileSync(new URL("../.github/workflows/release.yml", import.meta.url), "utf8");
    const check = workflow.indexOf("npm run check\n");
    expect(check).toBeGreaterThan(0);
    expect(workflow.indexOf("npm run release:check")).toBeGreaterThan(check);
  });

  it("holds the development version to the record, once it has one", async () => {
    for (const build of currentBuild()) {
      if (PUBLISHED.some((r) => r.version === build.version)) expect(await refusals(build)).toEqual([]);
      else expect(await refusals(build)).not.toEqual([]);
    }
  });

  it("S7: loads every kept save in this build", async () => {
    const kept = [
      new URL("./campaigns/fixtures/stable-life-0.1.0.save.json", import.meta.url),
      ...PUBLISHED.map(({ version }) => new URL(`../releases/${version}/save.json`, import.meta.url)),
    ];
    for (const file of kept) {
      const { load, view } = host();
      const bytes = readFileSync(file, "utf8");
      const loaded = await view(await load(bytes));
      expect(loaded.calendar.currentWeek, file.pathname).toBe(JSON.parse(bytes).state.kindState.calendar.currentWeek);
    }
  });
});
