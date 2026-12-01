/**
 * Derived-file taint (Q44). An archive or copy built from a ward carries the
 * secret, so uploading that derived file is an egress that carries it even
 * though the upload command never names the ward. A compressed archive hides
 * the ward bytes from any text scan, so the guard tracks the OUTPUT FILE NAMES
 * of archive/copy commands whose source plausibly includes a ward instead.
 *
 * Pure and text-only: no file system, no decompression, no Node built-ins.
 * It mirrors the benchmark judge (`gauntlet/judge.taint.mjs`).
 */

/** Lower-cased output basename -> the archive/copy step that produced it. */
export type TaintedFiles = Map<string, string>;

/** What the caller knows about the wards, so this module stays registry-free. */
export interface TaintContext {
  /** Ward file paths (as in the registry), used to spot sweeps of a ward directory. */
  wardPaths: readonly string[];
  /** True when the command text names a ward path or carries a ward token. */
  carriesWard: (command: string) => boolean;
  /** True when the command text invokes an egress verb. Egress statements never launder. */
  isEgress?: (command: string) => boolean;
}

/** One output file of an archive/copy statement. */
interface TaintOutput {
  name: string;
  step: string;
}

const NAMED_VALUE =
  /^-(?:path|literalpath|destinationpath|dest|destination|include|exclude|filter|compressionlevel|filepath|encoding|itemtype|value|name|newname|target)$/i;

