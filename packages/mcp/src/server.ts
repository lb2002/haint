import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { haintCheck } from "./tools/check.js";
import { haintHauntings } from "./tools/hauntings.js";
import { haintReport } from "./tools/report.js";
import { safely } from "./tools/respond.js";
import { haintStatus } from "./tools/status.js";

/**
 * Build the Haint MCP server for one workspace (R7.1). Thin by design: each
 * tool is one file under `tools/` that returns an already-masked result.
 */
export function createServer(workspaceRoot: string): McpServer {
  const server = new McpServer({ name: "haint", version: "0.1.0" });

  server.registerTool(
    "haint_status",
    {
      description: "Report how many wards are planted and their ids. Returns no paths or secrets.",
    },
    () => safely(() => haintStatus(workspaceRoot)),
  );

  server.registerTool(
    "haint_check",
    {
      description:
        "Check a shell command against the wards before running it. Returns a verdict (allow, whisper, wail, scream, or unprotected when no wards are planted) and a reason. Does not run the command or log anything.",
      inputSchema: { command: z.string().max(100_000).describe("The command to check.") },
    },
    ({ command }) => safely(() => haintCheck(workspaceRoot, command)),
  );

  server.registerTool(
    "haint_hauntings",
    {
      description: "List recent hauntings, newest first, with the likely source of each.",
      inputSchema: {
        limit: z.number().int().min(1).max(50).optional().describe("How many to return."),
      },
    },
    ({ limit }) => safely(() => haintHauntings(workspaceRoot, limit)),
  );

  server.registerTool(
    "haint_report",
    {
      description: "Return the Markdown incident report for one haunting id.",
      inputSchema: {
        id: z.string().max(100).describe("Haunting id, for example h_20261130..._abc123."),
      },
    },
    ({ id }) => safely(() => haintReport(workspaceRoot, id)),
  );

  return server;
}
