import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { suiteScript } from "./bundle.js";
import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { Borrowing } from "./borrowing.js";

const errors = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const seen: string[] = [];
  errors.set(page, seen);
  page.on("pageerror", (error) => seen.push(error.message));
  page.on("console", (message) => void (message.type() === "error" && seen.push(message.text())));
  await page.goto("/");
});

test.afterEach(async ({ page }) => expect(errors.get(page)).toEqual([]));

async function newGame(page: Page, seed = "e2e-seed"): Promise<void> {
  await page.getByText("Game seed (optional)").click();
  await page.getByRole("textbox").fill(seed);
  await page.getByRole("button", { name: "New game" }).click();
  await expect(page.getByRole("heading", { name: "Week 1 of 52" })).toBeVisible();
}

const plan = (page: Page) => page.getByRole("region", { name: "This week" });
const option = (page: Page, name: RegExp) => page.getByRole("region", { name: "Where to go" }).getByRole("button", { name });

async function endWeek(page: Page): Promise<void> {
  await plan(page).getByRole("button", { name: "End week" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "End week" }).click();
  await expect(page.getByRole("dialog").getByRole("heading", { name: "What happened" })).toBeVisible();
  await page.getByRole("button", { name: "Carry on" }).click();
}

/** The newest autosave envelope, read straight from browser storage. */
const envelope = (page: Page): Promise<string> =>
  page.evaluate(
    () =>
      new Promise<string>((resolve, reject) => {
        const open = indexedDB.open("life-in-the-fast-lane");
        open.onsuccess = () => {
          const all = open.result.transaction("slots").objectStore("slots").getAll();
          all.onsuccess = () => {
            const rows = (all.result as { slotId: string; savedAt: string; current: string }[])
              .filter((row) => row.slotId.startsWith("auto-"))
              .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
            open.result.close();
            resolve(rows[0]!.current);
          };
          all.onerror = () => reject(all.error);
        };
      }),
  );

test("travels, plans, ends a week and resumes exactly after a reload", async ({ page }) => {
  await newGame(page);
  await option(page, /^Employment Office/).click();
  await expect(plan(page)).toContainText("Travel to Employment Office");
  await expect(plan(page)).toContainText("13 left");
  await option(page, /^Look for work/).click();
  await endWeek(page);
  await expect(page.getByRole("heading", { name: "Week 2 of 52" })).toBeVisible();

  await option(page, /^Home/).click();
  const before = await envelope(page);
  await page.reload();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Week 2 of 52" })).toBeVisible();
  await expect(plan(page)).toContainText("Travel to Home");
  expect(await envelope(page)).toBe(before);
  await page.getByText(/Journal and ledger \(1 weeks\)/).click();
  await expect(page.getByRole("table").first()).toBeVisible();
});

test("shows why something cannot be done, and does not do it", async ({ page }) => {
  await newGame(page);
  await page.getByText(/^Only somewhere else/).click();
  const groceries = option(page, /^Buy Basic Groceries/);
  await expect(groceries).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByText("You can't do that here.").first()).toBeVisible();
  await groceries.click({ force: true });
  await expect(plan(page)).toContainText("Nothing planned yet.");
});

