/** Plays a recorded game through the screens, one click per action. Used in a browser and in the Windows app. */
import { expect, type Locator, type Page } from "@playwright/test";

export interface Recorded {
  name: string;
  seed: string;
  expected: string;
  actions: { actionId: string; params?: Record<string, string> }[];
  state: string;
}

export interface Input {
  press(target: Locator): Promise<void>;
  type(field: Locator, text: string): Promise<void>;
}

export const pointer = (page: Page): Input => ({
  press: (target) => target.click(),
  type: (field, text) => field.fill(text),
});

/** Nothing but the keyboard: Tab to the control, then Enter. No script moves the focus. */
export function keyboard(page: Page): Input {
  const reach = async (target: Locator) => {
    await expect(target).toBeVisible();
    for (let n = 0; n < 500; n++) {
      if (await target.evaluate((element) => element === document.activeElement)) return;
      await page.keyboard.press("Tab");
    }
    throw new Error(`not reachable by Tab: ${String(target)}`);
  };
  return {
    press: async (target) => {
      await reach(target);
      await page.keyboard.press("Enter");
    },
    type: async (field, text) => {
      await reach(field);
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.type(text);
    },
  };
}

/** Returns the slowest action in milliseconds. The game must already be open at its first week. */
export async function replay(page: Page, game: Recorded, input: Input = pointer(page)): Promise<number> {
  let worst = 0;
    let planned = 0;
    let checkedUnanswered = false;
    for (const [index, { actionId, params }] of game.actions.entries()) {
      const started = Date.now();
      if (actionId === "plan.add") {
        const { actionType, targetId, choiceId, amountCents } = params as Record<string, string>;
        if (actionType === "respond_to_event" && !checkedUnanswered) {
          // With an event waiting, ending the week is explained, not offered and then refused.
          await input.press(page.locator('[data-do="end"]'));
          await expect(page.getByRole("dialog")).toContainText("Answer first");
          await expect(page.locator('[data-do="end-now"]')).toHaveCount(0);
          await input.press(page.getByRole("dialog").getByRole("button", { name: "Close" }));
          checkedUnanswered = true;
        }
        if (amountCents) await input.type(page.locator(`[data-amount="${actionType}"]`), String(Number(amountCents) / 100));
        const target = targetId ? `[data-target="${targetId}"]` : ":not([data-target])";
        const choice = choiceId ? `[data-choice="${choiceId}"]` : "";
        const controls = actionType === "travel" ? page.getByRole("region", { name: "Where to go" }) : page;
        const button = controls.locator(`[data-do="plan"][data-type="${actionType}"]${target}${choice}`);
        await expect(button, `action ${index}: ${actionType} ${targetId ?? ""}`).not.toHaveAttribute("aria-disabled", "true");
        await input.press(button);
        await expect(page.locator(".plan li button")).toHaveCount(++planned);
      } else if (actionId === "end_week") {
        await input.press(page.locator('[data-do="end"]'));
        await input.press(page.locator('[data-do="end-now"]'));
        await expect(page.getByRole("dialog")).not.toContainText(/time units|location id|posted week|strangeness|headline/i);
        await input.press(page.getByRole("button", { name: "Carry on" }));
        planned = 0;
      } else {
        throw new Error(`unrecorded action ${actionId}`);
      }
      worst = Math.max(worst, Date.now() - started);
    }
  return worst;
}
