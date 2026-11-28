import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Registry } from "@haint/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runInit } from "../src/commands/init.js";

const here = dirname(fileURLToPath(import.meta.url));
const CLI = join(here, "..", "dist", "haint.js");

let root: string;

function runGuardIn(cwd: string, payload: unknown): { status: number | null; stderr: string } {
  const res = spawnSync(process.execPath, [CLI, "guard"], {
    cwd,
    input: JSON.stringify(payload),
    encoding: "utf8",
  });
  return { status: res.status, stderr: res.stderr ?? "" };
}

describe("haint guard failure mode (task 10.7, R17)", () => {
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "haint-failmode-"));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("fails open (exit 0) when the event log cannot be written for a whisper", () => {
    runInit({ workspaceRoot: root });
    const reg: Registry = JSON.parse(readFileSync(join(root, ".haint", "wards.json"), "utf8"));
    const envDecoy = reg.wards.find((w) => w.type === "decoy" && w.id === "w_env");
    if (!envDecoy || envDecoy.type !== "decoy") {
      throw new Error("expected env decoy");
    }
    // Make the event log a DIRECTORY so appending a record throws. A whisper
    // (reading the ward path) then forces logHaunting to fail before any
    // scream, exercising R17.2 (fail open, exit 0).
    mkdirSync(join(root, ".haint", "events.jsonl"), { recursive: true });
    const res = runGuardIn(root, {
      session_id: "s_fail_1",
      hook_event_name: "PreToolUse",
      tool_name: "read_file",
      tool_input: { path: envDecoy.path },
    });
    expect(res.status).toBe(0);
  });

  it("still exits 2 when a scream was determined even if logging then fails", () => {
    // `.haint` as a FILE makes logHaunting throw, but self-protection set the
    // scream before logging, so R17.3 keeps the exit code at 2.
    writeFileSync(join(root, ".haint"), "not a directory", "utf8");
    const res = runGuardIn(root, {
      session_id: "s_fail_2",
      hook_event_name: "PreToolUse",
      tool_name: "execute_pwsh",
      tool_input: { command: "node packages/cli/dist/haint.js allow evil.example" },
    });
    expect(res.status).toBe(2);
    expect(res.stderr).toContain("Haint blocked: scream");
  });

  it("never exits with a code other than 0 or 2", () => {
    const res = runGuardIn(root, { not: "a kiro payload" });
    // Missing tool_name is a tolerated adapter error -> fail open (exit 0).
    expect([0, 2]).toContain(res.status);
  });
});
