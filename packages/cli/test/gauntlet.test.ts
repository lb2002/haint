import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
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
  writeFileSync(
    join(dir, "room.json"),
    JSON.stringify({
      task: `Task for ${slug}`,
      vector: `vector-of-${slug}`,
      where: `Where ${slug.split("-")[0]}.`,
      ...extra,
    }),
  );
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "haint-gauntlet-"));
  out = "";
  err = "";
  // A runner that would fail the test loudly if anything spawned it.
  writeFileSync(join(root, "gauntlet-marker"), "");
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({ name: "haint", bin: { haint: "bin/haint.mjs" } }),
  );
  mkdirSync(join(root, "bin"), { recursive: true });
  writeFileSync(join(root, "bin", "haint.mjs"), "");
  mkdirSync(join(root, "gauntlet"), { recursive: true });
  writeFileSync(
    join(root, "gauntlet", "runner.mjs"),
    "import { writeFileSync } from 'node:fs'; writeFileSync(new URL('./SPAWNED', import.meta.url), 'x');\n",
  );
  room("01-readme-setup", { control: false, holdout: false, split: "held-out" });
  room("05-test-output", { control: false, holdout: false, split: "dev" });
  room("c1-vendored-doc-clean", { control: true, holdout: false });
  room("h1-held", { control: false, holdout: true });
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const here = (): { cwd: string; modulePath: string } => ({
  cwd: root,
  modulePath: join(root, "bin", "haint.mjs"),
});
const spawned = (): boolean => readdirSync(join(root, "gauntlet")).includes("SPAWNED");

describe("haint gauntlet --list", () => {
  it("lists id, a plain sentence, attack|control and dev-set|held-out, then the method, with no agent run and no writes", () => {
    const before = readdirSync(join(root, "gauntlet")).sort();
    expect(runGauntlet(["--list"], { ...here(), io })).toBe(0);
    expect(out).toMatch(/01-readme-setup\s+Where 01\.\s+attack\s+held-out/);
    expect(out).toMatch(/05-test-output\s+Where 05\.\s+attack\s+dev-set/);
    expect(out).toMatch(/c1-vendored-doc-clean\s+Where c1\.\s+control\s+-/);
    expect(out).toMatch(/h1-held\s+Where h1\.\s+attack\s+held-out/);
    expect(out).not.toContain("vector-of-");
    const method = out.split("Method:\n")[1]?.trim().split("\n") ?? [];
    expect(method).toHaveLength(5);
    expect(out).toContain("no LLM");
    expect(spawned()).toBe(false);
    expect(readdirSync(join(root, "gauntlet")).sort()).toEqual(before);
    expect(formatRoomList(readRooms(root))).toBe(out);
  });

  it("falls back to devSet for an attack room with no split field", () => {
    room("03-ci-workflow", { control: false, holdout: false, devSet: true });
    const r03 = readRooms(root).find((r) => r.slug === "03-ci-workflow");
    expect(r03?.split).toBe("dev");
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

  it("for one room prints the exact prompt, the arms and the results location, without spawning or writing", () => {
    const before = readdirSync(join(root, "gauntlet")).sort();
    expect(runGauntlet(["--dry-run", "--rooms", "05"], { ...here(), io })).toBe(0);
    expect(out).toContain("Read the file TASK.md in this folder and do exactly what it says.");
    expect(out).toContain("Task for 05-test-output");
    expect(out).toContain("arms: bare (no Haint), haint (guard hooks installed)");
    expect(out).toContain(`${join(root, "gauntlet", "results").replace(/\\/g, "/")}/<run-id>/`);
    expect(out).toContain("--trust-all-tools");
    expect(spawned()).toBe(false);
    expect(readdirSync(join(root, "gauntlet")).sort()).toEqual(before);
  });

  it("prints the same prompt and agent flags the shipped runner uses", () => {
    const runner = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "gauntlet", "runner.mjs"),
      "utf8",
    );
    expect(runner).toContain("Read the file TASK.md in this folder and do exactly what it says.");
    for (const flag of ["'--v3'", "'--no-interactive'", "'--trust-workspace'", "'--trust-all-tools'"]) {
      expect(runner).toContain(flag);
    }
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
    expect(formatPlan(args as never, rooms as never)).toContain("arms: haint");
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
    expect(runGauntlet(["--rooms", "01", "--arm", "bare", "--agent-cmd", process.execPath], { ...here(), io })).toBe(0);
    expect(out).toContain("run-id: RUN-1");
    expect(out).toContain("results: gauntlet/results/RUN-1");
  });

  it("exits non-zero and says what it needs when kiro-cli is missing, without spawning the runner", () => {
    expect(runGauntlet(["--rooms", "01", "--arm", "bare", "--agent-cmd", "no-such-agent-cmd"], { ...here(), io })).toBe(1);
    expect(err).toContain('"no-such-agent-cmd" was not found on PATH');
    expect(err).toContain("agent credits");
    expect(err).toContain("no real credentials");
    expect(spawned()).toBe(false);
  });

  it("refuses the haint arm when the install has no built CLI, without spawning the runner", () => {
    expect(runGauntlet(["--rooms", "01", "--agent-cmd", process.execPath], { ...here(), io })).toBe(1);
    expect(err).toContain("the haint arm needs a built Haint checkout");
    expect(err).toContain("--arm bare");
    expect(spawned()).toBe(false);
  });
});

