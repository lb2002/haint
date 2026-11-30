import { copyFileSync, existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { extname, isAbsolute, join, resolve } from "node:path";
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

function toForwardSlashes(p: string): string {
  return p.replace(/\\/g, "/");
}

function unquote(s: string): string {
  const t = s.trim();
  return t.length >= 2 && t.startsWith('"') && t.endsWith('"') ? t.slice(1, -1) : t;
}

/**
 * Resolve the entry that hooks and MCP run, in precedence order:
 *  1. `HAINT_HOOK_CLI` (the gauntlet harness), used verbatim for hooks and
 *     applied to the MCP entry as well.
 *  2. Source checkout: the built CLI resolves in the workspace, so keep the
 *     workspace-relative commands.
 *  3. Bundle / npx: copy the running bundle (`bundlePath`, normally
 *     `process.argv[1]`, symlinks resolved) into the protected
 *     `.haint/bin/haint.mjs` and point everything at it by absolute path.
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

  if (existsSync(join(workspaceRoot, SOURCE_CLI))) {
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
    ensureDirFor(target);
    copyFileSync(source, target);
  } catch (err) {
    throw new Error(
      `Haint init could not copy the bundle to ${BUNDLE_COPY}: ${err instanceof Error ? err.message : String(err)}. ${help}`,
    );
  }
  const abs = toForwardSlashes(isAbsolute(target) ? target : resolve(target));
  return {
    hookPrefix: `node "${abs}"`,
    mcpCommand: "node",
    mcpArgs: [abs, "mcp"],
  };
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