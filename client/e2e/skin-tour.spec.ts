/** Every place and every panel, in each look and campaign: a screen that cannot be drawn shows here. */
import { expect, test, type Page } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

const SETTINGS: { name: string; choices: [string, string][] }[] = [
  { name: "Stable Life", choices: [] },
  { name: "Classic", choices: [["Game", "Classic: race a rival"]] },
  { name: "Sofia", choices: [["Setting", "Sofia, Bulgaria"]] },
];

const board = (page: Page) => page.locator("[data-skin] .mr-board");
const panel = (page: Page) => page.locator("#panel");

async function sound(page: Page, where: string): Promise<void> {
  await expect(page.locator("body"), where).not.toContainText("Something went wrong");
  await expect(page.locator("body"), where).not.toContainText("could not be drawn");
}

async function close(page: Page): Promise<void> {
  await panel(page).getByRole("button", { name: "Close" }).click();
  await expect(panel(page)).toHaveCount(0);
}

/** Opens what the selector finds, checks it, and closes it again. */
async function opened(page: Page, selector: string, where: string): Promise<void> {
  await page.locator(selector).first().click();
  await expect(panel(page), where).toBeVisible();
  await sound(page, where);
  await close(page);
}

async function panels(page: Page, where: string): Promise<void> {
  // Classic is gone into before its actions show.
  const enter = board(page).locator('button[data-do="enter"].here');
  if (await enter.count()) await enter.click();
  await sound(page, where);
  const types = await board(page).locator("button.act").evaluateAll((list) => list.map((b) => (b as HTMLElement).dataset["key"]!));
  for (const key of types) await opened(page, `.mr-board button[data-key="${key}"]`, `${where}, ${key}`);
  await opened(page, '.mr-board button[data-panel="plan"]', `${where}, plan`);
  await opened(page, '.mr-board button[data-panel="details"]', `${where}, details`);
  await opened(page, '.mr-board button[data-panel="menu"]', `${where}, menu`);
  await opened(page, '.mr-board button.here[data-panel="here"], .mr-small button[data-panel="here"]:visible', `${where}, all actions`);
}

for (const setting of SETTINGS) {
  for (const look of ["Classic VGA", "Modern Retro", "Text only"]) {
    test(`every place opens and reopens in ${look}, ${setting.name}`, async ({ page }) => {
      test.setTimeout(400_000);
      await page.goto("/");
      for (const [label, option] of setting.choices) await page.getByRole("combobox", { name: label }).selectOption({ label: option });
      await page.getByText("Game seed (optional)").click();
      await page.locator("#seed").fill("reopen-2");
      await page.getByRole("button", { name: "New game" }).click();
      await expect(board(page)).toBeVisible();
      if (look !== "Classic VGA") {
        await board(page).getByRole("button", { name: "Menu" }).click();
        await page.getByRole("combobox", { name: "Look" }).selectOption({ label: look });
        if (look === "Modern Retro") await expect(page.locator('[data-skin="modern-retro"]')).toBeVisible();
      }
      const text = look === "Text only";

      const places = ["home", "market", "bank", "employment-office", "workplace", "recreation-area", "community-college", "department-of-forms"];
      // Home comes last: the game starts there.
      for (const place of [...places.slice(1), "home"]) {
        const where = `${setting.name}, ${look}, ${place}`;
        if (place !== "home") {
          if (text) await page.locator(`[data-target="${place}"]:visible`).first().click();
          else {
            const way = board(page).locator(`button.place[data-target="${place}"]:visible`);
            if (await way.count()) await way.first().click();
            else {
              await page.locator('.mr-small button[data-panel="locations"]').click();
              await panel(page).locator(`[data-target="${place}"]`).first().click();
            }
          }
          // The board is redrawn with the trip planned: a fault in drawing it leaves the old one.
          if (!text) await expect(board(page).locator("button.plan"), where).toHaveAttribute("aria-label", /^Plan [1-9]/);
          await expect(panel(page), where).toHaveCount(0);
        }
        await sound(page, where);
        if (!text) await panels(page, where);
        await page.reload();
        await page.getByRole("button", { name: "Continue" }).click();
        await expect(text ? page.getByRole("region", { name: "This week" }) : board(page), where).toBeVisible();
        await sound(page, `${where}, reopened`);
        if (!text) await panels(page, `${where}, reopened`);
        // The way back is free: each place is visited from home.
        if (place !== "home") {
          if (!text) await board(page).locator('button.plan').click();
          const removes = page.getByRole("button", { name: /^Remove/ });
          while (await removes.count()) {
            const before = await removes.count();
            await removes.last().click();
            await expect(removes).toHaveCount(before - 1);
          }
          if (!text) await close(page);
        }
      }
    });
  }
}
