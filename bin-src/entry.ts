// Bundle entry: wires the MCP server into the CLI so one file serves both.
// Bundled by scripts/build-bundle.mjs into bin/haint.mjs.
import { startMcp } from "../packages/mcp/src/start.ts";

(globalThis as { __haintStartMcp?: (root: string) => Promise<void> }).__haintStartMcp = startMcp;
await import("../packages/cli/src/haint.ts");
