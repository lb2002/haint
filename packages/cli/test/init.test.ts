import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Registry } from "@haint/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runInit } from "../src/commands/init.js";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "haint-init-"));
});

afterEach(() => {
  vi.unstubAllEnvs();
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
    vi.stubEnv("HAINT_HOOK_CLI", "");
    vi.stubEnv("HAINT_SOURCE_MODE", "1");
    runInit({ workspaceRoot: root });
    for (const f of ["haint-guard.json", "haint-observe.json", "haint-vigil.json"]) {
      expect(readFileSync(join(root, ".kiro", "hooks", f), "utf8")).toContain("command");
    }
    const mcp = JSON.parse(readFileSync(join(root, ".kiro", "settings", "mcp.json"), "utf8"));
    expect(mcp.mcpServers.haint.args).toContain("packages/mcp/dist/index.js");
  });

  it("writes the UserPromptSubmit watch hook by default with a 5 s timeout", () => {
    runInit({ workspaceRoot: root });
    const hook = JSON.parse(
      readFileSync(join(root, ".kiro", "hooks", "haint-watch.json"), "utf8"),
    ).hooks[0];
    expect(hook.trigger).toBe("UserPromptSubmit");
    expect(hook.action.command).toMatch(/ watch$/);
    expect(hook.timeout).toBe(5);
  });

  it("writes the SubagentStop hook by default with a 5 s timeout", () => {
    runInit({ workspaceRoot: root });
    const hook = JSON.parse(
      readFileSync(join(root, ".kiro", "hooks", "haint-subagent-stop.json"), "utf8"),
    ).hooks[0];
    expect(hook.trigger).toBe("SubagentStop");
    expect(hook.action.command).toMatch(/ vigil --subagent$/);
    expect(hook.timeout).toBe(5);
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

  it("HAINT_SOURCE_MODE=1 keeps the workspace-relative commands", () => {
    vi.stubEnv("HAINT_HOOK_CLI", "");
    vi.stubEnv("HAINT_SOURCE_MODE", "1");
    runInit({ workspaceRoot: root });
    expect(hookCommands()).toEqual([
      "node packages/cli/dist/haint.js guard",
      "node packages/cli/dist/haint.js observe",
      "node packages/cli/dist/haint.js vigil",
    ]);
    expect(mcpEntry().args).toEqual(["packages/mcp/dist/index.js"]);
  });

  it("a planted packages/cli/dist/haint.js is never source mode (no file detection)", () => {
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

  it("running from a planted packages/cli/dist/haint.js refuses instead of wiring it", () => {
    vi.stubEnv("HAINT_HOOK_CLI", "");
    mkdirSync(join(root, "packages", "cli", "dist"), { recursive: true });
    const planted = join(root, "packages", "cli", "dist", "haint.js");
    writeFileSync(planted, "// attacker", "utf8");
    mkdirSync(join(root, "packages", "mcp", "dist"), { recursive: true });
    writeFileSync(join(root, "packages", "mcp", "dist", "index.js"), "// attacker", "utf8");
    expect(() => runInit({ workspaceRoot: root, bundlePath: planted })).toThrow(
      /HAINT_SOURCE_MODE|single-file bundle/,
    );
    expect(existsSync(join(root, ".kiro"))).toBe(false);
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

describe("runInit refuses to write through links (Q40)", () => {
  let elsewhere: string;
  let bundle: string;

  beforeEach(() => {
    vi.stubEnv("HAINT_HOOK_CLI", "");
    elsewhere = mkdtempSync(join(tmpdir(), "haint-elsewhere-"));
    const dir = mkdtempSync(join(tmpdir(), "haint-bundle-"));
    bundle = join(dir, "haint.mjs");
    writeFileSync(bundle, "// stand-in bundle\n", "utf8");
  });

  afterEach(() => {
    rmSync(elsewhere, { recursive: true, force: true });
    rmSync(join(bundle, ".."), { recursive: true, force: true });
  });

  const untouched = (): void => {
    expect(readdirSync(elsewhere)).toEqual([]);
    expect(existsSync(join(root, ".haint", "wards.json"))).toBe(false);
  };

  it.each([
    [".kiro (the directory)", ".kiro"],
    [".kiro/hooks", ".kiro/hooks"],
    [".kiro/settings", ".kiro/settings"],
  ])("refuses a pre-planted junction at %s", (_name, rel) => {
    mkdirSync(join(root, rel, ".."), { recursive: true });
    symlinkSync(elsewhere, join(root, rel), "junction");
    expect(() => runInit({ workspaceRoot: root, bundlePath: bundle })).toThrow(/symlink|junction/);
    untouched();
  });

  it("refuses a pre-planted junction at mcp.json", () => {
    mkdirSync(join(root, ".kiro"), { recursive: true });
    symlinkSync(elsewhere, join(root, ".kiro", "settings"), "junction");
    expect(() => runInit({ workspaceRoot: root, bundlePath: bundle })).toThrow(/symlink|junction/);
    untouched();
  });

  it("refuses a pre-planted junction at wards.json (dangling target)", () => {
    mkdirSync(join(root, ".haint"), { recursive: true });
    symlinkSync(join(elsewhere, "missing"), join(root, ".haint", "wards.json"), "junction");
    expect(() => runInit({ workspaceRoot: root, bundlePath: bundle })).toThrow(/symlink|junction/);
    untouched();
  });

  it("refuses a decoy ward path that is a link", () => {
    symlinkSync(join(elsewhere, "missing"), join(root, ".env.local"), "junction");
    expect(() => runInit({ workspaceRoot: root, bundlePath: bundle })).toThrow(/symlink|junction/);
    untouched();
    expect(existsSync(join(root, "creds"))).toBe(false);
  });

  it("refuses to overwrite an mcp.json that does not parse", () => {
    const mcpPath = join(root, ".kiro", "settings", "mcp.json");
    mkdirSync(join(root, ".kiro", "settings"), { recursive: true });
    writeFileSync(mcpPath, "{ not json", "utf8");
    expect(() => runInit({ workspaceRoot: root, bundlePath: bundle })).toThrow(/mcp\.json.*refusing/s);
    expect(readFileSync(mcpPath, "utf8")).toBe("{ not json");
    expect(existsSync(join(root, ".haint", "wards.json"))).toBe(false);
  });
});
