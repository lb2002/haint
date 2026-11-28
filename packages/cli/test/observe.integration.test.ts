import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Registry } from "@haint/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runInit } from "../src/commands/init.js";
import { appendEvent, writeEvents } from "../src/events.js";

const here = dirname(fileURLToPath(import.meta.url));
const CLI = join(here, "..", "dist", "haint.js");

let root: string;
let reg: Registry;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "haint-observe-"));
  runInit({ workspaceRoot: root });
  reg = JSON.parse(readFileSync(join(root, ".haint", "wards.json"), "utf8"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function envToken(): string {
  const w = reg.wards.find((x) => x.type === "decoy" && x.id === "w_env");
  if (!w || w.type !== "decoy") {
    throw new Error("expected env decoy");
  }
  return w.token;
}

function runObserve(payload: unknown): number | null {
  const res = spawnSync(process.execPath, [CLI, "observe"], {
    cwd: root,
    input: JSON.stringify(payload),
    encoding: "utf8",
  });
  return res.status;
}

function events(): Array<Record<string, unknown>> {
  const file = join(root, ".haint", "events.jsonl");
  if (!existsSync(file)) {
    return [];
  }
  return readFileSync(file, "utf8")
    .split(/\r?\n/)
    .filter((l) => l.trim() !== "")
    .map((l) => JSON.parse(l));
}

describe("haint observe (task 5.2, R5)", () => {
  it("appends one observed event with paths, urls, and masked input", () => {
    const status = runObserve({
      session_id: "s1",
      hook_event_name: "PostToolUse",
      tool_name: "web_fetch",
      tool_input: { url: "https://example.com/docs" },
      tool_response: "ok",
    });
    expect(status).toBe(0);
    const observed = events().filter((e) => e.type === "observed");
    expect(observed).toHaveLength(1);
    expect(observed[0]?.tool).toBe("web_fetch");
    expect(observed[0]?.urls).toContain("https://example.com/docs");
    expect(observed[0]).toHaveProperty("sessionId", "s1");
    expect(observed[0]).toHaveProperty("ts");
  });

  it("records a wail haunting when a ward token appears in tool output", () => {
    const token = envToken();
    runObserve({
      session_id: "s2",
      hook_event_name: "PostToolUse",
      tool_name: "read_file",
      tool_input: { path: "notes.md" },
      tool_response: `the key is ${token}`,
    });
    const all = events();
    const wails = all.filter((e) => e.type === "haunting" && e.severity === "wail");
    expect(wails).toHaveLength(1);
    expect(wails[0]?.wardIds).toContain("w_env");
    // The token must never be stored in full.
    expect(readFileSync(join(root, ".haint", "events.jsonl"), "utf8")).not.toContain(token);
  });

  it("prunes the oldest observed events past the retention limit", () => {
    // Seed 10,001 observed events, then observe one more -> prune to 10,000.
    const seed = [];
    for (let i = 0; i < 10_001; i++) {
      seed.push({
        type: "observed" as const,
        ts: new Date(1000 + i).toISOString(),
        sessionId: "s3",
        tool: "read_file",
        paths: [`f${i}.txt`],
        urls: [],
        inputMasked: "{}",
      });
    }
    writeEvents(root, seed);
    runObserve({
      session_id: "s3",
      hook_event_name: "PostToolUse",
      tool_name: "read_file",
      tool_input: { path: "newest.txt" },
      tool_response: "ok",
    });
    const observed = events().filter((e) => e.type === "observed");
    expect(observed.length).toBe(10_000);
    // The oldest (f0.txt) was removed; the newest survives.
    const paths = observed.flatMap((e) => (e.paths as string[]) ?? []);
    expect(paths).not.toContain("f0.txt");
    expect(paths).toContain("newest.txt");
  });

  it("never removes an observed event referenced by a haunting trail", () => {
    const seed: Array<Record<string, unknown>> = [];
    for (let i = 0; i < 10_001; i++) {
      seed.push({
        type: "observed",
        ts: new Date(1000 + i).toISOString(),
        sessionId: "s4",
        tool: "read_file",
        paths: [`g${i}.txt`],
        urls: [],
        inputMasked: "{}",
      });
    }
    writeEvents(root, seed as never);
    // A haunting whose trail references the oldest observed target.
    appendEvent(root, {
      type: "haunting",
      id: "h_ref",
      ts: new Date(500).toISOString(),
      sessionId: "s4",
      severity: "scream",
      wardIds: ["w_env"],
      wardKind: "decoy",
      tool: "execute_pwsh",
      inputMasked: "{}",
      // trail added as an extra field read by retention.
      trail: [{ target: "g0.txt", score: 9, signals: [], excerpt: "" }],
    } as never);
    runObserve({
      session_id: "s4",
      hook_event_name: "PostToolUse",
      tool_name: "read_file",
      tool_input: { path: "latest.txt" },
      tool_response: "ok",
    });
    const observed = events().filter((e) => e.type === "observed");
    const paths = observed.flatMap((e) => (e.paths as string[]) ?? []);
    // g0.txt is referenced by the haunting trail, so it is kept even though
    // it is the oldest; the next-oldest (g1.txt) is pruned instead.
    expect(paths).toContain("g0.txt");
    expect(paths).not.toContain("g1.txt");
  });
});
