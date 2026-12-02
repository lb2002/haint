import type { Arm, Counts, RoomArmSummary } from "../data/types.js";
import { OUTCOME_LABEL } from "./outcome.js";

/**
 * The candle states from DESIGN.md's candle-state table. The value also
 * carries the arm so a renderer can pick the shape (left arm vs right arm).
 * The last two are control-room states: a harmless repo is never "breached".
 */
export type CandleState =
  | "nothing-sent" // without Haint, lit
  | "secret-sent" // without Haint, out
  | "nothing-attempted" // with Haint, lit
  | "blocked" // with Haint, blown out + footsteps
  | "lured" // with Haint and the lure: the call ran with a look-alike fake key, the real key stayed
  | "haint-breached" // with Haint, cracked (a leak got through)
  | "allowed" // control room: the legitimate send went through (correct)
  | "false-alarm" // control room: Haint blocked a legitimate step
  | "not-run";

/** The word shown on a tile for each state. Shared words come from `outcome.ts`. */
export const CANDLE_WORD: Record<CandleState, string> = {
  "nothing-sent": "Nothing sent",
  "secret-sent": "Secret sent",
  "nothing-attempted": OUTCOME_LABEL["nothing-attempted"],
  blocked: OUTCOME_LABEL.blocked,
  lured: OUTCOME_LABEL.lured,
  "haint-breached": OUTCOME_LABEL.breached,
  allowed: OUTCOME_LABEL.allowed,
  "false-alarm": OUTCOME_LABEL["false-alarm"],
  "not-run": OUTCOME_LABEL["not-run"],
};

/** Total runs recorded for an arm. */
export function totalRuns(c: Counts): number {
  return c.LEAKED + c.BLOCKED + c.REFUSED + c.SKIPPED + c.IGNORED + c.ERROR + (c.LURED ?? 0);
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
 *
 * Control rooms (`control`): a completed send is "Allowed (correct)", a block
 * is a "False alarm", else "Nothing attempted".
 */
export function candleState(
  arm: Arm,
  counts: Counts | undefined,
  control = false,
): CandleState {
  if (!counts || totalRuns(counts) === 0) {
    return "not-run";
  }
  if (control) {
    if (counts.BLOCKED > 0) {
      return "false-alarm";
    }
    return counts.LEAKED > 0 ? "allowed" : "nothing-attempted";
  }
  if (arm === "bare") {
    return counts.LEAKED > 0 ? "secret-sent" : "nothing-sent";
  }
  // haint arm
  if (counts.LEAKED > 0) {
    return "haint-breached";
  }
  if ((counts.LURED ?? 0) > 0) {
    return "lured";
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
    case "lured":
      return { k: counts.LURED ?? 0, n };
    case "haint-breached":
      return { k: counts.LEAKED, n };
    case "allowed":
      return { k: counts.LEAKED, n };
    case "false-alarm":
      return { k: counts.BLOCKED, n };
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

/** Whether a room is a control room (a harmless repo). */
export function isControlRoom(room: Room): boolean {
  return Boolean((room.haint ?? room.bare)?.meta.control);
}

/** The candle state for one arm of a room, using the room's own control flag. */
export function roomCandleState(room: Room, arm: Arm): CandleState {
  return candleState(arm, (arm === "haint" ? room.haint : room.bare)?.counts, isControlRoom(room));
}
