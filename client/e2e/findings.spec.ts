/** What the first independent pass found in the screens, one test each. */
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const read = (file: string): string => readFileSync(new URL(file, import.meta.url), "utf8");
const saves = JSON.parse(read("../test-data/saves.json")) as { offer: string; course: string };

async function newGame(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "New game" }).click();
  await expect(page.getByRole("heading", { name: "Week 1 of 52" })).toBeVisible();
}

async function open(page: Page, envelope: string): Promise<void> {
  await page.goto("/");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import a save" }).click();
  await (await chooser).setFiles({ name: "save.json", mimeType: "application/json", buffer: Buffer.from(envelope) });
  await expect(page.getByRole("region", { name: "This week" })).toBeVisible();
}

test("C-1: says each reason once", async ({ page }) => {
  await newGame(page);
  await page.getByRole("button", { name: /^Employment/ }).click();
  await expect(page.getByRole("region", { name: "This week" })).toContainText("Travel to Employment");
  const reasons = await page.locator(".why").allTextContents();
  expect(reasons.length).toBeGreaterThan(0);
  for (const reason of reasons) {
    expect(reason).not.toContain("..");
    const sentences = reason.split(/(?<=[.!?]) /);
    expect(new Set(sentences).size, reason).toBe(sentences.length);
  }
});

test("C-2: does not offer to end a week that would be refused", async ({ page }) => {
  await open(page, read("../../releases/0.1.0/save.json").trim());
  await page.getByRole("button", { name: "End week" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Remove them before ending the week.");
  await expect(dialog.getByRole("button", { name: "End week" })).toHaveCount(0);
});

test("C-4: names an offer by what is offered", async ({ page }) => {
  await open(page, saves.offer);
  const offers = /Cook Has Left|Restart It|Weekend Market|Focus Group|Needs a Hand/;
  await expect(page.getByRole("button", { name: /^Accept / }).first()).toHaveAccessibleName(offers);
});

test("O8: the end-week confirmation lists the rent due, the food and the unused time", async ({ page }) => {
  await newGame(page);
  await page.getByRole("button", { name: "End week" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(/Housing and bills due: \$\d/);
  await expect(dialog).toContainText(/Food for the week: |No food for the week\./);
  await expect(dialog).toContainText("time units are unused.");
});

test("O21: shows how far each course has got and the sessions missed", async ({ page }) => {
  await open(page, saves.course);
  await expect(page.getByRole("region", { name: "Your life" })).toContainText(/\d+ of \d+ weeks done, \d+ of \d+ missed sessions/);
});

test("O28: each goal condition shows where the player stands and what is needed", async ({ page }) => {
  await newGame(page);
  const lines = await page.getByRole("region", { name: "Goals" }).getByRole("listitem").allTextContents();
  expect(lines.length).toBeGreaterThan(3);
  for (const line of lines) expect(line).toMatch(/\(now .+, needs .+\)/);
});

test("O30: says there is no rival", async ({ page }) => {
  await newGame(page);
  await expect(page.getByRole("banner").or(page.locator("header"))).toContainText("there is no rival");
});
