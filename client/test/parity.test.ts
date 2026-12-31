/**
 * One action log, S32's actions among them, played through the engine's session, the text client and
 * the engine's MCP server: the three saves are the same bytes. The browser and Windows tests play the
 * same log by clicking (e2e/parity.ts).
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

import { FOOD_SERVICE, Player, playWeek } from "../../src/campaigns/stable-life.player.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions } from "../src/platform/session.js";
import { TextGame, VERBS } from "../src/text/game.js";
import type { View } from "../src/ui/game-view.js";
import { comparable, type Parity } from "./parity.js";
import { content, goWhere } from "./published.js";

type Step = Parity["actions"][number];
const SEED = "parity";
const CAMPAIGN = content.campaignId;
const open = () => new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: content.campaignId });

/** Plays on the engine's session, keeping only what it accepted. */
async function record(): Promise<Parity> {
  const player = new Player(SEED);
  for (let week = 0; week < 5; week++) playWeek(player, FOOD_SERVICE);
  player.answer();
  const games = open();
  await games.newGame(SEED, {}, CAMPAIGN);
  const actions: Step[] = [];
  const play = async (step: Step) => {
    if ((await games.submit(step.actionId, step.params)).ok) actions.push(step);
  };
  for (const step of player.state.actionLog as unknown as Step[]) await play({ actionId: step.actionId, ...(step.params ? { params: step.params } : {}) });
  const add = (actionType: string, extra: Record<string, unknown> = {}) => play({ actionId: "plan.add", params: { actionType, ...extra } as Record<string, string> });
  const go = (actionType: string) => goWhere(games, actionType, (targetId) => add("travel", { targetId }));
  for (let week = 0; week < 3; week++) {
    const view = (await games.snapshot()).scene.view.kindView as View;
    for (const event of view.pendingEventResponses) {
      if (!view.plan.actions.some((a) => a.targetId === event.id)) await add("respond_to_event", { targetId: event.id, choiceId: event.availableChoiceIds[0] });
    }
    await go("deposit_savings");
    await add("deposit_savings", { amountCents: 1234 });
    await go("withdraw_savings");
    await add("withdraw_savings", { amountCents: 500 });
    await go("negotiate_job_terms");
    await add("negotiate_job_terms");
    await play({ actionId: "end_week" });
  }
  for (const wanted of ["deposit_savings", "withdraw_savings", "negotiate_job_terms"]) {
    expect(actions.some((a) => a.params?.["actionType"] === wanted), wanted).toBe(true);
  }
  return { seed: SEED, campaignId: CAMPAIGN, actions, expected: comparable(games.exportEnvelope()) };
}

function command({ actionId, params }: Step): string {
  if (actionId === "end_week") return "end week";
  const { actionType, targetId, choiceId, amountCents } = params as Record<string, string>;
  if (actionType === "respond_to_event") return `respond ${targetId} ${choiceId}`;
  const verb = Object.keys(VERBS).find((v) => VERBS[v] === actionType)!;
  return [verb, amountCents ? (Number(amountCents) / 100).toFixed(2) : targetId].filter(Boolean).join(" ");
}

async function throughText(game: Parity): Promise<string> {
  const games = open();
  const saves = new Map<string, string>();
  const text = new TextGame(content, games, { write: async (name, envelope) => void saves.set(name, envelope), read: async (name) => saves.get(name) });
  await text.run(`new ${game.campaignId} ${game.seed}`);
  for (const step of game.actions) await text.run(command(step));
  await text.run("save parity");
  return saves.get("parity")!;
}

const files = (folder: string): string[] =>
  readdirSync(folder).flatMap((name) => (statSync(join(folder, name)).isDirectory() ? files(join(folder, name)) : [join(folder, name)]));

/** The engine's own `game-engine mcp`, spoken to over its standard streams. */
async function throughMcp(game: Parity, campaignFile: string): Promise<string> {
  const data = mkdtempSync(join(tmpdir(), "parity-mcp-"));
  const bin = fileURLToPath(new URL("../../engine/src/engine/dist/cli/main.js", import.meta.url));
  const server = spawn(process.execPath, [bin, "mcp", "--data", data, "--campaign", campaignFile], { stdio: ["pipe", "pipe", "inherit"] });
  try {
    const waiting = new Map<number, (message: { result?: { structuredContent?: unknown; isError?: boolean }; error?: unknown }) => void>();
    createInterface({ input: server.stdout }).on("line", (line) => {
      const message = JSON.parse(line) as { id: number };
      waiting.get(message.id)?.(message as never);
    });
    let id = 0;
    const send = (message: object) => server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
    const request = (method: string, params: object) =>
      new Promise<{ structuredContent?: unknown; isError?: boolean }>((resolve, reject) => {
        waiting.set(++id, (m) => (m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result!)));
        send({ id, method, params });
      });
    await request("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "parity", version: "0" } });
    send({ method: "notifications/initialized" });
    const call = async (name: string, args: object) => {
      const result = await request("tools/call", { name, arguments: args });
      expect(result.isError, `${name}: ${JSON.stringify(result)}`).toBeFalsy();
      return result.structuredContent as Record<string, unknown>;
    };
    const { sessionId } = await call("start_game", { campaignId: game.campaignId, seed: game.seed });
    for (const { actionId, params } of game.actions) await call("choose", { sessionId, actionId, ...(params ? { params } : {}) });
    const { saveId } = await call("save_game", { sessionId });
    for (const file of files(data)) {
      const { record } = JSON.parse(readFileSync(file, "utf8")) as { record?: { saveId: string; blob: string } };
      if (record && record.saveId === saveId) return record.blob;
    }
    throw new Error(`no save file for ${String(saveId)} among ${files(data).join(", ")}`);
  } finally {
    server.kill();
    rmSync(data, { recursive: true, force: true });
  }
}

it("S32: engine, text client and MCP reach the same save", { timeout: 60_000 }, async () => {
  const game = await record();
  const campaignFile = fileURLToPath(new URL("../../content/stable-life.json", import.meta.url));
  mkdirSync(new URL("../test-data/", import.meta.url), { recursive: true });
  writeFileSync(new URL("../test-data/parity.json", import.meta.url), JSON.stringify(game));
  expect(comparable(await throughText(game))).toBe(game.expected);
  expect(comparable(await throughMcp(game, campaignFile))).toBe(game.expected);
});
