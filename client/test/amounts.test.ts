import { expect, it } from "vitest";

import { toCents } from "../src/ui/text.js";

it.each([["1", 100], ["0.01", 1], [".5", 50], ["0.50", 50], ["12.", 1200], ["10.55", 1055], ["0.29", 29], ["1234567.89", 123456789]])(
  "%s dollars is %i cents",
  (text, cents) => expect(toCents(text)).toBe(cents),
);

// Each of these was rounded to a cent, or to another number, by `Math.round(Number(text) * 100)`.
it.each(["", "0", "0.00", "-1", "0.005", "0.255", "10.555", "1e3", "abc", ".", "90071992547409.92"])("%j is not an amount", (text) =>
  expect(toCents(text)).toBeUndefined(),
);