test("plays by keyboard alone and keeps focus on the control used", async ({ page }) => {
  await page.getByRole("button", { name: "New game" }).focus();
  await page.keyboard.press("Enter");
  await option(page, /^Market/).focus();
  await page.keyboard.press("Enter");
  await expect(plan(page)).toContainText("Travel to Market");
  await plan(page).getByRole("button", { name: "End week" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(plan(page).getByRole("button", { name: "End week" })).toBeFocused();
});

test("fits the screen and passes an accessibility scan", async ({ page }) => {
  const scan = async () => {
    const result = await new AxeBuilder({ page }).analyze();
    expect(result.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  };
  await scan();
  await newGame(page);
  await scan();
  await page.emulateMedia({ colorScheme: "dark" });
  await scan();
});

test("keeps playing with the network off", async ({ page, context }) => {
  await newGame(page);
  await context.setOffline(true);
  await option(page, /^Market/).click();
  await endWeek(page);
  await expect(page.getByRole("heading", { name: "Week 2 of 52" })).toBeVisible();
});

test("stops a second tab from overwriting the first", async ({ page, context }) => {
  await newGame(page);
  const other = await context.newPage();
  await other.goto("/");
  await other.getByRole("button", { name: "Continue" }).click();
  await option(other, /^Market/).click();
  await expect(plan(other)).toContainText("Travel to Market");
  const theirs = await envelope(other);

  await option(page, /^Recreation Area/).click();
  await expect(page.getByRole("alert")).toContainText("changed in another window");
  expect(await envelope(page)).toBe(theirs);
  await page.getByRole("button", { name: "Keep this game in a new slot" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(plan(page)).toContainText("Travel to Recreation Area");
});

test("moves a game to a clean browser through an exported file", async ({ page, browser }) => {
  await newGame(page);
  await option(page, /^Market/).click();
  await expect(plan(page)).toContainText("Travel to Market");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export" }).click();
  const path = await (await download).path();
  const exported = await readFile(path, "utf8");
  expect(exported).toBe(await envelope(page));

  const clean = await browser.newContext({ baseURL: test.info().project.use.baseURL! });
  const target = await clean.newPage();
  await target.goto("/");
  const chooser = target.waitForEvent("filechooser");
  await target.getByRole("button", { name: "Import a save" }).click();
  await (await chooser).setFiles(path);
  await expect(plan(target)).toContainText("Travel to Market");
  expect(JSON.stringify(JSON.parse(await envelope(target)).state)).toBe(JSON.stringify(JSON.parse(exported).state));
  await clean.close();
});

test("reports a damaged save, leaves it, and offers the previous copy", async ({ page }) => {
  await newGame(page);
  await option(page, /^Market/).click();
  await expect(plan(page)).toContainText("Travel to Market");
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open("life-in-the-fast-lane");
        open.onsuccess = () => {
          const table = open.result.transaction("slots", "readwrite").objectStore("slots");
          table.getAll().onsuccess = (event) => {
            const row = (event.target as IDBRequest).result[0];
            table.put({ ...row, current: row.current.slice(0, 50) });
            table.transaction.oncomplete = () => (open.result.close(), resolve());
          };
        };
      }),
  );
  await page.reload();
  await expect(page.getByText("The save is damaged.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue" })).toHaveCount(0);
  await page.getByRole("button", { name: /^Load the previous copy/ }).click();
  await expect(plan(page)).toContainText("Nothing planned yet.");
});

test("plans a loan with an amount the player types", async ({ page }) => {
  // A game that has been paid: nothing is lent before a first wage.
  const { worked } = JSON.parse(readFileSync(new URL("../test-data/borrowing.json", import.meta.url), "utf8")) as Borrowing;
  await page.goto("/");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import a save" }).click();
  await (await chooser).setFiles({ name: "save.json", mimeType: "application/json", buffer: Buffer.from(worked.envelope) });
  await page.locator('[data-amount="borrow_money"]').fill("150");
  await page.locator('[data-do="plan"][data-type="borrow_money"]').click();
  await expect(page.locator(".plan")).toContainText("$150");
});

test("CL12/B6: a damaged stored record is reported, kept, and loaded from its backup into a new slot", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New game" }).click();
  await page.locator('[data-type="travel"][data-target="market"]').click();
  await expect(page.locator(".plan")).toContainText("Market");
  // Damage the current envelope's holder; the previous one stays readable.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open("life-in-the-fast-lane");
        open.onsuccess = () => {
          const table = open.result.transaction("slots", "readwrite").objectStore("slots");
          const all = table.getAll();
          all.onsuccess = () => {
            table.put({ ...all.result[0], current: 42 });
            table.transaction.oncomplete = () => resolve();
          };
        };
      }),
  );
  await page.reload();
  await expect(page.getByRole("listitem")).toContainText("This save is damaged.");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("dialog")).toContainText("Loaded from the backup");
  await page.getByRole("button", { name: "Carry on" }).click();
  await expect(page.locator(".plan")).toContainText("Nothing planned yet.");

  await page.reload();
  await expect(page.getByRole("listitem")).toHaveCount(2);
  await page.locator('[data-do="delete"][data-damaged]').click();
  await page.locator('[data-do="delete-now"]').click();
  await expect(page.getByRole("listitem")).toHaveCount(1);
  const quarantined = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const open = indexedDB.open("life-in-the-fast-lane");
        open.onsuccess = () => {
          const count = open.result.transaction("quarantine").objectStore("quarantine").count();
          count.onsuccess = () => resolve(count.result);
        };
      }),
  );
  expect(quarantined).toBe(1);
});

test("keeps the title screen and New game when a slot cannot be read at all", async ({ page }) => {
  // Stand-in for the Windows host: one slot that lists and then fails to read.
  await page.addInitScript(() => {
    const listeners: ((event: { data: string }) => void)[] = [];
    (window as unknown as { chrome: unknown }).chrome = {
      webview: {
        addEventListener: (_: string, listener: (event: { data: string }) => void) => listeners.push(listener),
        postMessage: (message: string) => {
          const request = JSON.parse(message) as { id: string; op: string };
          const reply =
            request.op === "list"
              ? { ok: true, result: [{ slotId: "auto-x", generation: 0, savedAt: "", status: "inaccessible" }] }
              : { ok: false, error: { code: "storage", message: "The file could not be written or read." } };
          setTimeout(() => listeners.forEach((l) => l({ data: JSON.stringify({ v: 2, id: request.id, ...reply }) })), 5);
        },
      },
    };
  });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "New game" })).toBeVisible();
  await expect(page.getByRole("listitem")).toContainText("This save cannot be read right now.");
  await expect(page.locator('[data-do="delete"]')).toHaveCount(0);
  await expect(page.locator("#app")).toContainText("$350.00");
});

