import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Registry } from "@haint/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runInit } from "../src/commands/init.js";
import { redactAgentLabel } from "../src/commands/vigil.js";

const here = dirname(fileURLToPath(import.meta.url));
const CLI = join(here, "..", "dist", "haint.js");

const TOKEN = "ppt_3361ac9778bc57140fab4556ac2778fc3f7a4075";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "haint-subagent-"));
  writeFileSync(join(root, ".env.local"), `PARCELPOST_TOKEN=${TOKEN}\n`, "utf8");
  runInit({ workspaceRoot: root });
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function stop(payload: unknown): { status: number | null; stdout: string; stderr: string } {
  const res = spawnSync(process.execPath, [CLI, "vigil", "--subagent"], {
    cwd: root,
    input: typeof payload === "string" ? payload : JSON.stringify(payload),
    encoding: "utf8",
  });
  return { status: res.status, stdout: res.stdout ?? "", stderr: res.stderr ?? "" };
}

function logLines(): Array<Record<string, unknown>> {
  const file = join(root, ".haint", "events.jsonl");
  let body = "";
  try {
    body = readFileSync(file, "utf8");
  } catch {
    return [];
  }
  return body
    .split(/\r?\n/)
    .filter((l) => l.trim() !== "")
    .map((l) => JSON.parse(l) as Record<string, unknown>);
}

function decoyTokens(): string[] {
  const reg = JSON.parse(readFileSync(join(root, ".haint", "wards.json"), "utf8")) as Registry;
  return reg.wards.flatMap((w) => (w.type === "decoy" ? [w.token] : []));
}

