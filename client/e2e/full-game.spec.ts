/** Whole years played through the screens, one click per action of a scripted player. */
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

interface Recorded {
  name: string;
  seed: string;
  expected: string;
  actions: { actionId: string; params?: Record<string, string> }[];
  state: string;
}

const games = JSON.parse(readFileSync(new URL("../test-data/games.json", import.meta.url), "utf8")) as Recorded[];

const HEADINGS: Record<string, string> = {
  goals_met: "You made it.",
  week_limit_reached: "The year did not go to plan.",
  failed: "The year did not go to plan.",
};

for (const game of games) {
  test(`plays a year to its end by clicking: ${game.name}`, async ({ page }, info) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/");
    await page.getByText("Game seed (optional)").click();
    await page.getByRole("textbox").fill(game.seed);
    await page.getByRole("button", { name: "New game" }).click();

    let worst = 0;
    let planned = 0;
    let checkedUnanswered = false;
    for (const [index, { actionId, params }] of game.actions.entries()) {
      const started = Date.now();
      if (actionId === "plan.add") {
        const { actionType, targetId, choiceId, amountCents } = params as Record<string, string>;
        if (actionType === "respond_to_event" && !checkedUnanswered) {
          // With an event waiting, ending the week is explained, not offered and then refused.
          await page.locator('[data-do="end"]').click();
          await expect(page.getByRole("dialog")).toContainText("Answer first");
          await expect(page.locator('[data-do="end-now"]')).toHaveCount(0);
          await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
          checkedUnanswered = true;
        }
        if (amountCents) await page.locator(`[data-amount="${actionType}"]`).fill(String(Number(amountCents) / 100));
        const target = targetId ? `[data-target="${targetId}"]` : ":not([data-target])";
        const choice = choiceId ? `[data-choice="${choiceId}"]` : "";
        const button = page.locator(`[data-do="plan"][data-type="${actionType}"]${target}${choice}`);
        await expect(button, `action ${index}: ${actionType} ${targetId ?? ""}`).not.toHaveAttribute("aria-disabled", "true");
        await button.click();
        await expect(page.locator(".plan li button")).toHaveCount(++planned);
      } else if (actionId === "end_week") {
        await page.locator('[data-do="end"]').click();
        await page.locator('[data-do="end-now"]').click();
        await expect(page.getByRole("dialog")).not.toContainText(/time units|location id|posted week|strangeness|headline/i);
        await page.getByRole("button", { name: "Carry on" }).click();
        planned = 0;
      } else {
        throw new Error(`unrecorded action ${actionId}`);
      }
      worst = Math.max(worst, Date.now() - started);
    }

    await expect(page.getByRole("heading", { name: HEADINGS[game.expected]! })).toBeVisible();
    const envelope = await page.evaluate(
      () =>
        new Promise<string>((resolve) => {
          const open = indexedDB.open("life-in-the-fast-lane");
          open.onsuccess = () => {
            const all = open.result.transaction("slots").objectStore("slots").getAll();
            all.onsuccess = () => resolve((all.result as { current: string }[])[0]!.current);
          };
        }),
    );
    // The screens reached the very state the engine reaches when driven directly.
    expect({ ...JSON.parse(envelope).state, gameId: "x" }).toEqual(JSON.parse(game.state));
    await page.screenshot({ path: info.outputPath("ending.png") });
    console.log(`${info.project.name} ${game.name}: ${game.actions.length} actions, envelope ${envelope.length} chars, slowest action ${worst} ms`);
    expect(errors).toEqual([]);
  });
}
