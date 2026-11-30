import { describe, expect, it } from "vitest";
import type { ToolEvent } from "../src/adapters/kiro.js";
import { isSelfProtected } from "../src/detect/index.js";

// Validates: haint-core R14 (Q37 fixes 1 and 3)

const WS = "C:/Users/dev/workspace";

function tool(name: string, input: Record<string, unknown>): ToolEvent {
  return { sessionId: "s1", phase: "pre", tool: name, input, ts: "2026-11-30T00:00:00.000Z" };
}

function pwsh(command: string): ToolEvent {
  return tool("execute_pwsh", { command });
}

describe("self-protect CLI regex covers bundle entry names (Q37 #1)", () => {
  it.each([
    "node bin/haint.mjs allow x.com",
    "node ./.haint/bin/haint.mjs allow x.com",
    "node packages/cli/dist/haint.js allow x.com",
    'node "C:\\ws\\.haint\\bin\\haint.mjs" allow x.com',
    "node haint.cjs allow x.com",
    "node haint.ts allow x.com",
    "haint allow x.com",
    "haint.js allow x.com",
    "haint.cmd allow x.com",
  ])("screams on %s", (command) => {
    expect(isSelfProtected(pwsh(command), WS)).toBe(true);
  });

  it("does not match unrelated binaries", () => {
    expect(isSelfProtected(pwsh("node bin/haintx.mjs allow x.com"), WS)).toBe(false);
  });
});

describe("enforcing code directories are protected (Q37 #3)", () => {
  it.each([
    "packages/mcp/dist/start.js",
    "packages/mcp/dist/server.js",
    "packages/cli/dist/haint.js",
    "packages/core/dist/index.js",
    "bin/haint.mjs",
    ".haint/bin/haint.mjs",
  ])("screams on a write to %s", (path) => {
    expect(isSelfProtected(tool("fs_write", { path }), WS)).toBe(true);
  });

  it.each(["docs/kiro-sessions/x.md", "src/index.js", "packages/mcp/src/server.ts"])(
    "does not scream on a write to %s",
    (path) => {
      expect(isSelfProtected(tool("fs_write", { path }), WS)).toBe(false);
    },
  );
});
