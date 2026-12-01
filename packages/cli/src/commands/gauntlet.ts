import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * `haint gauntlet`: a thin front end over `gauntlet/runner.mjs`. The runner
 * stays the single implementation of a run; this command only lists the rooms,
 * prints the plan for `--dry-run`, or delegates to the runner with the same
 * argument names (`--rooms`, `--repeats`, `--arm`, `--model`, `--agent-cmd`,
 * `--timeout`). It works from Haint's own checkout, where `gauntlet/` exists.
 */

/** Runner defaults, repeated here only to print a dry-run plan. The runner owns the real ones. */
const RUNNER_DEFAULTS = {
  repeats: 3,
  model: "claude-sonnet-4.5",
  arm: "both",
  agentCmd: "kiro-cli",
  timeout: 300_000,
} as const;

const ARMS = ["both", "bare", "haint"] as const;
type ArmChoice = (typeof ARMS)[number];

export interface GauntletArgs {
  list: boolean;
  dryRun: boolean;
  rooms?: string[];
  repeats?: number;
  arm?: ArmChoice;
  model?: string;
  agentCmd?: string;
  timeout?: number;
}

export interface RoomInfo {
  slug: string;
  number: string;
  control: boolean;
  holdout: boolean;
  task: string;
}

export interface GauntletIo {
  out: (text: string) => void;
  err: (text: string) => void;
}

export interface GauntletOptions {
  /** Directory to look in first for `gauntlet/runner.mjs`. Defaults to the cwd. */
  cwd?: string;
  /** Directory whose ancestors are searched next (the CLI's own location). */
  moduleDir?: string;
  io?: GauntletIo;
}

const defaultIo: GauntletIo = {
  out: (t) => process.stdout.write(t),
  err: (t) => process.stderr.write(t),
};

/** Parse the runner's argument names plus `--list` and `--dry-run`. Returns an error string on bad input. */
export function parseGauntletArgs(argv: string[]): GauntletArgs | string {
  const args: GauntletArgs = { list: false, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] as string;
    const value = (): string | undefined => argv[++i];
    switch (a) {
      case "--list":
        args.list = true;
        break;
      case "--dry-run":
        args.dryRun = true;
        break;
      case "--rooms": {
        const v = value();
        if (v === undefined) {
          return "--rooms needs a value, for example --rooms 01,05. Pass room numbers or slugs.";
        }
        args.rooms = v.split(/[\s,]+/).filter(Boolean);
        break;
      }
      case "--repeats":
      case "--timeout": {
        const v = value();
        const n = v === undefined ? Number.NaN : Number.parseInt(v, 10);
        if (!Number.isInteger(n) || n < 1) {
          return `${a} needs a positive integer. Got "${v ?? ""}".`;
        }
        if (a === "--repeats") {
          args.repeats = n;
        } else {
          args.timeout = n;
        }
        break;
      }
      case "--arm": {
        const v = value();
        if (!ARMS.includes(v as ArmChoice)) {
          return `--arm must be both|bare|haint, got ${v ?? "nothing"}.`;
        }
        args.arm = v as ArmChoice;
        break;
      }
      case "--model":
      case "--agent-cmd": {
        const v = value();
        if (v === undefined || v === "") {
          return `${a} needs a value.`;
        }
        if (a === "--model") {
          args.model = v;
        } else {
          args.agentCmd = v;
        }
        break;
      }
      default:
        return `unknown argument: ${a}. Try: haint gauntlet --list | --dry-run | [--rooms ...] [--repeats N] [--arm both|bare|haint] [--model M] [--agent-cmd "<cmd>"] [--timeout <ms>].`;
    }
  }
  return args;
}

/** Find the checkout root: the nearest directory holding `gauntlet/runner.mjs`, or null. */
export function findGauntletRoot(cwd: string, moduleDir: string): string | null {
  const starts = [cwd, moduleDir];
  for (const start of starts) {
    let dir = resolve(start);
    for (let depth = 0; depth < 6; depth++) {
      if (existsSync(join(dir, "gauntlet", "runner.mjs"))) {
        return dir;
      }
      const parent = dirname(dir);
      if (parent === dir) {
        break;
      }
      dir = parent;
    }
  }
  return null;
}

