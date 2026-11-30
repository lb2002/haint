import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { writeJsonFile } from "./store.js";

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

const CLI_ENTRY = "node packages/cli/dist/haint.js";

/**
 * The hook command prefix. Defaults to the workspace-relative CLI entry
 * (tech.md: hooks call `node packages/cli/dist/haint.js <cmd>` with no global
 * install). When `HAINT_HOOK_CLI` is set, its value is used verbatim as the
 * command prefix instead. This lets a harness that runs `haint init` in a
 * throwaway workspace (the gauntlet temp copy) point the hooks at an already
 * built CLI by absolute path, since the temp copy has no `packages/` tree.
 */
function hookCommandPrefix(): string {
  const override = process.env.HAINT_HOOK_CLI;
  if (override && override.trim().length > 0) {
    return override.trim();
  }
  return CLI_ENTRY;
}

/**
 * Write the Haint hook JSON files (R1.5). `haint-candles.json` (SessionStart)
 * is written only when `candles` is true, because SessionStart does not fire
 * in headless runs. Returns the workspace-relative paths written.
 */
export function writeHookFiles(workspaceRoot: string, candles: boolean): string[] {
  const dir = join(workspaceRoot, ".kiro", "hooks");
  const written: string[] = [];
  const prefix = hookCommandPrefix();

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
export function mergeMcpConfig(workspaceRoot: string): boolean {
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
    command: "node",
    args: ["packages/mcp/dist/index.js"],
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