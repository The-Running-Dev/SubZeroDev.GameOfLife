/** What test/borrowing.test.ts records, as both clients are driven through it. */
export interface Standing {
  limitCents: number;
  availableCents: number;
  recentPayCents: number[];
}

export interface Borrowing {
  worked: Standing & { envelope: string };
  /** The state after borrowing all there is and ending the week. */
  after: unknown;
  owing: Standing & { debtCents: number };
  /** Four weeks after the last wage. */
  lapsed: string;
}
