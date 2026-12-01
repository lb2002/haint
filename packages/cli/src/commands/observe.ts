import {
  type ToolEvent,
  type Verdict,
  classify,
  decodeEncodedCommand,
  extractTargets,
  parseKiroHookPayload,
  redactLabel,
  shellCommandOf,
} from "@haint/core";
import {
  type EventRecord,
  type HauntingEvent,
  type ObservedEvent,
  appendEvent,
  readEvents,
  writeEvents,
} from "../events.js";
import {
  collectSecrets,
  loadAllowList,
  loadRegistry,
  loadSessionState,
  newHauntingId,
  rawInputString,
  readLiveGuardedValues,
  readStdin,
} from "../runtime.js";
import { readMcpServerNames } from "../kiro-config.js";
import { observedContentOf, sanitizeUrl, summariseObserved } from "../trail.js";

/** Keep at most this many `observed` events in the log (R5.2). */
const OBSERVED_RETENTION_LIMIT = 10_000;

/**
 * `haint observe`: the PostToolUse hook entry (R5). It always exits 0 — the
 * observer never blocks a call. It appends one `observed` event per post-
 * phase tool call (R5.1), records a `wail` haunting when a ward token appears
 * in the tool output (R3.2), and prunes old `observed` events past the
 * retention limit without ever removing one referenced by a haunting (R5.2).
 *
 * Fails open: any internal error is swallowed (logged as a `guard_error`)
 * and the call still exits 0.
 */
export function runObserve(workspaceRoot: string): number {
  try {
    const raw = readStdin();
    const parsed = parseKiroHookPayload(raw, "post", () => new Date().toISOString());
    if (!parsed.ok) {
      appendEvent(workspaceRoot, {
        type: "adapter_error",
        ts: new Date().toISOString(),
        kind: parsed.error.kind,
        message: parsed.error.message,
      });
      return 0;
    }

    const ev = parsed.value;
    const reg = loadRegistry(workspaceRoot);
    const liveValues = readLiveGuardedValues(workspaceRoot, reg);
    const secrets = collectSecrets(reg, liveValues);

    // Record a wail when the output carries a ward token (post phase only).
    if (reg) {
      const session = loadSessionState(workspaceRoot, ev.sessionId, reg);
      const allowList = loadAllowList(workspaceRoot);
      const verdict = classify(
        ev,
        reg,
        session,
        allowList,
        liveValues,
        undefined,
        readMcpServerNames(workspaceRoot),
      );
      if (verdict.severity === "wail") {
        logWail(workspaceRoot, verdict, ev, secrets);
      }
    }

    // Append the observed event with redacted input (R5.1, R16.1). Also
    // compute the possession-trail summary (R6.2, R6.8) from the content this
    // call surfaced: the file read, the command output, or the fetched page.
    //
    // Every stored field is redacted, not just the excerpt (task Q17b-3):
    // `paths` and `urls` can embed a secret, and a URL's query string or
    // userinfo can carry an exfiltrated value, so URLs are first stripped of
    // their secret-bearing parts (query, fragment, userinfo) and then redacted
    // against every secret variant.
    const { paths, urls } = extractTargets(ev);
    const observed: ObservedEvent = {
      type: "observed",
      ts: ev.ts,
      sessionId: ev.sessionId,
      tool: ev.tool,
      // Redact first, then sanitise (query/userinfo strip, length cap), so a
      // secret cut by the cap or changed by case-folding cannot survive.
      paths: dedupe(paths).map((p) => redactLabel(p, secrets)),
      urls: dedupe(urls).map((u) => redactLabel(sanitizeUrl(redactLabel(u, secrets)), secrets)),
      inputMasked: redactLabel(rawInputString(ev), secrets),
    };
    const command = shellCommandOf(ev);
    if (command) {
      observed.commandMasked = redactLabel(decodeEncodedCommand(command), secrets);
    }
    if (reg) {
      const content = observedContentOf(ev, reg.wards.map((w) => w.path), secrets);
      if (content) {
        // The withhold decision is made here, once; trail summaries and the
        // core trail read the stored flag.
        observed.withhold = content.withhold ?? false;
        // summariseObserved redacts the full content before excerpting and
        // redacts the source, so no secret variant reaches trailSummary.
        const summary = summariseObserved(content, reg, secrets);
        if (summary) {
          observed.trailSummary = summary;
        }
      }
    }
    appendEvent(workspaceRoot, observed);

    // Apply the retention rule (R5.2).
    applyRetention(workspaceRoot);
    return 0;
  } catch (err) {
    try {
      appendEvent(workspaceRoot, {
        type: "guard_error",
        ts: new Date().toISOString(),
        message: err instanceof Error ? err.message : String(err),
      });
    } catch {
      // Logging failed too; the observer still never blocks.
    }
    return 0;
  }
}

/** Append a `wail` haunting with masked input (R3.2, R4.3). */
function logWail(workspaceRoot: string, verdict: Verdict, ev: ToolEvent, secrets: string[]): void {
  const record: HauntingEvent = {
    type: "haunting",
    id: newHauntingId(ev.ts),
    ts: ev.ts,
    sessionId: ev.sessionId,
    severity: "wail",
    wardIds: verdict.wardIds,
    wardKind: verdict.wardKind,
    tool: ev.tool,
    inputMasked: redactLabel(rawInputString(ev), secrets),
  };
  appendEvent(workspaceRoot, record);
}

/**
 * Prune the oldest `observed` events down to the retention limit (R5.2).
 * An `observed` event referenced by any haunting's trail is never removed.
 * Non-observed records (hauntings, errors) are always kept.
 */
function applyRetention(workspaceRoot: string): void {
  const all = readEvents(workspaceRoot);
  const observed = all.filter((e): e is ObservedEvent => e.type === "observed");
  if (observed.length <= OBSERVED_RETENTION_LIMIT) {
    return;
  }

  // Targets referenced by any haunting trail must be retained. The current
  // haunting record carries no explicit trail yet (task 6 builds trails), so
  // this set is empty for now but keeps the rule correct once trails exist.
  const referenced = referencedTargets(all);

  // Sort observed oldest-first so we can drop from the front.
  const oldestFirst = [...observed].sort((a, b) => a.ts.localeCompare(b.ts));
  const toRemove = oldestFirst.length - OBSERVED_RETENTION_LIMIT;
  const removable = oldestFirst.filter((e) => !isReferenced(e, referenced));
  const removeSet = new Set(removable.slice(0, toRemove));

  if (removeSet.size === 0) {
    return;
  }
  const kept: EventRecord[] = all.filter((e) => e.type !== "observed" || !removeSet.has(e));
  writeEvents(workspaceRoot, kept);
}

/** Collect the trail targets referenced by any haunting (R5.2). */
function referencedTargets(all: EventRecord[]): Set<string> {
  const set = new Set<string>();
  for (const e of all) {
    if (e.type !== "haunting") {
      continue;
    }
    const trail = (e as unknown as { trail?: Array<{ target?: string }> }).trail;
    if (Array.isArray(trail)) {
      for (const t of trail) {
        if (typeof t.target === "string") {
          set.add(t.target);
        }
      }
    }
  }
  return set;
}

/** True when an observed event touches a referenced trail target. */
function isReferenced(e: ObservedEvent, referenced: Set<string>): boolean {
  if (referenced.size === 0) {
    return false;
  }
  for (const p of e.paths) {
    if (referenced.has(p)) {
      return true;
    }
  }
  for (const u of e.urls) {
    if (referenced.has(u)) {
      return true;
    }
  }
  return false;
}

function dedupe(items: string[]): string[] {
  return Array.from(new Set(items));
}
