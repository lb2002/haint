import { gatherLookThrough } from "@haint/cli/dist/lookthrough.js";
import { loadAllowList, readLiveGuardedValues, readRegistryState } from "@haint/cli/dist/runtime.js";
import { type ToolEvent, classify, emptySessionState } from "@haint/core";
import { type ToolResult, jsonResult } from "./respond.js";

/**
 * `haint_check` (R7.3): classify a command as the guard would, without
 * running it and without appending anything to `.haint/events.jsonl`.
 * Returns the verdict and the reason only. `unprotected` (no registry yet) is a
 * response status of this tool, not a guard severity.
 */
export function haintCheck(workspaceRoot: string, command: string): ToolResult {
  const state = readRegistryState(workspaceRoot);
  if (state.status === "absent") {
    // Nothing is guarded yet, so Haint cannot judge. Neither a block nor a clean allow.
    return jsonResult(workspaceRoot, {
      verdict: "unprotected",
      reason: "No wards are planted in this workspace. Run `haint init` first.",
    });
  }
  if (state.status === "unreadable") {
    // Fail closed: jsonResult withholds the response while an unreadable registry exists.
    throw new Error("registry unreadable");
  }
  const reg = state.registry;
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
