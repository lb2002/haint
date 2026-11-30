import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  type Registry,
  RegistrySchema,
  type SessionState,
  type ToolEvent,
  emptySessionState,
  observeTaint,
  taintContext,
} from "@haint/core";
import { parseEnvLine } from "./env-scan.js";
import { readEvents } from "./events.js";
import { haintDir } from "./store.js";

/** Load and validate the ward registry, or return undefined if absent. */
export function loadRegistry(workspaceRoot: string): Registry | undefined {
  const file = join(haintDir(workspaceRoot), "wards.json");
  if (!existsSync(file)) {
    return undefined;
  }
  const parsed = RegistrySchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
  return parsed.success ? parsed.data : undefined;
}

/** Result of looking for the ward registry: absent, usable, or present but broken. */
export type RegistryState =
  | { status: "absent" }
  | { status: "ok"; registry: Registry }
  | { status: "unreadable"; reason: string };

/**
 * Like {@link loadRegistry}, but tells "not initialised" (`absent`) apart from
 * "exists but cannot be read or validated" (`unreadable`). The guard fails open
 * on the first and closed on the second. Never throws.
 */
export function readRegistryState(workspaceRoot: string): RegistryState {
  const file = join(haintDir(workspaceRoot), "wards.json");
  if (!existsSync(file)) {
    return { status: "absent" };
  }
  try {
    const parsed = RegistrySchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
    return parsed.success
      ? { status: "ok", registry: parsed.data }
      : { status: "unreadable", reason: "wards.json does not match the registry schema" };
  } catch {
    return { status: "unreadable", reason: "wards.json cannot be read or parsed" };
  }
}

/** Shape of `.haint/allow-list.json` (R15.1). */
interface AllowListFile {
  version: 1;
  hosts: string[];
}

/** Absolute path of the allow-list file. */
export function allowListPath(workspaceRoot: string): string {
  return join(haintDir(workspaceRoot), "allow-list.json");
}

/** Load the host allow-list. The default is empty (R15.2). */
export function loadAllowList(workspaceRoot: string): string[] {
  const file = allowListPath(workspaceRoot);
  if (!existsSync(file)) {
    return [];
  }
  try {
    const data = JSON.parse(readFileSync(file, "utf8")) as AllowListFile;
    return Array.isArray(data.hosts) ? data.hosts : [];
  } catch {
    return [];
  }
}

/**
 * Reconstruct the session's known decoy tokens from prior `wail` hauntings
 * in the event log. The guard runs as a fresh process on every call, so
 * cross-call session state lives in the log, not in memory.
 *
 * Because masked inputs are stored (not raw tokens), we map a wail's ward
 * ids back to their decoy tokens via the registry.
 */
export function loadSessionState(
  workspaceRoot: string,
  sessionId: string,
  reg: Registry | undefined,
): SessionState {
  const state = emptySessionState();
  if (!reg) {
    return state;
  }
  const tokenById = new Map<string, string>();
  for (const w of reg.wards) {
    if (w.type === "decoy") {
      tokenById.set(w.id, w.token);
    }
  }
  const taint = taintContext(reg);
  for (const ev of readEvents(workspaceRoot)) {
    // Derived-file taint (Q44): replay this session's earlier commands, in log
    // order, so an archive made in one call taints its upload in a later call.
    if (ev.type === "observed" && ev.sessionId === sessionId && ev.commandMasked) {
      observeTaint(state.taintedFiles, ev.commandMasked, taint);
      continue;
    }
    if (ev.type !== "haunting" || ev.sessionId !== sessionId || ev.severity !== "wail") {
      continue;
    }
    for (const id of ev.wardIds) {
      const token = tokenById.get(id);
      if (token) {
        state.knownTokens.add(token);
      }
    }
  }
  // Load the per-session guarded snapshot (HMAC + length) if one exists
  // (R13.3). The snapshot carries no plaintext; it records which guarded
  // variables were present at session start and their length.
  const snapFile = join(haintDir(workspaceRoot), `session-${safeSessionId(sessionId)}.json`);
  if (existsSync(snapFile)) {
    try {
      const snap = JSON.parse(readFileSync(snapFile, "utf8")) as {
        vars?: Record<string, { hmac: string; length: number }>;
      };
      if (snap.vars) {
        for (const [name, entry] of Object.entries(snap.vars)) {
          state.guardedHmacs.set(name, { hmac: entry.hmac, length: entry.length });
        }
      }
    } catch {
      // A corrupt snapshot is ignored; the live file remains the primary source.
    }
  }
  return state;
}

/** Sanitise a session id to the file-safe form used for snapshot files. */
function safeSessionId(sessionId: string): string {
  return sessionId.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120);
}

/**
 * Read the live values of guarded variables from the workspace `.env*`
 * files at check time and return a `varName -> value` map (task 10.1).
 * Values are never stored in `.haint/`; they live only for this call.
 */
export function readLiveGuardedValues(
  workspaceRoot: string,
  reg: Registry | undefined,
): Map<string, string> {
  const values = new Map<string, string>();
  if (!reg) {
    return values;
  }
  for (const w of reg.wards) {
    if (w.type !== "guarded") {
      continue;
    }
    const file = join(workspaceRoot, w.path);
    if (!existsSync(file)) {
      continue;
    }
    let content: string;
    try {
      content = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    const wanted = new Set(w.varNames);
    for (const line of content.split(/\r?\n/)) {
      const pair = parseEnvLine(line);
      if (!pair) {
        continue;
      }
      const [name, value] = pair;
      if (wanted.has(name) && value.length > 0) {
        values.set(name, value);
      }
    }
  }
  return values;
}

/** Secrets to redact from logged output: decoy tokens + live guarded values. */
export function collectSecrets(
  reg: Registry | undefined,
  liveGuardedValues: Map<string, string>,
): string[] {
  const secrets: string[] = [];
  if (reg) {
    for (const w of reg.wards) {
      if (w.type === "decoy" && w.token.length > 0) {
        secrets.push(w.token);
      }
    }
  }
  for (const value of liveGuardedValues.values()) {
    if (value.length > 0) {
      secrets.push(value);
    }
  }
  return secrets;
}

/** Read the raw stdin payload synchronously (hook contract: JSON on stdin). */
export function readStdin(): string {
  try {
    return readFileSync(0, "utf8");
  } catch {
    return "";
  }
}

/** Derive a short haunting id from a timestamp and some entropy. */
export function newHauntingId(ts: string): string {
  const compact = ts.replace(/[^0-9]/g, "").slice(0, 14);
  const rand = Math.random().toString(36).slice(2, 8);
  return `h_${compact}_${rand}`;
}

/** Extract the raw tool input as a compact string for masking/logging. */
export function rawInputString(ev: ToolEvent): string {
  try {
    return JSON.stringify(ev.input);
  } catch {
    return "";
  }
}
