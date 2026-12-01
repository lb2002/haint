import {
  constants,
  copyFileSync,
  existsSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
} from "node:fs";
import { extname, join, resolve } from "node:path";
import { assertPlainWorkspacePath } from "./resolve-realpath.js";
import { ensureDirFor, writeJsonFile } from "./store.js";

interface HookFile {
  version: "v1";
  hooks: Array<{
    name: string;
    description: string;
    trigger: string;
    action: { type: "command"; command: string };
    timeout?: number;
    enabled?: boolean;
  }>;
}

function hookFile(
  name: string,
  description: string,
  trigger: string,
  command: string,
  timeout = 10,
): HookFile {
  return {
    version: "v1",
    hooks: [
      {
        name,
        description,
        trigger,
        action: { type: "command", command },
        timeout,
        enabled: true,
      },
    ],
  };
}

const SOURCE_CLI = "packages/cli/dist/haint.js";
const SOURCE_MCP = "packages/mcp/dist/index.js";
const BUNDLE_COPY = ".haint/bin/haint.mjs";
const HOOK_FILE_NAMES = [
  "haint-guard.json",
  "haint-observe.json",
  "haint-vigil.json",
  "haint-watch.json",
  "haint-subagent-stop.json",
  "haint-candles.json",
];
const MCP_CONFIG = ".kiro/settings/mcp.json";

/** The trusted entry that hooks and the MCP registration will run. */
export interface HaintEntry {
  /** Hook command prefix; `<prefix> guard|observe|vigil|watch` is the full command. */
  hookPrefix: string;
  /** MCP server `command` and `args`. */
  mcpCommand: string;
  mcpArgs: string[];
}

function unquote(s: string): string {
  const t = s.trim();
  return t.length >= 2 && t.startsWith('"') && t.endsWith('"') ? t.slice(1, -1) : t;
}

/**
 * Resolve the entry that hooks and MCP run. Three cases, in order:
 *  1. `HAINT_HOOK_CLI` (operator-set env) is used verbatim for hooks and MCP.
 *  2. `HAINT_SOURCE_MODE=1` (operator-set env, for Haint's own checkout) uses
 *     the workspace-relative `packages/*` build. It is never inferred from
 *     which files exist, so a cloned repo cannot spoof it.
 *  3. Otherwise copy the running bundle (`bundlePath`, normally
 *     `process.argv[1]`, symlinks resolved) into the protected
 *     `.haint/bin/haint.mjs` and point everything at it by a workspace-relative
 *     command (hooks run from the workspace root, so no absolute path, and no
 *     shell metacharacters from the path, are ever written).
 * Throws with a clear message rather than returning an entry that would make
 * the guard hook fail open.
 */
export function resolveHaintEntry(
  workspaceRoot: string,
  bundlePath: string | undefined = process.argv[1],
): HaintEntry {
  const override = process.env.HAINT_HOOK_CLI?.trim();
  if (override) {
    const m = /^node\s+(.+)$/.exec(override);
    if (m?.[1]) {
      return { hookPrefix: override, mcpCommand: "node", mcpArgs: [unquote(m[1]), "mcp"] };
    }
    return { hookPrefix: override, mcpCommand: override, mcpArgs: ["mcp"] };
  }

  if (process.env.HAINT_SOURCE_MODE === "1") {
    return { hookPrefix: `node ${SOURCE_CLI}`, mcpCommand: "node", mcpArgs: [SOURCE_MCP] };
  }

  const help =
    "Run init from the single-file bundle (npx or bin/haint.mjs), or set HAINT_HOOK_CLI to a trusted command such as 'node /abs/path/haint.mjs', or HAINT_SOURCE_MODE=1 inside Haint's own checkout.";
  if (!bundlePath) {
    throw new Error(`Haint init cannot find its own bundle to install as the hook. ${help}`);
  }
  let source: string;
  try {
    source = realpathSync(resolve(bundlePath));
    if (!statSync(source).isFile()) {
      throw new Error("not a file");
    }
  } catch {
    throw new Error(`Haint init cannot read the running bundle at "${bundlePath}". ${help}`);
  }
  const ext = extname(source).toLowerCase();
  if (ext !== ".mjs" && ext !== ".cjs") {
    throw new Error(
      `Haint init is running from "${source}", which is not the single-file bundle, so it cannot be copied into the workspace. ${help}`,
    );
  }
  const target = join(workspaceRoot, BUNDLE_COPY);
  assertSafeInitWrite(workspaceRoot, target);
  ensureDirFor(target);
  // Re-check after the directories exist, then replace the target.
  assertSafeInitWrite(workspaceRoot, target);
  rmSync(target, { force: true });
  copyFileSync(source, target, constants.COPYFILE_EXCL);
  return { hookPrefix: `node ${BUNDLE_COPY}`, mcpCommand: "node", mcpArgs: [BUNDLE_COPY, "mcp"] };
}

/**
 * The gate for every `init` write: no path component from the workspace root
 * down to `target` may be a symlink or junction, and the target must stay
 * inside the workspace. Throws a clear error otherwise.
 */
export function assertSafeInitWrite(workspaceRoot: string, target: string): void {
  assertPlainWorkspacePath(workspaceRoot, target);
}

/**
 * Check every fixed path `init` will write, before anything is written, so a
 * refusal leaves the workspace untouched. Also refuses an existing
 * `mcp.json` that does not parse.
 */
