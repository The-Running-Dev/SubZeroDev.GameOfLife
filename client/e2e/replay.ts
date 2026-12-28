/** Plays a recorded game through the screens, one click per action. Used in a browser and in the Windows app. */
import { expect, type Page } from "@playwright/test";

export interface Recorded {
  name: string;
  seed: string;
  expected: string;
  actions: { actionId: string; params?: Record<string, string> }[];
  state: string;
}

/** Returns the slowest action in milliseconds. The game must already be open at its first week. */
export async function replay(page: Page, game: Recorded): Promise<number> {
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
  return worst;
}
