#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./server.js";

/**
 * Entry point: serve Haint over stdio for the workspace Kiro started us in.
 * stdout carries the protocol, so diagnostics go to stderr only.
 */
async function main(): Promise<void> {
  const server = createServer(process.cwd());
  await server.connect(new StdioServerTransport());
}

main().catch((err: unknown) => {
  process.stderr.write(
    `haint MCP server failed to start: ${err instanceof Error ? err.message : String(err)}. Check that Node 22 is installed and run the command from the workspace root.\n`,
  );
  process.exit(1);
});
