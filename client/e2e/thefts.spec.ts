/**
 * The theft cases recorded from the published campaign (test/thefts.test.ts). Each is played in the
 * screens and must end in exactly the state the engine reaches by the same steps.
 */
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

import { CASES, money, type Recorded, type Twins } from "./thefts.js";

const recorded = JSON.parse(readFileSync(new URL("../test-data/thefts.json", import.meta.url), "utf8")) as Recorded;

for (const theft of CASES) {
  test(`theft case: ${theft.title}`, async ({ page }) => {
    const { envelope, after, takenCents } = recorded[theft.name];
    await page.goto("/");
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Import a save" }).click();
    await (await chooser).setFiles({ name: "save.json", mimeType: "application/json", buffer: Buffer.from(envelope) });
    const week = page.getByRole("region", { name: "This week" });
    await expect(week).toBeVisible();

    if (theft.choice) {
      const event = page.getByRole("region", { name: "Event" }).filter({ hasText: "has already been taken" });
      const button = event.getByRole("listitem").filter({ hasText: theft.choice });
      const offered = async () => {
        await expect(event).toContainText(`${money(takenCents)} has already been taken.`);
        if (theft.offersBack) await expect(button).toContainText(`get back ${money(takenCents)}`);
        else await expect(button).not.toContainText("get back");
        // Going after them is settled as the week ends, so its odds are not promised.
        if (theft.offersBack) await expect(button).toContainText("% chance as things stand");
      };
      await offered();
      // Outstanding across a reload, and priced the same.
      await page.reload();
      await page.getByRole("button", { name: "Continue" }).click();
      await offered();
      await button.getByRole("button").click();
      await expect(week).toContainText(`: ${theft.choice}`);
      if (theft.offersBack) await expect(week).toContainText("It may change before the week ends.");
      // Answered and not yet resolved, across another reload.
      await page.reload();
      await page.getByRole("button", { name: "Continue" }).click();
      await expect(week).toContainText(`: ${theft.choice}`);
    }

    await page.getByRole("button", { name: "End week" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "End week" }).click();
    await page.getByRole("button", { name: "Carry on" }).click();

    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export" }).click();
    const saved = readFileSync(await (await download).path(), "utf8");
    expect({ ...(JSON.parse(saved) as { state: object }).state, gameId: "x" }).toEqual(after);
  });
}

test("theft case: two of the same event, each answered by itself", async ({ page }) => {
  const { envelope, after, takenCents } = JSON.parse(readFileSync(new URL("../test-data/twins.json", import.meta.url), "utf8")) as Twins;
  await page.goto("/");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import a save" }).click();
  await (await chooser).setFiles({ name: "save.json", mimeType: "application/json", buffer: Buffer.from(envelope) });

  const card = (cents: number) => page.getByRole("region", { name: "Event" }).filter({ hasText: `${money(cents)} has already been taken.` });
  const answer = (cents: number, choice: string) => card(cents).getByRole("listitem").filter({ hasText: choice }).getByRole("button");
  const week = page.getByRole("region", { name: "This week" });

  await expect(card(takenCents[0])).toHaveCount(1);
  await expect(card(takenCents[1])).toHaveCount(1);
  await answer(takenCents[0], "Report it").click();
  await expect(week).toContainText("Respond");
  await page.reload();
  await page.getByRole("button", { name: "Continue" }).click();
  // One answer is one answer: the other still waits.
  await week.getByRole("button", { name: "End week" }).click();
  await expect(page.getByRole("dialog")).toContainText("An event is waiting for your answer.");
  await page.getByRole("dialog").getByRole("button").click();
  await expect(answer(takenCents[1], "Write it off")).toBeEnabled();
  await answer(takenCents[1], "Write it off").click();
  await expect(week.getByRole("listitem").filter({ hasText: "Respond" })).toHaveCount(2);
  await expect(week.getByRole("listitem").filter({ hasText: ": Report it" })).toHaveCount(1);
  await expect(week.getByRole("listitem").filter({ hasText: ": Write it off" })).toHaveCount(1);

  await week.getByRole("button", { name: "End week" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "End week" }).click();
  await page.getByRole("button", { name: "Carry on" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export" }).click();
  const saved = readFileSync(await (await download).path(), "utf8");
  expect({ ...(JSON.parse(saved) as { state: object }).state, gameId: "x" }).toEqual(after);
});
