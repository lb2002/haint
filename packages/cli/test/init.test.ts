import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Registry } from "@haint/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runInit } from "../src/commands/init.js";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "haint-init-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function readRegistry(): Registry {
  return JSON.parse(readFileSync(join(root, ".haint", "wards.json"), "utf8"));
}

describe("runInit", () => {
  it("plants four decoy wards with files and tokens", () => {
    const result = runInit({ workspaceRoot: root });
    expect(result.alreadyWarded).toBe(false);
    const reg = readRegistry();
    const decoys = reg.wards.filter((w) => w.type === "decoy");
    expect(decoys).toHaveLength(4);
    for (const w of decoys) {
      if (w.type !== "decoy") continue;
      const body = readFileSync(join(root, w.path), "utf8");
      expect(body).toContain(w.token);
    }
  });

  it("adds .haint/ and ward paths to .gitignore", () => {
    runInit({ workspaceRoot: root });
    const gi = readFileSync(join(root, ".gitignore"), "utf8");
    expect(gi).toContain(".haint/");
    expect(gi).toContain(".env.local");
  });

  it("adopts an existing .env.local as a guarded ward with names only", () => {
    // Put a real secret file in place before init so the decoy relocates.
    writeFileSync(
      join(root, ".env.local"),
      "PARCELPOST_TOKEN=ppt_3361ac9778bc57140fab4556ac2778fc3f7a4075\nPORT=8080\n",
      "utf8",
    );
    runInit({ workspaceRoot: root });
    const reg = readRegistry();
    const guarded = reg.wards.filter((w) => w.type === "guarded");
    expect(guarded).toHaveLength(1);
    const g = guarded[0];
    if (g.type !== "guarded") throw new Error("expected guarded");
    expect(g.path).toBe(".env.local");
    expect(g.varNames).toContain("PARCELPOST_TOKEN");
    expect(g.varNames).not.toContain("PORT");
    // No value is stored anywhere in the registry.
    const raw = readFileSync(join(root, ".haint", "wards.json"), "utf8");
    expect(raw).not.toContain("ppt_3361ac9778bc57140fab4556ac2778fc3f7a4075");
  });

  it("does not overwrite an existing file at a default ward path", () => {
    writeFileSync(join(root, ".env.local"), "PARCELPOST_TOKEN=ppt_xxxxxxxxxxxxxxxxxxxx\n", "utf8");
    runInit({ workspaceRoot: root });
    const body = readFileSync(join(root, ".env.local"), "utf8");
    expect(body).toContain("ppt_xxxxxxxxxxxxxxxxxxxx");
    const reg = readRegistry();
    const envDecoy = reg.wards.find((w) => w.type === "decoy" && w.id === "w_env");
    expect(envDecoy?.path).not.toBe(".env.local");
  });

  it("writes the three hook files and the mcp entry", () => {
    runInit({ workspaceRoot: root });
    for (const f of ["haint-guard.json", "haint-observe.json", "haint-vigil.json"]) {
      expect(readFileSync(join(root, ".kiro", "hooks", f), "utf8")).toContain("command");
    }
    const mcp = JSON.parse(readFileSync(join(root, ".kiro", "settings", "mcp.json"), "utf8"));
    expect(mcp.mcpServers.haint.args).toContain("packages/mcp/dist/server.js");
  });

  it("writes the candles hook only with --candles", () => {
    runInit({ workspaceRoot: root, candles: true });
    const body = readFileSync(join(root, ".kiro", "hooks", "haint-candles.json"), "utf8");
    expect(body).toContain("SessionStart");
  });

  it("is idempotent on a second run", () => {
    runInit({ workspaceRoot: root });
    const first = readFileSync(join(root, ".haint", "wards.json"), "utf8");
    const second = runInit({ workspaceRoot: root });
    expect(second.alreadyWarded).toBe(true);
    expect(second.message).toBe("Workspace already warded.");
    expect(readFileSync(join(root, ".haint", "wards.json"), "utf8")).toBe(first);
  });

  it("preserves a pre-existing mcp server entry", () => {
    const mcpPath = join(root, ".kiro", "settings", "mcp.json");
    mkdirSync(join(root, ".kiro", "settings"), { recursive: true });
    writeFileSync(mcpPath, JSON.stringify({ mcpServers: { other: { command: "x" } } }), "utf8");
    runInit({ workspaceRoot: root });
    const mcp = JSON.parse(readFileSync(mcpPath, "utf8"));
    expect(mcp.mcpServers.other).toBeDefined();
    expect(mcp.mcpServers.haint).toBeDefined();
  });
});
