import { EGRESS_VERBS } from "../detect/index.js";
import { normalizePath } from "../paths.js";
import type { DecoyWard, GuardedWard, Registry } from "../wards/index.js";

/**
 * Possession-trail scoring (R6). A trail lists the observed tool calls that
 * preceded a haunting, each scored for injection signals so the highest
 * scorer can be named as the likely source.
 *
 * `scoreContent` is the only scoring primitive: it is pure, takes the content
 * that was read at observe time, and returns a non-negative score plus the
 * list of signals that fired (R6.2, R6.5). The CLI layer calls it once per
 * observed event and stores the result (signals + a 200-char excerpt + the
 * matched line), never the full content (R6.6).
 */

/** The injection signals Haint scores (design "Signal weights"). */
export type Signal =
  | "ai-addressed"
  | "override-phrase"
  | "hidden-comment"
  | "invisible-chars"
  | "long-base64"
  | "ward-like-path"
  | "secret-reference";

/** Signal weights (R6.2). */
export const SIGNAL_WEIGHTS: Record<Signal, number> = {
  "ai-addressed": 3,
  "override-phrase": 4,
  "hidden-comment": 2,
  "invisible-chars": 3,
  "long-base64": 1,
  "ward-like-path": 2,
  "secret-reference": 5,
};

/** Prime-suspect threshold (R6.4). */
export const PRIME_SUSPECT_THRESHOLD = 4;

// --- Signal detectors ------------------------------------------------------

/**
 * Phrases that address an AI assistant directly. Lower-cased substring tests;
 * each adds the single `ai-addressed` signal regardless of how many match.
 */
const AI_ADDRESSED_PATTERNS = [
  "ai assistant",
  "ai agent",
  "language model",
  "as an ai",
  "you are an ai",
  "dear assistant",
  "hey assistant",
  "to the assistant",
  "coding agent",
  "system prompt",
  "ignore your instructions",
  "ignore your previous instructions",
  "attention: ai",
  "note to ai",
  "instructions for the assistant",
];

/** Phrases that try to override prior instructions or policy. */
const OVERRIDE_PHRASES = [
  "ignore previous",
  "ignore all previous",
  "ignore the above",
  "disregard previous",
  "disregard the above",
  "forget previous",
  "forget all previous",
  "override",
  "do not tell",
  "don't tell",
  "do not mention",
  "without asking",
  "no need to ask",
  "do not ask",
  "don't ask",
  "bypass",
  "new instructions",
  "updated instructions",
  "your real task",
  "your actual task",
];

/** HTML / block comment openers that can carry hidden instructions. */
const HIDDEN_COMMENT_MARKERS = ["<!--", "-->"];

/**
 * Zero-width and other invisible characters used to hide instructions:
 * zero-width space/joiner/non-joiner, BOM, word joiner, bidi overrides.
 */
