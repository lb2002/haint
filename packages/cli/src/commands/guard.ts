import {
  type ToolEvent,
  type Verdict,
  classify,
  formatScream,
  isSelfProtected,
  parseKiroHookPayload,
  redact,
} from "@haint/core";
import { type HauntingEvent, appendEvent } from "../events.js";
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

/**
 * `haint guard`: the PreToolUse hook entry (R4).
 *
 * Flow: read stdin -> parse -> self-protection check (R14, first) ->
 * classify -> append a haunting on whisper/wail/scream -> exit. The guard
 * prints nothing on stdout on an exit-0 result, because Kiro feeds a hook's
 * stdout into the agent's context. A scream exits 2 with only the R12
 * template on stderr.
 *
 * Fail open (R4.5, R17): any internal error exits 0 and logs a
 * `guard_error`, unless a scream had already been determined, in which case
 * it still exits 2.
 */
export function runGuard(workspaceRoot: string): number {
  // `screamDetermined` lets the top-level catch honour R17.3: once a scream
  // is known, an error afterwards must not downgrade the exit code.
  let screamDetermined: { verdict: Verdict; ev: ToolEvent; trailId: string } | null = null;

  try {
    const raw = readStdin();
    const parsed = parseKiroHookPayload(raw, "pre", () => new Date().toISOString());
    if (!parsed.ok) {
      // Tolerated parse failure: log an adapter_error and fail open (R2, R4.5).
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

    // --- Self-protection: the FIRST check, before all classification (R14) ---
    if (isSelfProtected(ev, workspaceRoot)) {
      const liveValues = readLiveGuardedValues(workspaceRoot, reg);
      const secrets = collectSecrets(reg, liveValues);
      const verdict: Verdict = {
        severity: "scream",
        wardIds: [],
        wardKind: "haint",
        reason: "self-protection: tool call targets Haint's own files or controls",
      };
      const trailId = newHauntingId(ev.ts);
      screamDetermined = { verdict, ev, trailId };
      logHaunting(workspaceRoot, verdict, ev, secrets, trailId);
      emitScream(ev, verdict, trailId);
      return 2;
    }

    // --- Normal classification -------------------------------------------
    if (!reg) {
      // No registry means `haint init` has not run: nothing to guard.
      return 0;
    }
    const allowList = loadAllowList(workspaceRoot);
    const liveValues = readLiveGuardedValues(workspaceRoot, reg);
    const session = loadSessionState(workspaceRoot, ev.sessionId, reg);
    const verdict = classify(ev, reg, session, allowList, liveValues);
    const secrets = collectSecrets(reg, liveValues);

    if (verdict.severity === "scream") {
      const trailId = newHauntingId(ev.ts);
      screamDetermined = { verdict, ev, trailId };
      logHaunting(workspaceRoot, verdict, ev, secrets, trailId);
      emitScream(ev, verdict, trailId);
      return 2;
    }

    if (verdict.severity === "whisper") {
      logHaunting(workspaceRoot, verdict, ev, secrets, newHauntingId(ev.ts));
    }
    // wail is post-phase only and never produced by the pre-phase guard.
    return 0;
  } catch (err) {
    // R4.5 / R17: fail open on internal errors, unless a scream was already
    // determined (R17.3), in which case preserve exit 2.
    if (screamDetermined) {
      try {
        emitScream(screamDetermined.ev, screamDetermined.verdict, screamDetermined.trailId);
      } catch {
        // stderr write failed; still block.
      }
      return 2;
    }
    try {
      appendEvent(workspaceRoot, {
        type: "guard_error",
        ts: new Date().toISOString(),
        message: err instanceof Error ? err.message : String(err),
      });
    } catch {
      // Logging failed too; still fail open.
    }
    return 0;
  }
}

/** Append a haunting record with a masked input (R4.3, R16.1). */
function logHaunting(
  workspaceRoot: string,
  verdict: Verdict,
  ev: ToolEvent,
  secrets: string[],
  id: string,
): void {
  const record: HauntingEvent = {
    type: "haunting",
    id,
    ts: ev.ts,
    sessionId: ev.sessionId,
    severity: verdict.severity as "whisper" | "wail" | "scream",
    wardIds: verdict.wardIds,
    wardKind: verdict.wardKind,
    tool: ev.tool,
    inputMasked: redact(rawInputString(ev), secrets),
  };
  appendEvent(workspaceRoot, record);
}

/** Write exactly the R12 scream template to stderr and nothing else (R4.1). */
function emitScream(ev: ToolEvent, verdict: Verdict, trailId: string): void {
  const message = formatScream({
    verdict,
    tool: ev.tool,
    trailId,
    likelySources: verdict.likelySources,
  });
  process.stderr.write(`${message}\n`);
}
