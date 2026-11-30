#!/usr/bin/env node
import { startMcp } from "./start.js";

startMcp(process.cwd()).catch((err: unknown) => {
  process.stderr.write(
    `haint MCP server failed to start: ${err instanceof Error ? err.message : String(err)}. Check that Node 22 is installed and run the command from the workspace root.\n`,
  );
  process.exit(1);
});
