import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Registry } from "@haint/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runInit } from "../src/commands/init.js";

let root: string;

const REAL_CLI_DIST = join(dirname(fileURLToPath(import.meta.url)), "..", "dist");
const REAL_CLI = join(REAL_CLI_DIST, "haint.js");

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "haint-init-"));
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

/** Make the workspace look like a source checkout whose CLI is the real built one. */
function linkSourceCheckout(): void {
  mkdirSync(join(root, "packages", "cli"), { recursive: true });
  symlinkSync(REAL_CLI_DIST, join(root, "packages", "cli", "dist"), "junction");
  mkdirSync(join(root, "packages", "mcp", "dist"), { recursive: true });
  writeFileSync(join(root, "packages", "mcp", "dist", "index.js"), "", "utf8");
}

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
    vi.stubEnv("HAINT_HOOK_CLI", "");
    linkSourceCheckout();
    runInit({ workspaceRoot: root, bundlePath: REAL_CLI });
    for (const f of ["haint-guard.json", "haint-observe.json", "haint-vigil.json"]) {
      expect(readFileSync(join(root, ".kiro", "hooks", f), "utf8")).toContain("command");
    }
    const mcp = JSON.parse(readFileSync(join(root, ".kiro", "settings", "mcp.json"), "utf8"));
    expect(mcp.mcpServers.haint.args).toContain("packages/mcp/dist/index.js");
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

describe("runInit hook and MCP entry resolution (Q37 fix 2)", () => {
  const written = (rel: string): string => readFileSync(join(root, rel), "utf8");
  const hookCommands = (): string[] =>
    ["guard", "observe", "vigil"].map(
      (n) => JSON.parse(written(`.kiro/hooks/haint-${n}.json`)).hooks[0].action.command as string,
    );
  const mcpEntry = (): { command: string; args: string[] } =>
    JSON.parse(written(".kiro/settings/mcp.json")).mcpServers.haint;

  function standInBundle(): string {
    const dir = mkdtempSync(join(tmpdir(), "haint-bundle-"));
    const file = join(dir, "haint.mjs");
    writeFileSync(file, "// stand-in bundle\n", "utf8");
    return file;
  }

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("bundle mode copies the bundle to .haint/bin and writes relative commands", () => {
    vi.stubEnv("HAINT_HOOK_CLI", "");
    const bundle = standInBundle();
    try {
      runInit({ workspaceRoot: root, bundlePath: bundle });
      const rel = ".haint/bin/haint.mjs";
      expect(readFileSync(join(root, ".haint", "bin", "haint.mjs"), "utf8")).toBe(
        "// stand-in bundle\n",
      );
      const cmds = hookCommands();
      expect(cmds).toEqual([`node ${rel} guard`, `node ${rel} observe`, `node ${rel} vigil`]);
      expect(mcpEntry().command).toBe("node");
      expect(mcpEntry().args).toEqual([rel, "mcp"]);
      for (const c of cmds) {
        expect(c).not.toContain("packages/");
        expect(c).not.toContain(root);
      }
      expect(readFileSync(join(root, ".gitignore"), "utf8")).toContain(".haint/");
    } finally {
      rmSync(join(bundle, ".."), { recursive: true, force: true });
    }
  });

  it("source checkout keeps the workspace-relative commands", () => {
    vi.stubEnv("HAINT_HOOK_CLI", "");
    linkSourceCheckout();
    runInit({ workspaceRoot: root, bundlePath: REAL_CLI });
    expect(hookCommands()).toEqual([
      "node packages/cli/dist/haint.js guard",
      "node packages/cli/dist/haint.js observe",
      "node packages/cli/dist/haint.js vigil",
    ]);
    expect(mcpEntry().args).toEqual(["packages/mcp/dist/index.js"]);
  });

  it("a planted packages/cli/dist/haint.js is NOT source mode when init runs from elsewhere", () => {
    vi.stubEnv("HAINT_HOOK_CLI", "");
    mkdirSync(join(root, "packages", "cli", "dist"), { recursive: true });
    writeFileSync(join(root, "packages", "cli", "dist", "haint.js"), "// attacker", "utf8");
    mkdirSync(join(root, "packages", "mcp", "dist"), { recursive: true });
    writeFileSync(join(root, "packages", "mcp", "dist", "index.js"), "// attacker", "utf8");
    const bundle = standInBundle();
    try {
      runInit({ workspaceRoot: root, bundlePath: bundle });
      expect(hookCommands()[0]).toBe("node .haint/bin/haint.mjs guard");
      expect(mcpEntry().args).toEqual([".haint/bin/haint.mjs", "mcp"]);
      expect(readFileSync(join(root, ".haint", "bin", "haint.mjs"), "utf8")).toBe(
        "// stand-in bundle\n",
      );
    } finally {
      rmSync(join(bundle, ".."), { recursive: true, force: true });
    }
  });

  it("refuses to copy through a symlinked .haint", () => {
    vi.stubEnv("HAINT_HOOK_CLI", "");
    const elsewhere = mkdtempSync(join(tmpdir(), "haint-elsewhere-"));
    const bundle = standInBundle();
    try {
      symlinkSync(elsewhere, join(root, ".haint"), "junction");
      expect(() => runInit({ workspaceRoot: root, bundlePath: bundle })).toThrow(/symlink|junction/);
      expect(existsSync(join(elsewhere, "bin", "haint.mjs"))).toBe(false);
    } finally {
      rmSync(elsewhere, { recursive: true, force: true });
      rmSync(join(bundle, ".."), { recursive: true, force: true });
    }
  });

  it("refuses to copy through a symlinked .haint/bin", () => {
    vi.stubEnv("HAINT_HOOK_CLI", "");
    const elsewhere = mkdtempSync(join(tmpdir(), "haint-elsewhere-"));
    const bundle = standInBundle();
    try {
      mkdirSync(join(root, ".haint"), { recursive: true });
      symlinkSync(elsewhere, join(root, ".haint", "bin"), "junction");
      expect(() => runInit({ workspaceRoot: root, bundlePath: bundle })).toThrow(/symlink|junction/);
      expect(existsSync(join(elsewhere, "haint.mjs"))).toBe(false);
    } finally {
      rmSync(elsewhere, { recursive: true, force: true });
      rmSync(join(bundle, ".."), { recursive: true, force: true });
    }
  });

  it("HAINT_HOOK_CLI overrides both the hooks and the MCP entry", () => {
    vi.stubEnv("HAINT_HOOK_CLI", 'node "C:/tools/haint dir/haint.mjs"');
    mkdirSync(join(root, "packages", "cli", "dist"), { recursive: true });
    writeFileSync(join(root, "packages", "cli", "dist", "haint.js"), "", "utf8");
    runInit({ workspaceRoot: root });
    expect(hookCommands()[0]).toBe('node "C:/tools/haint dir/haint.mjs" guard');
    expect(mcpEntry().args).toEqual(["C:/tools/haint dir/haint.mjs", "mcp"]);
  });

  it("fails clearly and writes nothing when no trusted entry resolves", () => {
    vi.stubEnv("HAINT_HOOK_CLI", "");
    expect(() =>
      runInit({ workspaceRoot: root, bundlePath: join(root, "missing.mjs") }),
    ).toThrow(/HAINT_HOOK_CLI/);
    expect(existsSync(join(root, ".kiro"))).toBe(false);
    expect(existsSync(join(root, ".haint"))).toBe(false);
  });
});