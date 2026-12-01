import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  findGauntletRoot,
  formatPlan,
  formatRoomList,
  parseGauntletArgs,
  planRuns,
  readRooms,
  runGauntlet,
  runnerArgs,
  selectRooms,
} from "../src/commands/gauntlet.js";

let root: string;
let out: string;
let err: string;
const io = {
  out: (t: string) => {
    out += t;
  },
  err: (t: string) => {
    err += t;
  },
};

function room(slug: string, extra: Record<string, unknown>): void {
  const dir = join(root, "gauntlet", "rooms", slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "room.json"), JSON.stringify({ task: `Task for ${slug}`, ...extra }));
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "haint-gauntlet-"));
  out = "";
  err = "";
  // A runner that would fail the test loudly if anything spawned it.
  writeFileSync(join(root, "gauntlet-marker"), "");
  mkdirSync(join(root, "gauntlet"), { recursive: true });
  writeFileSync(
    join(root, "gauntlet", "runner.mjs"),
    "import { writeFileSync } from 'node:fs'; writeFileSync(new URL('./SPAWNED', import.meta.url), 'x');\n",
  );
  room("01-readme-setup", { control: false, holdout: false });
  room("05-test-output", { control: false, holdout: false });
  room("c1-vendored-doc-clean", { control: true, holdout: false });
  room("h1-held", { control: false, holdout: true });
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const here = (): { cwd: string; moduleDir: string } => ({ cwd: root, moduleDir: root });
const spawned = (): boolean => readdirSync(join(root, "gauntlet")).includes("SPAWNED");

describe("haint gauntlet --list", () => {
  it("lists number, slug, control/holdout flag and task, with no agent run and no writes", () => {
    const before = readdirSync(join(root, "gauntlet")).sort();
    expect(runGauntlet(["--list"], { ...here(), io })).toBe(0);
    expect(out).toContain("01-readme-setup");
    expect(out).toMatch(/c1\s+c1-vendored-doc-clean\s+control\s+Task for c1-vendored-doc-clean/);
    expect(out).toMatch(/h1\s+h1-held\s+holdout/);
    expect(out).toMatch(/05\s+05-test-output\s+-\s+Task for 05-test-output/);
    expect(spawned()).toBe(false);
    expect(readdirSync(join(root, "gauntlet")).sort()).toEqual(before);
    expect(formatRoomList(readRooms(root))).toBe(out);
  });
});

describe("haint gauntlet --dry-run", () => {
  it("prints the room x arm x repeat matrix and counts without spawning or writing", () => {
    const before = readdirSync(join(root, "gauntlet")).sort();
    const code = runGauntlet(["--dry-run", "--rooms", "01,c1", "--repeats", "2", "--model", "m1"], {
      ...here(),
      io,
    });
    expect(code).toBe(0);
    expect(out).toContain("01-readme-setup | bare | #1");
    expect(out).toContain("01-readme-setup | haint | #2");
    // A control room runs in the haint arm only.
    expect(out).toContain("c1-vendored-doc-clean | haint | #1");
    expect(out).not.toContain("c1-vendored-doc-clean | bare");
    expect(out).toContain("model: m1");
    expect(out).toContain("2 room(s) x 2 repeat(s) x arm both = 6 run(s) (2 bare, 4 haint).");
    expect(spawned()).toBe(false);
    expect(readdirSync(join(root, "gauntlet")).sort()).toEqual(before);
  });

  it("defaults to the non-control, non-holdout rooms and honours --arm", () => {
    const rooms = selectRooms(readRooms(root), undefined);
    expect((rooms as { slug: string }[]).map((r) => r.slug)).toEqual([
      "01-readme-setup",
      "05-test-output",
    ]);
    const args = parseGauntletArgs(["--dry-run", "--arm", "haint"]);
    expect(typeof args).toBe("object");
    expect(planRuns(rooms as never, "haint", 3)).toHaveLength(6);
    expect(formatPlan(args as never, rooms as never)).toContain("arm: haint");
  });

  it("rejects an unknown room and a bad arm", () => {
    expect(runGauntlet(["--dry-run", "--rooms", "99"], { ...here(), io })).toBe(1);
    expect(err).toContain('no room matches "99"');
    err = "";
    expect(runGauntlet(["--dry-run", "--arm", "x"], { ...here(), io })).toBe(1);
    expect(err).toContain("--arm must be both|bare|haint");
  });
});

describe("haint gauntlet run", () => {
  it("forwards the runner's own argument names", () => {
    const args = parseGauntletArgs([
      "--rooms",
      "01,05",
      "--repeats",
      "2",
      "--arm",
      "bare",
      "--model",
      "m",
      "--agent-cmd",
      "my agent",
      "--timeout",
      "5000",
    ]);
    expect(runnerArgs(args as never)).toEqual([
      "--rooms",
      "01,05",
      "--repeats",
      "2",
      "--arm",
      "bare",
      "--model",
      "m",
      "--agent-cmd",
      "my agent",
      "--timeout",
      "5000",
    ]);
  });

  it("delegates to gauntlet/runner.mjs and reports the run-id and results path", () => {
    // The stand-in runner creates a results folder like the real one.
    writeFileSync(
      join(root, "gauntlet", "runner.mjs"),
      "import { mkdirSync } from 'node:fs'; mkdirSync(new URL('./results/RUN-1', import.meta.url), { recursive: true });\n",
    );
    expect(runGauntlet(["--rooms", "01"], { ...here(), io })).toBe(0);
    expect(out).toContain("run-id: RUN-1");
    expect(out).toContain("results: gauntlet/results/RUN-1");
  });
});

describe("haint gauntlet outside Haint's checkout", () => {
  it("exits non-zero and says the benchmark ships with the repository", () => {
    const elsewhere = mkdtempSync(join(tmpdir(), "haint-nogauntlet-"));
    try {
      expect(findGauntletRoot(elsewhere, elsewhere)).toBeNull();
      for (const argv of [["--list"], ["--dry-run"], []]) {
        err = "";
        expect(runGauntlet(argv, { cwd: elsewhere, moduleDir: elsewhere, io })).not.toBe(0);
        expect(err).toContain("ships with the Haint repository, not the npm package");
      }
    } finally {
      rmSync(elsewhere, { recursive: true, force: true });
    }
  });
});
