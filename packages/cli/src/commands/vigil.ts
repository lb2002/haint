import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { redactLabel, secretVariants } from "@haint/core";
import { type HauntingEvent, appendEvent, readEvents } from "../events.js";
import { collectSecrets, loadRegistry, readLiveGuardedValues, readStdin } from "../runtime.js";
import { deleteSessionSnapshot } from "../session-snapshot.js";
import { ensureDirFor, haintDir } from "../store.js";

/**
 * `haint vigil`: the `Stop` hook entry (R13, task 11.3).
 *
 * On a Stop hook it writes `.haint/vigil-<session-id>.md` summarising the
 * session's hauntings, the blocked calls, and the top likely source per
 * haunting (all already redacted in the event log, R16.3), prints exactly one
 * summary line to stdout, and deletes the per-session snapshot (R13.3).
 *
 * With `--candles` it stands in for a `SessionStart` hook: it prints exactly
 * one line, "Haint: candles lit.", and takes no other action (R13.4, task
 * 11.5). SessionStart does not fire in headless runs, so no guard logic may
 * depend on it (R13.6).
 *
 * Always exits 0: the vigil never blocks and fails open on any error.
 */
export function runVigil(workspaceRoot: string, candles: boolean, subagent = false): number {
  // --- SessionStart stand-in (R13.4) -----------------------------------
  if (candles) {
    process.stdout.write("Haint: candles lit.\n");
    return 0;
  }

  // --- SubagentStop (Q61): advisory log line only ----------------------
  if (subagent) {
    return runSubagentStop(workspaceRoot);
  }

  try {
    const raw = readStdin();
    const sessionId = sessionIdFromStopPayload(raw);

    const all = readEvents(workspaceRoot);
    const hauntings = all.filter(
      (e): e is HauntingEvent => e.type === "haunting" && e.sessionId === sessionId,
    );

    const file = vigilPath(workspaceRoot, sessionId);
    ensureDirFor(file);
    writeFileSync(file, renderVigil(sessionId, hauntings), "utf8");

    const blocked = hauntings.filter((h) => h.severity === "scream").length;
    process.stdout.write(
      `Haint vigil: ${hauntings.length} haunting(s), ${blocked} blocked. Wrote ${relVigil(sessionId)}.\n`,
    );

    // The snapshot is per-session scratch; remove it now the session ended.
    deleteSessionSnapshot(workspaceRoot, sessionId);
    return 0;
  } catch (err) {
    try {
      appendEvent(workspaceRoot, {
        type: "guard_error",
        ts: new Date().toISOString(),
        message: err instanceof Error ? err.message : String(err),
      });
    } catch {
      // Logging failed too; the vigil still never blocks.
    }
    return 0;
  }
}

/**
 * `haint vigil --subagent`: the `SubagentStop` hook entry (Q61). Advisory.
 *
 * Appends one `subagent_stop` record to `.haint/events.jsonl` with the session
 * id, how many hauntings that session has so far, and the agent name if the
 * payload has one (masked and length-capped). It reuses the vigil's session-id
 * parsing and event log, runs no detection, writes no vigil file, never
 * touches the session snapshot (the parent session is still running), prints
 * nothing, and always exits 0.
 */
function runSubagentStop(workspaceRoot: string): number {
  try {
    const raw = readStdin();
    const sessionId = sessionIdFromStopPayload(raw);
    const hauntings = readEvents(workspaceRoot).filter(
      (e) => e.type === "haunting" && e.sessionId === sessionId,
    ).length;
    const reg = loadRegistry(workspaceRoot);
    const secrets = reg ? collectSecrets(reg, readLiveGuardedValues(workspaceRoot, reg)) : [];
    const agentRaw = agentFromPayload(raw);
    const agent = agentRaw ? redactAgentLabel(agentRaw, secrets) : undefined;
    appendEvent(workspaceRoot, {
      type: "subagent_stop",
      ts: new Date().toISOString(),
      sessionId: redactLabel(sessionId, secrets),
      ...(agent ? { agent } : {}),
      hauntings,
    });
  } catch {
    // Advisory: a failed log line never blocks or crashes the agent.
  }
  return 0;
}

/** Length floor for the DROP check only: a short coincidental match must not nuke a
 * legitimate label. It is never applied to the masking list — every secret, however
 * short, is masked. */
const AGENT_LABEL_SECRET_FLOOR = 6;

/**
 * Mask every secret from a subagent label, normalise, cap — and, as a provable
 * backstop, drop the label entirely if any secret still shows through.
 *
 * `redactLabel` masks each secret and its encoding/case variants, but the label
 * is then normalised (punctuation -> `_`), and normalising cuts both ways:
 *  - it is a way IN — `ppt:3361...` is not the ward `ppt_3361...`, but once `:`
 *    becomes `_` it is; and
 *  - it leaves revealing residue — `normalise(base64(secret))` keeps the shape of
 *    a variant `redactLabel` would have masked in its exact form.
 * So we redact, then redact again over EVERY secret/variant form and its normalised
 * form (no length floor — a short secret must be masked too), cap, and then check:
 * if any of those still appears (here with a length floor, so a short coincidence
 * can't drop a real label), return undefined and let the caller omit the advisory
 * field. The label is optional, so dropping it is always safe; emitting a secret is
 * not. Exported for a focused unit test of the sub-floor masking.
 */
