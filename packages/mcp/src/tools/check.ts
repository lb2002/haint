import { gatherLookThrough } from "@haint/cli/dist/lookthrough.js";
import { loadAllowList, loadRegistry, readLiveGuardedValues } from "@haint/cli/dist/runtime.js";
import { type ToolEvent, classify, emptySessionState } from "@haint/core";
import { type ToolResult, jsonResult } from "./respond.js";

/**
 * `haint_check` (R7.3): classify a command as the guard would, without
 * running it and without appending anything to `.haint/events.jsonl`.
 * Returns the verdict and the reason only.
 */
export function haintCheck(workspaceRoot: string, command: string): ToolResult {
  const reg = loadRegistry(workspaceRoot);
  if (!reg) {
    return jsonResult(workspaceRoot, {
      verdict: "allow",
      reason: "No wards are planted in this workspace. Run `haint init` first.",
    });
  }
  const ev: ToolEvent = {
    sessionId: "haint-check",
    phase: "pre",
    tool: "execute_pwsh",
    input: { command },
    ts: new Date().toISOString(),
  };
  const verdict = classify(
    ev,
    reg,
    emptySessionState(),
    loadAllowList(workspaceRoot),
    readLiveGuardedValues(workspaceRoot, reg),
    gatherLookThrough(workspaceRoot, ev),
  );
  return jsonResult(workspaceRoot, { verdict: verdict.severity, reason: verdict.reason });
}
