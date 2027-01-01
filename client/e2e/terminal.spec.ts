/** A finished game can be read in every look and changed in none. */
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

test.use({ storageState: { cookies: [], origins: [] } });

const envelope = (file: string): string => (JSON.parse(readFileSync(new URL(`../test-data/${file}.json`, import.meta.url), "utf8")) as { envelope: string }).envelope;
/** Everything that would alter a game. A raise is one of the `plan` actions. */
const CHANGES = ["plan", "route", "remove", "clear", "end", "end-now", "undo", "enter"].map((name) => `[data-do="${name}"]`).join(",");
const LOOKS = { "Classic VGA": "classic-vga", "Modern Retro": "modern-retro", "Text only": "standard" };

async function open(page: Page, look: string, file: string): Promise<void> {
  await page.addInitScript((value) => localStorage.setItem("goose.ui.skin.v1", value), look);
  await page.goto("/");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import a save" }).click();
  await (await chooser).setFiles({ name: "save.json", mimeType: "application/json", buffer: Buffer.from(envelope(file)) });
}

/** The screen, and every panel it can open, offer reading, copying, the look and the way out only. */
async function readOnly(page: Page, look: string): Promise<void> {
  await expect(page.locator("#ending")).toBeVisible();
  await expect(page.locator(CHANGES)).toHaveCount(0);
  if (look === "standard") {
    for (const name of ["Goals", "Your life"]) await expect(page.getByRole("region", { name }).first()).toBeAttached();
    for (const name of ["copy", "export", "menu"]) await expect(page.locator(`[data-do="${name}"]`).first()).toBeAttached();
    await expect(page.getByRole("combobox", { name: "Look" })).toBeVisible();
    return;
  }
  const openers = await page.locator('.mr-board [data-do="panel"]').evaluateAll((all) => all.filter((e) => e.getClientRects().length).map((e) => e.getAttribute("data-panel")!));
  expect([...new Set(openers)].sort()).toEqual(["details", "menu"]);
  for (const panel of ["details", "menu"]) {
    await page.locator(`.mr-board [data-do="panel"][data-panel="${panel}"]`).first().click();
    await expect(page.locator("#panel")).toBeVisible();
    await expect(page.locator(CHANGES)).toHaveCount(0);
    if (panel === "details") for (const name of ["Goals", "Your life"]) await expect(page.locator("#panel").getByRole("region", { name }).first()).toBeAttached();
    else {
      for (const name of ["copy", "export", "menu"]) await expect(page.locator(`#panel [data-do="${name}"]`)).toBeVisible();
      await expect(page.locator("#panel").getByRole("combobox", { name: "Look" })).toBeVisible();
    }
    await page.locator("#panel").getByRole("button", { name: "Close" }).first().click();
  }
}

for (const [name, look] of Object.entries(LOOKS)) {
  for (const ending of ["goals_met", "week_limit_reached", "failed"]) {
    test(`${name}: a loaded game that ended ${ending} is read only`, async ({ page }) => {
      await open(page, look, `ending-${ending}`);
      await readOnly(page, look);
    });
  }

  test(`${name}: the week the rival wins leaves nothing to change`, async ({ page }) => {
    await open(page, look, "rival-win");
    const end = page.locator('[data-do="end"]:visible').first();
    await end.click();
    await page.getByRole("dialog").getByRole("button", { name: "End week" }).click();
    await page.getByRole("button", { name: "Carry on" }).click();
    await readOnly(page, look);
    await page.reload();
    await page.getByRole("button", { name: "Continue" }).click();
    await readOnly(page, look);
  });
}