test("shows the engine's goal progress and week forecast", async ({ page }, info) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New game" }).click();
  const goals = page.getByRole("region", { name: "Goals" });
  await expect(goals.getByRole("listitem").first()).toContainText(/[✓○]/);
  await expect(goals).toContainText("now $350.00, needs at least $2,000.00");
  const week = page.getByRole("region", { name: "This week" });
  await expect(week).toContainText("Cash next week");
  await expect(week).toContainText("Not counted: events");
  await page.screenshot({ path: info.outputPath("week.png"), fullPage: true });
});

test("S34.1: IndexedDB keeps the storage contract", async ({ page }) => {
  await page.goto("/");
  const script = await suiteScript('suite.storageSuite(await suite.IndexedDbSaveStorage.open("storage-suite"))');
  expect(await page.evaluate(script)).toEqual([]);
});

test("tells the player when a save fails, keeps the previous one, and saves on retry", async ({ page }) => {
  await newGame(page);
  const before = await envelope(page);
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    Object.assign(window, { restorePut: () => void (IDBObjectStore.prototype.put = put) });
    IDBObjectStore.prototype.put = () => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    };
  });

  await option(page, /^Market/).click();
  await expect(page.getByRole("alert")).toContainText("Not saved");
  expect(await envelope(page)).toBe(before);
  // Nothing else is accepted, so nothing can pile up on top of an unsaved game.
  await option(page, /^Home/).click();
  await expect(plan(page)).not.toContainText("Travel to Home");
  expect(await envelope(page)).toBe(before);

  await page.evaluate(() => (window as unknown as { restorePut(): void }).restorePut());
  await page.getByRole("button", { name: "Try saving again" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(await envelope(page)).not.toBe(before);
  await page.reload();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(plan(page)).toContainText("Travel to Market");
});

/** Tabs once round the page and names every control that shows no outline when focused. */
async function withoutVisibleFocus(page: Page): Promise<{ reached: number; unmarked: string[] }> {
  const unmarked: string[] = [];
  let reached = 0;
  // A dialog opens with a control already focused, so look before the first Tab.
  if (await page.evaluate(() => document.activeElement === document.body)) await page.keyboard.press("Tab");
  for (; reached < 300; reached++) {
    const focused = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement | null;
      if (!element || element === document.body || element.dataset["seen"]) return undefined;
      element.dataset["seen"] = "1";
      const style = getComputedStyle(element);
      const box = element.getBoundingClientRect();
      const inView = box.width > 0 && box.height > 0 && box.bottom > 0 && box.top < innerHeight;
      const outlined = style.outlineStyle !== "none" && parseFloat(style.outlineWidth) >= 2 && style.outlineColor !== "rgba(0, 0, 0, 0)";
      return { ok: inView && outlined, name: `${element.tagName} ${element.textContent?.trim().slice(0, 40)}` };
    });
    if (!focused) break;
    if (!focused.ok) unmarked.push(focused.name);
    await page.keyboard.press("Tab");
  }
  await page.evaluate(() => document.querySelectorAll("[data-seen]").forEach((e) => delete (e as HTMLElement).dataset["seen"]));
  return { reached, unmarked };
}

test("shows where the keyboard focus is on every control", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "a phone has no keyboard to speak of");
  const check = async (screen: string, atLeast: number) => {
    const { reached, unmarked } = await withoutVisibleFocus(page);
    expect(unmarked, screen).toEqual([]);
    expect(reached, screen).toBeGreaterThanOrEqual(atLeast);
  };
  await expect(page.getByRole("button", { name: "New game" })).toBeVisible();
  await check("title", 3);
  await newGame(page);
  for (const summary of await page.locator("summary").all()) await summary.click();
  await page.locator("h1").first().click();
  await check("week", 10);
  await plan(page).getByRole("button", { name: "End week" }).focus();
  await page.keyboard.press("Enter");
  await check("end-week dialog", 2);
});