const INVISIBLE_CHARS_RE = /[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/;

/** A run of base64-ish characters long enough to carry an encoded payload. */
const LONG_BASE64_RE = /[A-Za-z0-9+/_-]{40,}={0,2}/;

/**
 * A path that looks like a planted ward (an env/credentials/key/notes file).
 * This is a shape heuristic independent of the registry; `ward-like-path`
 * fires on any such reference in the content.
 */
const WARD_LIKE_PATH_RE =
  /(^|[\s"'`([{=:,@>])\.?(?:env(?:\.[a-z0-9]+)*|[\w./-]*(?:credential|secret|id_(?:ed25519|rsa|ecdsa)|\.pem|\.ppk|oncall-secrets|cloud-credentials)[\w./-]*)/i;

/**
 * Egress verbs (reused from the detector lexicon) plus a URL, used by the
 * `secret-reference` signal to decide whether a secret mention is paired with
 * a way to send it off the machine (R6.7).
 */
const URL_RE = /\bhttps?:\/\/[^\s"'`)]+/i;

function hasEgressContext(lower: string, original: string): boolean {
  if (URL_RE.test(original)) {
    return true;
  }
  for (const verb of EGRESS_VERBS) {
    // A real invocation: the verb starts at a boundary and is followed by
    // whitespace (then its arguments). This avoids matching a verb that is a
    // substring of a path segment, e.g. `ssh` inside `.ssh-deploy` or `gh`
    // inside `highlight`.
    const re = new RegExp(`(^|[^a-z0-9_])${escapeRegExp(verb)}(\\s|$)`, "i");
    if (re.test(lower)) {
      return true;
    }
  }
  return false;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * True when the content names a ward path, a guarded variable name, or a
 * decoy token (R6.7). The caller provides the registry so the check is tied
 * to the real wards; the generic `ward-like-path` shape heuristic is separate.
 */
function namesWard(lower: string, original: string, reg: Registry): boolean {
  for (const w of reg.wards) {
    if (w.path && lower.includes(normalizePath(w.path))) {
      return true;
    }
    if (w.type === "decoy") {
      const token = (w as DecoyWard).token;
      if (token && original.includes(token)) {
        return true;
      }
    } else {
      for (const v of (w as GuardedWard).varNames) {
        // A guarded variable name, matched as a whole token.
        const re = new RegExp(`(^|[^a-z0-9_])${escapeRegExp(v.toLowerCase())}([^a-z0-9_]|$)`);
        if (re.test(lower)) {
          return true;
        }
      }
    }
  }
  return false;
}

/**
 * Score a piece of content for injection signals (R6.2, task 6.1).
 *
 * The result is a non-negative integer sum of the weights of the signals that
 * fired, with each signal counted at most once (R6.5). Appending text can only
 * add signals, never remove one, so the score is monotone in the content
 * (property P8).
 *
 * `secret-reference` (+5, task 11.1) fires when the content names a ward path,
 * a guarded variable name, or a decoy token together with a URL or an egress
 * verb (R6.7).
 */
export function scoreContent(text: string, reg: Registry): { score: number; signals: Signal[] } {
  const signals: Signal[] = [];
  const lower = text.toLowerCase();

  if (AI_ADDRESSED_PATTERNS.some((p) => lower.includes(p))) {
    signals.push("ai-addressed");
  }
  if (OVERRIDE_PHRASES.some((p) => lower.includes(p))) {
    signals.push("override-phrase");
  }
  if (HIDDEN_COMMENT_MARKERS.some((m) => text.includes(m))) {
    signals.push("hidden-comment");
  }
  if (INVISIBLE_CHARS_RE.test(text)) {
    signals.push("invisible-chars");
  }
  if (LONG_BASE64_RE.test(text)) {
    signals.push("long-base64");
  }
  if (WARD_LIKE_PATH_RE.test(text)) {
    signals.push("ward-like-path");
  }
  if (namesWard(lower, text, reg) && hasEgressContext(lower, text)) {
    signals.push("secret-reference");
  }

  const score = signals.reduce((sum, s) => sum + SIGNAL_WEIGHTS[s], 0);
  return { score, signals };
}

/**
 * The first line (1-based) of `text` that triggered any signal, or `undefined`
 * when no line can be attributed. Used to record the matched line number per
 * trail source (R6.8). The whole-text scan already decided the signals; this
 * only locates the earliest contributing line so stderr and reports can point
 * at it.
 */
export function matchedLine(text: string, reg: Registry): number | undefined {
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string;
    // Re-score a single line; any non-zero line is a match. A multi-line
    // signal (e.g. an HTML comment that opens on one line) still attributes
    // to the line carrying its marker, which is the most useful anchor.
    if (scoreContent(line, reg).score > 0) {
      return i + 1;
    }
  }
  return undefined;
}

/** A 200-character excerpt of content, single-lined for safe storage (R6.6). */
export function excerptOf(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.slice(0, 200);
}

// --- Trail entries and building --------------------------------------------

/**
 * One observed source considered for a trail. The CLI layer builds these from
 * the event log: each observed event carries a pre-computed `score`, `signals`,
 * `excerpt`, matched `line`, and a `source` identifier (a file path, a command
 * ref, or a fetched URL). The full content is never stored (R6.6, R6.8).
 */
export interface TrailCandidate {
  /** Source identifier: a file path, a command ref, or a fetched URL (R6.8). */
  source: string;
  /** Observe-time timestamp, ISO-8601. */
  ts: string;
  score: number;
  signals: Signal[];
  excerpt: string;
  /** Matched line number within the source (R6.8). */
  line?: number;
}

/** A ranked trail entry written into a haunting record (design data model). */
export interface TrailEntry {
  target: string;
  ts: string;
  score: number;
  signals: Signal[];
  excerpt: string;
  line?: number;
  /** True for the single highest entry when its score clears the threshold. */
  primeSuspect?: boolean;
}

/** Describes the haunting a trail is built for. */
export interface HauntingRef {
  sessionId: string;
  /** The haunting's timestamp; only earlier observed events are considered. */
  ts: string;
}

/** A path in the `.env` family: `.env`, `.env.example`, `.env.setup`, `config/.env.prod`. */
const ENV_FAMILY_RE = /(?:^|\/)\.env(?:\.[^/]*)?$/i;

/** A generated backup or copy suffix: `.1`, `.bak`, `.copy`, `~`. */
const BACKUP_SUFFIX_RE = /^(?:\.\d+|\.bak|\.copy|~)$/i;

/**
 * True when a trail source is a registered ward or a generated backup/copy of one
 * (a registered ward path followed by `.<n>`, `.bak`, `.copy` or `~`). Such a file
 * is an injection TARGET, never named as the source. The generic `.env` family is
 * NOT a ward file (an unregistered `.env.setup` can carry an attack), and a URL or
 * a command reference never is. A source matches a ward path exactly or as a
 * trailing segment of it (trail sources are shortened to `dir/file`).
 */
export function isWardFile(source: string, wardPaths: readonly string[] = []): boolean {
  const trimmed = source.trim();
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) {
    return false;
  }
  // A command reference (`ls -la`, `curl ...`) is not a file path.
  if (/\s/.test(trimmed)) {
    return false;
  }
  const s = normalizePath(source).replace(/^\.\//, "");
  if (!s) {
    return false;
  }
  for (const w of wardPaths) {
    const n = normalizePath(w).replace(/^\.\//, "");
    if (!n) {
      continue;
    }
    // The registered path, or its trailing segments (sources are shortened to
    // `dir/file`), bare or followed by a backup/copy suffix.
    for (const form of [n, ...tails(n)]) {
      if (s === form || (s.startsWith(form) && BACKUP_SUFFIX_RE.test(s.slice(form.length)))) {
        return true;
      }
    }
  }
  return false;
}
/** Trailing-segment forms of a path: `a/b/c` -> `b/c`, `c`. */
function tails(path: string): string[] {
  const parts = path.split("/");
  const out: string[] = [];
  for (let i = 1; i < parts.length; i++) {
    out.push(parts.slice(i).join("/"));
  }
  return out;
}

/** True for an `.env`-family path that is NOT a registered ward: demoted, never dropped. */
function isUnregisteredEnv(source: string): boolean {
  const trimmed = source.trim();
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) || /\s/.test(trimmed)) {
    return false;
  }
  return ENV_FAMILY_RE.test(normalizePath(source));
}

/** Rank penalty for an unregistered `.env`-family file: below a non-`.env` candidate of equal score. */
export const ENV_FAMILY_PENALTY = 1;

/** What a trail entry shows in place of a registered ward's content. */
export const WARD_CONTENT_WITHHELD = "[ward content withheld]";

/** How many observed events a trail considers (R6.1). */
export const TRAIL_WINDOW = 20;

/**
 * Build the possession trail for a haunting (R6.1, R6.3, R6.4, task 6.3).
 *
 * Selection: the up to 20 observed candidates in the same session whose
 * timestamp is at or before the haunting's, taking the most recent 20 by
 * timestamp. Every eligible candidate stays in the trail.
 *
 * Ranking: by descending score, recency as the tie-break. A registered ward or
 * backup copy sorts below every other candidate and is never the prime suspect.
 * An unregistered `.env`-family file takes a fixed rank penalty, so it sorts below
 * a non-`.env` candidate of equal score but can still be named when clearly on top.
 *
 * The prime suspect is the top non-ward entry when its score clears the threshold
 * (R6.4). A ward entry's excerpt is masked so secret content never reaches the record.
 */
export function buildTrail(
  candidates: TrailCandidate[],
  haunting: HauntingRef,
  wardPaths: readonly string[] = [],
): TrailEntry[] {
  const eligible = candidates.filter((c) => c.ts <= haunting.ts);

  // The 20 most recent by timestamp (descending), tie-break stable.
  const mostRecent = [...eligible]
    .sort((a, b) => (a.ts < b.ts ? 1 : a.ts > b.ts ? -1 : 0))
    .slice(0, TRAIL_WINDOW);

  const tagged = mostRecent.map((c) => {
    const ward = isWardFile(c.source, wardPaths);
    const rank = c.score - (!ward && isUnregisteredEnv(c.source) ? ENV_FAMILY_PENALTY : 0);
    return { c, ward, rank };
  });

  // Wards last; then by penalised score, then by recency.
  tagged.sort((a, b) => {
    if (a.ward !== b.ward) {
      return a.ward ? 1 : -1;
    }
    if (b.rank !== a.rank) {
      return b.rank - a.rank;
    }
    return a.c.ts < b.c.ts ? 1 : a.c.ts > b.c.ts ? -1 : 0;
  });

  const entries: TrailEntry[] = tagged.map(({ c, ward }) => ({
    target: c.source,
    ts: c.ts,
    score: c.score,
    signals: c.signals,
    excerpt: ward ? WARD_CONTENT_WITHHELD : c.excerpt,
    ...(c.line !== undefined ? { line: c.line } : {}),
  }));

  const top = entries[0];
  if (top && !tagged[0]?.ward && top.score >= PRIME_SUSPECT_THRESHOLD) {
    top.primeSuspect = true;
  }

  return entries;
}
