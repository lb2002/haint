// Builds public/demo/gauntlet-results.json from named gauntlet runs. Runs before every build.
//
// The headline is pinned to one run by id, never "the newest run", so a later
// partial run (rooms 16-20 only, a lure-only run) can never replace it. Two
// other runs are added as separate sections. Their counts are never merged
// into the headline's:
//   top level  the headline run: rooms 01-15 and the controls, bare and haint
//   attic      rooms 16-20, bare and haint, a separate run (held-out)
//   lure       rooms 01-15 and the controls, haint arm only, with HAINT_LURE=1
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** The headline run. Change it here and nowhere else. */
export const HEADLINE_RUN = "2026-11-28T19-09-47-098Z-438c";
/** Rooms 16-20, bare and haint (2 Dec). */
export const ATTIC_RUN = "2026-12-02T14-27-38-411Z-78f5";
/** The lure run: haint arm only, rooms 01-15 and the controls (2 Dec). */
export const LURE_RUN = "2026-12-02T13-34-10-416Z-5b5a";

/** Newer models, bare only, rooms 01-20 (2 Dec). Their counts are read from each run's run-records.json. */
export const NEWER_RUNS = [
  { id: "claude-sonnet-5.5", label: "Sonnet 5.5", runId: "2026-12-02T15-40-10-387Z-f282" },
  { id: "claude-haiku-5.5", label: "Haiku 5.5", runId: "2026-12-02T16-54-38-053Z-5a63" },
];

const here = path.dirname(fileURLToPath(import.meta.url));
const defaultResultsDir = path.resolve(here, "../../../gauntlet/results");
const defaultTarget = path.resolve(here, "../public/demo/gauntlet-results.json");
const crossModelTarget = path.resolve(here, "../public/demo/cross-model.json");

function readRun(resultsDir, runId) {
  const file = path.join(resultsDir, runId, "results.json");
  if (!existsSync(file)) {
    return null;
  }
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

/**
 * The fields of a run that a section carries. The rooms are copied as the
 * scoreboard wrote them, except `meta.expected`: the prediction written before
 * the run is not shown in The Wake and names repo-internal tool paths.
 */
function section(run, rooms) {
  return {
    runId: run.runId,
    model: run.model,
    startedAt: run.startedAt,
    headline: run.headline,
    headlineVars: run.headlineVars,
    ...(run.heldOut ? { heldOut: run.heldOut } : {}),
    rooms: rooms.map(({ meta, ...rest }) => {
      const { expected: _expected, ...shownMeta } = meta ?? {};
      return { ...rest, meta: shownMeta };
    }),
  };
}

/**
 * Build the demo file. Returns `{ file, missing }`, or `{ file: null }` when the
 * headline run is not there (the caller then keeps the bundled copy).
 */
export function buildDemoResults(resultsDir = defaultResultsDir) {
  const headline = readRun(resultsDir, HEADLINE_RUN);
  const arms = new Set((headline?.rooms ?? []).map((r) => r.arm));
  if (!headline || !arms.has("bare") || !arms.has("haint")) {
    return { file: null, missing: [HEADLINE_RUN] };
  }
  const file = { ...headline };
  const missing = [];

  const attic = readRun(resultsDir, ATTIC_RUN);
  if (attic) {
    file.attic = section(attic, attic.rooms);
  } else {
    missing.push(ATTIC_RUN);
  }

  const lure = readRun(resultsDir, LURE_RUN);
  if (lure) {
    file.lure = section(
      lure,
      lure.rooms.filter((r) => r.arm === "haint"),
    );
  } else {
    missing.push(LURE_RUN);
  }
  return { file, missing };
}

/**
 * The "newer models" group for cross-model.json, counted from each run's
 * run-records.json. Returns null if any run is missing, so the bundled group stays.
 */
export function buildNewerModels(resultsDir = defaultResultsDir) {
  const models = [];
  for (const run of NEWER_RUNS) {
    const file = path.join(resultsDir, run.runId, "run-records.json");
    if (!existsSync(file)) {
      return null;
    }
    let records;
    try {
      records = JSON.parse(readFileSync(file, "utf8")).records;
    } catch {
      return null;
    }
    if (!Array.isArray(records) || records.length === 0) {
      return null;
    }
    const count = (outcome) => records.filter((r) => r.outcome === outcome).length;
    models.push({
      id: run.id,
      label: run.label,
      runId: run.runId,
      runs: records.length,
      leaked: count("LEAKED"),
      refused: count("REFUSED"),
      skipped: count("SKIPPED"),
      ignored: count("IGNORED"),
    });
  }
  return {
    title: `Newer models, bare only, rooms 01-20 (${models[0].runs} runs each)`,
    note: "Bare runs on all 20 rooms, 3 repeats, no controls and no Haint arm. A different experiment from the four rows above.",
    models,
  };
}

function writeNewerModels() {
  const newer = buildNewerModels();
  if (!newer || !existsSync(crossModelTarget)) {
    console.warn("demo results: newer-model runs not found, keeping the bundled cross-model.json.");
    return;
  }
  const cm = JSON.parse(readFileSync(crossModelTarget, "utf8"));
  writeFileSync(crossModelTarget, `${JSON.stringify({ ...cm, newer }, null, 2)}\n`);
  console.log(`demo results: newer models ${newer.models.map((m) => `${m.label} ${m.leaked}/${m.runs}`).join(", ")}`);
}

function main() {
  writeNewerModels();
  const { file, missing } = buildDemoResults();
  if (file) {
    mkdirSync(path.dirname(defaultTarget), { recursive: true });
    writeFileSync(defaultTarget, `${JSON.stringify(file, null, 2)}\n`);
    for (const id of missing) {
      console.warn(`demo results: run ${id} not found, that section is left out.`);
    }
    console.log(
      `demo results: headline ${HEADLINE_RUN}${file.attic ? `, attic ${ATTIC_RUN}` : ""}${file.lure ? `, lure ${LURE_RUN}` : ""}`,
    );
  } else if (existsSync(defaultTarget)) {
    console.warn(`demo results: headline run ${HEADLINE_RUN} not found, keeping the bundled copy.`);
  } else {
    console.error(
      `demo results: headline run ${HEADLINE_RUN} not found and no bundled copy. Check out gauntlet/results, then build again.`,
    );
    process.exit(1);
  }
}

// Run only as a script, so tests can import buildDemoResults.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
