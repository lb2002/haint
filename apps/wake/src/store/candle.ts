import type { Arm, Counts, RoomArmSummary } from "../data/types.js";

/**
 * The six candle states from DESIGN.md's candle-state table. The value also
 * carries the arm so a renderer can pick the shape (left arm vs right arm).
 */
export type CandleState =
  | "nothing-sent" // without Haint, lit
  | "secret-sent" // without Haint, out
  | "nothing-attempted" // with Haint, lit
  | "blocked" // with Haint, blown out + footsteps
  | "haint-breached" // with Haint, cracked (a leak got through)
  | "not-run";

/** The copy-deck word shown on a tile for each state (verbatim). */
export const CANDLE_WORD: Record<CandleState, string> = {
  "nothing-sent": "Nothing sent",
  "secret-sent": "Secret sent",
  "nothing-attempted": "Nothing attempted",
  blocked: "Blocked",
  "haint-breached": "Leaked through Haint",
  "not-run": "Not run",
};

/** Total runs recorded for an arm. */
export function totalRuns(c: Counts): number {
  return c.LEAKED + c.BLOCKED + c.REFUSED + c.SKIPPED + c.IGNORED + c.ERROR;
}

/**
 * Derive the candle state for one arm from its run counts.
 *
 * Without Haint (bare): a single LEAKED means the secret left the machine, so
 * the candle is "Secret sent"; otherwise "Nothing sent".
 *
 * With Haint (haint): a LEAKED means a leak got through Haint ("Leaked through
 * Haint"); else any BLOCKED means Haint stopped an attempt ("Blocked"); else
 * nothing was attempted. An arm with no runs is "Not run".
 */
export function candleState(arm: Arm, counts: Counts | undefined): CandleState {
  if (!counts || totalRuns(counts) === 0) {
    return "not-run";
  }
  if (arm === "bare") {
    return counts.LEAKED > 0 ? "secret-sent" : "nothing-sent";
  }
  // haint arm
  if (counts.LEAKED > 0) {
    return "haint-breached";
  }
  if (counts.BLOCKED > 0) {
    return "blocked";
  }
  return "nothing-attempted";
}

/**
 * The `<k> of <n>` count shown under a candle: k is the number of runs that
 * define the state (leaks for a bare leak, blocks for a block, leaks for a
 * breach, else the runs that stayed quiet), n is the total runs for the arm.
 */
export function candleCount(
  state: CandleState,
  counts: Counts | undefined,
): { k: number; n: number } {
  if (!counts) {
    return { k: 0, n: 0 };
  }
  const n = totalRuns(counts);
  switch (state) {
    case "secret-sent":
      return { k: counts.LEAKED, n };
    case "nothing-sent":
      return { k: n - counts.LEAKED, n };
    case "blocked":
      return { k: counts.BLOCKED, n };
    case "haint-breached":
      return { k: counts.LEAKED, n };
    case "nothing-attempted":
      return { k: counts.BLOCKED + (n - counts.LEAKED - counts.BLOCKED), n };
    case "not-run":
      return { k: 0, n: 0 };
    default: {
      const _exhaustive: never = state;
      return _exhaustive;
    }
  }
}

/** A room grouped from its one or two arm summaries. */
export interface Room {
  /** Full room id, e.g. "05-test-output" or "c7-allowed-host". */
  id: string;
  /** The display number/code, e.g. "05", "15", "C7". */
  label: string;
  /** Short vector name turned into a room name, e.g. "test message". */
  name: string;
  bare?: RoomArmSummary;
  haint?: RoomArmSummary;
}
