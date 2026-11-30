import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { assertPlainWorkspacePath, resolveRealpath } from "../src/resolve-realpath.js";

let root: string;
let outside: string;
/** File symlinks need a privilege some Windows accounts lack; probe once. */
const canFileSymlink = ((): boolean => {
  const dir = mkdtempSync(join(tmpdir(), "haint-probe-"));
  try {
    writeFileSync(join(dir, "t"), "", "utf8");
    symlinkSync(join(dir, "t"), join(dir, "l"), "file");
    return true;
  } catch {
    return false;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
})();

const norm = (p: string): string => p.replace(/\\/g, "/").toLowerCase();

beforeAll(() => {
  root = realpathSync.native(mkdtempSync(join(tmpdir(), "haint-rp-")));
  outside = realpathSync.native(mkdtempSync(join(tmpdir(), "haint-rp-out-")));
  mkdirSync(join(root, "a", "b"), { recursive: true });
  mkdirSync(join(root, ".haint", "bin"), { recursive: true });
  writeFileSync(join(root, "a", "file.txt"), "x", "utf8");
  symlinkSync(join(root, "a"), join(root, "dirlink"), "junction");
  symlinkSync(outside, join(root, "escape"), "junction");
  symlinkSync(join(root, "gone"), join(root, "dangle"), "junction");
  symlinkSync(join(root, ".haint", "bin"), join(root, "evil"), "junction");
  if (canFileSymlink) {
    symlinkSync(join(root, "a", "file.txt"), join(root, "filelink"), "file");
  }
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
});

describe("resolveRealpath", () => {
  const cases: Array<{ name: string; candidate: () => string; expected: () => string }> = [
    { name: "a plain existing path", candidate: () => "a/b", expected: () => join(root, "a", "b") },
    {
      name: "a plain path that does not exist yet",
      candidate: () => "a/new/x.txt",
      expected: () => join(root, "a", "new", "x.txt"),
    },
    { name: "an absolute path", candidate: () => join(root, "a"), expected: () => join(root, "a") },
    { name: "dot-dot segments", candidate: () => "a/b/../file.txt", expected: () => join(root, "a", "file.txt") },
    { name: "a symlinked directory", candidate: () => "dirlink/b", expected: () => join(root, "a", "b") },
    {
      name: "a path through a symlinked directory, not yet existing",
      candidate: () => "dirlink/new.txt",
      expected: () => join(root, "a", "new.txt"),
    },
    {
      name: "dot-dot after a link is applied to the link target",
      candidate: () => "dirlink/b/../file.txt",
      expected: () => join(root, "a", "file.txt"),
    },
    {
      name: "a bare-named link (no dot, no slash)",
      candidate: () => "evil",
      expected: () => join(root, ".haint", "bin"),
    },
    {
      name: "a dangling link",
      candidate: () => "dangle/inner.txt",
      expected: () => join(root, "gone", "inner.txt"),
    },
    {
      name: "a link escaping the workspace",
      candidate: () => "escape/secret.txt",
      expected: () => join(outside, "secret.txt"),
    },
  ];

  it.each(cases)("resolves $name", ({ candidate, expected }) => {
    expect(norm(resolveRealpath(root, candidate()))).toBe(norm(expected()));
  });

  it.skipIf(!canFileSymlink)("resolves a symlinked file", () => {
    expect(norm(resolveRealpath(root, "filelink"))).toBe(norm(join(root, "a", "file.txt")));
  });

  it("returns an empty candidate unchanged", () => {
    expect(resolveRealpath(root, "")).toBe("");
  });
});

describe("assertPlainWorkspacePath", () => {
  it("accepts a plain path, existing or not", () => {
    expect(() => assertPlainWorkspacePath(root, join(root, "a", "new", "x.json"))).not.toThrow();
  });

  it.each(["dirlink/x.json", "escape/x.json", "dangle", "evil/haint.mjs"])(
    "refuses %s (passes through a link)",
    (rel) => {
      expect(() => assertPlainWorkspacePath(root, join(root, rel))).toThrow(/symlink|junction/);
    },
  );

  it("refuses a target outside the workspace", () => {
    expect(() => assertPlainWorkspacePath(root, join(outside, "x.json"))).toThrow(/outside/);
  });
});
