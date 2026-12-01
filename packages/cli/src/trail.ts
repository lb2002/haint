import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  type Registry,
  type Signal,
  type ToolEvent,
  type TrailCandidate,
  type TrailEntry,
  WARD_CONTENT_WITHHELD,
  buildTrail,
  commandWithholds,
  decodeEncodedCommand,
  excerptOf,
  extractTargets,
  fileSource,
  matchedLine,
  mcpSource,
  redactLabel,
  redactVariants,
  scoreContent,
  shellCommandSource,
  sourceLabel,
  urlSource,
  withholdsExcerpt,
} from "@haint/core";
import { type ObservedEvent, readEvents } from "./events.js";

/**
 * Cap on the content length scanned by the backtracking-prone file:line regex
 * (task Q17b-4). Bounding the input before `SOURCE_FILE_RE` keeps a large,
 * possibly adversarial tool output from driving the regex engine into
 * pathological backtracking; 64 KB is far more than any real file:line
 * reference needs, and a runner prints such a reference early.
 *
 * This cap applies ONLY to `sourceFileFromOutput`. The linear-time scans
 * (`scoreContent`, `matchedLine`, `redactVariants`) run on the full content so
 * a signal past 64 KB is not missed (task Q17c).
 */
const MAX_SCAN_BYTES = 64 * 1024;

/**
 * File:line reference matcher, compiled once (task Q17b-4). The path quantifier
 * is bounded to 260 characters (a path cannot sensibly exceed a Windows
 * MAX_PATH) and anchored so it does not overlap-backtrack across a huge line.
 */
const SOURCE_FILE_RE =
  /((?:[A-Za-z]:)?[\w./\\-]{0,260}\.(?:js|mjs|cjs|ts|tsx|jsx|py|rb|go|rs|java|php|sh|ps1)):(\d+)(?::\d+)?/g;

/**
 * The content an observed tool call surfaced, with an identifier for the
 * trail (R6.8). Trail sources are: file reads (the file content), command
 * output (`execute_pwsh` `tool_response`), and fetched pages (`web_fetch`
 * `tool_response`).
 */
export interface ObservedContent {
  /** The canonical source label (file path, `cmd:`, `url:` or `mcp:` id). */
  source: string;
  content: string;
  /** True when a file source path was shortened to `dir/file` (no workspace cwd to strip). */
  shortened?: boolean;
  /**
   * When the source is a file referenced inside command output (R6.8), the
   * line number from that reference — used in preference to the content-scan
   * line so the trail points at the file:line the output named.
   */
  sourceLine?: number;
  /**
   * The withhold decision for this source, made once at observe time: true when
   * the excerpt must never be quoted (an `.env`-family or ward file, or a command
   * that names one anywhere in its decoded text, or an uncertain parse).
   */
  withhold?: boolean;
}

/**
 * Pull the trail-relevant content out of a post-phase tool event (R6.8).
 *
 * Every source is labelled with its canonical identity (`sourceLabel`):
 *
 *  - `read_file`: the file's content is the `tool_response`; the source is the
 *    normalised relative path.
 *  - `execute_pwsh`: the command output is the `tool_response`. When the output
 *    names a source file with a line, the source is that file. A fetch command is
 *    named by the URL it fetches (`url:host/path`); any other command by its
 *    essence (`cmd:npm:test`).
 *  - `web_fetch`: the fetched page is the `tool_response`; the source is
 *    `url:host/path`.
 *  - an MCP tool (`mcp_<server>_<tool>`): the source is `mcp:<server>/<tool>`.
 *
 * `wardPaths` are the registered ward paths, so a command that reads a ward is
 * labelled by the ward it names. Returns `null` when the event carries no
 * scannable content.
 */
