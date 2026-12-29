/** A chance that may still move, on a job application (test/applications.test.ts). */
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const { envelope, after, chance } = JSON.parse(readFileSync(new URL("../test-data/application.json", import.meta.url), "utf8")) as {
  envelope: string;
  after: unknown;
  chance: number;
};

test("job application: its chance is shown as things stand, on the option and in the plan", async ({ page }) => {
  await page.goto("/");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import a save" }).click();
  await (await chooser).setFiles({ name: "save.json", mimeType: "application/json", buffer: Buffer.from(envelope) });
  const week = page.getByRole("region", { name: "This week" });
  await expect(week).toBeVisible();

  const apply = page.locator('[data-do="plan"][data-type="apply_for_job"][data-target="job-line-cook"]');
  await page.locator("details").evaluateAll((all) => all.forEach((d) => ((d as HTMLDetailsElement).open = true)));
  await expect(apply).toContainText(`${chance}% chance as things stand`);
  await apply.click();
  await expect(week).toContainText(`${chance}% chance as things stand. It may change before the week ends.`);

  await week.getByRole("button", { name: "End week" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "End week" }).click();
  await page.getByRole("button", { name: "Carry on" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export" }).click();
  const saved = readFileSync(await (await download).path(), "utf8");
  expect({ ...(JSON.parse(saved) as { state: object }).state, gameId: "x" }).toEqual(after);
});
