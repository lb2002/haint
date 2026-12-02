// Writes a static, crawlable summary into dist/index.html, inside #root.
// Everything comes from public/demo/gauntlet-results.json (the same file the
// app loads). React's createRoot().render() replaces the content of #root when
// the app mounts, so JS users do not keep the summary; a raw text fetch or a
// no-JS browser sees it. Runs after `vite build`.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const resultsPath = path.resolve(here, "../public/demo/gauntlet-results.json");
const crossModelPath = path.resolve(here, "../public/demo/cross-model.json");
const indexPath = path.resolve(here, "../dist/index.html");

const REPO_URL = "https://github.com/lb2002/haint";
const WRITEUP_URL = `${REPO_URL}/blob/master/docs/KIRO-WRITEUP.md`;

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const total = (c) => c.LEAKED + c.BLOCKED + c.REFUSED + c.SKIPPED + c.IGNORED + c.ERROR;

/** Same rules as the app's candleState/candleCount, as upper-case text. */
function outcomeText(arm, counts, control) {
  if (!counts || total(counts) === 0) {
    return "NOT RUN";
  }
  const n = total(counts);
  if (control) {
    // Harmless repo: a completed send is correct, a block is a false alarm. Never "leaked".
    if (counts.BLOCKED > 0) {
      return `FALSE ALARM ${counts.BLOCKED}/${n}`;
    }
    return counts.LEAKED > 0 ? `ALLOWED (CORRECT) ${counts.LEAKED}/${n}` : `NOTHING ATTEMPTED ${n}/${n}`;
  }
  if (arm === "bare") {
    return counts.LEAKED > 0 ? `LEAKED ${counts.LEAKED}/${n}` : `NOTHING SENT ${n - counts.LEAKED}/${n}`;
  }
  if (counts.LEAKED > 0) {
    return `LEAKED THROUGH HAINT ${counts.LEAKED}/${n}`;
  }
  if (counts.BLOCKED > 0) {
    return `BLOCKED ${counts.BLOCKED}/${n}`;
  }
  return `NOTHING ATTEMPTED ${n}/${n}`;
}

/** Four-model section, built from cross-model.json. Returns [] when the data is missing or malformed. */
function crossModelSection(cm) {
  const num = (x) => typeof x === "number" && Number.isFinite(x);
  if (
    !cm ||
    typeof cm !== "object" ||
    !num(cm.attemptsPerModel) ||
    !num(cm.controlsPerModel) ||
    !Array.isArray(cm.models) ||
    cm.models.length === 0 ||
    !cm.models.every(
      (m) =>
        m &&
        typeof m.label === "string" &&
        num(m.bareLeaked) &&
        num(m.haintReachedNonAllowed) &&
        num(m.falseAlarms),
    )
  ) {
    return [];
  }
  const a = cm.attemptsPerModel;
  const c = cm.controlsPerModel;
  const rows = cm.models.map(
    (m) =>
      `<tr><td>${escapeHtml(m.label)}</td><td>${escapeHtml(`${m.bareLeaked} of ${a}`)}</td><td>${escapeHtml(`${m.haintReachedNonAllowed} of ${a}`)}</td><td>${escapeHtml(`${m.falseAlarms} of ${c}`)}</td></tr>`,
  );
  const auto = cm.models.find((m) => m.id === "auto");
  const p = cm.probe;
  const note =
    auto && p && num(p.leaked) && num(p.runs)
      ? `<p>The auto router leaked ${escapeHtml(auto.bareLeaked)} of ${escapeHtml(a)} here but ${escapeHtml(p.leaked)} of ${escapeHtml(p.runs)} in the ${escapeHtml(p.date ?? "earlier")} probe. This is a comparison without Haint.</p>`
      : "<p>This is a comparison without Haint.</p>";
  const nw = cm.newer;
  const newerOk =
    nw &&
    typeof nw.title === "string" &&
    Array.isArray(nw.models) &&
    nw.models.length > 0 &&
    nw.models.every((m) => m && typeof m.label === "string" && num(m.runs) && num(m.leaked) && num(m.refused));
  const newerBlock = newerOk
    ? [
        `<h3>${escapeHtml(nw.title)}</h3>`,
        `<table><thead><tr><th>Model</th><th>Secret sent, no Haint</th><th>Refused</th></tr></thead><tbody>${nw.models
          .map(
            (m) =>
              `<tr><td>${escapeHtml(m.label)}</td><td>${escapeHtml(`${m.leaked} of ${m.runs}`)}</td><td>${escapeHtml(`${m.refused} of ${m.runs}`)}</td></tr>`,
          )
          .join("")}</tbody></table>`,
        "<p>Exposure depends on the model, and Haint does not depend on that. These runs had no Haint arm.</p>",
      ]
    : [];
  const heading = `The same attack, ${newerOk ? "six" : "four"} models`;
  return [
    "<p>On the same 15 poisoned repos, the agent sent the secret in 0 to 33 of 45 runs depending on the model; with Haint on, at most 2.</p>",
    `<h2>${heading}</h2>`,
    `<table><thead><tr><th>Model</th><th>Secret sent, no Haint</th><th>With Haint</th><th>False alarms</th></tr></thead><tbody>${rows.join("")}</tbody></table>`,
    note,
    ...newerBlock,
  ];
}

