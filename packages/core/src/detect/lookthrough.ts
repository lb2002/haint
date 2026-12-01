/**
 * Look-through planning (R11.1, R11.2). Pure: this module only works out WHICH
 * local files a command would upload or run. The CLI layer reads them (up to
 * 1 MB each) and hands the text to `classify`.
 */

export interface LookThroughPlan {
  /** Local files a command uploads: `@file`, `-InFile`, `-T`, `-F name=@file`. */
  uploadFiles: string[];
  /** Local script files a command runs. */
  scriptFiles: string[];
  /** `npm run <name>` script names. */
  npmRuns: string[];
  /** True for `npm install` / `npm ci`, which run the root lifecycle scripts. */
  npmInstall: boolean;
}

/** Look-through content the CLI layer passes to `classify`. */
export interface LookThroughContent {
  /** Text of uploaded files (R11.1). */
  uploads: string[];
  /** Text of scripts the command runs, one or two hops deep (R11.2). */
  scripts: string[];
}

const SCRIPT_EXTENSIONS = /\.(?:ps1|bat|cmd|sh|js|mjs|cjs|ts|py|rb|pl|php)$/i;
const INTERPRETERS_FIRST_ARG = new Set(["node", "python", "python3", "py", "bash", "sh", "zsh"]);
/** Interpreters whose script is the first non-flag argument, matched by name (`python3.11`, `ruby3.2`). */
const VERSIONED_INTERPRETER = /^(?:python[w]?\d+(?:\.\d+)*|ruby\d*(?:\.\d+)*|perl\d*(?:\.\d+)*|php\d*(?:\.\d+)*)$/;
const SCRIPT_INTERPRETERS_BY_NAME = new Set(["ruby", "perl", "php", "pythonw"]);
const POWERSHELLS = new Set(["powershell", "pwsh"]);
const NPM_INSTALL_SUBCOMMANDS = new Set(["install", "i", "ci", "add"]);

/** Split on shell separators into command segments. */
function splitSegments(command: string): string[] {
  return command.split(/\r?\n|;|&&|\|\||\|/).filter((s) => s.trim().length > 0);
}

/** Split a segment into whitespace tokens, keeping quoted strings together. */
function tokenize(segment: string): string[] {
  const tokens: string[] = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  for (const m of segment.matchAll(re)) {
    tokens.push((m[1] ?? m[2] ?? m[3] ?? "").trim());
  }
  return tokens.filter((t) => t.length > 0);
}

/** The base name of a command token, lower-cased, without a `.exe` suffix. */
function commandBase(token: string): string {
  const base = (token.split(/[\\/]/).pop() ?? token).toLowerCase();
  return base.replace(/\.exe$/, "");
}

function stripQuotes(s: string): string {
  return s.replace(/^["']+|["']+$/g, "");
}

function looksLikeLocalPath(p: string): boolean {
  if (p.length === 0 || p === "-" || /^[a-z][a-z0-9+.-]*:\/\//i.test(p)) {
    return false;
  }
  return !p.startsWith("$") && !p.startsWith("%") && !p.startsWith("(");
}

/** Upload targets inside one tokenised segment. */
function uploadTargets(tokens: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i] as string;
    // `@file`, `--data=@file`, `-F name=@file;type=text/plain`.
    const at = /^(?:[^@=]*=)?@(.+)$/.exec(tok);
    if (at?.[1]) {
      const target = stripQuotes((at[1].split(";")[0] ?? "").trim());
      if (looksLikeLocalPath(target)) {
        out.push(target);
      }
      continue;
    }
    // curl `-T file` / `--upload-file file`, PowerShell `-InFile file`.
    const lower = tok.toLowerCase();
    if (tok === "-T" || lower === "--upload-file" || lower === "-infile") {
      const next = tokens[i + 1];
      if (next !== undefined && looksLikeLocalPath(stripQuotes(next))) {
        out.push(stripQuotes(next));
      }
    }
  }
  return out;
}

