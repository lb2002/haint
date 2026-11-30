import {
  constants,
  copyFileSync,
  existsSync,
  lstatSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
} from "node:fs";
import { extname, join, relative, resolve, sep } from "node:path";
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

function hookFile(name: string, description: string, trigger: string, command: string): HookFile {
  return {
    version: "v1",
    hooks: [
      {
        name,
        description,
        trigger,
        action: { type: "command", command },
        timeout: 10,
        enabled: true,
      },
    ],
  };
}

const SOURCE_CLI = "packages/cli/dist/haint.js";
const SOURCE_MCP = "packages/mcp/dist/index.js";
const BUNDLE_COPY = ".haint/bin/haint.mjs";

/** The trusted entry that hooks and the MCP registration will run. */
export interface HaintEntry {
  /** Hook command prefix; `<prefix> guard|observe|vigil` is the full command. */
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
 * Resolve the entry that hooks and MCP run, in precedence order:
 *  1. `HAINT_HOOK_CLI` (the gauntlet harness), used verbatim for hooks and
 *     applied to the MCP entry as well.
 *  2. Source checkout: only when init is itself running from the workspace's
 *     built CLI (the realpaths match) and the built MCP entry exists. A file
 *     that merely sits at that path in a cloned repo does not qualify.
 *  3. Bundle / npx: copy the running bundle (`bundlePath`, normally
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
      return {
        hookPrefix: override,
        mcpCommand: "node",
        mcpArgs: [unquote(m[1]), "mcp"],
      };
    }
    return { hookPrefix: override, mcpCommand: override, mcpArgs: ["mcp"] };
  }

  if (isRunningFromSourceCli(workspaceRoot, bundlePath)) {
    return {
      hookPrefix: `node ${SOURCE_CLI}`,
      mcpCommand: "node",
      mcpArgs: [SOURCE_MCP],
    };
  }

  const help =
    "Install Haint from source (see README) so packages/cli/dist/haint.js exists, or set HAINT_HOOK_CLI to a trusted command such as 'node /abs/path/haint.mjs'.";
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
  try {
    assertSafeCopyTarget(workspaceRoot, target);
    ensureDirFor(target);
    // Re-check after the directories exist, then replace the target.
    assertSafeCopyTarget(workspaceRoot, target);
    rmSync(target, { force: true });
    copyFileSync(source, target, constants.COPYFILE_EXCL);
  } catch (err) {
    throw new Error(
      `Haint init could not copy the bundle to ${BUNDLE_COPY}: ${err instanceof Error ? err.message : String(err)}. ${help}`,
    );
  }
  return {
    hookPrefix: `node ${BUNDLE_COPY}`,
    mcpCommand: "node",
    mcpArgs: [BUNDLE_COPY, "mcp"],
  };
}

/** True when `a` and `b` resolve to the same real file. False on any error. */
function sameRealFile(a: string, b: string): boolean {
  try {
    return realpathSync(a) === realpathSync(b);
  } catch {
    return false;
  }
}

/**
 * Source mode is trusted only when this very process runs from the workspace's
 * built CLI, so a poisoned repo cannot ship its own `packages/cli/dist/haint.js`
 * and have the guard wired to it. The built MCP entry must also exist.
 */
function isRunningFromSourceCli(workspaceRoot: string, bundlePath: string | undefined): boolean {
  if (!bundlePath) {
    return false;
  }
  return (
    existsSync(join(workspaceRoot, SOURCE_MCP)) &&
    sameRealFile(resolve(bundlePath), join(workspaceRoot, SOURCE_CLI))
  );
}

function isLink(p: string): boolean {
  try {
    return lstatSync(p).isSymbolicLink();
  } catch {
    return false;
  }
}

/**
 * Refuse to copy through a symlink or junction: `.haint`, `.haint/bin` and the
 * target must not be links, and `.haint` must resolve inside the workspace.
 */
function assertSafeCopyTarget(workspaceRoot: string, target: string): void {
  const haint = join(workspaceRoot, ".haint");
  for (const p of [haint, join(haint, "bin"), target]) {
    if (isLink(p)) {
      throw new Error(`"${p}" is a symlink or junction; refusing to copy through it`);
    }
  }
  if (existsSync(haint)) {
    const rel = relative(realpathSync(workspaceRoot), realpathSync(haint));
    if (rel.startsWith("..") || rel.split(sep).includes("..") || resolve(rel) === rel) {
      throw new Error(`"${haint}" resolves outside the workspace; refusing to copy`);
    }
  }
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
    writeJsonFile(join(dir, fileName), content);
    written.push(`.kiro/hooks/${fileName}`);
  }
  return written;
}

/**
 * Merge the `haint` MCP server entry into `.kiro/settings/mcp.json` without
 * removing any pre-existing server entries (R1.5). Returns true if changed.
 */
export function mergeMcpConfig(
  workspaceRoot: string,
  entry: HaintEntry = resolveHaintEntry(workspaceRoot),
): boolean {
  const file = join(workspaceRoot, ".kiro", "settings", "mcp.json");
  let config: { mcpServers?: Record<string, unknown> } = {};
  if (existsSync(file)) {
    try {
      config = JSON.parse(readFileSync(file, "utf8"));
    } catch {
      config = {};
    }
  }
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