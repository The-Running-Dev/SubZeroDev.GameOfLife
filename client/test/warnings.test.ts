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
const names = { text: () => "Your work was not good enough.", name: (id: string) => id };

it("says so where no warning is left, and only then", () => {
  const said = "After this week, one more warning can end this job.";
  expect(lastWarning(planning(0))).toBe(said);
  expect(endWeekLines({ planning: planning(0) } as SimulationView, names)).toContain(said);
  expect(lastWarning(planning(1))).toBe("");
  expect(lastWarning(planning(0, true))).toBe("");
  expect(limitLines(planning(0), names)).toEqual(["No warnings left. The next one ends the job: Your work was not good enough."]);
  expect(limitLines(planning(2), names)).toEqual(["Warnings left before dismissal: 2. Your work was not good enough."]);
});
