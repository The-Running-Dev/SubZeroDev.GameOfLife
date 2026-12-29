/** Contract lines about what the client and host may depend on (design/20-contract.md). */
import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";
import { MAX_ENVELOPE_CHARS } from "../src/platform/storage.js";
import { EN } from "../src/ui/strings.js";

const root = new URL("../../", import.meta.url);
const files = (folder: string): { path: string; text: string }[] =>
  readdirSync(new URL(folder, root), { recursive: true, encoding: "utf8" })
    .filter((name) => /\.(ts|cs|csproj|json|props)$/.test(name) && !/(^|\/)(bin|obj|node_modules)\//.test(name))
    .map((name) => ({ path: folder + name, text: readFileSync(new URL(folder + name, root), "utf8") }));

it("CL6: imports the engine only through its published entry points", () => {
  const specifiers = files("client/src/").flatMap((f) => [...f.text.matchAll(/from "([^"]*game-?engine[^"]*)"/gi)].map((m) => m[1]!));
  expect(specifiers.length).toBeGreaterThan(0);
  expect(specifiers.filter((s) => !/^@the-running-dev\/game-engine(\/authoring)?$/.test(s))).toEqual([]);
});

it("CL7: depends on nothing from Hollow Moon", () => {
  const all = [...files("client/src/"), ...files("host/src/"), { path: "client/package.json", text: readFileSync(new URL("client/package.json", root), "utf8") }];
  expect(all.filter((f) => /hollow.?moon/i.test(f.text)).map((f) => f.path)).toEqual([]);
});

it("CL3: the Windows host bundles the web build and references no engine", () => {
  const project = readFileSync(new URL("host/src/FastLane.Host/FastLane.Host.csproj", root), "utf8");
  expect(project).toMatch(/client[\\/]dist/);
  expect(files("host/src/").filter((f) => /end_week|plan\.add|kindState/.test(f.text)).map((f) => f.path)).toEqual([]);
});

it("O37: the screens take their words from keys", () => {
  const literal = />\s*[A-Z][a-z]+[ ,.?!<][^<>{}`]*|["'][A-Z][a-z]+(?: [a-z]+)+[.?!]?["']/g;
  const found = files("client/src/")
    .filter((f) => /(ui\/game-view|main)\.ts$/.test(f.path))
    .flatMap((f) => [...f.text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "").matchAll(literal)].map((m) => `${f.path}: ${m[0]}`));
  expect(found).toEqual([]);
});

it("O37: tiers, credential levels and eviction stages have words of their own", () => {
  const keys = [
    ...["entry", "skilled", "professional", "senior"].map((v) => `tier.${v}`),
    ...["none", "school", "certificate", "diploma", "degree", "postgraduate"].map((v) => `level.${v}`),
    ...["none", "warning", "penalty", "formal_notice", "hearing_scheduled", "evicted"].map((v) => `eviction.${v}`),
  ];
  expect(keys.filter((key) => !(key in EN))).toEqual([]);
});

it("the web client and the Windows host hold the same largest save", () => {
  const host = readFileSync(new URL("host/src/FastLane.Host.Core/Bridge.cs", root), "utf8");
  expect(host).toContain("MaxEnvelopeChars = 2 * 1024 * 1024;");
  expect(MAX_ENVELOPE_CHARS).toBe(2 * 1024 * 1024);
});
