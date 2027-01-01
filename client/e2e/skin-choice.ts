import { expect, type Page } from "@playwright/test";

export async function chooseLook(page: Page, name: string): Promise<void> {
  const radio = page.getByRole("radio", { name, exact: true });
  await page.locator("label.skin-option").filter({ has: radio }).click();
  await expect(radio).toBeChecked();
}

export async function changeLook(page: Page, name: string): Promise<void> {
  const board = page.locator("[data-skin] .mr-board");
  if (await board.count()) await board.getByRole("button", { name: "Menu" }).click();
  await page.locator('[data-do="menu"]').click();
  await chooseLook(page, name);
  await page.getByRole("button", { name: "Continue" }).click();
}
