/** The text client in a terminal: `npm run text`. Named saves are files in `./saves`. */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import type { PortableCampaign } from "@the-running-dev/game-engine";

import { portableCampaigns } from "../campaigns.js";
import { loadGameContent } from "../content.js";
import { MemorySaveStorage } from "../platform/memory.js";
import { GameSessions } from "../platform/session.js";
import { t } from "../ui/strings.js";
import { TextGame } from "./game.js";

const folder = process.argv[2] ?? "saves";
const fileFor = (name: string): string => join(folder, `${name.replace(/[^\w-]/g, "_")}.json`);

const content = loadGameContent(...(portableCampaigns as [PortableCampaign, ...PortableCampaign[]]));
const games = new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: content.campaignId });
const game = new TextGame(content, games, {
  write: async (name, envelope) => {
    await mkdir(folder, { recursive: true });
    await writeFile(fileFor(name), envelope, "utf8");
  },
  read: (name) => readFile(fileFor(name), "utf8").catch(() => undefined),
});

console.log(t("text.help"));
const input = createInterface({ input: process.stdin, output: process.stdout, prompt: "> " });
input.prompt();
for await (const line of input) {
  if (line.trim() === "quit") break;
  try {
    console.log(await game.run(line));
  } catch (error) {
    console.log((error as Error).message);
  }
  input.prompt();
}
input.close();
