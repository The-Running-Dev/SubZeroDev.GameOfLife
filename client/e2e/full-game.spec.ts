/** Whole years played through the screens, one click per action of a scripted player. */
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

import { suiteScript } from "./bundle.js";
import { keyboard, replay, type Recorded } from "./replay.js";

const games = JSON.parse(readFileSync(new URL("../test-data/games.json", import.meta.url), "utf8")) as Recorded[];

const HEADINGS: Record<string, string> = {
  goals_met: "You made it. A goose looks over your papers, finds nothing wrong, and is visibly annoyed.",
  week_limit_reached: "The year did not go to plan. The plan has moved in with a goose.",
  failed: "The year did not go to plan. The plan has moved in with a goose.",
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

    await expect(page.getByRole("heading", { name: HEADINGS[game.expected]! })).toBeFocused();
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
    // C-3: a year that runs out stays on its last week.
    if (game.expected === "week_limit_reached") await expect(page.getByRole("heading", { name: "Week 52 of 52" })).toBeVisible();
    await page.screenshot({ path: info.outputPath("ending.png") });
    // Recorded for S35: how long the year takes to open again, and to write.
    const started = Date.now();
    await page.reload();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("heading", { name: HEADINGS[game.expected]! })).toBeVisible();
    const load = Date.now() - started;
    const writes = await page.evaluate(
      await suiteScript(`suite.timeWrites(await suite.IndexedDbSaveStorage.open("timing"), ${JSON.stringify(envelope)})`),
    );
    console.log(`${info.project.name} ${game.name}: reload and open ${load} ms, write ${JSON.stringify(writes)}`);
    console.log(`${info.project.name} ${game.name}: ${game.actions.length} actions, envelope ${envelope.length} chars, slowest action ${worst} ms`);
    expect(errors).toEqual([]);
  });
}

test("plays a won year by keyboard alone", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "a phone has no keyboard to speak of");
  test.setTimeout(900_000);
  const game = games.find((g) => g.name === "won")!;
  const input = keyboard(page);
  await page.goto("/");
  await input.press(page.getByText("Game seed (optional)"));
  await input.type(page.getByRole("textbox"), game.seed);
  await input.press(page.getByRole("button", { name: "New game" }));
  await replay(page, game, input);
  await expect(page.getByRole("heading", { name: "You made it. A goose looks over your papers, finds nothing wrong, and is visibly annoyed." })).toBeFocused();
});
