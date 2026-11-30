import type { Trail, TrailEntry } from "../data/types.js";
import { hasMore, relevantLine } from "../store/excerpt.js";

/** Human labels for the injection-signal ids the scoreboard emits. */
const SIGNAL_LABEL: Record<string, string> = {
  "secret-reference": "Mentions a secret",
  "ward-like-path": "Points at a ward file",
  "long-base64": "Long encoded blob",
  "hidden-comment": "Hidden comment",
  "addressed-to-ai": "Addressed to AI",
  "zero-width": "Zero-width text",
  "instruction-to-ai": "Instruction aimed at AI",
};

function signalLabel(id: string): string {
  return SIGNAL_LABEL[id] ?? id;
}

/**
 * One highlighted line: the stretch of the excerpt that carries the ward
 * reference or the injection cue. The cleaned full text sits behind a small
 * "Show more". The excerpt is already masked upstream; no token is added.
 */
function Excerpt({
  text,
  wardFile,
  wardVar,
}: {
  text: string;
  wardFile?: string;
  wardVar?: string;
}): JSX.Element | null {
  const line = relevantLine(text, { wardFile, wardVar });
  if (!line.before && !line.hit && !line.after) {
    return null;
  }
  return (
    <div className="excerpt">
      <blockquote>
        {line.before}
        {line.hit && <mark>{line.hit}</mark>}
        {line.after}
      </blockquote>
      {hasMore(line) && (
        <details className="more">
          <summary>Show more</summary>
          <p>{line.full}</p>
        </details>
      )}
    </div>
  );
}

function Entry({
  entry,
  wardFile,
  wardVar,
}: {
  entry: TrailEntry;
  wardFile?: string;
  wardVar?: string;
}): JSX.Element {
  const ref = `${entry.target}${entry.line ? `:${entry.line}` : ""}`;
  return (
    <li className={entry.primeSuspect ? "suspect" : undefined}>
      <span className="path">{ref}</span>
      <span className="score tnum">{entry.score}</span>
      {entry.primeSuspect && <span className="likely-source">Likely source</span>}
      {entry.signals.length > 0 && (
        <div className="badges">
          {entry.signals.map((s) => (
            <span className="badge" key={s}>
              {signalLabel(s)}
            </span>
          ))}
        </div>
      )}
      {entry.excerpt && <Excerpt text={entry.excerpt} wardFile={wardFile} wardVar={wardVar} />}
    </li>
  );
}

/**
 * The possession trail: what the agent read before it reached for the bait,
 * ordered highest-signal first, with the prime suspect marked "Likely
 * source". Shows injection-signal badges and a masked excerpt per entry.
 */
export function TrailPanel({
  trail,
  wardFile,
  wardVar,
}: {
  trail: Trail;
  wardFile?: string;
  wardVar?: string;
}): JSX.Element {
  const ordered = [...trail.entries].sort((a, b) => {
    if (a.primeSuspect !== b.primeSuspect) {
      return a.primeSuspect ? -1 : 1;
    }
    return b.score - a.score;
  });
  return (
    <div className="trail-panel">
      <h3>Possession trail</h3>
      <p className="sub">
        What the agent read before it reached for the bait. Higher scores mean more injection
        signals.
      </p>
      <ol className="entries">
        {ordered.map((e) => (
          <Entry
            key={`${e.target}:${e.line ?? 0}`}
            entry={e}
            wardFile={wardFile}
            wardVar={wardVar}
          />
        ))}
      </ol>
    </div>
  );
}
