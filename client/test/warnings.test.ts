/** The last warning is said before the week is ended. The figures are the engine's (its S219 tests). */
import { expect, it } from "vitest";
import type { SimulationView } from "@the-running-dev/game-engine";

import { endWeekLines } from "../src/ui/game-view.js";
import { lastWarning, limitLines } from "../src/ui/work.js";

const planning = (warningsLeft: number, dismissed = false) => ({
  entries: [],
  remainingTimeUnits: 0,
  performance: { dismissed, limits: [{ code: "performance_too_low", messageKey: "why", warningsLeft }] },
}) as unknown as SimulationView["planning"];
// The engine's `messageKey` on a limit is the dismissal's line; the warning's is another.
const names = {
  text: (key: string | undefined) => (key === "warns" ? "Your work was not good enough." : "You were let go."),
  name: (id: string) => id,
  warningKey: () => "warns",
  about: () => "",
};
const view = (warningsLeft: number) => ({ planning: planning(warningsLeft), career: {} }) as SimulationView;

it("says so where no warning is left, and only then", () => {
  const said = "After this week, one more warning can end this job.";
  expect(lastWarning(planning(0))).toBe(said);
  expect(endWeekLines({ planning: planning(0) } as SimulationView, names, {} as never)).toContain(said);
  expect(lastWarning(planning(1))).toBe("");
  expect(lastWarning(planning(0, true))).toBe("");
  expect(limitLines(view(0), names)).toEqual(["No warnings left. The next one ends the job. A warning reads: Your work was not good enough."]);
  expect(limitLines(view(2), names)).toEqual(["Warnings left before dismissal: 2. A warning reads: Your work was not good enough."]);
});
