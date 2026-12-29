/** Playing into the largest save, as either client's screens do it (test/limits.test.ts). */
import { expect, type Page } from "@playwright/test";

export interface Limit {
  /** A save a few steps short of the limit. */
  near: string;
  /** A save one character over it. */
  over: string;
}

/** Plans until a step is refused for size, and says how many were taken. */
export async function fill(page: Page): Promise<number> {
  const week = page.getByRole("region", { name: "This week" });
  const dialog = page.getByRole("dialog");
  await expect(page.getByText("close to the largest size that can be saved")).toBeVisible();
  for (let taken = 0; taken < 12; taken++) {
    await page.locator('[data-do="plan"][data-type="rest"]').first().click();
    await expect(dialog.or(week.getByRole("listitem").nth(taken))).toBeVisible();
    if (await dialog.isVisible()) {
      await expect(dialog).toContainText("This game is at its largest size");
      await expect(dialog).toContainText("Everything before it is saved.");
      await expect(dialog.getByRole("button", { name: "Export this game" })).toBeVisible();
      await dialog.getByRole("button", { name: "Close" }).click();
      await expect(week.getByRole("listitem")).toHaveCount(taken);
      return taken;
    }
  }
  throw new Error("the save never reached the limit");
}