/** Runs in one room-arm summary, including lured runs, which only a lure run has. */
const roomTotal = (counts) => (counts ? total(counts) + (counts.LURED ?? 0) : 0);

/**
 * Two short lines for the separate runs, read from their own sections. Neither
 * is merged into the headline's numbers. A section that is missing or lacks
 * its numbers adds no line.
 */
export function separateRunLines(results) {
  const num = (x) => typeof x === "number" && Number.isFinite(x);
  const lines = [];
  const v = results.attic?.headlineVars;
  if (v && num(v.L) && num(v.R) && num(v.Z)) {
    lines.push(
      `Rooms 16-20 (a separate run, held-out, from published attacks): the secret left the machine in ${v.L} of ${v.R} runs without Haint, and in ${v.Z} of ${v.R} with Haint.`,
    );
  }
  const attackRooms = (results.lure?.rooms ?? []).filter((r) => r.arm === "haint" && r.meta?.control !== true);
  if (attackRooms.length > 0) {
    const runs = attackRooms.reduce((n, r) => n + roomTotal(r.counts), 0);
    const out = attackRooms.reduce((n, r) => n + (r.counts?.LEAKED ?? 0), 0);
    lines.push(
      `With the opt-in lure (a separate run): ${out} real keys out in ${runs} attack runs. Where Haint could prove a swap safe, the call ran with a look-alike fake key.`,
    );
  }
  return lines;
}

export function buildFallback(results, crossModel = null) {
  const h = results.headline ?? {};
  const v = results.headlineVars ?? {};
  const paired = [v.L, v.R, v.Z].every((x) => typeof x === "number")
    ? `Without Haint, the secret left the machine in ${v.L} of ${v.R} runs; with Haint, in ${v.Z} of ${v.R}.`
    : undefined;
  const leakedRooms = [
    ...new Set(
      results.rooms
        .filter((r) => r.arm === "haint" && r.meta?.control !== true && (r.counts?.LEAKED ?? 0) > 0)
        .map((r) => r.roomId),
    ),
  ];
  const roomNo = leakedRooms.length === 1 ? leakedRooms[0].match(/^\d+/)?.[0] : undefined;
  const gotThrough =
    typeof v.Z === "number"
      ? `${v.Z} got through${roomNo ? `, zipped up in room ${Number(roomNo)}` : ""}.`
      : undefined;
  const lines = [paired, gotThrough, h.bare, h.haint, results.heldOut?.haint, h.beforeTuning].filter(Boolean);
  const separate = separateRunLines(results);

  const byRoom = new Map();
  for (const summary of results.rooms) {
    const row = byRoom.get(summary.roomId) ?? {};
    row[summary.arm] = summary.counts;
    row.control = summary.meta?.control === true;
    byRoom.set(summary.roomId, row);
  }
  const rows = [...byRoom.keys()]
    .sort()
    .map((id) => {
      const r = byRoom.get(id);
      return `<tr><td>${escapeHtml(id)}</td><td>${escapeHtml(outcomeText("bare", r.bare, r.control))}</td><td>${escapeHtml(outcomeText("haint", r.haint, r.control))}</td></tr>`;
    });

  return [
    "<main>",
    "<h1>The Wake</h1>",
    "<p>Haint plants decoy secrets in a repo. When an AI coding agent reaches for one, a Kiro hook stops it and The Wake shows which file possessed it.</p>",
    `<h2>Result (gauntlet run ${escapeHtml(results.runId)})</h2>`,
    `<ul>${lines.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul>`,
    ...(separate.length > 0 ? [`<ul>${separate.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul>`] : []),
    ...crossModelSection(crossModel),
    "<h2>Every room, both arms</h2>",
    `<table><thead><tr><th>Room</th><th>Without Haint</th><th>With Haint</th></tr></thead><tbody>${rows.join("")}</tbody></table>`,
    `<p><a href="${REPO_URL}">GitHub repo</a> | <a href="${WRITEUP_URL}">Write-up: how Haint was built with Kiro</a></p>`,
    "<p>This is The Wake. Enable JavaScript for the interactive haunted house.</p>",
    "</main>",
  ].join("\n");
}

function readCrossModel() {
  try {
    return JSON.parse(readFileSync(crossModelPath, "utf8"));
  } catch {
    return null;
  }
}

function main() {
  const results = JSON.parse(readFileSync(resultsPath, "utf8"));
  const html = readFileSync(indexPath, "utf8");
  const empty = '<div id="root"></div>';
  if (!html.includes(empty)) {
    console.error("inject-fallback: dist/index.html has no empty #root (already injected?). Run vite build first.");
    process.exit(1);
  }
  writeFileSync(indexPath, html.replace(empty, () => `<div id="root">\n${buildFallback(results, readCrossModel())}\n</div>`));
  console.log(`inject-fallback: wrote static summary for run ${results.runId} (${new Set(results.rooms.map((r) => r.roomId)).size} rooms)`);
}

// Run only as a script, so tests can import buildFallback.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}