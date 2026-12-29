/** The largest save, in the screens and IndexedDB. The sizes are made in test/limits.test.ts. */
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

import { fill, type Limit } from "./limit.js";

const { near, over } = JSON.parse(readFileSync(new URL("../test-data/limit.json", import.meta.url), "utf8")) as Limit;
const LARGEST = 2 * 1024 * 1024;

async function importSave(page: Page, envelope: string): Promise<void> {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import a save" }).click();
  await (await chooser).setFiles({ name: "save.json", mimeType: "application/json", buffer: Buffer.from(envelope) });
}

async function exported(page: Page): Promise<string> {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export" }).first().click();
  return readFileSync(await (await download).path(), "utf8");
}

test("size limit: a step that would not fit is refused and the last save is kept", async ({ page }) => {
  await page.goto("/");
  await importSave(page, near);
  const taken = await fill(page);
  expect(taken).toBeGreaterThan(0);

  const saved = await exported(page);
  expect(saved.length).toBeLessThanOrEqual(LARGEST);
  await page.reload();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("region", { name: "This week" }).getByRole("listitem")).toHaveCount(taken);
  expect(await exported(page)).toBe(saved);
});

test("size limit: an oversized file and an overlong seed are refused", async ({ page }) => {
  await page.goto("/");
  await importSave(page, over);
  await expect(page.getByRole("alert")).toContainText("too large");
  await expect(page.getByRole("button", { name: "Continue" })).toHaveCount(0);

  await page.getByText("Game seed (optional)").click();
  const seed = page.getByRole("textbox");
  await seed.fill("s".repeat(201));
  await expect(seed).toHaveValue("s".repeat(201));
  await page.getByRole("button", { name: "New game" }).click();
  await expect(page.getByRole("dialog")).toContainText("A seed can be at most 200 characters. This one has 201.");
});