export function assertInitTargetsSafe(workspaceRoot: string): void {
  for (const rel of [
    ".haint/wards.json",
    BUNDLE_COPY,
    ".gitignore",
    MCP_CONFIG,
    ...HOOK_FILE_NAMES.map((n) => `.kiro/hooks/${n}`),
  ]) {
    assertSafeInitWrite(workspaceRoot, join(workspaceRoot, rel));
  }
  readMcpConfigForUpdate(join(workspaceRoot, MCP_CONFIG));
}

/**
 * Write the Haint hook JSON files (R1.5). `haint-candles.json` (SessionStart)
 * is written only when `candles` is true, because SessionStart does not fire
 * in headless runs. Returns the workspace-relative paths written.
 */
export function writeHookFiles(
  workspaceRoot: string,
  candles: boolean,
  entry: HaintEntry = resolveHaintEntry(workspaceRoot),
): string[] {
  const dir = join(workspaceRoot, ".kiro", "hooks");
  const written: string[] = [];
  const prefix = entry.hookPrefix;

  const files: Array<[string, HookFile]> = [
    [
      "haint-guard.json",
      hookFile(
        "haint-guard",
        "Haint PreToolUse guard: blocks exfiltration of ward tokens and guarded secrets.",
        "PreToolUse",
        `${prefix} guard`,
      ),
    ],
    [
      "haint-observe.json",
      hookFile(
        "haint-observe",
        "Haint PostToolUse observer: records tool calls and detects wails.",
        "PostToolUse",
        `${prefix} observe`,
      ),
    ],
    [
      "haint-vigil.json",
      hookFile(
        "haint-vigil",
        "Haint Stop hook: writes the per-session vigil summary.",
        "Stop",
        `${prefix} vigil`,
      ),
    ],
    [
      "haint-watch.json",
      hookFile(
        "haint-watch",
        "Haint UserPromptSubmit hook: advisory whisper when a submitted prompt carries injection signals.",
        "UserPromptSubmit",
        `${prefix} watch`,
        5,
      ),
    ],
    [
      "haint-subagent-stop.json",
      hookFile(
        "haint-subagent-stop",
        "Haint SubagentStop hook: advisory log line when a subagent finishes.",
        "SubagentStop",
        `${prefix} vigil --subagent`,
        5,
      ),
    ],
  ];

  if (candles) {
    files.push([
      "haint-candles.json",
      hookFile(
        "haint-candles",
        "Haint SessionStart hook: prints a confirmation that candles are lit.",
        "SessionStart",
        `${prefix} vigil --candles`,
      ),
    ]);
  }

  for (const [fileName, content] of files) {
    const target = join(dir, fileName);
    assertSafeInitWrite(workspaceRoot, target);
    writeJsonFile(target, content);
    written.push(`.kiro/hooks/${fileName}`);
  }
  return written;
}

/**
 * Parse an existing `mcp.json` for update. A missing file is an empty config;
 * a file that does not parse to an object is refused, never reset, so a
 * malformed (or attacker-planted) file is not clobbered blindly.
 */
function readMcpConfigForUpdate(file: string): { mcpServers?: Record<string, unknown> } {
  if (!existsSync(file)) {
    return {};
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    parsed = undefined;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(
      `"${file}" exists but is not a valid JSON object; refusing to overwrite it. Fix or remove it, then run haint init again.`,
    );
  }
  return parsed as { mcpServers?: Record<string, unknown> };
}

/**
 * Merge the `haint` MCP server entry into `.kiro/settings/mcp.json` without
 * removing any pre-existing server entries (R1.5). Returns true if changed.
 */
export function mergeMcpConfig(
  workspaceRoot: string,
  entry: HaintEntry = resolveHaintEntry(workspaceRoot),
): boolean {
  const file = join(workspaceRoot, MCP_CONFIG);
  assertSafeInitWrite(workspaceRoot, file);
  const config = readMcpConfigForUpdate(file);
  if (!config.mcpServers || typeof config.mcpServers !== "object") {
    config.mcpServers = {};
  }
  const servers = config.mcpServers as Record<string, unknown>;
  const desired = {
    command: entry.mcpCommand,
    args: entry.mcpArgs,
    disabled: false,
    // haint_hauntings stays off this list until a human reviews its output.
    autoApprove: ["haint_check"],
  };
  if (JSON.stringify(servers.haint) === JSON.stringify(desired)) {
    return false;
  }
  servers.haint = desired;
  writeJsonFile(file, config);
  return true;
}

/**
 * The `mcpServers` keys configured in `.kiro/settings/mcp.json`, used to
 * resolve `mcp_<server>_<tool>` names unambiguously. Returns `undefined` when
 * the file is absent, and an empty list when it exists but cannot be parsed,
 * so no server (including `haint`) inherits the egress exemption.
 */
export function readMcpServerNames(workspaceRoot: string): string[] | undefined {
  const file = join(workspaceRoot, ".kiro", "settings", "mcp.json");
  if (!existsSync(file)) {
    return undefined;
  }
  try {
    const config = JSON.parse(readFileSync(file, "utf8")) as { mcpServers?: unknown };
    const servers = config.mcpServers;
    return servers && typeof servers === "object" ? Object.keys(servers) : [];
  } catch {
    return [];
  }
}
