/** The pixel looks: a look changes what is drawn and nothing else, and the game plays under it. */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// The other suites play the text screens; this one starts as a new player does.
test.use({ storageState: { cookies: [], origins: [] } });

async function newGame(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByText("Game seed (optional)").click();
  await page.locator("#seed").fill("reopen-2");
  await page.getByRole("button", { name: "New game" }).click();
  await expect(board(page)).toBeVisible();
}
const board = (page: Page) => page.locator("[data-skin] .mr-board");
const panel = (page: Page) => page.locator("#panel");
/** On a pixel board the choice is in the game menu; on the text screen it is at the top. */
async function look(page: Page, name: string): Promise<void> {
  if (await board(page).count()) await board(page).getByRole("button", { name: "Menu" }).click();
  await page.getByRole("combobox", { name: "Look" }).selectOption({ label: name });
}

async function sound(page: Page): Promise<void> {
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

test("the look is chosen, kept, and changes nothing in the game", async ({ page }) => {
  await newGame(page);
  await look(page, "Text only");
  const before = await page.getByRole("region", { name: "This week" }).textContent();
  await look(page, "Modern Retro");
  await expect(board(page)).toBeVisible();
  await sound(page);
  await look(page, "Text only");
  expect(await page.getByRole("region", { name: "This week" }).textContent()).toBe(before);
  await look(page, "Modern Retro");
  await page.reload();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(board(page)).toBeVisible();
});

for (const name of ["Classic VGA", "Modern Retro"]) {
test(`a week is played from the board in ${name}`, async ({ page }, info) => {
  await newGame(page);
  await look(page, name);
  await page.screenshot({ path: info.outputPath("board.png"), fullPage: true });

  // Going somewhere: the board on a wide screen, the list on a phone.
  if (info.project.name === "desktop") await board(page).getByRole("button", { name: /^Market,/ }).click();
  else {
    await page.getByRole("button", { name: "Locations" }).click();
    await panel(page).getByRole("button", { name: /^Market/ }).first().click();
  }
  await expect(panel(page)).toHaveCount(0);
  // Classic walks on the map and then goes in; Modern shows the place at once.
  await expect(board(page).getByRole("button", { name: "Plan 1" })).toBeVisible();
  if (name === "Classic VGA") await expect(board(page).getByRole("button", { name: "Done" })).toBeVisible();

  // What a purchase costs and does is read before it is planned.
  await board(page).getByRole("button", { name: "Buy", exact: true }).click();
  await expect(panel(page)).toContainText("$");
  await page.screenshot({ path: info.outputPath("buy.png") });
  await sound(page);
  await panel(page).locator('button[data-type="shop"]:not([aria-disabled])').first().click();
  await panel(page).getByRole("button", { name: "Close" }).click();
  await expect(board(page).getByRole("button", { name: "Plan 2" })).toBeVisible();

  await board(page).getByRole("button", { name: "Undo last step" }).click();
  await expect(board(page).getByRole("button", { name: "Plan 1" })).toBeVisible();
  await board(page).getByRole("button", { name: "Undo last step" }).click();
  await expect(board(page).getByRole("button", { name: "Plan 0" })).toBeVisible();

  await board(page).getByRole("button", { name: "End week" }).click();
  await page.locator("#dialog").getByRole("button", { name: "End week" }).click();
  await expect(page.locator("#dialog")).toContainText("What happened");
  await page.getByRole("button", { name: "Carry on" }).click();
  await expect(board(page)).toBeVisible();
  await page.screenshot({ path: info.outputPath("week2.png"), fullPage: true });
});
}

test("a new player sees Classic VGA, on the map, and Sofia's names over the painted signs", async ({ page }, info) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Setting" }).selectOption({ label: "Sofia, Bulgaria" });
  await page.getByRole("button", { name: "New game" }).click();
  await expect(page.locator('[data-skin="classic-vga"]')).toBeVisible();
  await expect(board(page).getByRole("button", { name: "Done" })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("sofia.png") });
  await sound(page);
});

test("on a phone the actions come before the ways elsewhere, in every look", async ({ page }, info) => {
  test.skip(info.project.name !== "phone");
  const top = async (selector: string) => (await page.locator(selector).first().boundingBox())!.y;
  const actionsFirst = async (root: string) => expect(await top(`${root} .where .do button`)).toBeLessThan(await top(`${root} .where .go button`));
  await newGame(page);
  await page.getByRole("button", { name: "All actions here" }).click();
  await actionsFirst("#panel");
  await panel(page).getByRole("button", { name: "Close" }).click();
  await look(page, "Modern Retro");
  await page.getByRole("button", { name: "Locations" }).click();
  expect(await top("#panel .where .go button")).toBeLessThan(await top("#panel .where .do button"));
  await panel(page).getByRole("button", { name: "Close" }).click();
  await look(page, "Text only");
  await actionsFirst("#app");
});

test("what a trip costs is written on the building before it is tapped", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "the buildings are not controls on a phone, where the list says it");
  await newGame(page);
  await expect(board(page).getByRole("button", { name: /^Market,/ }).locator(".fare")).toBeVisible();
  await expect(board(page).getByRole("button", { name: /^Market,/ }).locator(".fare")).toHaveText(/\d+ time/);
});

for (const name of ["Classic VGA", "Modern Retro"]) {
  test(`a course in trouble is said on the board and at the week's end in ${name}`, async ({ page }, info) => {
    await newGame(page);
    await look(page, name);
    await page.getByRole("button", { name: "Locations" }).or(board(page).getByRole("button", { name: /^Community College,/ })).filter({ visible: true }).first().click();
    if (info.project.name === "phone") await panel(page).getByRole("button", { name: /^Community College/ }).first().click();
    await expect(board(page).getByRole("button", { name: /^Plan [1-9]/ })).toBeVisible();
    const inside = board(page).locator('button[data-do="enter"].here');
    if (await inside.count()) await inside.click();
    await board(page).getByRole("button", { name: "Enrol", exact: true }).click();
    await panel(page).locator('button[data-type="enroll_course"]:not([aria-disabled])').first().click();
    await panel(page).getByRole("button", { name: "Close" }).click();
    // Nothing is studied or attended, so the course goes wrong within a few weeks.
    const warning = page.locator(".mr-alerts .banner", { hasText: /At risk of failing|Fails at the end of this week|Cannot be passed/ });
    for (let week = 0; week < 3 && !(await warning.count()); week++) {
      await board(page).getByRole("button", { name: "End week" }).click();
      await page.locator("#dialog").getByRole("button", { name: "End week" }).click();
      await page.getByRole("button", { name: "Carry on" }).click();
    }
    await expect(warning.first()).toBeVisible();
    await page.screenshot({ path: info.outputPath("warning.png"), fullPage: true });
    await board(page).getByRole("button", { name: "End week" }).click();
    await expect(page.locator("#dialog")).toContainText(/At risk of failing|Fails at the end of this week|Cannot be passed/);
  });
}
