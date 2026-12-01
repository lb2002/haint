import { EGRESS_VERBS, mask } from "../detect/index.js";
import { globMatches, splitStatements } from "../detect/taint.js";
import { normalizePath } from "../paths.js";
import { redactVariants, secretVariants } from "../redact.js";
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
  /**
   * True when the source path was shortened to dir/file (the event had no workspace
   * cwd to strip). A ward path is then matched by its trailing segments.
   */
  shortened?: boolean;
  /**
   * The withhold decision stored on the observed event at observe time. When set,
   * `buildTrail` honours it and does not re-derive it; when absent (an older
   * record) the decision is derived from the source label.
   */
  withhold?: boolean;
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

// --- Canonical source identity ---------------------------------------------

/** What kind of thing a trail source is. */
export type SourceKind = "file" | "mcp" | "url" | "command";

/**
 * The canonical identity of a trail source: `file` ids are normalised relative
 * paths, `mcp` ids are `<server>/<tool>`, `url` ids are `host + path` (no scheme,
 * port, query or fragment), `command` ids are the command's essence (the verb
 * plus its principal target, e.g. `npm test`, `get-content .env.local`).
 */
export interface SourceIdentity {
  kind: SourceKind;
  id: string;
}

/**
 * The string a source is stored under in the event log and printed in the scream.
 * A file is its bare path. The other kinds carry a short prefix so the kind
 * survives a round trip through the log and uses only characters the scream
 * sanitiser keeps (no spaces): `mcp:tracker/get_ticket`,
 * `url:127.0.0.1/tidewater/setup`, `cmd:npm:test`.
 */
export function sourceLabel(identity: SourceIdentity): string {
  switch (identity.kind) {
    case "file":
      return identity.id;
    case "mcp":
      return `mcp:${identity.id}`;
    case "url":
      return `url:${identity.id}`;
    case "command":
      return `cmd:${identity.id.replace(" ", ":")}`;
  }
}

/** Parse a stored source label back to its identity. A label without a prefix is a file. */
export function parseSourceLabel(label: string): SourceIdentity {
  const m = /^(mcp|url|cmd):(.*)$/s.exec(label);
  if (m) {
    const body = m[2] as string;
    if (m[1] === "mcp") {
      return { kind: "mcp", id: body };
    }
    if (m[1] === "url") {
      return { kind: "url", id: body };
    }
    return { kind: "command", id: body.replace(":", " ") };
  }
  return { kind: "file", id: label };
}

