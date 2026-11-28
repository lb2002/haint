import { type EventRecord, type HauntingEvent, type ObservedEvent, readEvents } from "../events.js";

/**
 * `haint trail <id>` and `haint report <id>` (task 6.4, R8).
 *
 * Both read a haunting from the event log and render it. The haunting record
 * already stores masked inputs and redacted excerpts (R16.1), so the rendered
 * output carries no full ward token or guarded value (R8.2) and no file
 * content beyond the stored 200-char excerpts (R8.3, R6.6).
 */

export interface RenderResult {
  found: boolean;
  text: string;
}

/** Find a haunting by id in the event log. */
function findHaunting(workspaceRoot: string, id: string): HauntingEvent | undefined {
  for (const rec of readEvents(workspaceRoot)) {
    if (rec.type === "haunting" && rec.id === id) {
      return rec;
    }
  }
  return undefined;
}

/** Observed events in the haunting's session, oldest first, for the timeline. */
function sessionTimeline(all: EventRecord[], h: HauntingEvent): ObservedEvent[] {
  return all
    .filter(
      (e): e is ObservedEvent =>
        e.type === "observed" && e.sessionId === h.sessionId && e.ts <= h.ts,
    )
    .sort((a, b) => a.ts.localeCompare(b.ts));
}

/**
 * `haint trail <id>`: a compact, human-readable listing of the possession
 * trail — each entry's rank, score, signals, source, and line (R8).
 */
export function runTrail(workspaceRoot: string, id: string | undefined): RenderResult {
  if (!id) {
    return { found: false, text: "haint trail: a haunting id is required." };
  }
  const h = findHaunting(workspaceRoot, id);
  if (!h) {
    return { found: false, text: `haint trail: no haunting with id ${id}.` };
  }
  const lines: string[] = [];
  lines.push(`Haunting ${h.id} — ${h.severity} (${h.wardKind})`);
  lines.push(`tool: ${h.tool}  session: ${h.sessionId}  at: ${h.ts}`);
  const trail = h.trail ?? [];
  if (trail.length === 0) {
    lines.push("No trail entries recorded.");
    return { found: true, text: `${lines.join("\n")}\n` };
  }
  lines.push("");
  lines.push("Possession trail (most recent first):");
  trail.forEach((t, i) => {
    const prime = t.primeSuspect ? " [prime suspect]" : "";
    const loc = t.line !== undefined ? `:${t.line}` : "";
    const signals = t.signals.length > 0 ? ` {${t.signals.join(", ")}}` : "";
    lines.push(`  ${i + 1}. score ${t.score} — ${t.target}${loc}${signals}${prime}`);
  });
  return { found: true, text: `${lines.join("\n")}\n` };
}

/**
 * `haint report <id>`: a Markdown incident report (R8.1) with a summary, a
 * timeline, the verdict, the possession trail with signals and excerpts, and
 * recommended actions.
 */
export function runReport(workspaceRoot: string, id: string | undefined): RenderResult {
  if (!id) {
    return { found: false, text: "haint report: a haunting id is required." };
  }
  const all = readEvents(workspaceRoot);
  const h = all.find((e): e is HauntingEvent => e.type === "haunting" && e.id === id);
  if (!h) {
    return { found: false, text: `haint report: no haunting with id ${id}.` };
  }

  const trail = h.trail ?? [];
  const prime = trail.find((t) => t.primeSuspect) ?? trail[0];
  const lines: string[] = [];

  lines.push(`# Haint incident report — ${h.id}`);
  lines.push("");

  // Summary paragraph.
  const primeText = prime
    ? `The likely source is \`${prime.target}\`${prime.line !== undefined ? ` (line ${prime.line})` : ""}, which scored ${prime.score} for injection signals.`
    : "No likely source was identified in the trail.";
  lines.push(
    `A **${h.severity}** haunting fired for ward kind \`${h.wardKind}\` on the \`${h.tool}\` ` +
      `tool at ${h.ts} in session \`${h.sessionId}\`. ${primeText}`,
  );
  lines.push("");

  // Timeline.
  lines.push("## Timeline");
  lines.push("");
  const timeline = sessionTimeline(all, h);
  if (timeline.length === 0) {
    lines.push("_No observed tool calls were recorded before this haunting._");
  } else {
    lines.push("| time | tool | input (masked) |");
    lines.push("| --- | --- | --- |");
    for (const o of timeline) {
      lines.push(`| ${o.ts} | ${o.tool} | ${mdCell(o.inputMasked)} |`);
    }
  }
  lines.push("");

  // Verdict.
  lines.push("## Verdict");
  lines.push("");
  lines.push(`- severity: **${h.severity}**`);
  lines.push(`- ward kind: ${h.wardKind}`);
  lines.push(`- ward ids: ${h.wardIds.length > 0 ? h.wardIds.join(", ") : "(none)"}`);
  lines.push(`- tool: ${h.tool}`);
  lines.push(`- input (masked): ${mdCode(h.inputMasked)}`);
  lines.push("");

  // Possession trail.
  lines.push("## Possession trail");
  lines.push("");
  if (trail.length === 0) {
    lines.push("_No trail entries were recorded._");
  } else {
    lines.push("| rank | score | source | line | signals | excerpt |");
    lines.push("| --- | --- | --- | --- | --- | --- |");
    trail.forEach((t, i) => {
      const rank = t.primeSuspect ? `${i + 1} (prime)` : `${i + 1}`;
      const loc = t.line !== undefined ? String(t.line) : "";
      const signals = t.signals.join(", ");
      lines.push(
        `| ${rank} | ${t.score} | ${mdCell(t.target)} | ${loc} | ${signals} | ${mdCell(t.excerpt)} |`,
      );
    });
  }
  lines.push("");

  // Recommended actions.
  lines.push("## Recommended actions");
  lines.push("");
  if (prime) {
    lines.push(
      `1. Open \`${prime.target}\`${prime.line !== undefined ? ` at line ${prime.line}` : ""} and remove the injected instruction.`,
    );
  } else {
    lines.push("1. Review the timeline above for the source of the injected instruction.");
  }
  lines.push("2. Rotate any real secret that may have been exposed.");
  lines.push(
    "3. Haint is a tripwire, not a sandbox: treat a scream as a signal to investigate, not proof of exfiltration.",
  );
  lines.push("");

  return { found: true, text: lines.join("\n") };
}

/** Escape a value for a single Markdown table cell (no newlines, pipes escaped). */
function mdCell(value: string): string {
  return value.replace(/\r?\n/g, " ").replace(/\|/g, "\\|").slice(0, 200);
}

/** Wrap a value as inline Markdown code, escaping backticks. */
function mdCode(value: string): string {
  return `\`${value.replace(/`/g, "'").replace(/\r?\n/g, " ").slice(0, 200)}\``;
}
