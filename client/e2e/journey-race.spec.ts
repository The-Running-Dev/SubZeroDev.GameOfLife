/**
 * An earlier walk that ends while a later journey is still being saved cannot take that journey's
 * arrival. The clock and the save are both held by the test, so nothing here depends on timing.
 */
import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

test.use({ storageState: { cookies: [], origins: [] } });
// The board's buildings are controls on a wide screen only, and only there is a walk watched.
test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "walked on the map"));

const board = (page: Page) => page.locator("[data-skin] .mr-board");
const panel = (page: Page) => page.locator("#panel");
const walking = (page: Page) => page.locator("#walker.walking");
const planned = (page: Page, count: number) => expect(board(page).getByRole("button", { name: `Plan ${count}`, exact: true })).toBeVisible();

type Held = Window & { holding?: boolean; held: (() => void)[] };

/** Lets a write finish in the browser but keeps the news of it from the page until released. */
async function holdableSaves(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const page_ = window as unknown as Held;
    page_.held = [];
    const property = Object.getOwnPropertyDescriptor(IDBTransaction.prototype, "oncomplete")!;
    Object.defineProperty(IDBTransaction.prototype, "oncomplete", {
      ...property,
      set(this: IDBTransaction, done: (event: Event) => void) {
        property.set!.call(this, (event: Event) => {
          if (this.mode === "readwrite" && page_.holding) page_.held.push(() => done.call(this, event));
          else done.call(this, event);
        });
      },
    });
  });
}
const hold = (page: Page) => page.evaluate(() => void ((window as unknown as Held).holding = true));
const waiting = (page: Page) => expect.poll(() => page.evaluate(() => (window as unknown as Held).held.length)).toBeGreaterThan(0);
const release = (page: Page) => page.evaluate(() => {
  const page_ = window as unknown as Held;
  page_.holding = false;
  page_.held.splice(0).forEach((done) => done());
});

/** A new game with the clock stopped: a walk moves only when the test runs the clock on. */
async function newGame(page: Page): Promise<void> {
  await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
  await holdableSaves(page);
  await page.goto("/");
  await page.getByText("Game seed (optional)").click();
  await page.locator("#seed").fill("reopen-2");
  await page.getByRole("button", { name: "New game" }).click();
  await expect(board(page)).toBeVisible();
  await page.clock.pauseAt(new Date("2026-01-01T01:00:00Z"));
}

/** One step from home, so that the journey back is one entry and one write. */
const toMarket = (page: Page) => board(page).locator('[data-do="plan"][data-target="market"]:not([data-open])').first().click();
/** A building that names what is done there: going to it should open that. */
const shortcut = (page: Page) => board(page).locator('button[data-open="move_housing"]').first().click();

async function savedState(page: Page): Promise<unknown> {
  if (await panel(page).count()) await panel(page).getByRole("button", { name: "Close" }).click();
  await board(page).getByRole("button", { name: "Menu" }).click();
  const download = page.waitForEvent("download");
  await panel(page).locator('[data-do="export"]').click();
  const { state } = JSON.parse(await readFile(await (await download).path(), "utf8")) as { state: Record<string, unknown> };
  await panel(page).getByRole("button", { name: "Close" }).click();
  const { gameId: _, ...rest } = state;
  return rest;
}

test("an earlier walk ending while a later journey is saving takes nothing from it", async ({ page, browser }) => {
  await newGame(page);
  await toMarket(page);
  await expect(walking(page)).toHaveCount(1);

  await hold(page);
  await shortcut(page);
  await waiting(page);
  // The first walk and its timer are long over; the second journey is still not on disk.
  await page.clock.runFor(10_000);
  await release(page);

  // The second journey is accepted, and is now being walked: the first has not cut it short.
  await expect(walking(page)).toHaveCount(1);
  await expect(panel(page)).toHaveCount(0);
  await page.clock.runFor(10_000);
  await expect(panel(page).getByRole("heading", { name: "Home" }).first()).toBeVisible();
  await expect(panel(page).locator('[data-do="plan"][data-type="move_housing"]').first()).toBeVisible();
  const state = await savedState(page);
  // Once only: closed, it does not come back.
  await page.clock.runFor(10_000);
  await expect(panel(page)).toHaveCount(0);

  // The same two clicks with nothing animated and nothing held leave exactly the same game.
  const calm = await browser.newContext({ storageState: { cookies: [], origins: [] }, reducedMotion: "reduce", baseURL: "http://localhost:4173" });
  const other = await calm.newPage();
  await newGame(other);
  await toMarket(other);
  await board(other).locator('button[data-do="leave"]').click();
  await shortcut(other);
  await expect(panel(other).locator('[data-do="plan"][data-type="move_housing"]').first()).toBeVisible();
  expect(state).toEqual(await savedState(other));
  await calm.close();

  // And it is what is on disk.
  await page.reload();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(board(page)).toBeVisible();
  expect(await savedState(page)).toEqual(state);
});

