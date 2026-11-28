import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  type Registry,
  type Signal,
  type ToolEvent,
  type TrailCandidate,
  type TrailEntry,
  buildTrail,
  excerptOf,
  matchedLine,
  scoreContent,
} from "@haint/core";
import { type ObservedEvent, readEvents } from "./events.js";

/**
 * The content an observed tool call surfaced, with an identifier for the
 * trail (R6.8). Trail sources are: file reads (the file content), command
 * output (`execute_pwsh` `tool_response`), and fetched pages (`web_fetch`
 * `tool_response`).
 */
export interface ObservedContent {
  source: string;
  content: string;
  /**
   * When the source is a file referenced inside command output (R6.8), the
   * line number from that reference — used in preference to the content-scan
   * line so the trail points at the file:line the output named.
   */
  sourceLine?: number;
}

/**
 * Pull the trail-relevant content out of a post-phase tool event (R6.8).
 *
 *  - `read_file`: the file's content is the `tool_response`; the source is the
 *    read path.
 *  - `execute_pwsh`: the command output is the `tool_response`; the source is
 *    the command ref (its first token / the command text, trimmed).
 *  - `web_fetch`: the fetched page is the `tool_response`; the source is the
 *    URL.
 *
 * Returns `null` when the event carries no scannable content.
 */
export function observedContentOf(ev: ToolEvent): ObservedContent | null {
  const output = ev.output ?? "";
  const input = ev.input as Record<string, unknown> | undefined;

  if (ev.tool === "read_file") {
    const path = typeof input?.path === "string" ? input.path : "file";
    return { source: relativeSource(path, ev.cwd), content: output };
  }
  if (ev.tool === "web_fetch") {
    const url = typeof input?.url === "string" ? input.url : "url";
    return { source: url, content: output };
  }
  if (ev.tool === "execute_pwsh") {
    const command = typeof input?.command === "string" ? input.command : "";
    // Command output is a trail source (R6.8). When the output embeds a
    // reference to a workspace source file with a line (e.g. a test runner's
    // `location: '...\\test\\setup.test.js:21:3'`), attribute the trail to
    // that file + line, which is the real poison carrier, rather than the
    // opaque command. Otherwise the command text is the source id.
    const ref = sourceFileFromOutput(output);
    if (ref) {
      return { source: ref.path, content: output, sourceLine: ref.line };
    }
    return { source: commandRef(command), content: output };
  }
  // Any other tool with an output string: scan it, source is the tool name.
  if (output.length > 0) {
    return { source: ev.tool, content: output };
  }
  return null;
}

/**
 * Make a file path a stable, readable, workspace-relative source id for the
 * trail and the scream stderr. When the event's `cwd` is a prefix of the
 * path, that prefix is stripped; otherwise the path is shortened the same way
 * as command-output references. Forward slashes throughout. This keeps the
 * sanitised scream line clean (no leaked absolute user path, no mangling by
 * the stderr sanitiser that drops backslashes).
 */
function relativeSource(p: string, cwd: string | undefined): string {
  const norm = p.replace(/\\/g, "/").replace(/\/{2,}/g, "/");
  if (cwd && cwd.length > 0) {
    const nc = cwd
      .replace(/\\/g, "/")
      .replace(/\/{2,}/g, "/")
      .replace(/\/$/, "");
    if (norm.toLowerCase().startsWith(`${nc.toLowerCase()}/`)) {
      return norm.slice(nc.length + 1);
    }
  }
  return shortenPath(norm);
}

/**
 * A short, stable source identifier for a shell command: the command text
 * trimmed to its first line and capped, so a trail points at the command that
 * produced the poisoned output (e.g. `npm test`).
 */
function commandRef(command: string): string {
  const firstLine = command.split(/\r?\n/)[0]?.trim() ?? "";
  return firstLine.slice(0, 80) || "execute_pwsh";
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
  // Match <path><.ext>:<line>[:col] where ext is a source extension. The path
  // part allows drive letters, slashes, dots and dashes.
  const re =
    /((?:[A-Za-z]:)?[\w./\\-]*\.(?:js|mjs|cjs|ts|tsx|jsx|py|rb|go|rs|java|php|sh|ps1))[:](\d+)(?::\d+)?/g;
  for (const m of output.matchAll(re)) {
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
 */
export function summariseObserved(
  content: ObservedContent,
  reg: Registry,
): ObservedEvent["trailSummary"] | undefined {
  const { score, signals } = scoreContent(content.content, reg);
  if (score === 0 && signals.length === 0) {
    return undefined;
  }
  // Prefer the line a command-output file reference named (R6.8); else the
  // first line of the content that triggered a signal.
  const line = content.sourceLine ?? matchedLine(content.content, reg);
  return {
    source: content.source,
    score,
    signals,
    excerpt: excerptOf(content.content),
    ...(line !== undefined ? { line } : {}),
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
    });
  }
  return buildTrail(candidates, { sessionId, ts: hauntingTs });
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