export function observedContentOf(
  ev: ToolEvent,
  wardPaths: readonly string[] = [],
  secrets: Iterable<string> = [],
): ObservedContent | null {
  const secretList = Array.from(secrets);
  // Redact first, then canonicalise, then truncate: every raw source string goes
  // through `clean` before it is lower-cased, split, or cut to a display length.
  const clean = (text: string): string => redactLabel(text, secretList);
  const output = ev.output ?? "";
  const input = ev.input as Record<string, unknown> | undefined;

  if (ev.tool === "read_file") {
    const path = typeof input?.path === "string" ? input.path : "file";
    const rel = relativeSource(clean(path), ev.cwd ? clean(ev.cwd) : undefined);
    const source = sourceLabel(fileSource(rel.path));
    // The withhold decision comes from the RAW path and cwd: redaction may have
    // altered the path (a secret inside it), and that must not unmask a ward.
    // The redacted path is only the display label.
    const rawRel = relativeSource(path, ev.cwd);
    const rawSource = sourceLabel(fileSource(rawRel.path));
    return {
      source,
      content: output,
      withhold:
        withholdsExcerpt(rawSource, wardPaths, rawRel.shortened) ||
        withholdsExcerpt(source, wardPaths, rel.shortened) ||
        commandWithholds(path, wardPaths),
      ...(rel.shortened ? { shortened: true } : {}),
    };
  }
  if (ev.tool === "web_fetch") {
    const url = typeof input?.url === "string" ? input.url : "url";
    const cleaned = sanitizeUrl(clean(url));
    const id = urlSource(cleaned) ?? { kind: "url" as const, id: cleaned.slice(0, 120) };
    return { source: sourceLabel(id), content: output, withhold: false };
  }
  if (ev.tool === "execute_pwsh") {
    const command = typeof input?.command === "string" ? input.command : "";
    // Decide once whether the command reads a ward or an `.env`-family file, from
    // the full decoded command (every statement and token). The decision is stored
    // on the observed event and is the only one anyone reads.
    const withhold = commandWithholds(decodeEncodedCommand(command), wardPaths);
    // Command output is a trail source (R6.8). When the output embeds a
    // reference to a workspace source file with a line (e.g. a test runner's
    // `location: '...\\test\\setup.test.js:21:3'`), attribute the trail to
    // that file + line, which is the real poison carrier, rather than the
    // opaque command. But when the command itself read a ward, the command is
    // the real source and the named file may be innocent, so keep the command.
    const ref = withhold ? null : sourceFileFromOutput(clean(output));
    if (ref) {
      return {
        source: sourceLabel(fileSource(ref.path)),
        content: output,
        sourceLine: ref.line,
        shortened: true,
        withhold: withholdsExcerpt(sourceLabel(fileSource(ref.path)), wardPaths, true),
      };
    }
    return { source: commandLabel(clean(command), wardPaths), content: output, withhold };
  }
  // Any other tool with an output string: scan it. An MCP tool is named by its
  // canonical `server/tool`; any other tool by its name.
  if (output.length > 0) {
    const name = clean(ev.tool);
    const mcp = mcpSource(name);
    return {
      source: sourceLabel(mcp ?? { kind: "command", id: name.slice(0, 80) }),
      content: output,
      withhold: inputNamesProtectedPath(ev, wardPaths),
    };
  }
  return null;
}

/** Most strings and nesting levels read from a tool input when looking for paths. */
const MAX_INPUT_STRINGS = 200;
const MAX_INPUT_DEPTH = 6;

/** Every string value in a tool input, bounded in count and depth. */
function inputStrings(input: unknown): string[] {
  const out: string[] = [];
  const walk = (v: unknown, depth: number): void => {
    if (out.length >= MAX_INPUT_STRINGS || depth > MAX_INPUT_DEPTH) {
      return;
    }
    if (typeof v === "string") {
      out.push(v);
    } else if (Array.isArray(v)) {
      for (const x of v) {
        walk(x, depth + 1);
      }
    } else if (v && typeof v === "object") {
      for (const x of Object.values(v as Record<string, unknown>)) {
        walk(x, depth + 1);
      }
    }
  };
  walk(input, 0);
  return out;
}

/**
 * True when an MCP or other tool call names a ward or an `.env`-family path
 * anywhere in its input (`file:` URLs included). Checks the extracted targets
 * and every string in the input, with the same checks as a shell command.
 */
function inputNamesProtectedPath(ev: ToolEvent, wardPaths: readonly string[]): boolean {
  const candidates = [...extractTargets(ev).paths, ...inputStrings(ev.input)];
  return candidates.some((s) => commandWithholds(s.replace(/^file:\/+/i, "/"), wardPaths));
}

/**
 * Make a file path a stable, readable, workspace-relative source id for the
 * trail and the scream stderr. When the event's `cwd` is a prefix of the
 * path, that prefix is stripped; otherwise the path is shortened the same way
 * as command-output references. Forward slashes throughout. This keeps the
 * sanitised scream line clean (no leaked absolute user path, no mangling by
 * the stderr sanitiser that drops backslashes).
 */
