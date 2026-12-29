/** What the first independent pass found in the screens, one test each. */
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const read = (file: string): string => readFileSync(new URL(file, import.meta.url), "utf8");
const saves = JSON.parse(read("../test-data/saves.json")) as { offer: string; course: string; theft: string; microwave: string };

async function newGame(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "New game" }).click();
  await expect(page.getByRole("heading", { name: "Week 1 of 52" })).toBeVisible();
}

async function open(page: Page, envelope: string): Promise<void> {
  await page.goto("/");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import a save" }).click();
  await (await chooser).setFiles({ name: "save.json", mimeType: "application/json", buffer: Buffer.from(envelope) });
  await expect(page.getByRole("region", { name: "This week" })).toBeVisible();
}

test("C-1: says each reason once", async ({ page }) => {
  await newGame(page);
  await page.getByRole("button", { name: /^Employment/ }).click();
  await expect(page.getByRole("region", { name: "This week" })).toContainText("Travel to Employment");
  const reasons = await page.locator(".why").allTextContents();
  expect(reasons.length).toBeGreaterThan(0);
  for (const reason of reasons) {
    expect(reason).not.toContain("..");
    const sentences = reason.split(/(?<=[.!?]) /);
    expect(new Set(sentences).size, reason).toBe(sentences.length);
  }
});

