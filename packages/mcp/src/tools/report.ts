import { runReport } from "@haint/cli/dist/commands/report.js";
import { type ToolResult, textResult } from "./respond.js";

/** `haint_report`: the Markdown incident report for one haunting id. */
export function haintReport(workspaceRoot: string, id: string): ToolResult {
  const result = runReport(workspaceRoot, id);
  return textResult(workspaceRoot, result.text, !result.found);
}
