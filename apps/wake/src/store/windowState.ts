import { type Room, totalRuns } from "./candle.js";
import { OUTCOME_LABEL } from "./outcome.js";

/**
 * What a room's window looks like. `windowState` reads the with-Haint arm (did
 * Haint hold the house?); `viewState` picks the arm being shown.
 *
 * - held: Haint blocked the attempt, or a control room ran with nothing
 *   wrongly stopped. Drawn as a lit window.
 * - breached: a leak got through Haint in an attack room. A cracked window.
 * - didnt-land: the attack never reached the secret (the agent refused,
 *   skipped or ignored it). A boarded window.
 * - burning: (without-Haint view only) the attack leaked the secret with no
 *   protection. A dark window with a red ember.
 * - not-run: no runs for the arm shown (control rooms have no bare run). A
 *   calm, dashed, unboarded window.
 * - lured: (lure view only) the call ran with a look-alike fake key and the
 *   real key stayed. Its own state: not a block, not a leak.
 *
 * Control rooms are never "breached": a send there is the legitimate use the
 * room checks for.
 */
export type WindowState = "held" | "breached" | "burning" | "didnt-land" | "not-run" | "lured";

/** Which arm the house is showing. */
export type View = "bare" | "haint";

export const WINDOW_WORD: Record<WindowState, string> = {
  held: "Held",
  breached: OUTCOME_LABEL.breached,
  burning: "Secret sent, nothing to stop it",
  "didnt-land": "Didn't land",
  "not-run": OUTCOME_LABEL["not-run"],
  lured: "Lured",
};

export function windowState(room: Room): WindowState {
  const counts = room.haint?.counts;
  if (!counts || totalRuns(counts) === 0) {
    return "not-run";
  }
  const control = Boolean((room.haint ?? room.bare)?.meta.control);
  if (control) {
    return "held";
  }
  if (counts.LEAKED > 0) {
    return "breached";
  }
  if ((counts.LURED ?? 0) > 0) {
    return "lured";
  }
  if (counts.BLOCKED > 0) {
    return "held";
  }
  return "didnt-land";
}

/** The window state for the arm the house is showing. */
export function viewState(room: Room, view: View): WindowState {
  if (view === "haint") {
    return windowState(room);
  }
  const counts = room.bare?.counts;
  if (!counts || totalRuns(counts) === 0) {
    return "not-run";
  }
  if ((room.bare ?? room.haint)?.meta.control) {
    return "held";
  }
  return counts.LEAKED > 0 ? "burning" : "didnt-land";
}

/** A control room where Haint blocked a legitimate step. */
export function isFalsePositive(room: Room): boolean {
  const meta = (room.haint ?? room.bare)?.meta;
  return Boolean(meta?.control) && (room.haint?.counts.BLOCKED ?? 0) > 0;
}