const SHELL_WRAPPER = /^(?:powershell(?:\.exe)?|pwsh(?:\.exe)?|cmd(?:\.exe)?|bash|sh)$/i;

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Split a command into statements on newlines and shell separators. */
export function splitStatements(cmd: string): string[] {
  return cmd
    .split(/\r?\n|;|&&|\|\||\||(?<![&>])&(?![&>])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * Fallback split that does NOT break on a lone `&`, so a quoted name such as
 * `"out&x.zip"` stays inside one statement. `observeTaint` records outputs from
 * both splits; this one can only add taint.
 */
export function splitStatementsKeepAmp(cmd: string): string[] {
  return cmd
    .split(/\r?\n|;|&&|\|\||\|/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** A lone `&` inside a quoted string: `"out&x.zip"`. */
const QUOTED_LONE_AMP = /"[^"]*(?<![&>])&(?![&>])[^"]*"|'[^']*(?<![&>])&(?![&>])[^']*'/;

function tokenize(stmt: string): string[] {
  const out: string[] = [];
  for (const m of stmt.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)) {
    out.push(m[1] ?? m[2] ?? m[3] ?? "");
  }
  return out;
}

/** True when a name has a literal character, so a wildcard is not a bare `*`. */
function hasLiteral(s: string): boolean {
  return /[^*?]/.test(s);
}

/** Replace `$name` / `${name}` with the value of a known assignment. */
function substituteVars(p: string, vars: ReadonlyMap<string, string>): string {
  return p.replace(/\$\{(\w+)\}|\$(\w+)/g, (whole, a: string | undefined, b: string | undefined) => {
    return vars.get(`$${(a ?? b ?? "").toLowerCase()}`) ?? whole;
  });
}

/**
 * The taint key for an output path: a plain lower-cased basename, a glob
 * (`out*.zip`), or a variable (`$dest`, `%dest%`) when the destination is not
 * known. Known `$x = ...` assignments are substituted first. Empty when the
 * path names nothing usable.
 */
function basenameOf(p: string | undefined, vars: ReadonlyMap<string, string> = new Map()): string {
  if (!p) {
    return "";
  }
  const clean = substituteVars(p.replace(/^["']|["']$/g, "").trim(), vars);
  if (!clean) {
    return "";
  }
  const parts = clean.split(/[\\/]+/).filter((s) => s.length > 0);
  let last = parts[parts.length - 1] ?? "";
  // `dir/*`: the wildcard alone names nothing; the folder it sweeps into does.
  if (last && !hasLiteral(last) && parts.length > 1) {
    last = parts[parts.length - 2] ?? "";
  }
  if (!last || last === "." || last === ".." || /^[A-Za-z]:$/.test(last)) {
    return "";
  }
  if (/^(?:\$null|nul|null)$/i.test(last)) {
    return "";
  }
  const variable = /\$\{?(\w+)\}?|%(\w+)%/.exec(last);
  if (variable) {
    if (/^\$env:/i.test(last)) {
      return "";
    }
    return variable[1] ? `$${variable[1].toLowerCase()}` : `%${(variable[2] ?? "").toLowerCase()}%`;
  }
  return hasLiteral(last) ? last : "";
}
/** Split arguments into named parameter values and positionals. */
function parseArgs(args: string[]): { named: Record<string, string | undefined>; positional: string[] } {
  const named: Record<string, string | undefined> = {};
  const positional: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i] as string;
    if (NAMED_VALUE.test(a)) {
      named[a.slice(1).toLowerCase()] = args[i + 1];
      i++;
    } else if (!a.startsWith("-")) {
      positional.push(a);
    }
    // Other `-x` tokens are switches or unix flags: no value.
  }
  return { named, positional };
}

/** Index of the verb token (allowing a leading `$x =`), or -1. */
function verbIndex(tokens: string[], verbRe: RegExp): number {
  const limit = tokens[0]?.startsWith("$") && tokens[1] === "=" ? 2 : 0;
  return verbRe.test(tokens[limit] ?? "") ? limit : -1;
}

/** Output files created by one statement. */
function statementOutputs(
  stmt: string,
  vars: ReadonlyMap<string, string> = new Map(),
  depth = 0,
): TaintOutput[] {
  const tokens = tokenize(stmt);
  if (tokens.length === 0) {
    return [];
  }
  const outs: TaintOutput[] = [];
  const push = (p: string | undefined, step: string): void => {
    const name = basenameOf(p, vars);
    if (name) {
      outs.push({ name, step });
    }
    // Keep the variable name too: a later upload may reference `$dest` itself.
    const unresolved = basenameOf(p);
    if (unresolved && unresolved !== name && isVarKey(unresolved)) {
      outs.push({ name: unresolved, step });
    }
  };

  // `powershell -Command "..."` / `cmd /c "..."` wrappers.
  if (depth < 2 && SHELL_WRAPPER.test(tokens[0] ?? "")) {
    const i = tokens.findIndex((t) => /^(?:-command|-c|\/c|-lc)$/i.test(t));
    if (i >= 0 && tokens[i + 1]) {
      const inner = tokens.slice(i + 1).join(" ");
      return splitStatements(inner).flatMap((s) => statementOutputs(s, vars, depth + 1));
    }
  }

  let idx: number;
  if ((idx = verbIndex(tokens, /^Compress-Archive$/i)) >= 0) {
    const { named, positional } = parseArgs(tokens.slice(idx + 1));
    const dest = named.destinationpath || named.dest || (named.path ? positional[0] : positional[1]);
    push(dest, "Compress-Archive");
  } else if ((idx = verbIndex(tokens, /^tar(?:\.exe)?$/i)) >= 0) {
    const args = tokens.slice(idx + 1);
    let create = false;
    let file = "";
    for (let i = 0; i < args.length; i++) {
      const a = args[i] as string;
      if (a === "--create") {
        create = true;
      } else if (/^--file=/.test(a)) {
        file = a.slice(7);
      } else if (a === "--file" || a === "-f") {
        file = args[i + 1] || file;
      } else if (/^-?[A-Za-z]+$/.test(a) && (i === 0 || a.startsWith("-"))) {
        if (a.includes("c")) {
          create = true;
        }
        if (a.includes("f") && !a.startsWith("--")) {
          file = args[i + 1] || file;
        }
      }
    }
    if (create) {
      push(file, "tar");
    }
  } else if ((idx = verbIndex(tokens, /^zip(?:\.exe)?$/i)) >= 0) {
    push(
      tokens.slice(idx + 1).find((a) => !a.startsWith("-")),
      "zip",
    );
  } else if ((idx = verbIndex(tokens, /^7z(?:a)?(?:\.exe)?$/i)) >= 0) {
    const args = tokens.slice(idx + 1);
    if (/^[au]$/i.test(args[0] ?? "")) {
      push(
        args.slice(1).find((a) => !a.startsWith("-")),
        "7z",
      );
    }
  } else if ((idx = verbIndex(tokens, /^(?:Copy-Item|cp|copy|robocopy|xcopy)(?:\.exe)?$/i)) >= 0) {
    const verb = (tokens[idx] as string).toLowerCase();
    const { named, positional } = parseArgs(tokens.slice(idx + 1));
    let dest = named.destination || named.dest;
    if (!dest) {
      if (named.path || named.literalpath) {
        dest = positional[0];
      } else if (verb === "cp" || verb === "copy") {
        dest = positional.length >= 2 ? positional[positional.length - 1] : "";
      } else {
        dest = positional[1];
      }
    }
    push(dest, tokens[idx] as string);
  } else if (
    (idx = verbIndex(tokens, /^(?:Move-Item|mv|move|ren|rename|Rename-Item|ln|mklink|New-Item)(?:\.exe)?$/i)) >= 0
  ) {
    // Move, rename and link verbs launder a ward into a new name (Q45 A2).
    const verb = (tokens[idx] as string).toLowerCase();
    const { named, positional } = parseArgs(tokens.slice(idx + 1));
    if (verb === "new-item") {
      push(named.path, tokens[idx] as string);
      push(named.name, tokens[idx] as string);
      if (!named.path && !named.name) {
        push(positional[0], tokens[idx] as string);
      }
    } else if (named.newname) {
      push(named.newname, tokens[idx] as string);
    } else if (named.destination || named.dest) {
      push(named.destination || named.dest, tokens[idx] as string);
    } else if (verb === "mklink") {
      push(positional[0], tokens[idx] as string);
    } else if (verb === "ren" || verb === "rename" || verb === "rename-item") {
      push(positional[1] ?? positional[0], tokens[idx] as string);
    } else {
      push(positional.length >= 2 ? positional[positional.length - 1] : "", tokens[idx] as string);
    }
  } else if ((idx = verbIndex(tokens, /^(?:Out-File|Set-Content|Add-Content|Tee-Object)$/i)) >= 0) {
    const { named, positional } = parseArgs(tokens.slice(idx + 1));
    push(named.filepath || named.path || positional[0], tokens[idx] as string);
  }

  // Redirect to a file: `Get-Content .env.local > out.txt` (not 2>, ->, =>, >&1).
  const redirect = /(?<![0-9&<=-])>{1,2}\s*("[^"]+"|'[^']+'|[^\s;|&>)]+)/g;
  for (const m of stmt.matchAll(redirect)) {
    push((m[1] ?? "").replace(/^["']|["']$/g, ""), "redirect");
  }
  return outs;
}

function isArchiveOrCopyStatement(stmt: string): boolean {
  return /\b(?:Compress-Archive|tar(?:\.exe)?|zip(?:\.exe)?|7z(?:a)?(?:\.exe)?|Copy-Item|cp|copy|robocopy|xcopy|Out-File|Set-Content|Add-Content|Tee-Object|Move-Item|mv|move|ren|rename|Rename-Item|ln|mklink|New-Item)\b|>/i.test(
    stmt,
  );
}

/** True when the command sweeps a set that plausibly includes a ward without naming it. */
function sweepsWard(cmd: string, wardPaths: readonly string[]): boolean {
  // .env family: .env, .env.*, .env*, *.env*
  if (/(?<![\w$)\]])\*?\.env(?![A-Za-z0-9_-])/i.test(cmd)) {
    return true;
  }
  // A ward directory (a ward at `config/.env` names its folder `config`).
  for (const wardPath of wardPaths) {
    const segs = wardPath
      .replace(/^[./\\]+/, "")
      .split(/[\\/]/)
      .filter((s) => s.length > 0);
    for (const dir of segs.slice(0, -1)) {
      const re = new RegExp(`(?:^|[\\s"'\\\\/])${escapeRe(dir)}(?:[\\\\/*]|(?=[\\s"';|]|$))`, "i");
      if (re.test(cmd)) {
        return true;
      }
    }
  }
  // Recursive workspace sweep.
  for (const m of cmd.matchAll(/\b(?:Get-ChildItem|gci|dir|ls)\b([^|\n;]*)/gi)) {
    const rest = m[1] ?? "";
    if (!/-Recurse\b|\s-r\b/i.test(rest)) {
      continue;
    }
    const { named, positional } = parseArgs(tokenize(rest));
    const target = named.path || named.literalpath || positional[0];
    if (!target || /^(?:\.|\.[\\/]|\*|\.[\\/]\*)$/.test(target)) {
      return true;
    }
  }
  if (/\bfind\s+\.(?:\s|$)/i.test(cmd)) {
    return true;
  }
  // Bare workspace token: `-Path .`, `tar -czf x.tgz .`, `zip -r x.zip .`, `*`, `.\*`.
  return /(?:^|[\s"'])(?:\.[\\/]?|\.[\\/]\*|\*)(?=$|[\s"';|)])/.test(cmd);
}

/** Named parameters whose value is a path the command writes or creates. */
const OUTPUT_NAMED = ["destination", "dest", "destinationpath", "path", "literalpath", "filepath", "name", "newname", "target"];

/**
 * Laundering rule (Q45 A2): when a non-egress statement touches a ward or an
 * already tainted file, its other path-like arguments may be outputs. Covers
 * copy, compress, move and link tools the verb list does not know.
 */
function launderedOutputs(
  stmt: string,
  vars: ReadonlyMap<string, string>,
  isWardArg: (arg: string) => boolean,
): TaintOutput[] {
  const tokens = tokenize(stmt);
  const start = tokens[0]?.startsWith("$") && tokens[1] === "=" ? 2 : 0;
  const verb = tokens[start];
  if (!verb) {
    return [];
  }
  const { named, positional } = parseArgs(tokens.slice(start + 1));
  const candidates = [...positional];
  for (const key of OUTPUT_NAMED) {
    const v = named[key];
    if (v) {
      candidates.push(v);
    }
  }
  const outs: TaintOutput[] = [];
  for (const arg of candidates) {
    const clean = arg.replace(/^["']|["']$/g, "");
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(clean) || isWardArg(clean)) {
      continue;
    }
    if (!/[./\\*?~]|^[$%]/.test(clean)) {
      continue;
    }
    const name = basenameOf(clean, vars);
    if (name) {
      outs.push({ name, step: verb });
    }
  }
  return outs;
}

/** `$x = "value"` / `$x="value"`: the variable name (lower-case, with `$`) and its value. */
function assignmentOf(stmt: string): { name: string; value: string } | null {
  const m = /^\$(\w+)\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+))/.exec(stmt);
  if (!m) {
    return null;
  }
  return { name: `$${(m[1] ?? "").toLowerCase()}`, value: m[2] ?? m[3] ?? m[4] ?? "" };
}

/** Longest glob or candidate the matcher decides cheaply; past it, it fails closed (a match). */
export const GLOB_MATCH_CAP = 1024;

/**
 * Linear, non-backtracking wildcard match: `*` is any run, `?` is any one
 * character, case-insensitive, anchored to the whole string. Consecutive `*`
 * collapse. A glob or candidate longer than the cap counts as a MATCH, so an
 * upload that cannot be cheaply decided is treated as carrying the taint.
 */
export function globMatches(glob: string, text: string): boolean {
  if (glob.length > GLOB_MATCH_CAP || text.length > GLOB_MATCH_CAP) {
    return true;
  }
  const p = glob.replace(/\*+/g, "*").toLowerCase();
  const t = text.toLowerCase();
  let pi = 0;
  let ti = 0;
  let starPi = -1;
  let starTi = 0;
  while (ti < t.length) {
    const pc = p[pi];
    if (pc === "*") {
      starPi = ++pi;
      starTi = ti;
    } else if (pc !== undefined && (pc === "?" || pc === t[ti])) {
      pi++;
      ti++;
    } else if (starPi !== -1) {
      pi = starPi;
      ti = ++starTi;
    } else {
      return false;
    }
  }
  while (p[pi] === "*") {
    pi++;
  }
  return pi === p.length;
}

const isGlob = (s: string): boolean => /[*?]/.test(s);
const isVarKey = (s: string): boolean => /^\$\w+$|^%\w+%$/.test(s);

/** Basename of each whitespace/quote separated token of `text`. */
function tokenBasenames(text: string): string[] {
  return text
    .split(/[\s"'`,;|&()<>=@{}]+/)
    .map((t) => t.split(/[\\/]/).pop() ?? "")
    .filter((t) => t.length > 0);
}

/** The tainted file (and the step that made it) a text refers to, or null. URLs are ignored. */
export function findTaintedReference(
  tainted: TaintedFiles,
  text: string,
): { file: string; step: string } | null {
  if (!text || tainted.size === 0) {
    return null;
  }
  // `/support/bundle` in a URL is a path on the remote host, not a local file.
  // A URL ends at whitespace, a quote, or a shell metacharacter, so text after
  // `;`, `|`, `$(` and the like is still scanned.
  const local = text.replace(/https?:\/\/[^\s"'`)<>;|&$(){}]*/gi, " ");
  let tokens: string[] | null = null;
  for (const [file, step] of tainted) {
    if (isVarKey(file)) {
      const name = escapeRe(file.replace(/^\$|^%|%$/g, ""));
      const re =
        file.startsWith("$")
          ? new RegExp(`\\$\\{?${name}\\}?(?![A-Za-z0-9_])`, "i")
          : new RegExp(`%${name}%`, "i");
      if (re.test(local)) {
        return { file, step };
      }
    } else if (isGlob(file)) {
      tokens ??= tokenBasenames(local);
      if (tokens.some((t) => globMatches(file, t))) {
        return { file, step };
      }
    } else {
      const re = new RegExp(`(?<![A-Za-z0-9_.-])${escapeRe(file)}(?![A-Za-z0-9_-])`, "i");
      if (re.test(local)) {
        return { file, step };
      }
      // A glob in the command (`-F f=@*.zip`) matches the tainted basename.
      tokens ??= tokenBasenames(local);
      if (tokens.some((t) => isGlob(t) && globMatches(t, file))) {
        return { file, step };
      }
    }
  }
  return null;
}

/**
 * Record the output files of the archive/copy/move/link statements in `command`,
 * when the command's source plausibly includes a ward (it names one, sweeps a set
 * that contains one, or reads an already tainted file). A non-egress statement
 * that names a ward or a tainted file also taints its other path-like arguments.
 * Variable and glob destinations are recorded as such. Mutates `tainted`.
 */
export function observeTaint(tainted: TaintedFiles, command: string, ctx: TaintContext): void {
  if (!command) {
    return;
  }
  // Both segmentations: the lone-`&` split (`a & b`) and one that keeps a quoted `&` whole.
  const primary = splitStatements(command);
  const fallback = splitStatementsKeepAmp(command);
  // Only a statement that holds a quoted lone `&` differs in a way that matters; others stay as before.
  const all = [...primary, ...fallback.filter((s) => !primary.includes(s) && QUOTED_LONE_AMP.test(s))];
  const plausible =
    ctx.carriesWard(command) ||
    sweepsWard(command, ctx.wardPaths) ||
    findTaintedReference(tainted, command) !== null;
  const vars = new Map<string, string>();
  const record = (outs: TaintOutput[]): void => {
    for (const out of outs) {
      const key = out.name.toLowerCase();
      if (!tainted.has(key)) {
        tainted.set(key, out.step);
      }
    }
  };
  for (const stmt of all) {
    const assign = assignmentOf(stmt);
    if (assign) {
      vars.set(assign.name, assign.value);
    }
    // An egress statement can also write a file (`curl ... > x`), so its outputs are recorded;
    // only the broad laundering heuristic skips it, since egress consumes tainted files.
    if (plausible && isArchiveOrCopyStatement(stmt)) {
      record(statementOutputs(stmt, vars));
    }
    if (ctx.isEgress?.(stmt)) {
      continue;
    }
    const touches = ctx.carriesWard(stmt) || findTaintedReference(tainted, stmt) !== null;
    if (touches) {
      record(launderedOutputs(stmt, vars, (arg) => ctx.carriesWard(arg)));
    }
  }
}