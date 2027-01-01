/** The figures a week is planned by are on the pixel boards without opening anything. */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

const board = (page: Page) => page.locator("[data-skin] .mr-board");
const strip = (page: Page) => page.getByLabel("Your week at a glance");
const value = (page: Page, label: string) => strip(page).locator("div", { has: page.locator("dt", { hasText: new RegExp(`^${label}`) }) }).locator("dd");

for (const look of ["Classic VGA", "Modern Retro"]) {
  test(`${look}: cash, projection, needs, time and plan stay in sight`, async ({ page }) => {
    await page.goto("/");
    await page.getByText("Game seed (optional)").click();
    await page.locator("#seed").fill("reopen-2");
    await page.getByRole("button", { name: "New game" }).click();
    if (look !== "Classic VGA") {
      await board(page).getByRole("button", { name: "Menu" }).click();
      await page.getByRole("combobox", { name: "Look" }).selectOption({ label: look });
    }
    await expect(page.locator("#panel")).toHaveCount(0);
    await expect(value(page, "Cash now")).toHaveText("$350.00");
    await expect(value(page, "Projected cash next week")).toHaveText(/^\$\d/);
    for (const need of ["Health", "Energy", "Happiness", "Satiety", "Stress"]) await expect(value(page, need)).toHaveText(/^\d+$/);
    await expect(value(page, "Time left")).toHaveText("14 of 14");
    await expect(value(page, "Actions planned")).toHaveText("0");
    await expect(strip(page)).toBeInViewport({ ratio: 1 });

    // A plan moves the projection and the time, and leaves the cash in hand alone.
    const projected = await value(page, "Projected cash next week").textContent();
    const small = page.getByRole("button", { name: "Locations" });
    if (await small.isVisible()) {
      await small.click();
      await page.locator('#panel [data-do="plan"][data-type="travel"]').first().click();
    } else await board(page).locator('button[data-do="plan"][data-type="travel"]').first().click();
    await expect(value(page, "Actions planned")).toHaveText("1");
    await expect(value(page, "Time left")).toHaveText("13 of 14");
    await expect(value(page, "Cash now")).toHaveText("$350.00");
    await expect(value(page, "Projected cash next week")).toHaveText(projected!);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
}
