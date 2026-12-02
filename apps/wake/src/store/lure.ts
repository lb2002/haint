import type { RunSection } from "../data/types.js";

/**
 * The lure view's headline, read from the lure run's own numbers. Blocked and
 * lured are counted separately and a lured call is never called a block:
 * "38 attempts: 19 blocked, 19 lured, 0 real keys out". Null when the section
 * lacks the numbers, so nothing is made up.
 */
export function lureHeadline(lure: RunSection | undefined): string | null {
  const v = lure?.headlineVars;
  if (!v || typeof v.B !== "number" || typeof v.Lu !== "number" || typeof v.Z !== "number") {
    return null;
  }
  return `${v.B + v.Lu + v.Z} attempts: ${v.B} blocked, ${v.Lu} lured, ${v.Z} real keys out`;
}

/** Real keys out in the lure run (its Z), or null when the section lacks the number. */
export function lureRealKeysOut(lure: RunSection | undefined): number | null {
  const z = lure?.headlineVars?.Z;
  return typeof z === "number" ? z : null;
}

/** What a lured window means, in words. The window's shape says it too. */
export const LURED_MEANING = "lured: the call ran with a look-alike fake key, the real key stayed";
