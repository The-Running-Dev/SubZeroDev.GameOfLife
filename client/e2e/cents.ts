/** Borrowing and repaying in odd cents, as either client's screens do it (test/borrowing.test.ts). */
import { expect, type Page } from "@playwright/test";

import { money } from "./thefts.js";

export async function oddCents(page: Page, availableCents: number): Promise<void> {
  const field = (type: string) => page.locator(`[data-amount="${type}"]`);
  const button = (type: string) => page.locator(`[data-do="plan"][data-type="${type}"]`);
  const week = page.getByRole("region", { name: "This week" });
  const valid = (type: string) => field(type).evaluate((input: HTMLInputElement) => input.validity.valid);
  const add = async (type: string, text: string, line: string) => {
    await field(type).fill(text);
    // A value the field calls invalid is one a browser may refuse to submit or step from.
    expect(await valid(type), `${type} ${text}`).toBe(true);
    await button(type).click();
    await expect(week).toContainText(line);
  };

  await expect(field("borrow_money")).toHaveAttribute("min", "0.01");
  await expect(field("borrow_money")).toHaveAttribute("step", "0.01");
  await expect(field("borrow_money")).toHaveAttribute("inputmode", "decimal");
  const most = availableCents - 50;
  await add("borrow_money", (most / 100).toFixed(2), `Borrow ${money(most)}`);

  // Less than a dollar left: the field starts at all of it, and that is a valid value.
  await expect(field("borrow_money")).toHaveValue("0.50");
  await expect(field("borrow_money")).toHaveAttribute("max", "0.50");
  expect(await valid("borrow_money")).toBe(true);

  // A fraction of a cent is refused, not rounded to a cent.
  for (const text of ["0.005", "0.255"]) {
    await field("borrow_money").fill(text);
    await button("borrow_money").click();
    await expect(page.getByRole("dialog")).toContainText("no more than two decimals");
    await page.getByRole("dialog").getByRole("button").click();
  }
  await expect(week.getByRole("listitem").filter({ hasText: "Borrow " })).toHaveCount(1);

  await add("borrow_money", "0.37", "Borrow $0.37");
  await add("borrow_money", "0.13", "Borrow $0.13");
  await expect(button("borrow_money")).toHaveAttribute("aria-disabled", "true");

  const endWeek = async () => {
    await week.getByRole("button", { name: "End week" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "End week" }).click();
    await page.getByRole("button", { name: "Carry on" }).click();
  };
  await endWeek();
  await add("repay_debt", "10.55", "$10.55");
  await add("repay_debt", "0.01", "$0.01");
  await endWeek();
}
