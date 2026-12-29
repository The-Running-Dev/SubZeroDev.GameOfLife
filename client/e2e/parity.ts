/** The parity log played through the screens (test/parity.test.ts records it). */
import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";

import type { Parity } from "../test/parity.js";
import { replay } from "./replay.js";

/** Clicks the whole log, and returns what the save must come to. */
export async function playParity(page: Page): Promise<string> {
  const game = JSON.parse(readFileSync(new URL("../test-data/parity.json", import.meta.url), "utf8")) as Parity;
  await page.getByLabel("Setting").selectOption("Test euros");
  await page.getByText("Game seed (optional)").click();
  await page.getByRole("textbox").fill(game.seed);
  await page.getByRole("button", { name: "New game" }).click();
  await replay(page, { name: "parity", state: "", ...game });
  return game.expected;
}
