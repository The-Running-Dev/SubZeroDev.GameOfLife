/** The release rule and its kept evidence (`design/42` cases S5 and S7). */

import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { host } from "./campaigns/stable-life.host.js";
import { currentBuild, refusals, type Release } from "../scripts/check-release.js";

const releases = fileURLToPath(new URL("../releases", import.meta.url));
const content = fileURLToPath(new URL("../content", import.meta.url));
const read = (file: string) => JSON.parse(readFileSync(path.join(releases, file), "utf8"));

/** Written here a second time, so a published record cannot change without this file changing. */
const PUBLISHED: Release[] = [
  {
    version: "0.1.0",
    engineCommit: "b7f9925f260959ec02fa874555a45482eb63ab49",
    digest: "sha-256:e05c663ec7fccebd424aa9bcfc4d23206c874bb444dd5167606deb4d1a7120a1",
  },
];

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

  it("refuses an export edited without its manifest", () => {
    const copy = mkdtempSync(path.join(tmpdir(), "content-"));
    try {
      cpSync(content, copy, { recursive: true });
      const file = path.join(copy, "stable-life.json");
      const edited = JSON.parse(readFileSync(file, "utf8"));
      edited.campaign.content.scenarios[0].startingCashCents += 1;
      writeFileSync(file, JSON.stringify(edited));
      expect(() => currentBuild(copy)).toThrow("differs from the digest in manifest.json");
    } finally {
      rmSync(copy, { recursive: true, force: true });
    }
  });

  it("holds the development version to the record, once it has one", async () => {
    const build = currentBuild();
    if (PUBLISHED.some((r) => r.version === build.version)) expect(await refusals(build)).toEqual([]);
    else expect(await refusals(build)).not.toEqual([]);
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
