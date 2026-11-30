import { loadRegistry } from "@haint/cli/dist/runtime.js";
import { type ToolResult, jsonResult } from "./respond.js";

/**
 * `haint_status` (R7.4): the ward count and ward ids only. Never a ward path,
 * a token, or the workspace root.
 */
export function haintStatus(workspaceRoot: string): ToolResult {
  const reg = loadRegistry(workspaceRoot);
  const wardIds = reg ? reg.wards.map((w) => w.id) : [];
  return jsonResult(workspaceRoot, { wardCount: wardIds.length, wardIds });
}
