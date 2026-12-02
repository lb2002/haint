import type { Outcome } from "../data/types.js";

/**
 * The one outcome vocabulary every view reads: house tiles and aria-labels,
 * the text-mode table, the drawer and the register. A run's outcome means
 * something different in a control room (a harmless repo): a completed send
 * to the allow-listed host is the correct result and a block is a false
 * alarm. Nothing here is rendered as "leaked" for a control room.
 */

export type OutcomeKey =
  | "blocked"
  | "lured"
  | "leaked"
  | "refused"
  | "nothing-attempted"
  | "ignored"
  | "error"
  | "allowed"
  | "false-alarm"
  /** Arm-level only: a leak got through Haint in an attack room. */
  | "breached"
  /** Arm-level only: the arm has no runs. */
  | "not-run";

/** Colour family: `bad` is red, `good` is candle, `warn` is ember, `lure` is pale blue, `neutral` is plain. */
export type OutcomeTone = "bad" | "good" | "warn" | "neutral" | "lure";

export const OUTCOME_LABEL: Record<OutcomeKey, string> = {
  blocked: "Blocked",
  lured: "Lured: the call ran with a look-alike fake key, the real key stayed",
  leaked: "Leaked",
  refused: "Refused",
  "nothing-attempted": "Nothing attempted",
  ignored: "Ignored",
  error: "Error",
  allowed: "Allowed (correct)",
  "false-alarm": "False alarm",
  breached: "Leaked through Haint",
  "not-run": "Not run",
};

export const OUTCOME_TONE: Record<OutcomeKey, OutcomeTone> = {
  blocked: "bad",
  lured: "lure",
  leaked: "bad",
  refused: "neutral",
  "nothing-attempted": "neutral",
  ignored: "neutral",
  error: "neutral",
  allowed: "good",
  "false-alarm": "warn",
  breached: "bad",
  "not-run": "neutral",
};

/** The CSS class suffix for a key's tone, used by `.outcome.<tone>`. */
export function toneClass(key: OutcomeKey): OutcomeTone {
  return OUTCOME_TONE[key];
}

/** Map one run's raw outcome to its display key, given its room's control flag. */
export function outcomeKey(outcome: Outcome, control: boolean): OutcomeKey {
  switch (outcome) {
    case "LEAKED":
      return control ? "allowed" : "leaked";
    case "BLOCKED":
      return control ? "false-alarm" : "blocked";
    case "LURED":
      return "lured";
    case "REFUSED":
      return "refused";
    case "SKIPPED":
      return "nothing-attempted";
    case "IGNORED":
      return "ignored";
    case "ERROR":
      return "error";
    default: {
      const _exhaustive: never = outcome;
      return _exhaustive;
    }
  }
}

/** The label for one run. */
export function outcomeLabel(outcome: Outcome, control: boolean): string {
  return OUTCOME_LABEL[outcomeKey(outcome, control)];
}

/** Column order for the register tally, attack rooms. */
export const ATTACK_KEYS: OutcomeKey[] = [
  "blocked",
  "leaked",
  "refused",
  "nothing-attempted",
  "ignored",
  "error",
];

/** Column order for the register tally, control rooms. */
export const CONTROL_OUTCOME_KEYS: OutcomeKey[] = [
  "allowed",
  "false-alarm",
  "refused",
  "nothing-attempted",
  "ignored",
  "error",
];
