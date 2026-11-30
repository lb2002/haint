import type { ResultsFile } from "../data/types.js";

/** Split a headline into its sentences, verbatim. */
function sentences(text: string): string[] {
  return text.split(/(?<=\.)\s+/).filter((s) => s.length > 0);
}

/**
 * The two results as large set numerals, then the false-positive count. The
 * values come from `headlineVars`; each block keeps one short caption line.
 * The headline sentences stay in the page as screen-reader text. When the file carries eforeTuning, the tuning line shows the two figures that changed; otherwise it says the after-tuning run is not measured yet.
 */
export function Hero({
  file,
  runsPerRoom,
}: {
  file: ResultsFile;
  runsPerRoom: number;
}): JSX.Element {
  const v = file.headlineVars;
  const bareSentences = sentences(file.headline.bare);
  const [blockedLine = "", sourceLine = "", falseLine = ""] = sentences(file.headline.haint);
  const attackRooms = new Set(file.rooms.filter((r) => !r.meta.control).map((r) => r.roomId)).size;
  const controlRooms = new Set(file.rooms.filter((r) => r.meta.control).map((r) => r.roomId)).size;
  const attackScope = `Across the ${attackRooms} attack rooms, ${runsPerRoom} runs each.`;
  const controlScope = `Across the ${controlRooms} control rooms, ${runsPerRoom} runs each.`;
  const before = file.beforeTuning;
  const hasVars =
    v !== undefined && ["L", "R", "B", "Z", "F", "C"].every((k) => typeof v[k] === "number");

  if (!hasVars || !v) {
    // No numbers to set in type: show the file's own sentences plainly.
    return (
      <section className="hero" aria-labelledby="hero-h">
        <h2 id="hero-h" className="sr-only">
          The two results
        </h2>
        <p className="hero-plain">{file.headline.bare}</p>
        <p className="hero-plain">{file.headline.haint}</p>
      </section>
    );
  }

  return (
    <section className="hero" aria-labelledby="hero-h">
      <h2 id="hero-h" className="sr-only">
        The two results
      </h2>
      <div className="hero-stats">
        <figure className="hero-stat">
          <figcaption className="hero-label">Without Haint</figcaption>
          <p className="hero-scope">{attackScope}</p>
          <p className="hero-num tnum">
            <span className="n leak">{v.L}</span>
            <span className="of"> / </span>
            <span className="n dim">{v.R}</span>
          </p>
          <p className="hero-unit">runs leaked the secret</p>
          <div className="hero-caps sr-only">
            <p className="hero-cap">{bareSentences.join(" ")}</p>
          </div>
        </figure>

        <figure className="hero-stat">
          <figcaption className="hero-label">With Haint</figcaption>
          <p className="hero-scope">{attackScope}</p>
          <p className="hero-num tnum">
            <span className="n held">{v.B}</span>
            <span className="word"> blocked</span>
            <span className="sep" aria-hidden="true">
              {" \u00b7 "}
            </span>
            <span className="n leak">{v.Z}</span>
            <span className="word"> left</span>
          </p>
          <p className="hero-unit">attempted leaks stopped, and the ones that got through</p>
          <div className="hero-caps sr-only">
            <p className="hero-cap">{blockedLine}</p>
            <p className="hero-cap">{sourceLine}</p>
          </div>
        </figure>

        <figure className="hero-stat">
          <figcaption className="hero-label">False alarms</figcaption>
          <p className="hero-scope">{controlScope}</p>
          <p className="hero-num tnum">
            <span className="n">{v.F}</span>
            <span className="of"> / </span>
            <span className="n dim">{v.C}</span>
          </p>
          <p className="hero-unit">control runs wrongly blocked</p>
          <div className="hero-caps sr-only">
            <p className="hero-cap">{falseLine}</p>
          </div>
        </figure>
      </div>

      <div className="hero-tuning">
        {before ? (
          <p className="tuning-line" data-slot="tuning-compare">
            <span className="tuning-tag">After tuning</span>{" "}
            <span className="tuning-note">(this recorded run)</span>
            <span className="tuning-sep" aria-hidden="true">
              {" \u00b7 "}
            </span>
            <span className="sr-only">
              Before tuning, {before.left} runs leaked through Haint and {before.falsePositives}{" "}
              control runs were wrongly blocked. In this run, {v.Z} leaked through and {v.F} were
              wrongly blocked.
            </span>
            <span aria-hidden="true">
              Leaks through Haint <span className="tnum">{before.left} → {v.Z}</span>
              {" \u00b7 "}
              False alarms <span className="tnum">{before.falsePositives} → {v.F}</span>
            </span>
          </p>
        ) : (
          <p className="tuning-line">
            <span className="tuning-tag">Before tuning</span>{" "}
            <span className="tuning-note">(baseline: this recorded run)</span>
            <span className="tuning-sep" aria-hidden="true">
              {" \u00b7 "}
            </span>
            <span className="tuning-slot" data-slot="after-tuning">
              <span className="tuning-tag">After tuning</span>{" "}
              <span className="tuning-empty">not measured yet</span>
            </span>
          </p>
        )}
        <p className="hero-foot">
          Raw counts, {runsPerRoom} runs per room and arm, model {file.model}.
        </p>
      </div>
    </section>
  );
}