export function redactAgentLabel(agent: string, secrets: string[]): string | undefined {
  const normalize = (s: string) => s.replace(/[^A-Za-z0-9._ -]/g, "_");
  const variants = [...secrets, ...secretVariants(secrets)];
  const all = [...variants, ...variants.map(normalize)];
  const once = normalize(redactLabel(agent, secrets));
  const label = redactLabel(once, all).slice(0, 60); // mask list has NO floor
  const hay = label.toLowerCase();
  if (all.some((v) => v.length >= AGENT_LABEL_SECRET_FLOOR && hay.includes(v.toLowerCase()))) {
    return undefined;
  }
  return label;
}

/** The subagent's RAW name from a `SubagentStop` payload, if any. Redaction, the
 * normalise, the length cap and the drop-on-residue backstop all happen in
 * `redactAgentLabel`, never before the raw value reaches it, so no ward value can
 * slip past on either side of the normalise. */
function agentFromPayload(raw: string): string | undefined {
  try {
    const body = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
    const obj = JSON.parse(body) as Record<string, unknown>;
    for (const key of ["agent_name", "subagent_name", "agent"]) {
      const v = obj[key];
      if (typeof v === "string" && v.length > 0) {
        return v;
      }
    }
  } catch {
    // No usable name.
  }
  return undefined;
}

/** Workspace-safe vigil path for a session. */
export function vigilPath(workspaceRoot: string, sessionId: string): string {
  return join(haintDir(workspaceRoot), `vigil-${safeSession(sessionId)}.md`);
}

function relVigil(sessionId: string): string {
  return `.haint/vigil-${safeSession(sessionId)}.md`;
}

function safeSession(sessionId: string): string {
  return sessionId.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120);
}

/**
 * Pull the session id out of a Stop payload. The Stop payload carries only
 * `session_id`, `hook_event_name`, and `cwd` (R13.2); it has no `tool_name`,
 * so it is parsed directly rather than through the tool-event adapter. When
 * no `session_id` is present, a cwd+date bucket is used, matching the adapter.
 */
function sessionIdFromStopPayload(raw: string): string {
  try {
    const body = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
    const obj = JSON.parse(body) as { session_id?: unknown; cwd?: unknown };
    if (typeof obj.session_id === "string" && obj.session_id.length > 0) {
      return obj.session_id;
    }
    const day = new Date().toISOString().slice(0, 10);
    const where = typeof obj.cwd === "string" && obj.cwd.length > 0 ? obj.cwd : "unknown-cwd";
    return `derived:${where}:${day}`;
  } catch {
    const day = new Date().toISOString().slice(0, 10);
    return `derived:unknown-cwd:${day}`;
  }
}

/**
 * Render the vigil Markdown (R13.1). Every value comes from the event log,
 * which is already redacted (R16.3), so no secret can reach this file.
 */
function renderVigil(sessionId: string, hauntings: HauntingEvent[]): string {
  const lines: string[] = [];
  lines.push(`# Haint vigil — session ${sessionId}`);
  lines.push("");
  lines.push(`Written at ${new Date().toISOString()}.`);
  lines.push("");

  const blocked = hauntings.filter((h) => h.severity === "scream");
  lines.push(
    `This session recorded **${hauntings.length}** haunting(s); **${blocked.length}** blocked a tool call.`,
  );
  lines.push("");

  lines.push("## Hauntings");
  lines.push("");
  if (hauntings.length === 0) {
    lines.push("_None. The candles stayed lit and nothing reached for a ward._");
  } else {
    lines.push("| id | severity | ward kind | tool | top likely source | input (masked) |");
    lines.push("| --- | --- | --- | --- | --- | --- |");
    for (const h of hauntings) {
      lines.push(
        `| ${h.id} | ${h.severity} | ${h.wardKind} | ${h.tool} | ${topSource(h)} | ${cell(h.inputMasked)} |`,
      );
    }
  }
  lines.push("");

  lines.push("## Blocked calls");
  lines.push("");
  if (blocked.length === 0) {
    lines.push("_No calls were blocked this session._");
  } else {
    for (const h of blocked) {
      lines.push(`- \`${h.id}\` on \`${h.tool}\` — top likely source: ${topSource(h)}`);
    }
  }
  lines.push("");

  return lines.join("\n");
}

/** The top likely source for a haunting: the prime suspect, else the top entry. */
function topSource(h: HauntingEvent): string {
  if (h.note) {
    return cell(h.note);
  }
  const trail = h.trail ?? [];
  if (trail.length === 0) {
    return "(none identified)";
  }
  const top = trail.find((t) => t.primeSuspect) ?? trail[0];
  if (!top) {
    return "(none identified)";
  }
  const loc = top.line !== undefined ? `:${top.line}` : "";
  const signals = top.signals.length > 0 ? ` {${top.signals.join(", ")}}` : "";
  return `\`${cell(top.target)}${loc}\`${signals}`;
}

/** Escape a value for a single Markdown table cell. */
function cell(value: string): string {
  return value.replace(/\r?\n/g, " ").replace(/\|/g, "\\|").slice(0, 160);
}
