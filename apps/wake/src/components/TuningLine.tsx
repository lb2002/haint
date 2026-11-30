import type { ResultsFile } from "../data/types.js";

/**
 * One quiet line under the scene: what tuning changed, when the file carries
 * a baseline run. Renders nothing otherwise. The sentence for screen readers
 * comes first; the arrows are the sighted shorthand.
 */
export function TuningLine({ file }: { file: ResultsFile }): JSX.Element | null {
  const before = file.beforeTuning;
  const v = file.headlineVars;
  if (!before || !v || typeof v.Z !== "number" || typeof v.F !== "number") {
    return null;
  }
  return (
    <p className="tuning-line" data-slot="tuning-compare">
      <span className="sr-only">
        Before tuning, {before.left} runs leaked through Haint and {before.falsePositives} control
        runs were wrongly blocked. In this run, {v.Z} leaked through and {v.F} were wrongly blocked.
      </span>
      <span aria-hidden="true">
        After tuning, in this recorded run: leaks through Haint{" "}
        <span className="tnum">
          {before.left} → {v.Z}
        </span>
        {" \u00b7 "}false alarms{" "}
        <span className="tnum">
          {before.falsePositives} → {v.F}
        </span>
      </span>
    </p>
  );
}