test("a walk left behind opens nothing after a finished week", async ({ page }) => {
  await newGame(page);
  await toMarket(page);
  await expect(walking(page)).toHaveCount(1);
  await board(page).getByRole("button", { name: "End week" }).first().click();
  // Asking to end the week gets the player there first, and asks over the place.
  await page.getByRole("dialog").getByRole("button", { name: "End week" }).click();
  await page.getByRole("button", { name: "Carry on" }).click();
  await page.clock.runFor(10_000);
  await expect(panel(page)).toHaveCount(0);
});

test("a walk left behind opens nothing after leaving the game", async ({ page }) => {
  await newGame(page);
  await toMarket(page);
  await expect(walking(page)).toHaveCount(1);
  await board(page).getByRole("button", { name: "Menu" }).click();
  await panel(page).locator('[data-do="menu"]').click();
  await expect(page.getByRole("button", { name: "New game" })).toBeVisible();
  await page.clock.runFor(10_000);
  await expect(panel(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "New game" })).toBeVisible();

  // Nor after the game is taken up again.
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(board(page)).toBeVisible();
  await page.clock.runFor(10_000);
  await expect(panel(page)).toHaveCount(0);
});

test("a walk left behind opens nothing after a change of look", async ({ page }) => {
  await newGame(page);
  await toMarket(page);
  await expect(walking(page)).toHaveCount(1);
  await board(page).getByRole("button", { name: "Menu" }).click();
  await panel(page).getByRole("combobox", { name: "Look" }).selectOption({ label: "Modern Retro" });
  await expect(page.locator('[data-skin="modern-retro"]')).toBeVisible();
  await page.clock.runFor(10_000);
  await expect(panel(page)).toHaveCount(0);
  await planned(page, 1);
});

test("a walk left behind opens nothing after the game has ended", async ({ page }) => {
  // A save one week before the rival wins.
  const { envelope } = JSON.parse(await readFile(new URL("../test-data/rival-win.json", import.meta.url), "utf8")) as { envelope: string };
  await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
  await holdableSaves(page);
  await page.goto("/");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import a save" }).click();
  await (await chooser).setFiles({ name: "save.json", mimeType: "application/json", buffer: Buffer.from(envelope) });
  await expect(board(page)).toBeVisible();
  await page.clock.pauseAt(new Date("2026-01-01T01:00:00Z"));

  // The saved week is full: empty it, so that there is time to walk somewhere in it.
  await board(page).getByRole("button", { name: /^Plan \d+$/ }).click();
  const remove = panel(page).getByRole("button", { name: /^Remove/ });
  for (let left = await remove.count(); left > 0; left--) {
    await remove.last().click();
    await expect(remove).toHaveCount(left - 1);
  }
  await panel(page).getByRole("button", { name: "Close" }).click();
  await shortcut(page);
  await expect(walking(page)).toHaveCount(1);
  await board(page).getByRole("button", { name: "End week" }).first().click();
  // The walk's own time passes while the week that ends the game is still being written.
  await hold(page);
  await page.getByRole("dialog").getByRole("button", { name: "End week" }).click();
  await waiting(page);
  await page.clock.runFor(10_000);
  await release(page);
  await page.getByRole("button", { name: "Carry on" }).click();
  await page.clock.runFor(10_000);
  await expect(page.locator("#ending")).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
});

test("a walk ending while the save is being written again redraws only afterwards", async ({ page }) => {
  await newGame(page);
  await toMarket(page);
  await expect(walking(page)).toHaveCount(1);
  await page.clock.runFor(10_000);
  await planned(page, 1);
  await board(page).locator('button[data-do="leave"]').click();

  // The next write fails, so the journey home is planned and not yet saved.
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function () {
      IDBObjectStore.prototype.put = put;
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  await shortcut(page);
  await expect(walking(page)).toHaveCount(1);
  await hold(page);
  await page.locator('[data-do="retry"]').click();
  await waiting(page);
  await page.clock.runFor(10_000);
  // Nothing is drawn over a write in progress.
  await expect(panel(page)).toHaveCount(0);
  await release(page);
  await expect(panel(page).locator('[data-do="plan"][data-type="move_housing"]').first()).toBeVisible();
  await expect(page.locator('[data-do="retry"]')).toHaveCount(0);
});
