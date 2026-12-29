/** Playing into the largest save, as either client's screens do it (test/limits.test.ts). */
import { expect, type Page } from "@playwright/test";

export interface Limit {
  /** A save a few steps short of the limit. */
  near: string;
  /** A save one character over it. */
  over: string;
}

/** The planned steps. The list also has an item when it is empty, so a count of items will not do. */
export const planned = (page: Page) =>
  page.getByRole("region", { name: "This week" }).getByRole("listitem").filter({ has: page.getByRole("button", { name: /^Remove/ }) });

/** Plans until a step is refused for size, and says how many were taken. */
export async function fill(page: Page): Promise<number> {
  const dialog = page.getByRole("dialog");
  await expect(page.getByText("close to the largest size that can be saved")).toBeVisible();
  for (let taken = 0; taken < 12; taken++) {
    const start = Date.now();
    await page.locator('[data-do="plan"][data-type="rest"]').first().click();
    // A save this large is slow to write and to repaint, the more so over the Windows bridge.
    // The step shows only once it is saved; a click before that is ignored.
    await expect(dialog.or(planned(page).nth(taken))).toBeVisible({ timeout: 45_000 });
    console.log(`near the limit: step ${taken + 1} took ${Date.now() - start} ms`);
    if (await dialog.isVisible()) {
      await expect(dialog).toContainText("This game is at its largest size");
      await expect(dialog).toContainText("Everything before it is saved.");
      await expect(dialog.getByRole("button", { name: "Export this game" })).toBeVisible();
      await dialog.getByRole("button", { name: "Close" }).click();
      await expect(planned(page)).toHaveCount(taken);
      return taken;
    }
  }
  throw new Error("the save never reached the limit");
}