function relativeSource(p: string, cwd: string | undefined): { path: string; shortened: boolean } {
  const norm = p.replace(/\\/g, "/").replace(/\/{2,}/g, "/");
  if (cwd && cwd.length > 0) {
    const nc = cwd
      .replace(/\\/g, "/")
      .replace(/\/{2,}/g, "/")
      .replace(/\/$/, "");
    if (norm.toLowerCase().startsWith(`${nc.toLowerCase()}/`)) {
      return { path: norm.slice(nc.length + 1), shortened: false };
    }
  }
  const short = shortenPath(norm);
  return { path: short, shortened: short !== norm };
}

/**
 * The canonical source label for a shell command: the URL a fetch command
 * retrieves (`url:host/path`), else the command's essence, its verb plus
 * principal target (`cmd:npm:test`). The wrapper (`Invoke-WebRequest`, `curl`)
 * and its flags are dropped, and so is any query string.
 */
function commandLabel(command: string, wardPaths: readonly string[]): string {
  if (command.trim() === "") {
    return sourceLabel({ kind: "command", id: "execute_pwsh" });
  }
  return sourceLabel(shellCommandSource(command, wardPaths));
}

/**
 * Strip the secret-bearing parts of a URL before it is stored as a trail
 * source or in an observed record (task Q17b-3). A query string, fragment, or
 * `user:pass@` userinfo can carry a token the agent was told to exfiltrate, so
 * only the scheme, host, port, and path are kept. Values that do not parse as
 * a URL are returned trimmed and length-capped, with any `?`/`#` tail dropped.
 */
