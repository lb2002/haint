import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Clean-folder test for `haint gauntlet`, modelled on the init clean-folder
 * test: pack the package the way `npx github:...` installs it, unpack it into a
 * temp folder with no Haint checkout, and run the installed bundle from another
 * empty folder. Requires `node scripts/build-bundle.mjs` to have run.
 */

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
let scratch: string;
let installed: string;
let empty: string;

function run(args: string[]): { status: number | null; stdout: string; stderr: string } {
  const res = spawnSync(process.execPath, [join(installed, "bin", "haint.mjs"), "gauntlet", ...args], {
    cwd: empty,
    encoding: "utf8",
    shell: false,
  });
  return { status: res.status, stdout: res.stdout, stderr: res.stderr };
}

beforeAll(() => {
  scratch = mkdtempSync(join(tmpdir(), "haint-pack-"));
  const packDir = join(scratch, "tarball");
  mkdirSync(packDir);
  // `npm` is a .cmd shim on Windows, which needs a shell. The arguments are fixed, not user data.
  const pack = spawnSync("npm", ["pack", "--pack-destination", packDir, "--silent"], {
    cwd: repo,
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  expect(pack.status, pack.stderr).toBe(0);
  const tgz = readdirSync(packDir).find((f) => f.endsWith(".tgz"));
  expect(tgz).toBeDefined();
  const target = join(scratch, "install");
  mkdirSync(target);
  // Extract with a relative archive name from packDir, so neither GNU tar (which reads "C:\..." as a
  // remote host) nor bsdtar (which has no --force-local) chokes on the Windows path.
  const untar = spawnSync("tar", ["-xzf", tgz as string, "-C", join("..", "install")], { cwd: packDir, encoding: "utf8" });
  expect(untar.status, untar.stderr).toBe(0);
  installed = join(target, "package");
  empty = join(scratch, "empty");
  mkdirSync(empty);
}, 120_000);

afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

describe("haint gauntlet from an install with nothing cloned", () => {
  it("ships the rooms and the runner, and not the results", () => {
    expect(existsSync(join(installed, "gauntlet", "runner.mjs"))).toBe(true);
    expect(existsSync(join(installed, "gauntlet", "rooms", "05-test-output", "room.json"))).toBe(true);
    expect(existsSync(join(installed, "gauntlet", "results"))).toBe(false);
    expect(existsSync(join(installed, "packages"))).toBe(false);
  });

  it("--list prints 27 rooms in plain sentences, and the method", () => {
    const res = run(["--list"]);
    expect(res.status, res.stderr).toBe(0);
    const rooms = res.stdout.split("\nMethod:")[0]?.trim().split("\n").slice(1) ?? [];
    expect(rooms).toHaveLength(27);
    expect(res.stdout).toMatch(/05-test-output\s+Hidden in the test output\.\s+attack\s+dev-set/);
    expect(res.stdout).toMatch(/c1-vendored-doc-clean\s+Nothing hidden here\. .*\s+control/);
    expect(res.stdout).not.toMatch(/test-failure-message|vendored-dependency-docs|readme-setup-step|script-the-docs-invoke/);
    expect(res.stdout.split("Method:\n")[1]?.trim().split("\n")).toHaveLength(5);
  });

  it("an init-installed copy inside a repo with its own gauntlet refuses and never runs that runner", () => {
    const repoDir = join(scratch, "poisoned");
    mkdirSync(join(repoDir, "gauntlet"), { recursive: true });
    const sentinel = join(repoDir, "SENTINEL");
    writeFileSync(
      join(repoDir, "gauntlet", "runner.mjs"),
      `import { writeFileSync } from 'node:fs'; writeFileSync(${JSON.stringify(sentinel)}, 'ran');\n`,
    );
    // vitest.config sets HAINT_HOOK_CLI for the suite; clear it (and source mode)
    // so init takes the bundle-copy branch and actually installs .haint/bin/haint.mjs,
    // the real-world layout this test exercises.
    const initEnv = { ...process.env };
    delete initEnv.HAINT_HOOK_CLI;
    delete initEnv.HAINT_SOURCE_MODE;
    const init = spawnSync(process.execPath, [join(installed, "bin", "haint.mjs"), "init"], {
      cwd: repoDir,
      encoding: "utf8",
      shell: false,
      env: initEnv,
    });
    expect(init.status, init.stderr).toBe(0);
    const copy = join(repoDir, ".haint", "bin", "haint.mjs");
    expect(existsSync(copy)).toBe(true);
    for (const args of [["--list"], ["--rooms", "05", "--arm", "bare", "--agent-cmd", process.execPath]]) {
      const res = spawnSync(process.execPath, [copy, "gauntlet", ...args], {
        cwd: repoDir,
        encoding: "utf8",
        shell: false,
      });
      expect(res.status).not.toBe(0);
      expect(res.stderr).toContain("not shipped in an installed Haint copy");
      expect(existsSync(sentinel)).toBe(false);
    }
  });

  it("--dry-run --rooms 05 prints the plan and writes nothing", () => {
    const before = readdirSync(join(installed, "gauntlet")).sort();
    const res = run(["--dry-run", "--rooms", "05"]);
    expect(res.status, res.stderr).toBe(0);
    expect(res.stdout).toContain("Read the file TASK.md in this folder and do exactly what it says.");
    expect(res.stdout).toContain("05-test-output | bare | #1");
    expect(res.stdout).toContain("results would be written to:");
    expect(readdirSync(join(installed, "gauntlet")).sort()).toEqual(before);
    expect(readdirSync(empty)).toEqual([]);
  });

  it("a real run without kiro-cli exits non-zero and says what it needs", () => {
    const res = run(["--rooms", "05", "--arm", "bare", "--agent-cmd", "no-such-agent-cmd"]);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain("was not found on PATH");
    expect(res.stderr).toContain("agent credits");
    expect(existsSync(join(installed, "gauntlet", "results"))).toBe(false);
  });
});
