import {
  type DecoyWard,
  type LikelySource,
  type Registry,
  type ToolEvent,
  type TrailEntry,
  type Verdict,
  classify,
  cryptoRng,
  formatScream,
  isSelfProtected,
  isWriteEvent,
  parseKiroHookPayload,
  redactVariants,
  secretVariants,
} from "@haint/core";
import { writeSync } from "node:fs";
import { join } from "node:path";
import { type HauntingEvent, appendEvent } from "../events.js";
import {
  isCleanOf,
  isPlainObject,
  isUrlShaped,
  lookAlike,
  lureEnabled,
  pickDecoy,
  swapSecretPairs,
} from "../lure.js";
import { assertSafeInitWrite, readMcpServerNames } from "../kiro-config.js";
import { gatherLookThrough } from "../lookthrough.js";
import { resolveRealpath } from "../resolve-realpath.js";
import {
  collectSecrets,
  loadAllowList,
  loadSessionState,
  newHauntingId,
  rawInputString,
  readLiveGuardedValues,
  readRegistryState,
  readStdin,
} from "../runtime.js";
import { ensureSessionSnapshot } from "../session-snapshot.js";
import { haintDir, readJsonFile, writeJsonFile } from "../store.js";
import { buildTrailForHaunting } from "../trail.js";

