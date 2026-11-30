import fc from "fast-check";

/** Default run count for every property. Non-trivial, still fast. */
export const NUM_RUNS = 300;

/**
 * Show only the first 4 characters of any long token-like run, so a
 * counterexample printed on failure never carries a full generated secret
 * (or its base64/hex form) into test output.
 */
export function maskLongRuns(text: string): string {
  return text.replace(/[A-Za-z0-9+/_=-]{20,}/g, (m) => `${m.slice(0, 4)}…`);
}

/**
 * Run `fc.assert` on a property, print one summary line with the number of
 * runs executed, and mask secrets in the failure report.
 */
export function assertProperty<T>(
  name: string,
  prop: fc.IPropertyWithHooks<T>,
  numRuns: number = NUM_RUNS,
): void {
  fc.assert(prop, {
    numRuns,
    reporter: (details) => {
      console.log(
        `[fast-check] ${name}: ${details.numRuns} runs, ${details.numShrinks} shrinks, ${
          details.failed ? "FAILED" : "ok"
        }`,
      );
      if (details.failed) {
        throw new Error(maskLongRuns(fc.defaultReportMessage(details) ?? "property failed"));
      }
    },
  });
}