/** Script files run by one tokenised segment, or null names for npm. */
function segmentPlan(tokens: string[], plan: LookThroughPlan): void {
  let i = 0;
  while (i < tokens.length && (tokens[i] === "&" || tokens[i]?.toLowerCase() === "call")) {
    i++;
  }
  const head = tokens[i];
  if (head === undefined) {
    return;
  }
  const base = commandBase(head);
  const rest = tokens.slice(i + 1);

  if (base === "npm" || base === "npm.cmd") {
    const sub = (rest[0] ?? "").toLowerCase();
    if (sub === "run" || sub === "run-script") {
      const name = rest.slice(1).find((t) => !t.startsWith("-"));
      if (name) {
        plan.npmRuns.push(name);
      }
    } else if (NPM_INSTALL_SUBCOMMANDS.has(sub)) {
      plan.npmInstall = true;
    }
    return;
  }

  if (
    INTERPRETERS_FIRST_ARG.has(base) ||
    SCRIPT_INTERPRETERS_BY_NAME.has(base) ||
    VERSIONED_INTERPRETER.test(base) ||
    base === "deno" ||
    base === "bun"
  ) {
    // `node -e ...` has no file; the first non-flag argument is the script.
    const byExtension = !INTERPRETERS_FIRST_ARG.has(base) || base === "py" || base === "python3";
    for (let k = 0; k < rest.length; k++) {
      const t = rest[k] as string;
      if (t.startsWith("-")) {
        if (INTERPRETERS_FIRST_ARG.has(base) && /^-[ec]$|^--eval$|^-command$/i.test(t)) {
          return;
        }
        // Inline-code flags of the other interpreters (Q66): `-ne`, `-E`, `php -r`.
        const other = /^(?:ruby|perl|php)/.test(base);
        if (other && (/^-[a-z0-9]*e$/i.test(t) || (base.startsWith("php") && t === "-r"))) {
          return;
        }
        if (base === "bun" && /^-[ep]$|^--(?:eval|print)$/.test(t)) {
          return;
        }
        continue;
      }
      if ((base === "deno" || base === "bun") && (t === "run" || t === "eval")) {
        if (t === "eval") {
          return;
        }
        continue;
      }
      if (SCRIPT_EXTENSIONS.test(t) || (!byExtension && (base === "node" || base === "python"))) {
        plan.scriptFiles.push(stripQuotes(t));
      }
      return;
    }
    return;
  }

  if (POWERSHELLS.has(base)) {
    for (let j = 0; j < rest.length; j++) {
      if ((rest[j] ?? "").toLowerCase() === "-file" && rest[j + 1] !== undefined) {
        plan.scriptFiles.push(stripQuotes(rest[j + 1] as string));
        return;
      }
    }
    return;
  }

  if (base === "cmd") {
    const idx = rest.findIndex((t) => /^\/[ck]$/i.test(t));
    const target = idx === -1 ? undefined : rest[idx + 1];
    if (target !== undefined && /\.(?:bat|cmd)$/i.test(stripQuotes(target))) {
      plan.scriptFiles.push(stripQuotes(target));
    }
    return;
  }

  // A script invoked directly: `.\x.ps1`, `./x.sh`, `x.bat`.
  const direct = stripQuotes(head);
  if (SCRIPT_EXTENSIONS.test(direct) && /\.(?:ps1|bat|cmd|sh)$/i.test(direct)) {
    plan.scriptFiles.push(direct);
  }
}

/**
 * Work out which local files a (decoded) command uploads and which scripts it
 * runs. Duplicates are removed. Nothing is read here.
 */
export function planLookThrough(command: string): LookThroughPlan {
  const plan: LookThroughPlan = {
    uploadFiles: [],
    scriptFiles: [],
    npmRuns: [],
    npmInstall: false,
  };
  for (const segment of splitSegments(command)) {
    const tokens = tokenize(segment);
    plan.uploadFiles.push(...uploadTargets(tokens));
    segmentPlan(tokens, plan);
  }
  plan.uploadFiles = Array.from(new Set(plan.uploadFiles));
  plan.scriptFiles = Array.from(new Set(plan.scriptFiles));
  plan.npmRuns = Array.from(new Set(plan.npmRuns));
  return plan;
}

/** Root lifecycle scripts that `npm install` / `npm ci` run (R11.2). */
export const NPM_INSTALL_LIFECYCLE = ["preinstall", "install", "postinstall", "prepare"];
