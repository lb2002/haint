import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./server.js";

/**
 * Serve Haint over stdio for the given workspace. stdout carries the
 * protocol, so diagnostics go to stderr only.
 */
export async function startMcp(workspaceRoot: string): Promise<void> {
  const server = createServer(workspaceRoot);
  await server.connect(new StdioServerTransport());
}