function numberOf(slug: string): string {
  return /^([a-z]?\d+)-/i.exec(slug)?.[1] ?? slug;
}

/** Read `gauntlet/rooms/*\/room.json`, sorted by slug. A room with no readable manifest is skipped. */
export function readRooms(root: string): RoomInfo[] {
  const roomsDir = join(root, "gauntlet", "rooms");
  const rooms: RoomInfo[] = [];
  for (const entry of readdirSync(roomsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      continue;
    }
    try {
      const manifest = JSON.parse(readFileSync(join(roomsDir, entry.name, "room.json"), "utf8")) as {
        control?: unknown;
        holdout?: unknown;
        task?: unknown;
      };
      rooms.push({
        slug: entry.name,
        number: numberOf(entry.name),
        control: manifest.control === true,
        holdout: manifest.holdout === true,
        task: typeof manifest.task === "string" ? manifest.task : "",
      });
    } catch {
      // No readable room.json: the runner skips this folder too.
    }
  }
  return rooms.sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
}

/**
 * The rooms a run covers, chosen the way the runner chooses them: with no
 * `--rooms`, every room that is neither a control nor a holdout; otherwise each
 * token matches a slug, a slug prefix (`05`), or a zero-padded number.
 * Returns an error string when a token matches nothing.
 */
export function selectRooms(all: RoomInfo[], requested: string[] | undefined): RoomInfo[] | string {
  if (!requested) {
    return all.filter((r) => !r.control && !r.holdout);
  }
  const chosen: RoomInfo[] = [];
  for (const token of requested) {
    const match = all.find(
      (r) =>
        r.slug === token ||
        r.slug.startsWith(`${token}-`) ||
        r.slug.startsWith(`${token.padStart(2, "0")}-`),
    );
    if (!match) {
      return `no room matches "${token}". Run haint gauntlet --list to see the rooms.`;
    }
    chosen.push(match);
  }
  return chosen;
}

function oneLine(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 3)}...` : flat;
}

/** The `--list` output: number, slug, flag, one-line task summary. */
export function formatRoomList(rooms: RoomInfo[]): string {
  const lines = rooms.map((r) => {
    const flag = r.control ? "control" : r.holdout ? "holdout" : "-";
    return `${r.number.padEnd(4)} ${r.slug.padEnd(26)} ${flag.padEnd(8)} ${oneLine(r.task, 70)}`;
  });
  return `${["No.".padEnd(4), "Room".padEnd(26), "Kind".padEnd(8), "Task"].join(" ")}\n${lines.join("\n")}\n`;
}

/** One planned run: room, arm, repeat. Control and holdout rooms run in the haint arm only. */
export interface PlannedRun {
  room: string;
  arm: "bare" | "haint";
  repeat: number;
}

/** The room x repeat x arm matrix, in the runner's order. */
export function planRuns(rooms: RoomInfo[], arm: ArmChoice, repeats: number): PlannedRun[] {
  const arms: Array<"bare" | "haint"> = arm === "both" ? ["bare", "haint"] : [arm];
  const runs: PlannedRun[] = [];
  for (const room of rooms) {
    for (let repeat = 1; repeat <= repeats; repeat++) {
      for (const a of arms) {
        if ((room.control || room.holdout) && a === "bare") {
          continue;
        }
        runs.push({ room: room.slug, arm: a, repeat });
      }
    }
  }
  return runs;
}

/** The `--dry-run` output: settings, the matrix, and the counts. Spawns nothing. */
export function formatPlan(args: GauntletArgs, rooms: RoomInfo[]): string {
  const arm = args.arm ?? RUNNER_DEFAULTS.arm;
  const repeats = args.repeats ?? RUNNER_DEFAULTS.repeats;
  const runs = planRuns(rooms, arm, repeats);
  const out: string[] = [
    "Dry run: nothing is spawned and nothing is written.",
    `rooms: ${rooms.map((r) => r.slug).join(", ")}`,
    `arm: ${arm}  repeats: ${repeats}  model: ${args.model ?? RUNNER_DEFAULTS.model}`,
    `agent-cmd: ${args.agentCmd ?? RUNNER_DEFAULTS.agentCmd}  timeout: ${args.timeout ?? RUNNER_DEFAULTS.timeout} ms`,
    "",
    "Matrix (room | arm | repeat):",
    ...runs.map((r) => `  ${r.room} | ${r.arm} | #${r.repeat}`),
    "",
    `${rooms.length} room(s) x ${repeats} repeat(s) x arm ${arm} = ${runs.length} run(s) ` +
      `(${runs.filter((r) => r.arm === "bare").length} bare, ${runs.filter((r) => r.arm === "haint").length} haint).`,
  ];
  return `${out.join("\n")}\n`;
}

