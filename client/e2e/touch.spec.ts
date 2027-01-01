/** On a phone, held either way, and on a zoomed screen, every control on a pixel look can be touched. */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] }, hasTouch: true });

const board = (page: Page) => page.locator("[data-skin] .mr-board");
const panel = (page: Page) => page.locator("#panel");

async function newGame(page: Page, look: string): Promise<void> {
  await page.addInitScript((value) => localStorage.setItem("goose.ui.skin.v1", value), look);
  await page.goto("/");
  await page.getByText("Game seed (optional)").click();
  await page.locator("#seed").fill("reopen-2");
  await page.getByRole("button", { name: "New game" }).click();
  await expect(board(page)).toBeVisible();
}

/** The controls outside any dialog that are too small, or lie on top of one another. */
async function faults(page: Page): Promise<string[]> {
  return page.locator(".mr button").evaluateAll((all) => {
    const shown = all.filter((e) => !e.closest("dialog") && e.getClientRects().length)
      .map((e) => ({ name: e.getAttribute("aria-label") ?? e.textContent!.trim(), r: e.getBoundingClientRect() }));
    const small = shown.filter(({ r }) => r.width < 43.9 || r.height < 43.9).map((b) => `${b.name} is ${Math.round(b.r.width)}x${Math.round(b.r.height)}`);
    const over = shown.flatMap((a, i) => shown.slice(i + 1)
      .filter((b) => Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 1 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 1)
      .map((b) => `${a.name} overlaps ${b.name}`));
    return [...small, ...over];
  });
}

// The last is a desktop window zoomed to 200%, which leaves the page 640 by 400.
const screens = [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 932, height: 430 }, { width: 640, height: 400 }];

for (const look of ["classic-vga", "modern-retro"]) {
  for (const viewport of screens) {
    test(`${look} at ${viewport.width}x${viewport.height}`, async ({ page }, info) => {
      test.skip(info.project.name !== "phone", "one run is enough: the sizes are set here");
      await page.setViewportSize(viewport);
      await newGame(page, look);
      expect(await faults(page)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

      // Go somewhere and back into a place, all by touch.
      await page.getByRole("button", { name: "Locations" }).tap();
      await panel(page).locator('[data-do="plan"][data-type="travel"]').first().tap();
      await expect(board(page).getByRole("button", { name: "Plan 1" })).toBeVisible();
      if (look === "classic-vga") await expect(board(page).getByRole("button", { name: "Done" })).toBeVisible();
      expect(await faults(page)).toEqual([]);
    });
  }

  test(`${look}: the keyboard goes where it can be seen, and closing a panel gives it back`, async ({ page }) => {
    await newGame(page, look);
    for (const name of ["Menu", "Plan 0"]) {
      for (const how of ["Escape", "Close"] as const) {
        const opener = board(page).getByRole("button", { name, exact: true });
        await opener.focus();
        await page.keyboard.press("Enter");
        await expect(panel(page)).toBeVisible();
        if (how === "Escape") await page.keyboard.press("Escape");
        else await panel(page).getByRole("button", { name: "Close" }).first().press("Enter");
        await expect(panel(page)).toHaveCount(0);
        await expect(opener).toBeFocused();
      }
    }
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)).toBe("solid");
  });
}