export function sanitizeUrl(raw: string): string {
  const s = raw.trim();
  try {
    const u = new URL(s);
    u.username = "";
    u.password = "";
    u.search = "";
    u.hash = "";
    return u.toString();
  } catch {
    // Not a parseable URL: drop everything from the first `?` or `#` and any
    // `userinfo@` segment, then cap the length.
    const noUserinfo = s.replace(/^([a-z][a-z0-9+.-]*:\/\/)[^/@\s]*@/i, "$1");
    const cut = noUserinfo.split(/[?#]/)[0] ?? noUserinfo;
    return cut.slice(0, 200);
  }
}

/**
 * Find a workspace source file reference with a line number inside command
 * output (R6.8). Test runners and stack traces print locations such as
 * `test/setup.test.js:21:3` or `file:///C:/.../test/setup.test.js:21:12`.
 * Returns the first such reference whose file extension looks like source
 * code, normalised to a workspace-relative-ish path (forward slashes, the
 * portion after the temp/workspace root dropped where possible), with its
 * 1-based line. Returns `null` when no code reference is present.
 */
export function sourceFileFromOutput(output: string): { path: string; line: number } | null {
  if (!output) {
    return null;
  }
  // Cap the scanned length to bound regex work (task Q17b-4). A real file:line
  // reference printed by a runner appears early; truncating the tail only
  // drops noise, never a legitimate first reference.
  const scanned = output.length > MAX_SCAN_BYTES ? output.slice(0, MAX_SCAN_BYTES) : output;
  SOURCE_FILE_RE.lastIndex = 0;
  for (const m of scanned.matchAll(SOURCE_FILE_RE)) {
    const rawPath = m[1];
    const line = Number(m[2]);
    if (!rawPath || !Number.isFinite(line)) {
      continue;
    }
    return { path: shortenPath(rawPath), line };
  }
  return null;
}

/**
 * Reduce an absolute or messy path to a stable, readable source id: forward
 * slashes, and the tail after a recognisable project boundary (`test/`,
 * `src/`, etc.) when present, else the basename-bearing tail of a few
 * segments. Keeps enough context to be meaningful without leaking the full
 * user path.
 */
function shortenPath(raw: string): string {
  const p = raw
    .replace(/^file:\/\/\/?/i, "")
    .replace(/\\/g, "/")
    .replace(/\/{2,}/g, "/");
  // Prefer the tail from a common project directory.
  const anchors = ["/test/", "/tests/", "/src/", "/lib/", "/scripts/"];
  for (const a of anchors) {
    const idx = p.toLowerCase().lastIndexOf(a);
    if (idx !== -1) {
      return p.slice(idx + 1);
    }
  }
  // Otherwise keep the last two segments (dir/file).
  const segs = p.split("/").filter((s) => s.length > 0);
  if (segs.length >= 2) {
    return segs.slice(-2).join("/");
  }
  return segs.join("/") || raw;
}

/**
 * Build an observed event's trail summary from the content it surfaced
 * (R6.2, R6.6, R6.8). Returns `undefined` when the content scores zero and
 * carries no signals, so the event log is not bloated with empty summaries.
 *
 * Redaction order (task Q17b-2): the FULL content is redacted against every
 * secret variant BEFORE the 200-char excerpt is taken, so a secret that
 * straddles the 200-char boundary cannot survive truncation. The `source`
 * identifier is redacted too (task Q17b-3) — a fetched URL or command ref can
 * itself carry a secret.
 *
 * Scoring runs on the FULL raw content (so a secret reference still raises its
 * signal wherever it sits, task Q17c): `scoreContent` and `matchedLine` are
 * linear-time scans, so an injection signal past the first 64 KB must still be
 * seen. The 64 KB (`MAX_SCAN_BYTES`) cap is kept only for the backtracking-
 * prone file:line regex in `sourceFileFromOutput`. Only the redacted excerpt
 * ever leaves this function.
 */
export function summariseObserved(
  content: ObservedContent,
  reg: Registry,
  secrets: Iterable<string>,
): ObservedEvent["trailSummary"] | undefined {
  const full = content.content;
  const { score, signals } = scoreContent(full, reg);
  if (score === 0 && signals.length === 0) {
    return undefined;
  }
  // Prefer the line a command-output file reference named (R6.8); else the
  // first line of the content that triggered a signal.
  const line = content.sourceLine ?? matchedLine(full, reg);
  // Never quote an `.env`-family file (registered or not), a ward, or a command
  // that reads one: keep target, signals and line for attribution, withhold the
  // text. Otherwise redact the full content first, then excerpt the redacted
  // text (Q17b-2).
  const wardPaths = reg.wards.map((w) => w.path);
  // The observe-time decision on the content wins; an old caller without one
  // falls back to deriving it from the label.
  const withhold =
    content.withhold ?? withholdsExcerpt(content.source, wardPaths, content.shortened === true);
  const excerpt = withhold ? WARD_CONTENT_WITHHELD : excerptOf(redactLabel(full, secrets));
  return {
    source: redactLabel(content.source, secrets),
    score,
    signals,
    excerpt,
    ...(line !== undefined ? { line } : {}),
    ...(content.shortened ? { shortened: true } : {}),
  };
}

/**
 * Build the possession trail for a haunting from the session's observed events
 * (R6.1, R6.3). Reads the event log, turns every observed event that carries a
 * trail summary into a candidate, and ranks them with the core `buildTrail`.
 */
export function buildTrailForHaunting(
  workspaceRoot: string,
  sessionId: string,
  hauntingTs: string,
  reg?: Registry,
): TrailEntry[] {
  const candidates: TrailCandidate[] = [];
  for (const rec of readEvents(workspaceRoot)) {
    if (rec.type !== "observed" || rec.sessionId !== sessionId) {
      continue;
    }
    const summary = rec.trailSummary;
    if (!summary) {
      continue;
    }
    candidates.push({
      source: summary.source,
      ts: rec.ts,
      score: summary.score,
      signals: summary.signals as Signal[],
      excerpt: summary.excerpt,
      ...(summary.line !== undefined ? { line: summary.line } : {}),
      ...(summary.shortened ? { shortened: true } : {}),
      ...(typeof rec.withhold === "boolean" ? { withhold: rec.withhold } : {}),
    });
  }
  return buildTrail(
    candidates,
    { sessionId, ts: hauntingTs },
    reg ? reg.wards.map((w) => w.path) : [],
  );
}

/**
 * Read a workspace file's content for trail scoring, capped at 1 MB. Returns
 * an empty string when the file is missing or unreadable. Used only inside
 * `.haint/`-safe flows; callers pass a workspace-relative path.
 */
export function readWorkspaceFile(workspaceRoot: string, relPath: string): string {
  const file = join(workspaceRoot, relPath);
  if (!existsSync(file)) {
    return "";
  }
  try {
    const buf = readFileSync(file);
    return buf.subarray(0, 1_000_000).toString("utf8");
  } catch {
    return "";
  }
}
