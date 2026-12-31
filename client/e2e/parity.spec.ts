import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

import { comparable } from "../test/parity.js";
import { playParity } from "./parity.js";

test("S32: the screens reach the save the engine, text client and MCP reach", async ({ page }) => {
  await page.goto("/");
  const expected = await playParity(page);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export" }).click();
  expect(comparable(readFileSync(await (await download).path(), "utf8"))).toBe(expected);
});