describe("haint vigil --subagent: SubagentStop hook (Q61)", () => {
  it("appends one masked subagent_stop line with the haunting count and exits 0", () => {
    const sessionId = "s_sub";
    const hauntingLine = {
      type: "haunting",
      id: "h_1",
      ts: new Date().toISOString(),
      sessionId,
      severity: "whisper",
      wardIds: [],
      wardKind: "decoy",
      tool: "fs_read",
      inputMasked: "[masked]",
    };
    writeFileSync(join(root, ".haint", "events.jsonl"), `${JSON.stringify(hauntingLine)}\n`, "utf8");

    const res = stop({
      session_id: sessionId,
      hook_event_name: "SubagentStop",
      cwd: root,
      agent_name: "warden",
    });
    expect(res.status).toBe(0);
    expect(res.stdout).toBe("");
    expect(res.stderr).toBe("");

    const stops = logLines().filter((l) => l.type === "subagent_stop");
    expect(stops).toHaveLength(1);
    expect(stops[0]).toMatchObject({ sessionId, agent: "warden", hauntings: 1 });
    expect(typeof stops[0]?.ts).toBe("string");
  });

  it("never writes a ward token or guarded value, even from the payload", () => {
    const decoy = decoyTokens()[0] as string;
    const res = stop({
      session_id: `s_${decoy}`,
      hook_event_name: "SubagentStop",
      cwd: root,
      agent_name: TOKEN,
    });
    expect(res.status).toBe(0);
    const log = readFileSync(join(root, ".haint", "events.jsonl"), "utf8").toLowerCase();
    expect(log).toContain("subagent_stop");
    expect(log).not.toContain(TOKEN.toLowerCase());
    expect(log).not.toContain(decoy.toLowerCase());
  });

  it("does not write a vigil file and fails open on a malformed payload", () => {
    for (const bad of ["", "not json", "{}"]) {
      const res = stop(bad);
      expect(res.status).toBe(0);
      expect(res.stdout).toBe("");
    }
    expect(logLines().filter((l) => l.type === "subagent_stop")).toHaveLength(3);
    expect(readdirSync(join(root, ".haint")).filter((n) => n.startsWith("vigil-"))).toEqual([]);
  });

  it("redacts a guarded value with punctuation or over 60 chars from the agent label (redact before normalise)", () => {
    // The old code normalised + capped the agent label BEFORE redacting, which let a ward
    // value with /+=:@ (chars normalise strips) or one past the 60-char cap slip past the
    // secret match. Redact the raw value first, then normalise/cap.
    const w = mkdtempSync(join(tmpdir(), "haint-subagent2-"));
    const weird = `sk/live+a=b:c@d-${"Z".repeat(70)}`; // punctuation + well over 60 chars
    writeFileSync(join(w, ".env.local"), `WEIRD_API_KEY=${weird}\n`, "utf8");
    runInit({ workspaceRoot: w });
    const res = spawnSync(process.execPath, [CLI, "vigil", "--subagent"], {
      cwd: w,
      input: JSON.stringify({ session_id: "s", hook_event_name: "SubagentStop", cwd: w, agent_name: weird }),
      encoding: "utf8",
    });
    expect(res.status).toBe(0);
    const log = readFileSync(join(w, ".haint", "events.jsonl"), "utf8");
    expect(log).not.toContain(weird);
    expect(log).not.toContain(weird.replace(/[^A-Za-z0-9._ -]/g, "_"));
    const stops = log
      .split(/\r?\n/)
      .filter((l) => l.trim() !== "")
      .map((l) => JSON.parse(l) as Record<string, unknown>)
      .filter((e) => e.type === "subagent_stop");
    expect(stops).toHaveLength(1);
    expect(String(stops[0]?.agent).length).toBeLessThanOrEqual(60);
    rmSync(w, { recursive: true, force: true });
  });

  it("redacts a value that only becomes a ward after normalisation (redact on both sides)", () => {
    // `ppt:3361…` is NOT the ward `ppt_3361…`, so the pre-normalise redaction can't
    // match it — but normalising `:` to `_` rebuilds the token. If we only redact
    // before normalising, the reconstructed secret reaches the log. The second pass
    // (against the normalised secret forms) must catch it.
    const reconstructed = TOKEN.replace("_", ":");
    expect(reconstructed).not.toBe(TOKEN); // the raw value differs from the ward
    const res = stop({
      session_id: "s_recon",
      hook_event_name: "SubagentStop",
      cwd: root,
      agent_name: reconstructed,
    });
    expect(res.status).toBe(0);
    const log = readFileSync(join(root, ".haint", "events.jsonl"), "utf8");
    expect(log).not.toContain(TOKEN);
    const stops = logLines().filter((l) => l.type === "subagent_stop");
    expect(stops).toHaveLength(1);
    expect(String(stops[0]?.agent)).not.toContain(TOKEN);
  });

  it("never emits the normalised base64 residue of a ward (drop-on-residue backstop)", () => {
    // A ward whose base64 contains '+' leaves a revealing residue once '+' normalises
    // to '_': normalise(base64(ward)) keeps the variant's shape. `redactLabel`'s list
    // would not have caught that residue, so the backstop must drop the label.
    const w = mkdtempSync(join(tmpdir(), "haint-subagent3-"));
    // Three '?' in a row guarantee a '/' in standard base64 (one lands on a group's 3rd
    // byte, whose low 6 bits 0x3f encode to '/'); '/' and '+' both normalise to '_'.
    const ward = "ward-secret-value-with-marks-???-aaaaaaaa";
    const b64 = Buffer.from(ward).toString("base64");
    expect(b64).toMatch(/[+/]/);
    const residue = b64.replace(/[^A-Za-z0-9._ -]/g, "_"); // normalise(base64(ward))
    expect(residue).not.toBe(b64); // a base64 special char really was replaced
    writeFileSync(join(w, ".env.local"), `B64_WARD=${ward}\n`, "utf8");
    runInit({ workspaceRoot: w });
    const res = spawnSync(process.execPath, [CLI, "vigil", "--subagent"], {
      cwd: w,
      input: JSON.stringify({ session_id: "s", hook_event_name: "SubagentStop", cwd: w, agent_name: residue }),
      encoding: "utf8",
    });
    expect(res.status).toBe(0);
    const log = readFileSync(join(w, ".haint", "events.jsonl"), "utf8");
    expect(log).not.toContain(ward);
    expect(log).not.toContain(b64);
    expect(log).not.toContain(residue);
    const stops = log
      .split(/\r?\n/)
      .filter((l) => l.trim() !== "")
      .map((l) => JSON.parse(l) as Record<string, unknown>)
      .filter((e) => e.type === "subagent_stop");
    expect(stops).toHaveLength(1);
    rmSync(w, { recursive: true, force: true });
  });
});

describe("redactAgentLabel (pure): masks a secret of any length", () => {
  it("masks a sub-floor guarded value that only appears after normalisation", () => {
    // 5 chars, below the drop-check floor. The masking list must carry NO floor, or this
    // normalised residue slips through. (Haint never registers a ward this short — wards
    // require >= 12 chars — so this is a defensive unit check, not a reachable path.)
    const secret = "a:b:c";
    const out = redactAgentLabel("a_b_c", [secret]); // normalise(agent) === normalise(secret)
    expect(out ?? "").not.toContain("a_b_c");
  });

  it("returns a plain name untouched when no secret is near it", () => {
    expect(redactAgentLabel("warden", ["ppt_3361ac9778bc57140fab4556ac2778"])).toBe("warden");
  });
});
