/** Whole years played through the screens, one click per action of a scripted player. */
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

import { replay, type Recorded } from "./replay.js";

const games = JSON.parse(readFileSync(new URL("../test-data/games.json", import.meta.url), "utf8")) as Recorded[];

const HEADINGS: Record<string, string> = {
  goals_met: "You made it.",
  week_limit_reached: "The year did not go to plan.",
  failed: "The year did not go to plan.",
};

for (const game of games) {
  test(`CL1/CL2: plays a year to its end by clicking: ${game.name}`, async ({ page }, info) => {
    test.skip(info.project.name === "phone" && game.name.startsWith("explores"), "coverage runs once");
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/");
    await page.getByText("Game seed (optional)").click();
    await page.getByRole("textbox").fill(game.seed);
    await page.getByRole("button", { name: "New game" }).click();

    const worst = await replay(page, game);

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
