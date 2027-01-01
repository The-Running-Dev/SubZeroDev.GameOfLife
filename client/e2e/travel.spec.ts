/** A planned journey arrives and opens what was asked for, whether or not anything is animated. */
import { expect, test, type Page } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

const board = (page: Page) => page.locator("[data-skin] .mr-board");
const panel = (page: Page) => page.locator("#panel");
const heading = (page: Page) => panel(page).getByRole("heading").first();

async function newGame(page: Page, look: string): Promise<void> {
  await page.goto("/");
  await page.getByText("Game seed (optional)").click();
  await page.locator("#seed").fill("reopen-2");
  await page.getByRole("button", { name: "New game" }).click();
  await expect(board(page)).toBeVisible();
  if (look === "Classic VGA") return;
  await board(page).getByRole("button", { name: "Menu" }).click();
  await page.getByRole("combobox", { name: "Look" }).selectOption({ label: look });
  await expect(page.locator('[data-skin="modern-retro"]')).toBeVisible();
}

/** Somewhere a step away or farther off: a building on a wide board, the list of places on a phone. */
async function go(page: Page, phone: boolean, action: "plan" | "route"): Promise<void> {
  const choice = action === "plan" ? '[data-do="plan"][data-type="travel"]' : '[data-do="route"]';
  if (!phone) return board(page).locator(`.place${choice}, button${choice}`).first().click();
  await page.getByRole("button", { name: "Locations" }).click();
  await panel(page).locator(choice).first().click();
}

/** The plan, as the board counts it and the panel lists it. */
async function entries(page: Page): Promise<string[]> {
  await board(page).getByRole("button", { name: /^Plan \d/ }).click();
  const listed = await panel(page).locator("ol > li").allTextContents();
  await panel(page).getByRole("button", { name: "Close" }).first().click();
  return listed;
}

for (const look of ["Classic VGA", "Modern Retro"]) {
  for (const motion of ["reduce", "no-preference"] as const) {
    test(`${look}, motion ${motion}: a shortcut arrives and opens what it named, once`, async ({ page }, info) => {
      await page.emulateMedia({ reducedMotion: motion });
      await newGame(page, look);
      // A shortcut on the board names a thing to do at a place that is not this one.
      test.skip(info.project.name !== "desktop" || look !== "Classic VGA", "only Classic's wide board has shortcuts that travel");
      const shortcut = board(page).locator("button[data-open]").first();
      const type = await shortcut.getAttribute("data-open");
      await shortcut.click();
      await expect(panel(page)).toBeVisible();
      await expect(panel(page).locator(`[data-do="plan"][data-type="${type}"]`).first()).toBeVisible();
      // Nothing further happens after it has arrived.
      await panel(page).getByRole("button", { name: "Close" }).first().click();
      await page.waitForTimeout(2000);
      await expect(panel(page)).toHaveCount(0);
      expect(await entries(page)).toHaveLength(1);
    });

    test(`${look}, motion ${motion}: one step and several steps both arrive`, async ({ page }, info) => {
      const phone = info.project.name === "phone";
      await page.emulateMedia({ reducedMotion: motion });
      await newGame(page, look);
      await go(page, phone, "plan");
      if (look === "Classic VGA") await expect(board(page).getByRole("button", { name: "Done" })).toBeVisible();
      expect(await entries(page)).toHaveLength(1);

      await go(page, phone, "route");
      if (look === "Classic VGA") await expect(board(page).getByRole("button", { name: "Done" })).toBeVisible();
      const listed = await entries(page);
      expect(listed.length).toBeGreaterThan(2);
      await page.waitForTimeout(2000);
      expect(await entries(page)).toEqual(listed);
    });
  }

  test(`${look}: a walk interrupted by a redraw, a new journey or a finished week`, async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "walked on the map");
    await newGame(page, look);
    const done = board(page).getByRole("button", { name: "Done" });
    const farthest = board(page).getByRole("button", { name: /^Department of Forms,/ });

    // Opening the menu redraws the board in the middle of the walk.
    await farthest.click();
    await expect(page.locator("#walker.walking")).toHaveCount(1);
    await board(page).getByRole("button", { name: "Menu" }).click();
    await panel(page).getByRole("button", { name: "Close" }).first().click();
    if (look === "Classic VGA") await expect(done).toBeVisible();
    expect((await entries(page)).length).toBeGreaterThan(1);

    // The week is finished on the way: the old journey opens nothing afterwards.
    if (look === "Classic VGA") await done.click();
    await go(page, false, "route");
    await board(page).getByRole("button", { name: "End week" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "End week" }).click();
    await page.getByRole("button", { name: "Carry on" }).click();
    await page.waitForTimeout(2000);
    await expect(panel(page)).toHaveCount(0);
  });
}
