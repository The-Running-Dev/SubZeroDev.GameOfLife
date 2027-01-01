/** The three looks play one game: what is said before a choice, what is done, and where it ends. */
import { expect, test, type Download, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

test.use({ storageState: { cookies: [], origins: [] } });

const LOOKS = { "Classic VGA": "classic-vga", "Modern Retro": "modern-retro", "Text only": "standard" } as const;
type Look = keyof typeof LOOKS;
const panel = (page: Page) => page.locator("#panel");
const board = (page: Page) => page.locator("[data-skin] .mr-board");
const skinOf = async (page: Page): Promise<string> =>
  (await page.locator("[data-skin]").count()) ? (await page.locator("[data-skin]").getAttribute("data-skin"))! : "standard";

async function newGame(page: Page, setting = "", seed = "reopen-2"): Promise<void> {
  await page.goto("/");
  if (setting) await page.getByRole("combobox", { name: "Setting" }).selectOption({ label: setting });
  await page.getByText("Game seed (optional)").click();
  await page.locator("#seed").fill(seed);
  await page.getByRole("button", { name: "New game" }).click();
  await expect(board(page)).toBeVisible();
}

const close = async (page: Page): Promise<void> => {
  if (await panel(page).count()) await panel(page).getByRole("button", { name: "Close" }).click();
};

async function wear(page: Page, look: Look): Promise<void> {
  await close(page);
  if ((await skinOf(page)) === LOOKS[look]) return;
  if ((await skinOf(page)) !== "standard") await board(page).getByRole("button", { name: "Menu" }).click();
  await page.getByRole("combobox", { name: "Look" }).selectOption({ label: look });
  await expect.poll(() => skinOf(page)).toBe(LOOKS[look]);
}

/** What can be done where the player stands, wherever the look keeps it. */
async function here(page: Page): Promise<ReturnType<Page["locator"]>> {
  if ((await skinOf(page)) === "standard") return page.locator("main, #app").first();
  await close(page);
  const small = page.locator('.mr-small button[data-panel="here"]');
  if (await small.isVisible()) await small.click();
  else {
    const enter = board(page).locator('button[data-do="enter"].here');
    if (await enter.count()) await enter.click();
    await board(page).locator('button.here[data-panel="here"]').click();
  }
  await expect(panel(page)).toBeVisible();
  return panel(page);
}

/** Plans the way to a place from the list of places or the board's buildings. */
async function travel(page: Page, place: string): Promise<void> {
  await close(page);
  const to = `[data-do="plan"][data-type="travel"][data-target="${place}"], [data-do="route"][data-target="${place}"]`;
  if ((await skinOf(page)) === "standard") return page.locator(to).first().click();
  const leave = board(page).locator('button[data-do="leave"]');
  if (await leave.isVisible()) await leave.click();
  const list = page.getByRole("button", { name: "Locations" });
  if (await list.isVisible()) {
    await list.click();
    await panel(page).locator(to).first().click();
  } else await board(page).locator(to).first().click();
  await expect(panel(page)).toHaveCount(0);
}

async function choose(page: Page, type: string, target?: string): Promise<void> {
  const where = await here(page);
  await where.locator(`[data-do="plan"][data-type="${type}"]${target ? `[data-target="${target}"]` : ""}`).first().click();
}

async function exported(page: Page): Promise<{ state: Record<string, unknown> }> {
  await close(page);
  if ((await skinOf(page)) !== "standard") await board(page).getByRole("button", { name: "Menu" }).click();
  const download: Promise<Download> = page.waitForEvent("download");
  await page.locator('[data-do="export"]').first().click();
  const envelope = JSON.parse(await readFile(await (await download).path(), "utf8")) as { state: Record<string, unknown> };
  await close(page);
  return envelope;
}

for (const look of Object.keys(LOOKS) as Look[]) {
  for (const [setting, currency] of [["", "$"], ["Sofia, Bulgaria", "€"]] as const) {
    test(`${look}, ${setting || "Stable Life"}: consequences are read before socialising, moving and dropping a course`, async ({ page }) => {
      await newGame(page, setting);
      await wear(page, look);
      const home = await here(page);
      await expect(home).toContainText(/Affinity with .+ \+5 \(\d+ → \d+\)/);
      await expect(home).toContainText(/Trust with .+ \+2 \(\d+ → \d+\)/);
      for (const line of ["Paid now, once: ", "Rent: ", "Utilities: ", "Transport: ", "Housing costs in all: "]) await expect(home).toContainText(`${line}${currency}`);
      await expect(home).toContainText("The new home's charges start at the end of week 1.");

      await travel(page, "community-college");
      await choose(page, "enroll_course");
      await expect(await here(page)).toContainText(new RegExp(`The \\${currency}[\\d,.]+ tuition you paid is not refunded\\.`));
    });
  }

  test(`${look}: the bank, a move, a job application and a course are planned and the week runs`, async ({ page }) => {
    await newGame(page);
    await wear(page, look);
    await travel(page, "bank");
    const bank = await here(page);
    await bank.locator('input[data-amount="deposit_savings"]').fill("5");
    await bank.locator('[data-do="plan"][data-type="deposit_savings"]').click();
    await travel(page, "employment-office");
    await choose(page, "search_for_work");
    await choose(page, "apply_for_job");
    await travel(page, "community-college");
    await choose(page, "enroll_course");
    await endWeek(page);
    const state = JSON.stringify((await exported(page)).state);
    for (const action of ["deposit_savings", "search_for_work", "apply_for_job", "enroll_course", "end_week"]) expect(state).toContain(action);
  });

  test(`${look}: a move is made from the board`, async ({ page }) => {
    await newGame(page);
    await wear(page, look);
    await choose(page, "move_housing", "housing-cheap-studio");
    await endWeek(page);
    expect(JSON.stringify((await exported(page)).state)).toContain('"definitionId":"housing-cheap-studio"');
  });
}

async function endWeek(page: Page): Promise<void> {
  await close(page);
  // What an event asks is answered first: the week will not end without it.
  for (;;) {
    const open = page.locator("section.event:not(:has-text('Answered'))").locator('[data-type="respond_to_event"]:not([aria-disabled="true"])').first();
    if (!(await open.count())) break;
    const before = await page.locator('[data-type="respond_to_event"]').count();
    await open.click();
    await expect.poll(() => page.locator('[data-type="respond_to_event"]').count()).toBeLessThan(before);
  }
  await page.locator('[data-do="end"]:visible').first().click();
  await page.locator('[data-do="end-now"]').click();
  await page.getByRole("button", { name: "Carry on" }).click();
}

test("switching looks with a plan half made changes no state, forecast or history", async ({ page }) => {
  await newGame(page);
  await travel(page, "employment-office");
  await endWeek(page);
  await travel(page, "market");
  await wear(page, "Text only");
  const week = page.getByRole("region", { name: "This week" });
  const seen = async () => [await week.textContent(), await page.locator('details[data-key="journal"]').textContent()];
  const [shown, state] = [await seen(), (await exported(page)).state];
  for (const look of ["Classic VGA", "Modern Retro", "Classic VGA", "Text only"] as const) {
    await wear(page, look);
    expect((await exported(page)).state).toEqual(state);
  }
  expect(await seen()).toEqual(shown);
});

test("a whole game ends in the same state under every look", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one run: the looks are compared, not the screens");
  test.setTimeout(600_000);
  const ends: unknown[] = [];
  for (const look of Object.keys(LOOKS) as Look[]) {
    await newGame(page);
    await wear(page, look);
    let weeks = 0;
    while (!(await page.locator("#ending").count())) {
      await endWeek(page);
      expect(++weeks).toBeLessThan(60);
    }
    const { gameId: _, ...state } = (await exported(page)).state;
    ends.push(state);
    await wear(page, "Classic VGA");
    await page.evaluate(() => localStorage.removeItem("goose.ui.skin.v1"));
  }
  expect(ends[1]).toEqual(ends[0]);
  expect(ends[2]).toEqual(ends[0]);
});
