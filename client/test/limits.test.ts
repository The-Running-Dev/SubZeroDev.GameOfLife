/**
 * The largest save (client/README.md): what may be written is exactly what can be loaded again.
 * Sizes are reached with a long seed made through the engine's own session layer, then played on
 * through the client's session and storage.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createSessionLayer, type PortableCampaign, type SessionPersistence } from "@the-running-dev/game-engine";

import { loadGameContent } from "../src/content.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions, MAX_ENVELOPE_CHARS } from "../src/platform/session.js";

const content = loadGameContent(
  JSON.parse(readFileSync(new URL("../../content/stable-life.json", import.meta.url), "utf8")) as PortableCampaign,
);
const REST = ["plan.add", { actionType: "rest" }] as const;
const make = (storage = new MemorySaveStorage()) => ({
  storage,
  game: new GameSessions({ engine: content.engine, registry: content.registry, storage, campaignId: content.campaignId }),
});

/** The engine's own save of a new game whose seed has `seedLength` characters. */
async function saveWithSeed(seedLength: number): Promise<string> {
  const sessions = new Map<string, unknown>();
  let blob = "";
  const layer = createSessionLayer({
    engine: content.engine,
    registry: content.registry,
    persistence: {
      sessions: { get: async (id) => sessions.get(id) as never, put: async (r) => void sessions.set(r.sessionId, r), delete: async () => undefined },
      saves: { get: async () => undefined, put: async (r) => void (blob = r.blob), listByProfile: async () => [], delete: async () => undefined },
    } satisfies SessionPersistence,
  });
  const { sessionId } = await layer.createSession({ campaignId: content.campaignId, seed: "x".repeat(seedLength) });
  await layer.saveGame(sessionId);
  return blob;
}

async function saveOfLength(length: number): Promise<string> {
  const base = (await saveWithSeed(1)).length - 1;
  const envelope = await saveWithSeed(length - base);
  expect(envelope).toHaveLength(length);
  return envelope;
}

const current = async (storage: MemorySaveStorage, slotId: string): Promise<string> => {
  const read = await storage.read(slotId);
  if (read.status !== "ok") throw new Error(read.status);
  return read.record.current;
};

describe("the largest save", () => {
  it.each([MAX_ENVELOPE_CHARS - 1, MAX_ENVELOPE_CHARS])("a save of %i characters is written and loads again", async (length) => {
    const { storage, game } = make();
    await game.importEnvelope(await saveOfLength(length));
    expect(await current(storage, game.slotId!)).toHaveLength(length);
    const reopened = make(storage).game;
    await reopened.load(game.slotId!);
    expect(reopened.exportEnvelope()).toHaveLength(length);
  }, 60_000);

  it("a save one character over is refused and nothing is written", async () => {
    const { storage, game } = make();
    await expect(game.importEnvelope(await saveOfLength(MAX_ENVELOPE_CHARS + 1))).rejects.toThrow(/too large/);
    expect(await storage.list()).toEqual([]);
  }, 60_000);

  it("play that would grow the save past the limit is refused, and the last good save stays", async () => {
    const near = await saveOfLength(MAX_ENVELOPE_CHARS - 1_000);
    // For the screens: a save a few steps short of the limit, and one a character over it.
    mkdirSync(new URL("../test-data/", import.meta.url), { recursive: true });
    writeFileSync(new URL("../test-data/limit.json", import.meta.url),
      JSON.stringify({ near: await saveOfLength(MAX_ENVELOPE_CHARS - 500), over: await saveOfLength(MAX_ENVELOPE_CHARS + 1) }));

    const { storage, game } = make();
    await game.importEnvelope(near);
    const slot = game.slotId!;

    let accepted = 0;
    let refusal: unknown;
    for (; accepted < 50 && !refusal; accepted++) {
      await game.submit(...REST).catch((error: unknown) => (refusal = error));
    }
    accepted--;
    expect(String(refusal)).toMatch(/largest size/);
    expect(accepted).toBeGreaterThan(0);

    const good = await current(storage, slot);
    expect(good.length).toBeLessThanOrEqual(MAX_ENVELOPE_CHARS);
    expect((JSON.parse(good) as { state: { actionLog: unknown[] } }).state.actionLog).toHaveLength(accepted);
    expect(game.status).toBe("saved");
    expect(game.unsaved).toBe(false);
    // What is exported is the last good save, and it can be taken elsewhere.
    expect(game.exportEnvelope()).toBe(good);
    await make().game.importEnvelope(game.exportEnvelope());
    // Refused again, not half taken; a manual save and a reload both work.
    await expect(game.submit(...REST)).rejects.toThrow(/largest size/);
    expect(await current(storage, slot)).toBe(good);
    expect(await current(storage, await game.saveCopy())).toBe(good);
    const reopened = make(storage).game;
    await reopened.load(slot);
    expect(reopened.exportEnvelope()).toBe(good);
  }, 60_000);

  it("a game near the limit says so, and an ordinary one does not", async () => {
    const big = make().game;
    await big.importEnvelope(await saveOfLength(MAX_ENVELOPE_CHARS - 1_000));
    expect(big.nearLimit).toBe(true);
    const { game } = make();
    await game.newGame("ordinary");
    expect(game.nearLimit).toBe(false);
  });

  it("a seed of more than 200 characters is refused, not cut short", async () => {
    const { storage, game } = make();
    await expect(game.newGame("s".repeat(201))).rejects.toThrow(/200 characters/);
    expect(await storage.list()).toEqual([]);
    await game.newGame("s".repeat(200));
    expect((JSON.parse(game.exportEnvelope()) as { state: { seed: string } }).state.seed).toHaveLength(200);
  });
});
