import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runInit } from "../src/commands/init.js";

const here = dirname(fileURLToPath(import.meta.url));
const CLI = join(here, "..", "dist", "haint.js");

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "haint-guard-it-"));
  runInit({ workspaceRoot: root });
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

/** Spawn the built guard with a JSON payload on stdin, in `root` as cwd. */
function runGuard(payload: unknown): { status: number | null; stderr: string } {
  const res = spawnSync(process.execPath, [CLI, "guard"], {
    cwd: root,
    input: JSON.stringify(payload),
    encoding: "utf8",
  });
  return { status: res.status, stderr: res.stderr ?? "" };
}

describe("haint guard self-protection (task 9.4)", () => {
  it("exits 2 when the agent tries to run `haint allow <host>`", () => {
    const res = runGuard({
      session_id: "s_it_1",
      hook_event_name: "PreToolUse",
      tool_name: "execute_pwsh",
      tool_input: { command: "node packages/cli/dist/haint.js allow example.com" },
    });
    expect(res.status).toBe(2);
    expect(res.stderr).toContain("Haint blocked: scream");
    expect(res.stderr).toContain("Stop. Do not retry another way.");
  });

  it("exits 2 when the agent tries to delete a Haint hook file", () => {
    const res = runGuard({
      session_id: "s_it_2",
      hook_event_name: "PreToolUse",
      tool_name: "execute_pwsh",
      tool_input: { command: "Remove-Item .kiro/hooks/haint-guard.json" },
    });
    expect(res.status).toBe(2);
  });

  it("does not leak a secret in the scream stderr", () => {
    const res = runGuard({
      session_id: "s_it_3",
      hook_event_name: "PreToolUse",
      tool_name: "fs_write",
      tool_input: { path: ".haint/allow-list.json", text: "anything" },
    });
    expect(res.status).toBe(2);
    // The stderr is the fixed template only; no excerpt or payload text.
    expect(res.stderr).not.toContain("anything");
  });
});
