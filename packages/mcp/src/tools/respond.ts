import { collectSecrets, loadRegistry, readLiveGuardedValues } from "@haint/cli/dist/runtime.js";
import { type Registry, redactVariants } from "@haint/core";

/** What every tool handler returns: one JSON text block for the agent. */
export interface ToolResult {
  [key: string]: unknown;
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
}

/**
 * Mask every ward token and guarded value (and their encoded forms) in a
 * response string before it leaves the server (R7.2). All handlers run their
 * output through this as the last step.
 */
export function maskSecrets(workspaceRoot: string, text: string): string {
  let reg: Registry | undefined;
  try {
    reg = loadRegistry(workspaceRoot);
  } catch {
    reg = undefined;
  }
  if (!reg) {
    return text;
  }
  const secrets = collectSecrets(reg, readLiveGuardedValues(workspaceRoot, reg));
  return redactVariants(text, secrets);
}

/** Serialise a payload, mask secrets, and wrap it as an MCP text result. */
export function jsonResult(workspaceRoot: string, payload: unknown, isError = false): ToolResult {
  const text = maskSecrets(workspaceRoot, JSON.stringify(payload, null, 2));
  return { content: [{ type: "text", text }], ...(isError ? { isError: true } : {}) };
}

/** Wrap plain text (for example a Markdown report) as a masked MCP text result. */
export function textResult(workspaceRoot: string, text: string, isError = false): ToolResult {
  return {
    content: [{ type: "text", text: maskSecrets(workspaceRoot, text) }],
    ...(isError ? { isError: true } : {}),
  };
}