test("C-2: does not offer to end a week that would be refused", async ({ page }) => {
  await open(page, read("../../releases/0.1.0/save.json").trim());
  await page.getByRole("button", { name: "End week" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Remove them before ending the week.");
  await expect(dialog.getByRole("button", { name: "End week" })).toHaveCount(0);
});

test("C-4: names an offer by what is offered", async ({ page }) => {
  await open(page, saves.offer);
  const offers = /Cook Has Left|Restart It|Weekend Market|Focus Group|Needs a Hand/;
  await expect(page.getByRole("button", { name: /^Accept / }).first()).toHaveAccessibleName(offers);
});

test("O8: the end-week confirmation lists the rent due, the food and the unused time", async ({ page }) => {
  await newGame(page);
  await page.getByRole("button", { name: "End week" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(/Housing and bills due: \$\d/);
  await expect(dialog).toContainText(/Food for the week: |No food for the week\./);
  await expect(dialog).toContainText("time units are unused.");
});

test("O21: shows each course's weeks left, attendance, missed sessions, study and risk", async ({ page }) => {
  await open(page, saves.course);
  const courses = page.getByRole("region", { name: "Courses" });
  await expect(courses).toContainText(/Weeks left, counting this one: \d+/);
  await expect(courses).toContainText(/Attendance \d+%, needs \d+%/);
  await expect(courses).toContainText(/Missed sessions \d+ of \d+ allowed/);
  await expect(courses).toContainText(/Study \d+ of \d+ units/);
  await expect(courses).toContainText(/On course to pass|At risk of failing|Cannot be passed|Completes this week|Fails at the end/);
});

test("O5: prices every other place and plans a farther one with one click", async ({ page }) => {
  await newGame(page);
  const where = page.getByRole("region", { name: "Where to go" });
  const places = where.locator("button[data-type='travel'], button[data-do='route']");
  await expect(places).toHaveCount(7);
  for (const text of await places.allTextContents()) expect(text).toMatch(/\d+ time/);
  const far = where.locator("button[data-do='route']").first();
  const hops = Number((await far.textContent())!.match(/(\d+) time/)![1]);
  expect(hops).toBeGreaterThan(1);
  await far.click();
  await expect(page.getByRole("region", { name: "This week" }).getByRole("listitem").filter({ hasText: "Travel to" })).toHaveCount(hops);
});

test("O6: says where an action is offered, and what a place offers before going there", async ({ page }) => {
  await newGame(page);
  const where = page.getByRole("region", { name: "Where to go" });
  await where.getByText(/^Only somewhere else/).click();
  await expect(where.locator("details[data-key='elsewhere'] .why").first()).toContainText(/Offered at: |Nowhere you can reach/);
  await where.locator("details[data-key='there:market'] summary").click();
  await expect(where.locator("details[data-key='there:market']")).toContainText("Buy Basic Groceries");
});

test("O17: each locked job says what it asks and where the player stands", async ({ page }) => {
  await newGame(page);
  const jobs = page.getByRole("region", { name: "Jobs" });
  await jobs.getByText("Jobs and what they ask").click();
  await expect(jobs.getByText(/Starts at \$[\d,.]+ a week for \d+ time units\./).first()).toBeVisible();
  await expect(jobs.getByRole("heading", { name: /Line Cook/i })).toBeVisible();
  await expect(jobs.getByRole("listitem").filter({ hasText: /Cooking/ }).first()).toContainText(/now \d+, needs at least \d+/);
});

test("O28: each goal condition shows where the player stands and what is needed", async ({ page }) => {
  await newGame(page);
  const lines = await page.getByRole("region", { name: "Goals" }).getByRole("listitem").allTextContents();
  expect(lines.length).toBeGreaterThan(3);
  for (const line of lines) expect(line).toMatch(/\(now .+, needs .+\)/);
});

test("O30: says there is no rival", async ({ page }) => {
  await newGame(page);
  await expect(page.getByRole("banner").or(page.locator("header"))).toContainText("there is no rival");
});

test("O2: each plan entry shows what it is expected to change", async ({ page }) => {
  await newGame(page);
  await page.getByRole("button", { name: /^Market/ }).click();
  await page.getByRole("button", { name: /^Buy Basic Groceries/ }).click();
  const entry = page.getByRole("region", { name: "This week" }).getByRole("listitem").filter({ hasText: "Buy Basic Groceries" });
  await expect(entry).toContainText(/Sure to happen: .*Cash .*\d+ time left after it\./);
});

test("N-1, N-2: a course planned but not yet paid shows its rules, as of the end of the week", async ({ page }) => {
  await newGame(page);
  const where = page.getByRole("region", { name: "Where to go" });
  await where.getByRole("button", { name: /^Community College/ }).click();
  await where.getByRole("button", { name: /^Enrol / }).first().click();
  const courses = page.getByRole("region", { name: "Courses" });
  await expect(courses).toContainText(/\d+ weeks long, with \d+ study unit\(s\) a week\. As this week will leave it on the current plan:/);
  await expect(courses).toContainText(/Attendance \d+%, needs \d+%/);
});

for (const [choice, brings, recovered] of [
  ["Report it", /get back \$\d/, true],
  ["Write it off", /Nothing is given back\./, false],
] as const) {
  test(`theft: ${choice} is shown before it is chosen, survives a reload and happens as shown`, async ({ page }) => {
    await open(page, saves.theft);
    const event = page.getByRole("region", { name: "Event" }).filter({ hasText: "has already been taken" });
    await expect(event.getByText(/\$[\d.,]+ has already been taken\./)).toHaveCount(1);
    const button = event.getByRole("listitem").filter({ hasText: choice });
    await expect(button).toContainText(brings);
    const shown = (await button.textContent())!.match(/get back (\$[\d]+\.\d\d)/)?.[1];

    // The theft is still pending and still priced after the page is closed and reopened.
    await page.reload();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(button).toContainText(brings);
    await button.getByRole("button").click();
    const entry = page.getByRole("region", { name: "This week" }).getByRole("listitem").filter({ hasText: brings });
    await expect(entry).toContainText(brings);
    await expect(event).toContainText("has already been taken");

    await page.getByRole("button", { name: "End week" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "End week" }).click();
    const report = page.getByRole("dialog");
    await expect(report.getByRole("heading", { name: "What happened" })).toBeVisible();
    expect(recovered).toBe(shown !== undefined);
    // What was offered back is what the week's cash line adds, and nothing comes back otherwise.
    const cash = (await report.textContent())!.match(/Cash\$([\d.]+) → \$([\d.]+)You gained/);
    expect(cash ? (Number(cash[2]) - Number(cash[1])).toFixed(2) : undefined).toBe(shown?.slice(1));
  });
}

for (const [choice, brings] of [
  ["Get it fixed", /Stress \(lower is better\) −2/],
  ["Put up with it", /Stress \(lower is better\) \+3/],
] as const) {
  test(`microwave: ${choice} is shown before it is chosen and happens`, async ({ page }) => {
    await open(page, saves.microwave);
    const button = page.getByRole("region", { name: "Event" }).getByRole("listitem").filter({ hasText: choice });
    await expect(button).toContainText(brings);
    await button.getByRole("button").click();
    await expect(page.getByRole("region", { name: "This week" })).toContainText(brings);
    await page.getByRole("button", { name: "End week" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "End week" }).click();
    await expect(page.getByRole("dialog").getByRole("heading", { name: "What happened" })).toBeVisible();
  });
}

test("V163-1: a planned purchase is named, not identified, wherever it is offered", async ({ page }) => {
  await newGame(page);
  await page.getByRole("button", { name: /^Market/ }).click();
  const week = page.getByRole("region", { name: "This week" });
  await expect(week).toContainText("Travel to Market");
  await page.locator('[data-type="shop"][data-target="item-used-bicycle"]').click();
  await expect(week).toContainText("Used Bicycle");
  // Planned upkeep of it keeps its name, and keeps a word for itself once the purchase is removed.
  await page.locator('[data-type="sell_item"]').filter({ hasText: "Used Bicycle" }).click();
  await expect(week).toContainText("Sell Used Bicycle");
  await expect(page.locator("main")).not.toContainText(/inv[ -]action/i);
  await week.getByRole("button", { name: /^Remove Buy Used Bicycle|^Remove.*Used Bicycle/ }).first().click();
  await expect(page.locator("main")).not.toContainText(/inv[ -]action/i);
});
