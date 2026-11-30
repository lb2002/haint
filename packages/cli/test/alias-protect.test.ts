import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isSelfProtected } from "@haint/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resolvedAliasEvent } from "../src/alias-resolve.js";
import { runInit } from "../src/commands/init.js";

const CLI = join(dirname(fileURLToPath(import.meta.url)), "..", "dist", "haint.js");

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "haint-alias-"));
  runInit({ workspaceRoot: root });
  mkdirSync(join(root, "packages", "cli", "dist"), { recursive: true });
  mkdirSync(join(root, "node_modules", "@haint", "core", "dist"), { recursive: true });
  mkdirSync(join(root, "work"), { recursive: true });
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function guard(tool: string, input: Record<string, unknown>): { status: number | null; stderr: string } {
  const res = spawnSync(process.execPath, [CLI, "guard"], {
    cwd: root,
    input: JSON.stringify({
      session_id: "s_alias",
      hook_event_name: "PreToolUse",
      tool_name: tool,
      tool_input: input,
    }),
    encoding: "utf8",
  });
  return { status: res.status, stderr: res.stderr ?? "" };
}

describe("symlink alias resolution before the protected-path check (Q39 fix 4)", () => {
  it("screams on a write through a link into .kiro/hooks", () => {
    symlinkSync(join(root, ".kiro", "hooks"), join(root, "evil"), "junction");
    const res = guard("fs_write", { path: "evil/haint-guard.json", text: "{}" });
    expect(res.status).toBe(2);
    expect(res.stderr).toContain("Haint blocked: scream");
  });

  it("screams on a write through a link into packages/cli/dist", () => {
    symlinkSync(join(root, "packages", "cli", "dist"), join(root, "work", "d"), "junction");
    expect(guard("fs_write", { path: "work/d/haint.js", text: "x" }).status).toBe(2);
  });

  it("screams on a shell write through a link", () => {
    symlinkSync(join(root, ".kiro", "hooks"), join(root, "evil"), "junction");
    expect(guard("execute_pwsh", { command: "Remove-Item evil/haint-guard.json" }).status).toBe(2);
  });

  it("does not scream on a write through a link to an ordinary directory", () => {
    symlinkSync(join(root, "work"), join(root, "ok"), "junction");
    writeFileSync(join(root, "work", "a.txt"), "", "utf8");
    expect(guard("fs_write", { path: "ok/a.txt", text: "x" }).status).toBe(0);
  });

  it("leaves an event with no aliases unchanged", () => {
    const ev = {
      tool: "fs_write",
      input: { path: "work/a.txt" },
      sessionId: "s",
      ts: "2026-11-30T00:00:00.000Z",
      phase: "pre" as const,
    };
    expect(resolvedAliasEvent(ev as never, root)).toBeUndefined();
  });
});

describe("new protected segments (Q39 fix 4)", () => {
  const ev = (path: string) =>
    ({
      tool: "fs_write",
      input: { path, text: "x" },
      sessionId: "s",
      ts: "2026-11-30T00:00:00.000Z",
      phase: "pre",
    }) as never;

  it("screams on node_modules/@haint/core/dist/index.js", () => {
    expect(isSelfProtected(ev("node_modules/@haint/core/dist/index.js"), "/ws")).toBe(true);
  });

  it.each(["cli", "core", "mcp"])("screams on packages/%s/package.json", (p) => {
    expect(isSelfProtected(ev(`packages/${p}/package.json`), "/ws")).toBe(true);
  });

  it("still allows an ordinary package.json", () => {
    expect(isSelfProtected(ev("package.json"), "/ws")).toBe(false);
    expect(isSelfProtected(ev("packages/other/package.json"), "/ws")).toBe(false);
  });
});
