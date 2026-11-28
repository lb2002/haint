import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runAllow } from "../src/commands/allow.js";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "haint-allow-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function readAllowList(): { version: number; hosts: string[] } {
  return JSON.parse(readFileSync(join(root, ".haint", "allow-list.json"), "utf8"));
}

describe("haint allow (task 10.3)", () => {
  it("adds a host to .haint/allow-list.json", () => {
    const r = runAllow(root, "api.mycompany.internal", { interactive: true, yes: false });
    expect(r.added).toBe(true);
    expect(readAllowList().hosts).toEqual(["api.mycompany.internal"]);
  });

  it("normalises scheme, port, and casing to an exact host", () => {
    runAllow(root, "HTTPS://API.Example.COM:8443/path", { interactive: true, yes: false });
    expect(readAllowList().hosts).toEqual(["api.example.com"]);
  });

  it("is idempotent for a host already present", () => {
    runAllow(root, "example.com", { interactive: true, yes: false });
    const second = runAllow(root, "example.com", { interactive: true, yes: false });
    expect(second.added).toBe(false);
    expect(readAllowList().hosts).toEqual(["example.com"]);
  });

  it("rejects a missing host argument", () => {
    const r = runAllow(root, undefined, { interactive: true, yes: false });
    expect(r.added).toBe(false);
    expect(r.host).toBe("");
  });
});

describe("haint allow defense in depth (Q15c step 5)", () => {
  it("refuses when stdin is not a TTY and --yes is absent", () => {
    const r = runAllow(root, "example.net", { interactive: false, yes: false });
    expect(r.added).toBe(false);
    expect(r.host).toBe("");
    expect(r.message).toMatch(/refusing to run non-interactively/);
    expect(existsSync(join(root, ".haint", "allow-list.json"))).toBe(false);
  });

  it("works non-interactively when --yes is passed", () => {
    const r = runAllow(root, "example.net", { interactive: false, yes: true });
    expect(r.added).toBe(true);
    expect(readAllowList().hosts).toEqual(["example.net"]);
  });

  it("works when stdin is an interactive TTY without --yes", () => {
    const r = runAllow(root, "example.org", { interactive: true, yes: false });
    expect(r.added).toBe(true);
    expect(readAllowList().hosts).toEqual(["example.org"]);
  });
});
