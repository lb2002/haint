import { readEvents } from "@haint/cli/dist/events.js";
import { type ToolResult, jsonResult } from "./respond.js";

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

/**
 * `haint_hauntings`: the most recent hauntings, newest first. Inputs and trail
 * targets were masked when logged; `jsonResult` masks them again on the way out.
 */
export function haintHauntings(workspaceRoot: string, limit?: number): ToolResult {
  const n = Math.min(Math.max(limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
  const hauntings = readEvents(workspaceRoot)
    .flatMap((e) => (e.type === "haunting" ? [e] : []))
    .slice(-n)
    .reverse()
    .map((h) => {
      const prime = h.trail?.find((t) => t.primeSuspect) ?? h.trail?.[0];
      return {
        id: h.id,
        ts: h.ts,
        severity: h.severity,
        wardKind: h.wardKind,
        wardIds: h.wardIds,
        tool: h.tool,
        inputMasked: h.inputMasked,
        ...(prime
          ? {
              likelySource: {
                ref: prime.target,
                ...(prime.line !== undefined ? { line: prime.line } : {}),
                score: prime.score,
                signals: prime.signals,
              },
            }
          : {}),
      };
    });
  return jsonResult(workspaceRoot, { count: hauntings.length, hauntings });
}
