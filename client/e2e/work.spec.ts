/** Savings and the cash warning, raises and how work is going, and the Bulgaria pack's euros. */
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

test("savings leave the bills short until the money is taken out again", async ({ page }) => {
  const { envelope, cashCents, shortCents } = JSON.parse(readFileSync(new URL("../test-data/work.json", import.meta.url), "utf8")) as
    { envelope: string; cashCents: number; shortCents: number };
  const dollars = (cents: number): string => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;
  await page.goto("/");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import a save" }).click();
  await (await chooser).setFiles({ name: "save.json", mimeType: "application/json", buffer: Buffer.from(envelope) });

  await expect(page.getByRole("region", { name: "Raise" })).toContainText("Most this job pays$");
  await expect(page.getByRole("region", { name: "How work is going" })).toContainText("Attendance:");
  await expect(page.getByRole("region", { name: "How work is going" })).toContainText("lower is better");

  const deposit = page.locator('input[data-amount="deposit_savings"]');
  await deposit.fill((cashCents / 100).toFixed(2));
  await page.locator('button[data-type="deposit_savings"]').click();
  const plan = page.getByRole("region", { name: "This week" });
  await expect(plan.getByRole("status")).toContainText(`You will be ${dollars(shortCents)} short of cash`);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  // The field starts at what the warning asks for.
  await expect(page.locator('input[data-amount="withdraw_savings"]')).toHaveValue((shortCents / 100).toFixed(2));
  await page.locator('button[data-type="withdraw_savings"]').click();
  await expect(plan.getByRole("status")).toHaveCount(0);
});

test("the Bulgaria pack reads in euros", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Setting").selectOption("Sofia, Bulgaria");
  await expect(page.locator(".title-screen")).toContainText("€");
  await page.getByRole("button", { name: "New game" }).click();
  await expect(page.getByRole("region", { name: "This week" })).toContainText("€");
  await expect(page.locator("body")).not.toContainText("$");
});
