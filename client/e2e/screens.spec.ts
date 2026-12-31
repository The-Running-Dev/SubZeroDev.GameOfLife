/** A won race, warnings and dismissal, raises, savings in the money goal, and every campaign's screen. */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

interface Saved {
  envelope: string;
  next?: number;
  pay?: string;
  total?: string;
  savings?: string;
}

const saved = (name: string): Saved => (JSON.parse(readFileSync(new URL("../test-data/screens.json", import.meta.url), "utf8")) as Record<string, Saved>)[name]!;

async function open(page: Page, name: string): Promise<Saved> {
  const save = saved(name);
  await page.goto("/");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import a save" }).click();
  await (await chooser).setFiles({ name: "save.json", mimeType: "application/json", buffer: Buffer.from(save.envelope) });
  await expect(page.getByRole("region", { name: "This week" })).toBeVisible();
  return save;
}

/** Ends the week and hands back what was said of it, still open. */
async function endWeek(page: Page) {
  await page.getByRole("region", { name: "This week" }).getByRole("button", { name: "End week" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "End week" }).click();
  await expect(page.getByRole("dialog")).toContainText("What happened");
  return page.getByRole("dialog");
}
const carryOn = (page: Page) => page.getByRole("button", { name: "Carry on" }).click();

async function sound(page: Page): Promise<void> {
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

test("the player finishing first wins the race", async ({ page }) => {
  await open(page, "win");
  await endWeek(page);
  await carryOn(page);
  await expect(page.locator("#ending")).toHaveText("You made it. A goose looks over your papers, finds nothing wrong, and is visibly annoyed.");
  await expect(page.getByRole("region", { name: "Rival" })).toContainText("Still in the race, and looking pleased about it.");
  await sound(page);
});

test("a warning is said with its cause, in the week's report and on the job's card", async ({ page }) => {
  await open(page, "warn");
  const work = page.getByRole("region", { name: "How work is going" });
  await expect(work).toContainText("No warnings.");
  await expect(work).toContainText("This week would add a warning.");
  const report = await endWeek(page);
  await expect(report).toContainText(/A note about your attendance|your work isn't good enough/);
  await expect(report).not.toContainText("let go");
  await carryOn(page);
  await expect(work).toContainText(/Warnings: 1\. .*(A note about your attendance|your work isn't good enough)/);
  await expect(work).not.toContainText("let go");
  await sound(page);
});

test("a week with nothing wrong clears the warning", async ({ page }) => {
  await open(page, "recover");
  const work = page.getByRole("region", { name: "How work is going" });
  await expect(work).toContainText("Warnings: 1.");
  await expect(await endWeek(page)).toContainText("A warning was cleared.");
  await carryOn(page);
  await expect(work).toContainText("No warnings.");
});

test("a dismissal is foretold, then said with its cause", async ({ page }) => {
  await open(page, "dismiss");
  await expect(page.getByRole("region", { name: "How work is going" })).toContainText("On this plan the week ends with you dismissed.");
  const report = await endWeek(page);
  await expect(report).toContainText(/absent often enough|let go because your work wasn't good enough/);
  await expect(report).toContainText("You were let go.");
  await carryOn(page);
  await expect(page.getByRole("region", { name: "How work is going" })).toHaveCount(0);
});

for (const [name, said] of [["granted", "You negotiated your terms."], ["refused", "Your employer turned down your request for a raise."]] as const) {
  test(`a raise ${name} is said, and the eight-week wait with its reason`, async ({ page }) => {
    const { next } = await open(page, name);
    await expect(await endWeek(page)).toContainText(said);
    await carryOn(page);
    await expect(page.getByRole("region", { name: "Raise" })).toContainText(`Next request heard fromweek ${next}`);
    // A raise is asked for at work, so that is where the refusal is read.
    const where = page.getByRole("region", { name: "Where to go" });
    if (!(await where.getByRole("heading", { level: 2, name: "Workplace" }).count())) {
      await where.getByRole("button", { name: /^Workplace/ }).first().click();
      await expect(page.getByRole("region", { name: "This week" })).toContainText("Travel to Workplace");
    }
    await page.getByRole("group").filter({ hasText: /^Not possible yet/ }).locator("summary").first().click();
    const option = page.getByRole("listitem").filter({ has: page.locator('button[data-type="negotiate_job_terms"]') });
    await expect(option.locator("button")).toHaveAttribute("aria-disabled", "true");
    await expect(option).toContainText("It's too soon to ask for another raise.");
    await sound(page);
  });
}

test("no raise is offered past the most the job pays", async ({ page }) => {
  const { pay } = await open(page, "top");
  const card = page.getByRole("region", { name: "Raise" });
  await expect(card).toContainText(`Weekly pay${pay}`);
  await expect(card).toContainText(`Most this job pays${pay}`);
  await expect(card).toContainText("A raise would addnothing");
  await expect(card).not.toContainText("Chance");
  await expect(page.locator('button[data-type="negotiate_job_terms"]')).toHaveAttribute("aria-disabled", "true");
});

test("money moved into savings still counts toward the money goal", async ({ page }) => {
  const { total, savings } = await open(page, "savings");
  await endWeek(page);
  await carryOn(page);
  await expect(page.getByRole("region", { name: "Your life" })).toContainText(`Savings${savings}`);
  await expect(page.getByRole("region", { name: "Goals" })).toContainText(`Cash and savings (now ${total}, needs at least $2,000.00)`);
});

for (const [difficulty, rival] of [["Standard", "Vivian Stahl, Already Early"], ["Hard", "Gordon Pell, Who Has a Plan"]] as const) {
  test(`${difficulty} Classic against ${rival} starts and plays a week`, async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Game", { exact: true }).selectOption("Classic: race a rival");
    await page.getByLabel("Difficulty").selectOption(difficulty);
    await page.getByLabel("Rival", { exact: true }).selectOption(rival);
    await page.getByRole("button", { name: "New game" }).click();
    await page.getByRole("region", { name: "Where to go" }).getByRole("button", { name: /^Market/ }).first().click();
    await endWeek(page);
    await carryOn(page);
    await expect(page.getByRole("heading", { name: /^Week 2 of/ })).toBeVisible();
    await expect(page.getByRole("region", { name: "Rival" }).getByRole("heading", { name: rival })).toBeVisible();
  });
}

test("the Sofia game plays a week, reopens and reads in euros", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Setting").selectOption("Sofia, Bulgaria");
  await page.getByRole("button", { name: "New game" }).click();
  await sound(page);
  await page.getByRole("region", { name: "Where to go" }).getByRole("button", { name: /Market/ }).first().click();
  await expect(await endWeek(page)).toContainText("€");
  await carryOn(page);
  await page.reload();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: /^Week 2 of/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "Your life" })).toContainText("€");
  await expect(page.locator("body")).not.toContainText("$");
  await sound(page);
});