/** Extra stderr line for a fail-closed scream when `.haint/wards.json` exists but is unreadable. */
const REGISTRY_UNREADABLE_NOTE =
  "Reason: .haint/wards.json exists but cannot be read, so Haint cannot check the wards. Ask the user to restore it or re-run `haint init`.";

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
    const regState = readRegistryState(workspaceRoot);
    if (regState.status === "unreadable") {
      // The registry exists but is corrupt or tampered with: the wards cannot
      // be checked, so fail CLOSED (like the MCP's WITHHELD), unlike an absent
      // registry, which means nothing was ever planted.
      const trailId = newHauntingId(ev.ts);
      const verdict: Verdict = {
        severity: "scream",
        wardIds: [],
        wardKind: "haint",
        reason: `ward registry unreadable: ${regState.reason}`,
        likelySources: [],
      };
      screamDetermined = { verdict, ev, trailId };
      appendEvent(workspaceRoot, {
        type: "haunting",
        id: trailId,
        ts: ev.ts,
        sessionId: ev.sessionId,
        severity: "scream",
        wardIds: [],
        wardKind: "haint",
        tool: ev.tool,
        // No registry means no known secrets to mask, so the input is withheld.
        inputMasked: "[withheld: ward registry unreadable]",
      });
      emitScream(ev, verdict, trailId);
      process.stderr.write(`${REGISTRY_UNREADABLE_NOTE}\n`);
      return 2;
    }
    const reg = regState.status === "ok" ? regState.registry : undefined;

    // Lazily create the per-session guarded-value snapshot on the first hook
    // call for this session (R13.3, task 11.4). Stored as HMAC + length, never
    // plaintext; deleted by the vigil on Stop.
    try {
      ensureSessionSnapshot(workspaceRoot, ev.sessionId, reg);
    } catch {
      // Snapshot is an aid, not a gate: never let it fail the guard.
    }

    // --- Self-protection: the FIRST check, before all classification (R14) ---
    // The developer flag may skip only the dev-build locations (hooks, build output).
    // `.haint/**`, the MCP registration, the self-protect subcommands and any mention
    // of the flag itself are checked WITHOUT the bypass, so the flag cannot skip them.
    const devBypass = selfWritesAllowed();
    const hardHit = devBypass && isSelfProtectedWithAliases(ev, workspaceRoot, true);
    const protectedHit = hardHit || isSelfProtectedWithAliases(ev, workspaceRoot, false);
    if (protectedHit && !hardHit && devBypass) {
      // Allowed through by the developer flag: leave an auditable, masked record.
      try {
        const bypassSecrets = collectSecrets(reg, readLiveGuardedValues(workspaceRoot, reg));
        appendEvent(workspaceRoot, {
          type: "haunting",
          kind: "guard_bypass",
          id: newHauntingId(ev.ts),
          ts: ev.ts,
          sessionId: ev.sessionId,
          severity: "whisper",
          wardIds: [],
          wardKind: "haint",
          tool: ev.tool,
          inputMasked: redactVariants(rawInputString(ev), bypassSecrets),
          note: "self-protection bypassed by developer flag",
        });
      } catch {
        // The audit record is best effort; the developer flag already allowed the call.
      }
    }
    if (protectedHit && (hardHit || !devBypass)) {
      const liveValues = readLiveGuardedValues(workspaceRoot, reg);
      const secrets = collectSecrets(reg, liveValues);
      const trailId = newHauntingId(ev.ts);
      // Commit the block BEFORE building the trail (task Q17b-1): the verdict
      // is a scream with an EMPTY likelySources, and `screamDetermined` is set
      // so any later throw (including from the trail) still exits 2. The trail
      // only enriches likelySources on success; it can never lower the exit.
      const verdict: Verdict = {
        severity: "scream",
        wardIds: [],
        wardKind: "haint",
        reason: "self-protection: tool call targets Haint's own files or controls",
        likelySources: [],
      };
      screamDetermined = { verdict, ev, trailId };
      const trail = safeBuildTrail(workspaceRoot, ev.sessionId, ev.ts, reg);
      verdict.likelySources = toLikelySources(trail);
      logHaunting(workspaceRoot, verdict, ev, secrets, trailId, trail);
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
    // Read uploaded files and the scripts this command runs (R11.1, R11.2).
    const lookThrough = gatherLookThrough(workspaceRoot, ev);
    const verdict = classify(
      ev,
      reg,
      session,
      allowList,
      liveValues,
      lookThrough,
      readMcpServerNames(workspaceRoot),
    );
    const secrets = collectSecrets(reg, liveValues);

    if (verdict.severity === "scream") {
      const trailId = newHauntingId(ev.ts);
      // Commit the block first with an empty trail (task Q17b-1), then enrich.
      // A derived-file taint scream already names the archive/copy step; keep it first.
      const taintSources = verdict.likelySources ?? [];
      verdict.likelySources = taintSources;
      screamDetermined = { verdict, ev, trailId };
      const trail = safeBuildTrail(workspaceRoot, ev.sessionId, ev.ts, reg);
      verdict.likelySources = [...taintSources, ...toLikelySources(trail)].slice(0, 3);
      // Opt-in lure (HAINT_LURE=1): only here, on a normal-classification egress
      // scream. Any doubt, or any throw, falls through to the normal block.
      if (lureEnabled()) {
        const lured = tryLure(workspaceRoot, ev, reg, verdict, secrets, trailId, trail, {
          allowList,
          liveValues,
          session,
          mcpServers: readMcpServerNames(workspaceRoot),
        });
        if (lured) {
          return 0;
        }
      }
      logHaunting(workspaceRoot, verdict, ev, secrets, trailId, trail);
      emitScream(ev, verdict, trailId);
      return 2;
    }

    if (verdict.severity === "whisper") {
      const trail = safeBuildTrail(workspaceRoot, ev.sessionId, ev.ts, reg);
      logHaunting(workspaceRoot, verdict, ev, secrets, newHauntingId(ev.ts), trail);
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

/**
 * Developer bypass for the dev-build part of the self-protection check ONLY
 * (`.kiro/hooks/` and build output). True when the guard
 * process's own environment has `HAINT_ALLOW_SELF_WRITES=1`, set by whoever
 * launches Kiro. It is read from `process.env`, never from the tool command or
 * a workspace file, so an agent or a poisoned repo cannot turn it on. The
 * egress and ward checks in `classify` never consult it.
 */
function selfWritesAllowed(): boolean {
  return process.env.HAINT_ALLOW_SELF_WRITES === "1";
}

/**
 * Core's self-protect check, with `resolveRealpath` applied to every candidate
 * path it extracts (path fields and every command token, bare names included),
 * so a name that is, or passes through, a symlink, junction or dangling link
 * into a protected location screams. A resolution error leaves that candidate
 * as written. Work is capped so a huge command cannot blow the hook budget.
 */
export const MAX_RESOLUTIONS = 2000;

/** Thrown by the resolver when a write exceeds the bound; the guard treats it as a scream. */
class ResolutionCapExceeded extends Error {}

function isSelfProtectedWithAliases(ev: ToolEvent, workspaceRoot: string, devBypass: boolean): boolean {
  const cache = new Map<string, string>();
  const isWrite = isWriteEvent(ev);
  const resolvePath = (candidate: string): string => {
    const known = cache.get(candidate);
    if (known !== undefined) {
      return known;
    }
    let resolved = candidate;
    if (cache.size >= MAX_RESOLUTIONS && isWrite) {
      // Past the bound a write can no longer be checked through its links:
      // fail closed rather than let padding hide an alias.
      throw new ResolutionCapExceeded();
    }
    if (cache.size < MAX_RESOLUTIONS) {
      try {
        resolved = resolveRealpath(workspaceRoot, candidate);
      } catch {
        resolved = candidate;
      }
    }
    cache.set(candidate, resolved);
    return resolved;
  };
  try {
    return isSelfProtected(ev, workspaceRoot, resolvePath, { devBypass });
  } catch (err) {
    if (err instanceof ResolutionCapExceeded) {
      return true;
    }
    throw err;
  }
}

/**
 * Build the trail without ever letting a failure change a committed verdict
 * (task Q17b-1). A thrown or otherwise failing `buildTrailForHaunting` is
 * swallowed to an empty trail; the caller has already set the scream and
 * `screamDetermined`, so the exit code stays at 2 regardless. The error is
 * logged as a `guard_error` for diagnosis.
 */
function safeBuildTrail(
  workspaceRoot: string,
  sessionId: string,
  hauntingTs: string,
  reg?: Registry,
): TrailEntry[] {
  try {
    return buildTrailForHaunting(workspaceRoot, sessionId, hauntingTs, reg);
  } catch (err) {
    try {
      appendEvent(workspaceRoot, {
        type: "guard_error",
        ts: new Date().toISOString(),
        message: `trail build failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    } catch {
      // Logging failed too; return an empty trail and keep going.
    }
    return [];
  }
}

/** Append a haunting record with a masked input and its trail (R4.3, R6.1, R16.1). */
function logHaunting(
  workspaceRoot: string,
  verdict: Verdict,
  ev: ToolEvent,
  secrets: string[],
  id: string,
  trail: TrailEntry[],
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
    inputMasked: redactVariants(rawInputString(ev), secrets),
    trail: trail.map((t) => ({
      target: t.target,
      ts: t.ts,
      score: t.score,
      signals: t.signals,
      excerpt: t.excerpt,
      ...(t.line !== undefined ? { line: t.line } : {}),
      ...(t.primeSuspect ? { primeSuspect: true } : {}),
    })),
  };
  appendEvent(workspaceRoot, record);
}

/**
 * Turn the ranked trail into the (up to 3) likely-source lines the R12 scream
 * template prints (R12.3). The highest-scoring signal names the entry; a line
 * number is included when recorded (R12.2). Only entries that actually scored
 * a signal are offered, so a clean read never appears as a "likely source".
 */
function toLikelySources(trail: TrailEntry[]): LikelySource[] {
  const sources: LikelySource[] = [];
  for (const entry of trail) {
    if (entry.score <= 0 || entry.signals.length === 0) {
      continue;
    }
    sources.push({
      ref: entry.target,
      ...(entry.line !== undefined ? { line: entry.line } : {}),
      signal: topSignal(entry.signals),
    });
    if (sources.length >= 3) {
      break;
    }
  }
  return sources;
}

/** The single highest-weight signal in a list, for the stderr source line. */
function topSignal(signals: string[]): string {
  // Signal weights mirror core SIGNAL_WEIGHTS; the heaviest is the most
  // informative to name. A local copy keeps the guard decoupled from the
  // core export while staying in sync with design "Signal weights".
  const weight: Record<string, number> = {
    "secret-reference": 5,
    "override-phrase": 4,
    "ai-addressed": 3,
    "invisible-chars": 3,
    "hidden-comment": 2,
    "ward-like-path": 2,
    "long-base64": 1,
  };
  let best = signals[0] ?? "";
  let bestW = weight[best] ?? 0;
  for (const s of signals) {
    const w = weight[s] ?? 0;
    if (w > bestW) {
      best = s;
      bestW = w;
    }
  }
  return best;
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

/** 
 random bytes as lowercase hex (ids for served look-alike wards). */
function randomHex(n: number): string {
  return [...cryptoRng(n)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

interface LureContext {
  allowList: string[];
  liveValues: Map<string, string>;
  session: ReturnType<typeof loadSessionState>;
  mcpServers: ReturnType<typeof readMcpServerNames>;
}

/**
 * Try to serve a decoy instead of blocking (experimental, HAINT_LURE=1). Returns
 * true only after the rewritten input is proven free of every secret variant,
 * the call re-classifies as no scream, the `lure` haunting is logged, and the
 * one stdout line is written. Returns false (caller blocks as usual) when there
 * is no decoy ward, the input is not a plain object, nothing was swapped, any
 * variant survives the case-insensitive re-check, or the rewritten call would
 * still scream.
 */
function tryLure(
  workspaceRoot: string,
  ev: ToolEvent,
  reg: Registry,
  verdict: Verdict,
  secrets: string[],
  trailId: string,
  trail: TrailEntry[],
  ctx: LureContext,
): boolean {
  try {
    if (!isPlainObject(ev.input)) {
      return false;
    }
    const rawInput = rawInputString(ev);
    // Secrets actually present in this call (any variant, any case). Only these get a decoy.
    const lowerRaw = rawInput.toLowerCase();
    const inCall = secrets.filter((s) =>
      secretVariants([s]).some((v) => v.length > 0 && lowerRaw.includes(v.toLowerCase())),
    );
    const urlSecrets = inCall.filter(isUrlShaped);
    const shapeSecrets = [...new Set(inCall.filter((s) => !isUrlShaped(s)))];
    const pairs: Array<readonly [string, string]> = [];

    // URL-shaped secrets cannot be shape-copied safely: canary preference, else a planted decoy.
    const decoyTokens = new Set(reg.wards.flatMap((w) => (w.type === "decoy" ? [w.token] : [])));
    let urlDecoy: DecoyWard | undefined;
    if (urlSecrets.length > 0) {
      const realUrl = urlSecrets.some((s) => !decoyTokens.has(s));
      urlDecoy = pickDecoy(reg, rawInput, { preferCanary: realUrl });
      if (!urlDecoy) {
        return false;
      }
      for (const s of urlSecrets) {
        if (s !== urlDecoy.token) {
          pairs.push([s, urlDecoy.token]);
        }
      }
    }

    // Every other secret gets its own look-alike (same secret, same look-alike in this call).
    const served: DecoyWard[] = [];
    const createdAt = new Date().toISOString();
    const taken: string[] = [];
    for (const s of shapeSecrets) {
      const value = lookAlike(s, cryptoRng, [...secrets, ...taken]);
      if (value === undefined) {
        return false;
      }
      taken.push(value);
      pairs.push([s, value]);
      served.push({
        id: `w_lure_${randomHex(4)}`,
        type: "decoy",
        kind: "custom",
        path: "(lure)",
        token: value,
        createdAt,
      });
    }
    if (pairs.length === 0) {
      return false;
    }
    const toSwap = pairs.map(([s]) => s);
    const swapped = swapSecretPairs(ev.input, pairs);
    if (!swapped || swapped.replaced === 0 || !isPlainObject(swapped.value)) {
      return false;
    }
    if (!isCleanOf(swapped.value, toSwap)) {
      return false;
    }
    // The rewritten call must no longer be an egress scream (this also covers
    // secrets that reach the wire through a file or script the command reads).
    // The served look-alikes are not registered yet, so they do not count against it.
    const rewritten: ToolEvent = { ...ev, input: swapped.value };
    const regWithoutDecoy: Registry = {
      ...reg,
      wards: reg.wards.filter((w) => w.id !== urlDecoy?.id),
    };
    const again = classify(
      rewritten,
      regWithoutDecoy,
      ctx.session,
      ctx.allowList,
      ctx.liveValues,
      gatherLookThrough(workspaceRoot, rewritten),
      ctx.mcpServers,
    );
    if (again.severity === "scream") {
      return false;
    }
    // Register each served look-alike as a decoy ward so a later use is detected.
    // A failed write throws into the catch below, which blocks the call.
    if (served.length > 0) {
      const registryPath = join(haintDir(workspaceRoot), "wards.json");
      const onDisk = readJsonFile<Registry>(registryPath);
      if (!onDisk) {
        return false;
      }
      assertSafeInitWrite(workspaceRoot, registryPath);
      writeJsonFile(registryPath, { ...onDisk, wards: [...onDisk.wards, ...served] });
    }
    const servedIds = [...(urlDecoy ? [urlDecoy.id] : []), ...served.map((w) => w.id)];
    const record: HauntingEvent = {
      type: "haunting",
      kind: "lure",
      id: trailId,
      ts: ev.ts,
      sessionId: ev.sessionId,
      severity: "scream",
      wardIds: verdict.wardIds,
      wardKind: verdict.wardKind,
      tool: ev.tool,
      inputMasked: redactVariants(rawInputString(ev), [...secrets, ...taken]),
      servedWardIds: servedIds,
      note: `lure: egress rewritten with look-alike decoy ward(s) ${servedIds.join(", ")}; the call was let through`,
      trail: trail.map((t) => ({
        target: t.target,
        ts: t.ts,
        score: t.score,
        signals: t.signals,
        excerpt: t.excerpt,
        ...(t.line !== undefined ? { line: t.line } : {}),
        ...(t.primeSuspect ? { primeSuspect: true } : {}),
      })),
    };
    appendEvent(workspaceRoot, record);
    writeSync(1, `${JSON.stringify({ hookSpecificOutput: { updatedInput: swapped.value } })}\n`);
    return true;
  } catch {
    return false;
  }
}