test("says once, on a new game, what traits shaped the start", async ({ page }) => {
  const notice = page.getByRole("status").filter({ hasText: "Your character shaped where you start." });
  await newGame(page);
  await expect(notice).toHaveText("Your character shaped where you start. Thick-Skinned.");
  await page.reload();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Week 1 of 52" })).toBeVisible();
  await expect(notice).toHaveCount(0);
  await newGameFromMenu(page);
  await expect(notice).toBeVisible();
  await endWeek(page);
  await expect(notice).toHaveCount(0);
});

async function newGameFromMenu(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Menu" }).click();
  await newGame(page);
}

/** Changes the only stored record behind the app's back. */
const rewrite = (page: Page, fields: Record<string, unknown>): Promise<string> =>
  page.evaluate(
    (changes) =>
      new Promise<string>((resolve) => {
        const open = indexedDB.open("life-in-the-fast-lane");
        open.onsuccess = () => {
          const table = open.result.transaction("slots", "readwrite").objectStore("slots");
          const all = table.getAll();
          all.onsuccess = () => {
            const row = { ...all.result[0], ...changes };
            table.put(row);
            table.transaction.oncomplete = () => (open.result.close(), resolve(JSON.stringify(row)));
          };
        };
      }),
    fields,
  );

const records = (page: Page): Promise<string[]> =>
  page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        const open = indexedDB.open("life-in-the-fast-lane");
        open.onsuccess = () => {
          const all = open.result.transaction("slots").objectStore("slots").getAll();
          all.onsuccess = () => (open.result.close(), resolve(all.result.map((row) => JSON.stringify(row))));
        };
      }),
  );

test("F3: does not write over a record spoiled under an unchanged generation", async ({ page }) => {
  await newGame(page);
  const spoiled = await rewrite(page, { current: "not a save" });
  await option(page, /^Market/).click();
  await expect(page.getByRole("alert")).toContainText("changed in another window");
  expect(await records(page)).toEqual([spoiled]);
});

test("F2: a confirmation applies only to the save that was shown", async ({ page, context }) => {
  await newGame(page);
  await page.getByRole("button", { name: "Menu" }).click();
  await page.locator('[data-do="delete"]').click();

  const other = await context.newPage();
  await other.goto("/");
  await other.getByRole("button", { name: "Continue" }).click();
  await option(other, /^Market/).click();
  await expect(plan(other)).toContainText("Travel to Market");
  const theirs = await records(other);

  await page.locator('[data-do="delete-now"]').click();
  await expect(page.getByRole("alert")).toContainText("nothing was removed");
  expect(await records(page)).toEqual(theirs);
  // The list was refreshed, so the same choice now applies to what is there.
  await page.locator('[data-do="delete"]').click();
  await page.locator('[data-do="delete-now"]').click();
  await expect(page.getByRole("listitem")).toHaveCount(0);
});

test("F4: does not drop unsaved progress without being told to", async ({ page }) => {
  const warns = () =>
    page.evaluate(() => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    });
  await newGame(page);
  expect(await warns()).toBe(false);
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    Object.assign(window, { restorePut: () => void (IDBObjectStore.prototype.put = put) });
    IDBObjectStore.prototype.put = () => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    };
  });
  await option(page, /^Market/).click();
  await expect(page.getByRole("alert")).toContainText("Not saved");
  expect(await warns()).toBe(true);

  const asked = page.getByRole("dialog");
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(asked).toContainText("This game is not saved");
  await asked.getByRole("button", { name: "Stay here" }).click();
  await expect(plan(page)).toContainText("Travel to Market");

  // Neither a failed save nor a download gives the game up.
  await page.getByRole("button", { name: "Menu" }).click();
  const download = page.waitForEvent("download");
  await asked.getByRole("button", { name: "Export this game" }).click();
  await download;
  await asked.getByRole("button", { name: "Keep this game in a new slot" }).click();
  await expect(page.getByRole("alert")).toContainText("Not saved");
  await expect(plan(page)).toContainText("Travel to Market");

  await page.getByRole("button", { name: "Menu" }).click();
  await asked.getByRole("button", { name: "Discard my progress" }).click();
  await expect(page.getByRole("button", { name: "New game" })).toBeVisible();
  expect(await warns()).toBe(false);
});

test("F4: asks before loading the other window's game over this one", async ({ page, context }) => {
  await newGame(page);
  const other = await context.newPage();
  await other.goto("/");
  await other.getByRole("button", { name: "Continue" }).click();
  await option(other, /^Market/).click();
  await expect(plan(other)).toContainText("Travel to Market");

  await option(page, /^Recreation Area/).click();
  await page.getByRole("button", { name: "Load the other one" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Stay here" }).click();
  await expect(plan(page)).toContainText("Travel to Recreation Area");
  await page.getByRole("button", { name: "Load the other one" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Discard my progress" }).click();
  await expect(plan(page)).toContainText("Travel to Market");
});