test("a job left with a warning says so before the player applies to it again", async ({ page }) => {
  const kept = JSON.parse(readFileSync(new URL("../test-data/kept.json", import.meta.url), "utf8")) as { envelope: string; warnings: number };
  await page.goto("/");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import a save" }).click();
  await (await chooser).setFiles({ name: "save.json", mimeType: "application/json", buffer: Buffer.from(kept.envelope) });
  const said = `Warnings already against you: ${kept.warnings}.`;
  const option = page.getByRole("listitem").filter({ has: page.locator('button[data-type="apply_for_job"][data-target="job-dishwasher"]') });
  await expect(option).toContainText(said);
  await page.getByRole("region", { name: "Jobs" }).getByText("Jobs and what they ask").click();
  await expect(page.getByRole("region", { name: "Jobs" })).toContainText(said);
  await sound(page);
});

test("an offer of a job left in a poor state says so before it is accepted", async ({ page }) => {
  const asked = JSON.parse(readFileSync(new URL("../test-data/asked.json", import.meta.url), "utf8")) as { envelope: string; offer: string; said: string };
  await page.goto("/");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import a save" }).click();
  await (await chooser).setFiles({ name: "save.json", mimeType: "application/json", buffer: Buffer.from(asked.envelope) });
  const option = page.getByRole("listitem").filter({ has: page.locator(`button[data-type="accept_opportunity"][data-target="${asked.offer}"]`) });
  await expect(option).toContainText(asked.said);
  await sound(page);
});
