/** The borrowing limit in the screens. Every figure comes from the engine (test/borrowing.test.ts). */
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

import type { Borrowing } from "./borrowing.js";
import { oddCents } from "./cents.js";
import { money } from "./thefts.js";

const recorded = JSON.parse(readFileSync(new URL("../test-data/borrowing.json", import.meta.url), "utf8")) as Borrowing;

async function open(page: Page, envelope: string): Promise<void> {
  await page.goto("/");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import a save" }).click();
  await (await chooser).setFiles({ name: "save.json", mimeType: "application/json", buffer: Buffer.from(envelope) });
  await expect(page.getByRole("region", { name: "This week" })).toBeVisible();
}

test("borrowing: shows the limit, refuses over it, lends all of it and shows what is owed", async ({ page }) => {
  const { worked, after, owing } = recorded;
  await open(page, worked.envelope);
  const life = page.getByRole("region", { name: "Your life" });
  await expect(life).toContainText(`Borrowing limit${money(worked.limitCents)}`);
  await expect(life).toContainText(`Can borrow now${money(worked.availableCents)}`);
  await expect(life).toContainText(`Pay counted toward the limit${worked.recentPayCents.map(money).join(", ")}`);
  await expect(page.getByText(`You can borrow up to ${money(worked.availableCents)}.`)).toBeVisible();

  const amount = page.locator('[data-amount="borrow_money"]');
  const borrow = page.locator('[data-do="plan"][data-type="borrow_money"]');
  await amount.fill(((worked.availableCents + 1) / 100).toFixed(2));
  await borrow.click();
  await expect(page.getByRole("dialog")).toContainText(/borrow|limit|credit|lend/i);
  await page.getByRole("dialog").getByRole("button").click();

  await amount.fill((worked.availableCents / 100).toFixed(2));
  await borrow.click();
  const week = page.getByRole("region", { name: "This week" });
  await expect(week).toContainText(`Borrow ${money(worked.availableCents)}`);
  await week.getByRole("button", { name: "End week" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "End week" }).click();
  await page.getByRole("button", { name: "Carry on" }).click();

  await expect(life).toContainText(`Debt${money(owing.debtCents)}`);
  await expect(life).toContainText(`Can borrow now${money(owing.availableCents)}`);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export" }).click();
  const saved = readFileSync(await (await download).path(), "utf8");
  expect({ ...(JSON.parse(saved) as { state: object }).state, gameId: "x" }).toEqual(after);
});

test("borrowing: nothing to lend four weeks after the last wage", async ({ page }) => {
  await open(page, recorded.lapsed);
  const life = page.getByRole("region", { name: "Your life" });
  await expect(life).toContainText("Borrowing limit$0.00");
  await expect(life).toContainText("Can borrow now$0.00");
  const borrow = page.locator('[data-do="plan"][data-type="borrow_money"]');
  await expect(borrow).toHaveAttribute("aria-disabled", "true");
  await expect(borrow.locator("xpath=..")).toContainText(/borrow|limit|credit|lend/i);
});

test("borrowing: odd cents are borrowed and repaid exactly", async ({ page }) => {
  const { worked, cents } = recorded;
  await open(page, worked.envelope);
  await oddCents(page, worked.availableCents);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export" }).click();
  const saved = readFileSync(await (await download).path(), "utf8");
  expect({ ...(JSON.parse(saved) as { state: object }).state, gameId: "x" }).toEqual(cents);
});