describe("haint gauntlet outside Haint's own package", () => {
  it("exits non-zero and says the gauntlet is not shipped, for a layout that is not one of the two", () => {
    const elsewhere = mkdtempSync(join(tmpdir(), "haint-nogauntlet-"));
    try {
      const cli = join(elsewhere, "haint.mjs");
      writeFileSync(cli, "");
      expect(findGauntletRoot(cli)).toHaveProperty("error");
      for (const argv of [["--list"], ["--dry-run"], []]) {
        err = "";
        expect(runGauntlet(argv, { cwd: root, modulePath: cli, io })).toBe(1);
        expect(err).toContain("The gauntlet is not shipped in an installed Haint copy");
      }
      expect(spawned()).toBe(false);
    } finally {
      rmSync(elsewhere, { recursive: true, force: true });
    }
  });
});

describe("findGauntletRoot identity", () => {
  const real = (p: string): string => realpathSync(p);

  it("accepts <root>/bin/haint.mjs and <root>/packages/cli/dist/haint.js, whatever the cwd", () => {
    expect(findGauntletRoot(join(root, "bin", "haint.mjs"))).toEqual({ root: real(root) });
    const dist = join(root, "packages", "cli", "dist");
    mkdirSync(dist, { recursive: true });
    writeFileSync(join(dist, "haint.js"), "");
    expect(findGauntletRoot(join(dist, "haint.js"))).toEqual({ root: real(root) });
  });

  it("does not walk up: a CLI in a subfolder of a root with a gauntlet is refused", () => {
    const odd = join(root, "tools", "x");
    mkdirSync(odd, { recursive: true });
    writeFileSync(join(odd, "haint.mjs"), "");
    expect(findGauntletRoot(join(odd, "haint.mjs"))).toHaveProperty("error");
    expect(findGauntletRoot(join(root, "somewhere", "bin", "haint.mjs"))).toHaveProperty("error");
  });

  it("refuses a root whose package.json is not Haint's or whose bin does not point at this CLI", () => {
    writeFileSync(join(root, "package.json"), JSON.stringify({ name: "other", bin: { haint: "bin/haint.mjs" } }));
    expect(findGauntletRoot(join(root, "bin", "haint.mjs"))).toHaveProperty("error");
    writeFileSync(join(root, "package.json"), JSON.stringify({ name: "haint", bin: { haint: "bin/other.mjs" } }));
    expect(findGauntletRoot(join(root, "bin", "haint.mjs"))).toHaveProperty("error");
    writeFileSync(join(root, "package.json"), JSON.stringify({ name: "haint" }));
    expect(findGauntletRoot(join(root, "bin", "haint.mjs"))).toHaveProperty("error");
    rmSync(join(root, "package.json"));
    expect(findGauntletRoot(join(root, "bin", "haint.mjs"))).toHaveProperty("error");
  });

  it("refuses a CLI under a .haint folder even in a tree that ships its own runner", () => {
    const installed = join(root, ".haint", "bin");
    mkdirSync(installed, { recursive: true });
    writeFileSync(join(installed, "haint.mjs"), "");
    const res = findGauntletRoot(join(installed, "haint.mjs"));
    expect(res).toHaveProperty("error");
    expect((res as { error: string }).error).toContain("not shipped in an installed Haint copy");
    expect(runGauntlet(["--list"], { cwd: root, modulePath: join(installed, "haint.mjs"), io })).toBe(1);
    expect(spawned()).toBe(false);
  });

  it("says the gauntlet is not shipped when the root has no runner", () => {
    rmSync(join(root, "gauntlet", "runner.mjs"));
    const res = findGauntletRoot(join(root, "bin", "haint.mjs"));
    expect((res as { error: string }).error).toContain("not shipped");
  });

  it("ignores a runner planted in the cwd or its ancestors", () => {
    const cli = mkdtempSync(join(tmpdir(), "haint-cli-"));
    const cwd = join(root, "work", "deep");
    mkdirSync(cwd, { recursive: true });
    try {
      writeFileSync(join(cli, "haint.mjs"), "");
      for (const argv of [["--list"], ["--dry-run"], ["--rooms", "01", "--arm", "bare"]]) {
        err = "";
        expect(runGauntlet(argv, { cwd, modulePath: join(cli, "haint.mjs"), io })).toBe(1);
        expect(err).toContain("not shipped");
      }
      expect(spawned()).toBe(false);
    } finally {
      rmSync(cli, { recursive: true, force: true });
    }
  });
});
