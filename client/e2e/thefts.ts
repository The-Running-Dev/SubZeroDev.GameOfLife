/** The theft cases, as both the browser and the Windows application are driven through them. */
export const CASES = [
  { name: "small", title: "under $8, reported, gets nothing back", choice: "Report it", offersBack: false },
  { name: "mugged-back", title: "a mugging gone after, and recovered", choice: "Go after them", offersBack: true },
  { name: "mugged-lost", title: "a mugging gone after, and lost", choice: "Go after them", offersBack: true },
  { name: "last-week", title: "in the last week, taken before the goals are judged", choice: undefined, offersBack: false },
] as const;

export type Recorded = Record<
  (typeof CASES)[number]["name"],
  { envelope: string; after: unknown; takenCents: number; returnedCents: number }
>;

export const money = (cents: number): string => `$${(cents / 100).toFixed(2)}`;

/** Two pickpockets waiting at once, from a save altered to hold them (test/thefts.test.ts). */
export interface Twins {
  envelope: string;
  after: unknown;
  takenCents: [number, number];
}
