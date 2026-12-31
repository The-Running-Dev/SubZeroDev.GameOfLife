/**
 * The solo game and Classic chosen in the screens, the rival's public progress, a loss to the rival,
 * and saves that reopen in their own campaign.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const GORDON = "Gordon Pell, Who Has a Plan";
const VIVIAN = "Vivian Stahl, Already Early";

async function classic(page: Page, difficulty: string, rival: string): Promise<void> {
  await page.getByLabel("Game", { exact: true }).selectOption("Classic: race a rival");
  await page.getByLabel("Difficulty").selectOption(difficulty);
  await page.getByLabel("Rival", { exact: true }).selectOption(rival);
}

test("Classic is chosen in two choices, with the advantages said before the start", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByLabel("Difficulty")).toHaveCount(0);
  await classic(page, "Standard", GORDON);
  await expect(page.getByText("The rival starts with nothing that you do not.")).toBeVisible();
  await expect(page.getByText(/^Only one of you can hold each of these at a time: /)).toBeVisible();
  await classic(page, "Hard", VIVIAN);
  await expect(page.getByText("The rival starts with: Cooking +30, Programming +30, Discipline +30.")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole("button", { name: "New game" }).click();
  const card = page.getByRole("region", { name: "Rival" });
  await expect(card.getByRole("heading", { name: VIVIAN })).toBeVisible();
  await expect(card).toContainText("Still in the race, and looking pleased about it.");
  await expect(card).toContainText(/Milestones\d+ of \d+/);
  await expect(card).toContainText("Cooking +30, Programming +30, Discipline +30");
  await expect(card.getByRole("listitem").first()).toContainText(/not yet|achieved/);
  await expect(page.getByText(`Classic: you are racing ${VIVIAN}.`)).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  await page.reload();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(card.getByRole("heading", { name: VIVIAN })).toBeVisible();
});

test("a solo save and a Classic save each reopen in their own game", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New game" }).click();
  await expect(page.getByText("Solo challenge: there is no rival.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Rival" })).toHaveCount(0);
  await page.getByRole("button", { name: "Menu" }).click();

  await classic(page, "Standard", GORDON);
  await page.getByRole("button", { name: "New game" }).click();
  await expect(page.getByRole("region", { name: "Rival" })).toBeVisible();
  await page.getByRole("button", { name: "Menu" }).click();

  const saves = page.getByRole("listitem").filter({ hasText: "Week 1" });
  await saves.filter({ hasText: "Solo challenge" }).getByRole("button", { name: /^Load/ }).click();
  await expect(page.getByText("Solo challenge: there is no rival.")).toBeVisible();
  await page.getByRole("button", { name: "Menu" }).click();
  await saves.filter({ hasText: GORDON }).getByRole("button", { name: /^Load/ }).click();
  await expect(page.getByRole("region", { name: "Rival" }).getByRole("heading", { name: GORDON })).toBeVisible();
});

test("the rival finishing first is said as that", async ({ page }) => {
  const { envelope, rival } = JSON.parse(readFileSync(new URL("../test-data/rival-win.json", import.meta.url), "utf8")) as { envelope: string; rival: string };
  await page.goto("/");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import a save" }).click();
  await (await chooser).setFiles({ name: "save.json", mimeType: "application/json", buffer: Buffer.from(envelope) });
  await page.getByRole("button", { name: "End week" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "End week" }).click();
  await expect(page.getByRole("dialog")).toContainText("Your rival got there first.");
  await page.getByRole("button", { name: "Carry on" }).click();
  await expect(page.getByRole("heading", { name: `${rival} got there first and would like you to see the certificate.` })).toBeVisible();
  await expect(page.getByRole("region", { name: "Rival" })).toContainText("Has reached every goal.");
  // The week that ended the game is said beside the ending, and still after opening the save again.
  const ending = page.locator("section", { has: page.locator("#ending") });
  await expect(ending).toContainText("Your rival got there first.");
  await page.reload();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(ending).toContainText("Your rival got there first.");
});

test("a post or home the rival holds is shown as taken before it is planned for", async ({ page }) => {
  const { envelope, name, rival } = JSON.parse(readFileSync(new URL("../test-data/rival-taken.json", import.meta.url), "utf8")) as { envelope: string; name: string; rival: string };
  await page.goto("/");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import a save" }).click();
  await (await chooser).setFiles({ name: "save.json", mimeType: "application/json", buffer: Buffer.from(envelope) });
  await expect(page.getByRole("region", { name: "Taken" })).toContainText(`${name}: Taken by ${rival}.`);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
