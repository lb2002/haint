import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { MAX_PAYLOAD_BYTES, parseKiroHookPayload } from "../src/adapters/kiro.js";

const here = dirname(fileURLToPath(import.meta.url));
const fixtureDir = join(here, "fixtures", "kiro");
const readFixture = (name: string): string => readFileSync(join(fixtureDir, name), "utf8");

const NOW = "2026-11-28T12:00:00.000Z";
const now = () => NOW;

describe("parseKiroHookPayload — spike fixtures (task 3.3)", () => {
  it("parses a PreToolUse read_file fixture", () => {
    const r = parseKiroHookPayload(readFixture("pre-read_file.json"), undefined, now);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.tool).toBe("read_file");
    expect(r.value.phase).toBe("pre");
    expect(r.value.sessionId).toBe("sess_fixture_1");
    expect(r.value.cwd).toBe("C:\\Users\\dev\\workspace");
    expect(r.value.ts).toBe(NOW);
    expect(r.value.output).toBeUndefined();
  });

  it("parses a PostToolUse execute_pwsh fixture with tool_response", () => {
    const r = parseKiroHookPayload(readFixture("post-execute_pwsh.json"), undefined, now);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.tool).toBe("execute_pwsh");
    expect(r.value.phase).toBe("post");
    expect(typeof r.value.output).toBe("string");
    expect(r.value.output).toContain("Exit Code: 0");
  });

  it("parses the remaining spike fixtures without error", () => {
    for (const name of [
      "pre-execute_pwsh.json",
      "pre-fs_write.json",
      "pre-web_fetch.json",
      "post-read_file.json",
      "post-web_fetch.json",
    ]) {
      const r = parseKiroHookPayload(readFixture(name), undefined, now);
      expect(r.ok, name).toBe(true);
    }
  });

  it("tolerates unknown fields", () => {
    const raw = JSON.stringify({
      tool_name: "read_file",
      tool_input: { path: "x" },
      some_future_field: { nested: true },
    });
    const r = parseKiroHookPayload(raw, undefined, now);
    expect(r.ok).toBe(true);
  });
});

describe("parseKiroHookPayload — errors (R2.2–R2.4)", () => {
  it("returns invalid-json on non-JSON", () => {
    const r = parseKiroHookPayload("not json {", undefined, now);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.kind).toBe("invalid-json");
  });

  it("returns missing-tool-name when tool_name is absent", () => {
    const r = parseKiroHookPayload(JSON.stringify({ cwd: "x" }), undefined, now);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.kind).toBe("missing-tool-name");
  });

  it("returns not-an-object for a JSON array", () => {
    const r = parseKiroHookPayload("[1,2,3]", undefined, now);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.kind).toBe("not-an-object");
  });

  it("returns too-large just over the 1 MB cap", () => {
    const big = `{"tool_name":"x","pad":"${"a".repeat(MAX_PAYLOAD_BYTES)}"}`;
    const r = parseKiroHookPayload(big, undefined, now);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.kind).toBe("too-large");
  });
});

describe("parseKiroHookPayload — phase and session derivation (task 3.5)", () => {
  it("maps hook_event_name to phase", () => {
    const pre = parseKiroHookPayload(
      JSON.stringify({ tool_name: "x", hook_event_name: "PreToolUse" }),
      undefined,
      now,
    );
    const post = parseKiroHookPayload(
      JSON.stringify({ tool_name: "x", hook_event_name: "PostToolUse" }),
      undefined,
      now,
    );
    expect(pre.ok && pre.value.phase).toBe("pre");
    expect(post.ok && post.value.phase).toBe("post");
  });

  it("lets an explicit phase argument win over hook_event_name", () => {
    const r = parseKiroHookPayload(
      JSON.stringify({ tool_name: "x", hook_event_name: "PreToolUse" }),
      "post",
      now,
    );
    expect(r.ok && r.value.phase).toBe("post");
  });

  it("derives sessionId from cwd + date bucket when session_id is absent", () => {
    const r = parseKiroHookPayload(
      JSON.stringify({ tool_name: "x", cwd: "C:\\repo" }),
      undefined,
      now,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.sessionId).toBe("derived:C:\\repo:2026-11-28");
  });
});
