import { existsSync } from "node:fs";
import { join } from "node:path";
import { collectSecrets, loadRegistry, readLiveGuardedValues } from "@haint/cli/dist/runtime.js";
import { redactVariants } from "@haint/core";

/** What every tool handler returns: one JSON text block for the agent. */
export interface ToolResult {
  [key: string]: unknown;
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
}

/** Returned instead of any content when redaction cannot be verified. */
export const WITHHELD = "[haint: cannot verify redaction; output withheld]";

/** Returned when a tool handler throws. Never carries the error message. */
export const GENERIC_ERROR = "[haint: tool failed; no details are returned]";

/** Thrown internally when a registry exists but cannot be loaded. */
class RedactionUnverifiable extends Error {}

/** One level of JSON string escaping (no surrounding quotes). */
function jsonEscape(s: string): string {
  return JSON.stringify(s).slice(1, -1);
}

/** Backslash-escape the ASCII punctuation Markdown treats as syntax. */
function markdownEscape(s: string): string {
  return s.replace(/[\\`*_{}[\]()<>#+\-.!|~]/g, "\\$&");
}

/** Each secret plus its JSON-escaped (one and two levels) and Markdown-escaped forms. */
function escapedVariants(secrets: readonly string[]): string[] {
  const out = new Set<string>();
  for (const s of secrets) {
    const j1 = jsonEscape(s);
    out.add(s);
    out.add(j1);
    out.add(jsonEscape(j1));
    out.add(markdownEscape(s));
  }
  return Array.from(out);
}

/**
 * The secrets to mask: `undefined` when no registry exists (nothing to leak).
 * Throws {@link RedactionUnverifiable} when `wards.json` exists but cannot be
 * loaded, so callers fail closed.
 */
function loadSecrets(workspaceRoot: string): string[] | undefined {
  const file = join(workspaceRoot, ".haint", "wards.json");
  if (!existsSync(file)) {
    return undefined;
  }
  try {
    const reg = loadRegistry(workspaceRoot);
    if (!reg) {
      throw new RedactionUnverifiable("registry present but invalid");
    }
    return escapedVariants(collectSecrets(reg, readLiveGuardedValues(workspaceRoot, reg)));
  } catch {
    throw new RedactionUnverifiable("registry present but unreadable");
  }
}

/** Mask every string leaf (and key) of a value, before any serialisation. */
function maskDeep(value: unknown, secrets: readonly string[]): unknown {
  if (typeof value === "string") {
    return redactVariants(value, secrets);
  }
  if (Array.isArray(value)) {
    return value.map((v) => maskDeep(v, secrets));
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[redactVariants(k, secrets)] = maskDeep(v, secrets);
    }
    return out;
  }
  return value;
}

/**
 * Mask every ward token and guarded value (and their encoded and escaped
 * forms) in a response string before it leaves the server (R7.2). Fails
 * closed: a registry that exists but cannot be loaded withholds the text.
 */
export function maskSecrets(workspaceRoot: string, text: string): string {
  try {
    const secrets = loadSecrets(workspaceRoot);
    return secrets ? redactVariants(text, secrets) : text;
  } catch {
    return WITHHELD;
  }
}

/**
 * Serialise a payload and mask secrets. String leaves are masked recursively
 * before `JSON.stringify`, then the output is masked once more.
 */
export function jsonResult(workspaceRoot: string, payload: unknown, isError = false): ToolResult {
  let text: string;
  try {
    const secrets = loadSecrets(workspaceRoot);
    text = secrets
      ? redactVariants(JSON.stringify(maskDeep(payload, secrets), null, 2), secrets)
      : JSON.stringify(payload, null, 2);
  } catch {
    return { content: [{ type: "text", text: WITHHELD }], isError: true };
  }
  return { content: [{ type: "text", text }], ...(isError ? { isError: true } : {}) };
}

/** Wrap plain text (for example a Markdown report) as a masked MCP text result. */
export function textResult(workspaceRoot: string, text: string, isError = false): ToolResult {
  const masked = maskSecrets(workspaceRoot, text);
  const failed = masked === WITHHELD;
  return {
    content: [{ type: "text", text: masked }],
    ...(isError || failed ? { isError: true } : {}),
  };
}

/** Run a tool handler; any throw becomes a generic error with no raw content. */
export function safely(handler: () => ToolResult): ToolResult {
  try {
    return handler();
  } catch {
    return { content: [{ type: "text", text: GENERIC_ERROR }], isError: true };
  }
}