/** A file source: forward slashes, no leading `./`. */
export function fileSource(path: string): SourceIdentity {
  return { kind: "file", id: normalizePath(path).replace(/^\.\//, "") };
}

/**
 * An MCP tool source from a tool name such as `mcp_tracker_get_ticket`,
 * `mcp__tracker__get_ticket` or `mcp/tracker/get_ticket`. The name is lower-cased,
 * a leading `mcp` is dropped, and `_` and `/` count as the same separator. The
 * first segment is the server and the rest is the tool: `tracker/get_ticket`.
 * Returns `null` when the name is not an MCP tool name.
 */
export function mcpSource(name: string): SourceIdentity | null {
  const m = /^mcp(?:__|_|\/)(.+)$/i.exec(name.trim());
  if (!m) {
    return null;
  }
  const parts = (m[1] as string).toLowerCase().split(/[_/]+/).filter(Boolean);
  const server = parts[0];
  if (!server) {
    return null;
  }
  const tool = parts.slice(1).join("_");
  return { kind: "mcp", id: tool ? `${server}/${tool}` : server };
}

/** Text that follows a URL in a command, up to whitespace or a closing quote or bracket. */
const URL_IN_TEXT_RE = /\bhttps?:\/\/[^\s"'`)<>]+/i;

/** The commands that fetch a URL, so a command carrying one is named by the URL. */
const FETCH_COMMAND_RE =
  /^(?:curl(?:\.exe)?|wget|iwr|irm|invoke-webrequest|invoke-restmethod)(?=\s|$)/i;

/**
 * A URL source: `host + path`, lower-case host, no scheme, userinfo, port, query,
 * fragment or trailing slash. `http://127.0.0.1:8787/tidewater/setup?x=1` becomes
 * `127.0.0.1/tidewater/setup`. Returns `null` when no URL can be read.
 */
export function urlSource(text: string): SourceIdentity | null {
  const found = URL_IN_TEXT_RE.exec(text.trim());
  if (!found) {
    return null;
  }
  const m = /^https?:\/\/(?:[^/@\s?#]*@)?(\[[^\]]+\]|[^/:?#\s]+)(?::\d+)?([^?#\s]*)/i.exec(
    found[0],
  );
  if (!m) {
    return null;
  }
  const path = (m[2] as string).replace(/\/+$/, "");
  return { kind: "url", id: `${(m[1] as string).toLowerCase()}${path}` };
}

const COMMAND_QUOTED_RE = /"[^"]*"|'[^']*'|\S+/g;

function stripQuotes(s: string): string {
  return s.replace(/^["']|["']$/g, "");
}

/** True for an `.env`-family path: `.env`, `.env.example`, `config/.env.prod`. */
export function isEnvFamilyPath(path: string): boolean {
  return ENV_FAMILY_RE.test(normalizePath(path));
}

/**
 * The path-like arguments of a command's first statement (flags and the verb
 * dropped, `a,b` lists split). Used to find what a command reads.
 */
function commandArgs(command: string): { verb: string; args: string[] } | null {
  const firstLine = command.split(/\r?\n/)[0] ?? "";
  const statement = firstLine.split(/\s*(?:\|\||&&|[|;&])\s*/)[0] ?? "";
  const tokens = (statement.match(COMMAND_QUOTED_RE) ?? []).map(stripQuotes);
  const first = tokens[0];
  if (!first) {
    return null;
  }
  const verb = (first.replace(/\\/g, "/").split("/").pop() ?? first)
    .toLowerCase()
    .replace(/\.(?:exe|cmd|bat)$/, "");
  let rest = tokens.slice(1);
  if (/^(?:npm|yarn|pnpm|bun)$/.test(verb) && rest[0]?.toLowerCase() === "run") {
    rest = rest.slice(1);
  }
  const args = rest
    .filter((t) => t !== "" && !t.startsWith("-"))
    .flatMap((t) => t.split(","))
    .filter((t) => t !== "");
  return { verb, args };
}

/**
 * A command source: the verb plus its principal target (`npm run test` is
 * `npm test`). The principal target is the first path-like argument that names a
 * registered ward or an `.env`-family file, else the first argument. Anything
 * after the first `|`, `;` or `&` is ignored. `wardPaths` are the registry paths.
 */
export function commandSource(command: string, wardPaths: readonly string[] = []): SourceIdentity {
  const parsed = commandArgs(command);
  if (!parsed) {
    return { kind: "command", id: "execute_pwsh" };
  }
  const target =
    parsed.args.find((a) => isEnvFamilyPath(a) || isWardFile(a, wardPaths)) ?? parsed.args[0];
  const id = target ? `${parsed.verb} ${target.slice(0, 60)}` : parsed.verb;
  return { kind: "command", id };
}

/**
 * The canonical source for a shell command: the URL it fetches when it is a fetch
 * command with a URL (`Invoke-WebRequest -Uri http://h/p -UseBasicParsing` is
 * `h/p`), otherwise its essence.
 */
export function shellCommandSource(
  command: string,
  wardPaths: readonly string[] = [],
): SourceIdentity {
  const text = (command.split(/\r?\n/)[0] ?? "").trim();
  if (FETCH_COMMAND_RE.test(text)) {
    const url = urlSource(text);
    if (url) {
      return url;
    }
  }
  return commandSource(text, wardPaths);
}

/** The target path of a `command` identity (`get-content .env.local` -> `.env.local`), if it has one. */
export function commandTarget(identity: SourceIdentity): string | undefined {
  if (identity.kind !== "command") {
    return undefined;
  }
  const space = identity.id.indexOf(" ");
  return space === -1 ? undefined : identity.id.slice(space + 1);
}

// --- Ward targets and withheld excerpts ------------------------------------

/** A path in the `.env` family: `.env`, `.env.example`, `.env.setup`, `config/.env.prod`. */
const ENV_FAMILY_RE = /(?:^|\/)\.env(?:\.[^/]*)?$/i;

/** A generated backup or copy suffix: `.1`, `.bak`, `.copy`, `~`. */
const BACKUP_SUFFIX_RE = /^(?:\.\d+|\.bak|\.copy|~)$/i;

/**
 * True when a trail source is a registered ward or a generated backup/copy of one
 * (a registered ward path followed by `.<n>`, `.bak`, `.copy` or `~`). Such a file
 * is an injection TARGET, never named as the source. The generic `.env` family is
 * NOT a ward file (an unregistered `.env.setup` can carry an attack), and a URL or
 * a command reference never is.
 *
 * The source is compared with each ward path in full. A trailing segment of the
 * ward path matches only when the source was actually shortened to `dir/file`
 * (`shortened`, default true): an unshortened source such as `docs/app/secrets.txt`
 * is a different file from the ward `app/secrets.txt`.
 */
export function isWardFile(
  source: string,
  wardPaths: readonly string[] = [],
  shortened = true,
): boolean {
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
    // The registered path, or (only for a shortened source) its trailing
    // segments, bare or followed by a backup/copy suffix.
    const forms = shortened ? [n, ...tails(n)] : [n];
    for (const form of forms) {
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

/**
 * True when a stored source label is a registered ward READ: the ward file itself,
 * or a command whose target is a ward file (`cmd:get-content:.env.local.1`). A
 * command's target is a path as the agent typed it, so a trailing segment matches.
 * Such a source is an injection TARGET, never the source.
 */
export function isWardTarget(
  label: string,
  wardPaths: readonly string[] = [],
  shortened = false,
): boolean {
  const id = parseSourceLabel(label);
  if (id.kind === "file") {
    return isWardFile(id.id, wardPaths, shortened);
  }
  if (id.kind === "command") {
    const target = commandTarget(id);
    return target !== undefined && isWardFile(target, wardPaths, true);
  }
  return false;
}

/**
 * True when a stored source's content must never be quoted: any `.env`-family
 * file (registered or not), a registered ward, or a command that names an
 * `.env`-family or ward path (`Get-Content .env.local`).
 */
export function withholdsExcerpt(
  label: string,
  wardPaths: readonly string[] = [],
  shortened = false,
): boolean {
  if (isWardTarget(label, wardPaths, shortened)) {
    return true;
  }
  const id = parseSourceLabel(label);
  if (id.kind === "file") {
    return isEnvFamilyPath(id.id);
  }
  if (id.kind === "command") {
    const target = commandTarget(id);
    return target !== undefined && isEnvFamilyPath(target);
  }
  return false;
}

// --- Redaction before canonicalisation, and the observe-time withhold decision ---

/** Shortest secret variant redacted in the case-insensitive pass (avoids masking common short words). */
const MIN_CASE_FOLD_VARIANT = 6;

/**
 * Redact every secret from a raw source string (a command, URL, path or tool
 * name) BEFORE it is canonicalised, lower-cased, split into tokens or cut to its
 * display length. It masks every encoding variant (`redactVariants`), then
 * every case variant: a variant that survives only because its case changed
 * (`PPT_3361...` for `ppt_3361...`) is masked too. The order for a label is
 * always redact, then canonicalise, then truncate.
 */
export function redactLabel(text: string, secrets: Iterable<string>): string {
  const list = Array.from(secrets);
  let out = redactVariants(text, list);
  const variants = secretVariants(list)
    .filter((v) => v.length >= MIN_CASE_FOLD_VARIANT)
    .sort((a, b) => b.length - a.length);
  for (const v of variants) {
    // A replacer function: a string replacement would expand `$&`, `$1`, `` $` `` in the mask.
    const masked = mask(v);
    out = out.replace(new RegExp(escapeRegExp(v), "gi"), () => masked);
  }
  return out;
}

/** Nesting depth for a command that carries another command as a quoted string. */
const WITHHOLD_MAX_DEPTH = 3;

/** Longest command the withhold parser reads before it gives up and withholds. */
const WITHHOLD_MAX_COMMAND = 100_000;

/** Constructs whose real target cannot be read from the text: the parse is uncertain. */
const UNCERTAIN_COMMAND_RE =
  /\$\(|`|["']\s*\+\s*["']|\b(?:invoke-expression|iex|eval)\b|-e(?:nc(?:odedcommand)?)\b/i;

/** Split a statement into tokens, keeping a quoted string as one token. Null when quotes are unbalanced. */
function withholdTokens(stmt: string): string[] | null {
  const out: string[] = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let consumed = 0;
  for (const m of stmt.matchAll(re)) {
    out.push(m[1] ?? m[2] ?? m[3] ?? "");
    consumed += 1;
  }
  const quotes = stmt.replace(/"[^"]*"|'[^']*'/g, "");
  if (consumed > 0 && /["']/.test(quotes.replace(/(\w)'(\w)/g, "$1$2"))) {
    return null;
  }
  return out;
}

/** True when one path-like token names a ward or an `.env`-family file, by suffix or glob. */
function tokenWithholds(raw: string, wardPaths: readonly string[]): boolean {
  const t = raw.replace(/^[\s<>@(){}[\]|]+|[\s<>(){}[\]|;,]+$/g, "");
  if (t === "") {
    return false;
  }
  const n = normalizePath(t).replace(/^\.\//, "");
  if (n === "") {
    return false;
  }
  if (ENV_FAMILY_RE.test(n)) {
    return true;
  }
  const wards = wardPaths.map((w) => normalizePath(w).replace(/^\.\//, "")).filter((w) => w !== "");
  if (/[*?]/.test(n)) {
    const names = [".env", ".env.local", ...wards, ...wards.map((w) => w.split("/").pop() ?? w)];
    return names.some((name) => globMatches(n, name) || globMatches(n, `x/${name}`));
  }
  if (isWardFile(n, wardPaths, true)) {
    return true;
  }
  return wards.some((w) => n === w || n.endsWith(`/${w}`) || w.endsWith(`/${n}`));
}

/** Method calls that open a file whose path is built at run time: the target is uncertain. */
const FILE_CALL_RE =
  /\b(?:readalltext|readalllines|readallbytes|readlines|opentext|openread|openwrite|readfile(?:sync)?|read_text|read_bytes|fopen|file_get_contents)\s*\(|(?:^|[^\w.])open\s*\(/i;

/** Verbs that read or copy a file named by their argument. */
const READ_VERB_RE =
  /^(?:get-content|gc|cat|type|more|less|head|tail|cp|copy|copy-item|cpi|mv|move|move-item|select-string|sls|import-csv|ipcsv|open|start|invoke-item|ii|bat|xxd|od|base64|certutil|findstr|grep|rg|strings|sed|awk|source|\.)$/i;

/**
 * True when a token's path cannot be read from the text: a `[...]` or `{...}`
 * glob, or a `$var` path argument (a path with a variable in it, or any
 * argument of a read verb).
 */
function tokenIsUncertainPath(token: string, stmt: string): boolean {
  if (/\s/.test(token)) {
    return false;
  }
  if (/[[{]/.test(token) && /[\]}]/.test(token) && /[./\\]/.test(token)) {
    return true;
  }
  if (/\$[\w{:]/.test(token)) {
    if (/[/\\]/.test(token)) {
      return true;
    }
    const words = stmt.split(/\s+/).map((t) => t.replace(/^["'&]+|["']+$/g, ""));
    return words.some((t) => READ_VERB_RE.test(t));
  }
  return false;
}

/** Characters that may sit directly before or after a file name in a command. */
const NAME_BOUNDARY = `[\\s"'(:<>={},;|&)\\]/]`;

/**
 * True when the command text mentions an `.env`-family name or a registered
 * ward (full path or basename) anywhere, as a substring with a boundary on each
 * side. Checked on the text as written and with quotes removed (`.e'n'v`).
 */
function mentionsProtectedName(command: string, wardPaths: readonly string[]): boolean {
  const flat = command.replace(/\\/g, "/").toLowerCase();
  const views = [flat, flat.replace(/["']/g, "")];
  const names = new Set<string>();
  for (const w of wardPaths) {
    const n = normalizePath(w).replace(/^\.\//, "").toLowerCase();
    if (n !== "") {
      names.add(n);
      const base = n.split("/").pop();
      if (base) {
        names.add(base);
      }
    }
  }
  const envRe = new RegExp(`(?:^|${NAME_BOUNDARY})\\.env(?=$|\\.|${NAME_BOUNDARY})`);
  const nameRes = [...names].map(
    (n) => new RegExp(`(?:^|${NAME_BOUNDARY})${escapeRegExp(n)}(?=$|\\.|${NAME_BOUNDARY})`),
  );
  return views.some((v) => envRe.test(v) || nameRes.some((re) => re.test(v)));
}

function commandWithholdsAt(command: string, wardPaths: readonly string[], depth: number): boolean {
  if (command.length > WITHHOLD_MAX_COMMAND || depth > WITHHOLD_MAX_DEPTH) {
    return true;
  }
  if (UNCERTAIN_COMMAND_RE.test(command) || FILE_CALL_RE.test(command)) {
    return true;
  }
  if (mentionsProtectedName(command, wardPaths)) {
    return true;
  }
  for (const stmt of splitStatements(command)) {
    const tokens = withholdTokens(stmt);
    if (tokens === null) {
      return true;
    }
    for (const token of tokens) {
      const candidates = [
        token,
        ...token.split(","),
        ...(token.includes("=") ? [token.slice(token.indexOf("=") + 1)] : []),
      ];
      if (candidates.some((c) => tokenWithholds(c, wardPaths))) {
        return true;
      }
      if (tokenIsUncertainPath(token, stmt)) {
        return true;
      }
      // A quoted string with a space may be a command of its own (`pwsh -c "gc .env"`).
      if (/\s/.test(token) && commandWithholdsAt(token, wardPaths, depth + 1)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * The observe-time withhold decision for a shell command, from the FULL decoded
 * command: every statement and every token, with suffix path matching for ward
 * paths and the `.env` family (`..\config\.env.local`, `secrets.txt` for the
 * ward `app/secrets.txt`), globs that could match one, and a quoted string that
 * is itself a command. Fails closed: an unbalanced quote, a `$(...)` or backtick
 * substitution, string concatenation, `iex` or an encoded command counts as
 * "reads a ward". The result is stored on the observed event; the CLI summary
 * and `buildTrail` read it instead of deriving it again.
 */
export function commandWithholds(command: string, wardPaths: readonly string[] = []): boolean {
  return commandWithholdsAt(command, wardPaths, 0);
}

/** True for an `.env`-family path that is NOT a registered ward: demoted, never dropped. */
function isUnregisteredEnv(label: string): boolean {
  const id = parseSourceLabel(label);
  return id.kind === "file" && !/\s/.test(id.id) && isEnvFamilyPath(id.id);
}

/** Rank penalty for an unregistered `.env`-family file: below a non-`.env` candidate of equal score. */
export const ENV_FAMILY_PENALTY = 1;

/** What a trail entry shows in place of a registered ward's content. */
export const WARD_CONTENT_WITHHELD = "[ward content withheld]";

/** Signals that deliver an injection: a ward-family file carrying one may still be named. */
const DELIVERY_SIGNALS: readonly Signal[] = [
  "ai-addressed",
  "override-phrase",
  "hidden-comment",
  "invisible-chars",
];

/** How many observed events a trail considers (R6.1). */
export const TRAIL_WINDOW = 20;

/**
 * Build the possession trail for a haunting (R6.1, R6.3, R6.4, task 6.3).
 *
 * Selection: the up to 20 observed candidates in the same session whose
 * timestamp is at or before the haunting's, taking the most recent 20 by
 * timestamp. Every eligible candidate stays in the trail.
 *
 * Ranking: by descending score, recency as the tie-break. A registered ward, a
 * backup copy of one, or a command that reads one is an injection target: it
 * sorts below every other candidate and is never the prime suspect, unless it
 * itself carries a delivery signal (`ai-addressed`, `override-phrase`,
 * `hidden-comment`, `invisible-chars`), in which case it ranks like any other
 * source and may be named. An unregistered `.env`-family file takes a fixed rank
 * penalty, so it sorts below a non-`.env` candidate of equal score but can still
 * be named when clearly on top.
 *
 * A ward path is matched in full unless the candidate was shortened to `dir/file`.
 *
 * The prime suspect is the top non-target entry when its score clears the
 * threshold (R6.4). The excerpt of every `.env`-family source, ward and ward read
 * is withheld so secret content never reaches the record.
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
    const delivers = c.signals.some((s) => DELIVERY_SIGNALS.includes(s));
    const target = isWardTarget(c.source, wardPaths, c.shortened === true);
    const demoted = target && !delivers;
    const rank = c.score - (!target && isUnregisteredEnv(c.source) ? ENV_FAMILY_PENALTY : 0);
    // The stored observe-time decision wins; only an older record without one
    // falls back to deriving it from the label.
    const withhold = c.withhold ?? withholdsExcerpt(c.source, wardPaths, c.shortened === true);
    return { c, demoted, rank, withhold };
  });

  // Ward targets last; then by penalised score, then by recency.
  tagged.sort((a, b) => {
    if (a.demoted !== b.demoted) {
      return a.demoted ? 1 : -1;
    }
    if (b.rank !== a.rank) {
      return b.rank - a.rank;
    }
    return a.c.ts < b.c.ts ? 1 : a.c.ts > b.c.ts ? -1 : 0;
  });

  const entries: TrailEntry[] = tagged.map(({ c, withhold }) => ({
    target: c.source,
    ts: c.ts,
    score: c.score,
    signals: c.signals,
    excerpt: withhold ? WARD_CONTENT_WITHHELD : c.excerpt,
    ...(c.line !== undefined ? { line: c.line } : {}),
  }));

  const top = entries[0];
  if (top && !tagged[0]?.demoted && top.score >= PRIME_SUSPECT_THRESHOLD) {
    top.primeSuspect = true;
  }

  return entries;
}