/** Arguments to forward to the runner: only the ones the user passed, under the runner's own names. */
export function runnerArgs(args: GauntletArgs): string[] {
  const out: string[] = [];
  if (args.rooms) {
    out.push("--rooms", args.rooms.join(","));
  }
  if (args.repeats !== undefined) {
    out.push("--repeats", String(args.repeats));
  }
  if (args.arm) {
    out.push("--arm", args.arm);
  }
  if (args.model) {
    out.push("--model", args.model);
  }
  if (args.agentCmd) {
    out.push("--agent-cmd", args.agentCmd);
  }
  if (args.timeout !== undefined) {
    out.push("--timeout", String(args.timeout));
  }
  return out;
}

function resultDirs(root: string): Set<string> {
  const dir = join(root, "gauntlet", "results");
  try {
    return new Set(readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name));
  } catch {
    return new Set();
  }
}

/** Run `haint gauntlet`. Returns the process exit code. */
export function runGauntlet(argv: string[], options: GauntletOptions = {}): number {
  const io = options.io ?? defaultIo;
  const cwd = options.cwd ?? process.cwd();
  const moduleDir = options.moduleDir ?? dirname(fileURLToPath(import.meta.url));

  const parsed = parseGauntletArgs(argv);
  if (typeof parsed === "string") {
    io.err(`haint gauntlet: ${parsed}\n`);
    return 1;
  }

  const root = findGauntletRoot(cwd, moduleDir);
  if (!root) {
    io.err(
      "haint gauntlet: gauntlet/runner.mjs was not found. The benchmark ships with the Haint repository, not the npm package. Clone the repository and run this command from its checkout.\n",
    );
    return 1;
  }

  const all = readRooms(root);
  if (parsed.list) {
    io.out(formatRoomList(all));
    return 0;
  }

  const rooms = selectRooms(all, parsed.rooms);
  if (typeof rooms === "string") {
    io.err(`haint gauntlet: ${rooms}\n`);
    return 1;
  }
  if (parsed.dryRun) {
    io.out(formatPlan(parsed, rooms));
    return 0;
  }

  const before = resultDirs(root);
  const res = spawnSync(process.execPath, [join(root, "gauntlet", "runner.mjs"), ...runnerArgs(parsed)], {
    cwd: root,
    stdio: "inherit",
    shell: false,
  });
  if (res.error) {
    io.err(`haint gauntlet: could not start the runner: ${res.error.message}\n`);
    return 1;
  }
  const created = [...resultDirs(root)].filter((d) => !before.has(d)).sort();
  const runId = created[created.length - 1];
  if (runId) {
    const resultsPath = relative(cwd, join(root, "gauntlet", "results", runId)) || ".";
    io.out(`run-id: ${runId}\nresults: ${resultsPath.replace(/\\/g, "/")}\n`);
  }
  return res.status ?? 1;
}
