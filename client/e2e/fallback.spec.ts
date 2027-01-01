/** A look whose pictures fail, or which cannot be drawn, gives way to the text screens and costs nothing. */
import { expect, test, type Page } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

const board = (page: Page) => page.locator("[data-skin] .mr-board");
const week = (page: Page) => page.getByRole("region", { name: "This week" });
const alert = (page: Page) => page.getByRole("alert");
const kept = (page: Page) => page.evaluate(() => localStorage.getItem("goose.ui.skin.v1"));
const retry = (page: Page) => page.getByRole("button", { name: "Try again" });
const look = (page: Page) => page.getByRole("combobox", { name: "Look" });

async function newGame(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByText("Game seed (optional)").click();
  await page.locator("#seed").fill("reopen-2");
  await page.getByRole("button", { name: "New game" }).click();
}
/** One journey planned from the text screen. */
const planOne = (page: Page) => page.locator('[data-do="plan"][data-type="travel"]').first().click();
const planned = (page: Page) => week(page).locator("[data-do=\"remove\"]").evaluateAll((all) => all.map((b) => b.getAttribute("aria-label")));

const pictures = { "a missing picture": { status: 404, body: "" }, "a damaged picture": { status: 200, body: "not a picture" } };

for (const [fault, reply] of Object.entries(pictures)) {
  test(`${fault}: the text screens open, say why, and the choice of look is kept`, async ({ page }) => {
    let failing = true;
    let asked = 0;
    await page.route(/vga[^/]*\.png/, (route) => {
      if (!failing) return route.continue();
      asked++;
      return route.fulfill({ status: reply.status, contentType: "image/png", body: reply.body });
    });
    await newGame(page);
    await expect(alert(page)).toContainText("The pictures for Classic VGA could not be loaded");
    await expect(week(page)).toBeVisible();
    await expect(board(page)).toHaveCount(0);

    await planOne(page);
    const plan = await planned(page);
    expect(plan.length).toBeGreaterThan(0);
    // Redraws do not go back for the picture, and the choice is still the look that failed.
    const first = asked;
    await page.waitForTimeout(500);
    expect(asked).toBe(first);
    expect(await kept(page)).toBeNull();

    // Another look works, with the plan as it was.
    await look(page).selectOption({ label: "Modern Retro" });
    await expect(board(page)).toBeVisible();
    await expect(board(page).getByRole("button", { name: "Plan 1" })).toBeVisible();

    await board(page).getByRole("button", { name: "Menu" }).click();
    await look(page).selectOption({ label: "Classic VGA" });
    await expect(alert(page)).toContainText("Classic VGA");
    failing = false;
    await retry(page).click();
    await expect(board(page)).toBeVisible();
    await expect(board(page).getByRole("button", { name: "Plan 1" })).toBeVisible();
    expect(await kept(page)).toBe("classic-vga");
  });
}

test("a saved game opens in plain text when the pictures are broken, and is not touched", async ({ page }) => {
  await newGame(page);
  await expect(board(page)).toBeVisible();
  await board(page).getByRole("button", { name: "Menu" }).click();
  await look(page).selectOption({ label: "Text only" });
  await planOne(page);
  const plan = await planned(page);
  expect(plan).toHaveLength(1);
  const before = await week(page).textContent();
  await look(page).selectOption({ label: "Classic VGA" });
  await expect(board(page)).toBeVisible();

  await page.route(/\.png/, (route) => route.fulfill({ status: 404, body: "" }));
  await page.reload();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(alert(page)).toContainText("could not be loaded");
  expect(await planned(page)).toEqual(plan);
  expect(await week(page).textContent()).toBe(before);
  expect(await kept(page)).toBe("classic-vga");
});

test("a look that throws while drawing gives way to the text screens, once", async ({ page }) => {
  await page.addInitScript(() => {
    const sin = Math.sin;
    // Only the painted clocks ask for a sine.
    Math.sin = (x) => {
      if ((window as unknown as { failing?: boolean }).failing !== false) {
        (window as unknown as { thrown: number }).thrown = ((window as unknown as { thrown?: number }).thrown ?? 0) + 1;
        throw new Error("the clock cannot be drawn");
      }
      return sin(x);
    };
  });
  await newGame(page);
  await expect(alert(page)).toContainText("Classic VGA could not be drawn");
  await planOne(page);
  expect(await page.evaluate(() => (window as unknown as { thrown: number }).thrown)).toBe(1);
  await expect(week(page)).toBeVisible();
  await page.evaluate(() => ((window as unknown as { failing: boolean }).failing = false));
  await retry(page).click();
  await expect(board(page).getByRole("button", { name: "Plan 1" })).toBeVisible();
});
