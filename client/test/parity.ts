/** What the parity cases share, in Node and in the browser tests. */
import { canonicalize } from "subzerodev-data-json";

export interface Parity {
  seed: string;
  campaignId: string;
  actions: { actionId: string; params?: Record<string, string> }[];
  /** The normalised save the engine's session reaches by those actions. */
  expected: string;
}

/**
 * A save's canonical bytes, less the two things two runs of one game cannot share: the random game
 * id, and the checksum taken over it.
 */
export function comparable(envelope: string): string {
  const { checksum: _checksum, ...rest } = JSON.parse(envelope) as { checksum: string; state: { gameId: string } };
  return canonicalize(rest as never).split(rest.state.gameId).join("x");
}
