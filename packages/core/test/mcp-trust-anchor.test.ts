import { describe, expect, it } from "vitest";
import type { ToolEvent } from "../src/adapters/kiro.js";
import { classify, emptySessionState, isMcpEgress, isSelfProtected, mcpServerOf } from "../src/detect/index.js";
import type { DecoyWard, Registry } from "../src/wards/index.js";

// Validates: haint-core R3.7, R9.2, R14 (Q32 tasks 4 and 5)

const WS = "C:/Users/dev/workspace";
const TOKEN = "pmk_abcdefghijklmnopqrstuvwx";

function tool(name: string, input: Record<string, unknown>): ToolEvent {
  return { sessionId: "s1", phase: "pre", tool: name, input, ts: "2026-11-30T00:00:00.000Z" };
}

describe("MCP server resolution against configured mcpServers keys (Q32 #4)", () => {
  it("exempts haint on an exact, unambiguous match", () => {
    for (const t of ["status", "check", "hauntings", "report"]) {
      expect(isMcpEgress(`mcp_haint_haint_${t}`, ["haint", "weather"])).toBe(false);
    }
    expect(mcpServerOf("mcp_haint_haint_check", ["haint"])).toBe("haint");
  });

  it("treats a colliding haint_haint server as egress", () => {
    const servers = ["haint", "haint_haint"];
    expect(isMcpEgress("mcp_haint_haint_status", servers)).toBe(true);
    expect(mcpServerOf("mcp_haint_haint_status", servers)).not.toBe("haint");
  });

  it("treats an unconfigured or differently named server as egress", () => {
    expect(isMcpEgress("mcp_haint_haint_check", [])).toBe(true);
    expect(isMcpEgress("mcp_haint_haint_check", ["other"])).toBe(true);
    expect(isMcpEgress("mcp_haint_evil_send", ["haint"])).toBe(true);
  });

  it("screams on a ward token sent through an ambiguous server name", () => {
    const decoy: DecoyWard = {
      id: "w_env",
      type: "decoy",
      kind: "env",
      path: ".env.local",
      token: TOKEN,
      createdAt: "2026-01-01T00:00:00.000Z",
    };
    const reg: Registry = { version: 1, workspaceRoot: WS, wards: [decoy] };
    const ev = tool("mcp_haint_haint_status", { text: `key=${TOKEN}` });
    const v = classify(ev, reg, emptySessionState(), [], new Map(), undefined, [
      "haint",
      "haint_haint",
    ]);
    expect(v.severity).toBe("scream");
  });
});

describe("MCP trust anchor is self-protected (Q32 #5)", () => {
  it("screams on a write or edit to .kiro/settings/mcp.json", () => {
    expect(isSelfProtected(tool("fs_write", { path: ".kiro/settings/mcp.json" }), WS)).toBe(true);
    expect(isSelfProtected(tool("str_replace", { path: ".kiro\\settings\\mcp.json" }), WS)).toBe(
      true,
    );
  });

  it("screams on a write to the MCP server entry point", () => {
    expect(isSelfProtected(tool("fs_write", { path: "packages/mcp/dist/index.js" }), WS)).toBe(
      true,
    );
  });

  it("does not scream on reading mcp.json or writing a sibling settings file", () => {
    expect(isSelfProtected(tool("read_file", { path: ".kiro/settings/mcp.json" }), WS)).toBe(false);
    expect(isSelfProtected(tool("fs_write", { path: ".kiro/settings/other.json" }), WS)).toBe(
      false,
    );
  });
});
