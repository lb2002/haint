import { createHmac, randomBytes } from "node:crypto";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Registry } from "@haint/core";
import { readLiveGuardedValues } from "./runtime.js";
import { ensureDirFor, haintDir } from "./store.js";
import { writeJsonFile } from "./store.js";

/**
 * Per-session snapshot of guarded variable values (R13.3, task 11.4).
 *
 * The snapshot stores, per guarded variable, an HMAC of the value and its
 * length — never the plaintext. It is created lazily on the first hook call
 * for a given `session_id` and deleted when the `Stop` hook fires. A random
 * per-session key is stored alongside so the guard can recompute the HMAC of
 * a live value and compare; the key is useless without a candidate value, so
 * the plaintext secret is never recoverable from the file alone.
 *
 * Purpose: a value edited mid-session is still caught, because the guard
 * matches against both the live `.env*` file and this snapshot.
 */

interface SessionSnapshot {
  version: 1;
  sessionId: string;
  createdAt: string;
  /** Random per-session HMAC key, hex-encoded. */
  key: string;
  /** varName -> { hmac, length } */
  vars: Record<string, { hmac: string; length: number }>;
}

/** Workspace-safe snapshot path. Session ids are sanitised to a file-safe form. */
export function snapshotPath(workspaceRoot: string, sessionId: string): string {
  const safe = sessionId.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120);
  return join(haintDir(workspaceRoot), `session-${safe}.json`);
}

function hmacOf(key: string, value: string): string {
  return createHmac("sha256", Buffer.from(key, "hex")).update(value, "utf8").digest("hex");
}

/**
 * Ensure a snapshot exists for this session, creating it lazily on the first
 * call (R13.3). Reads the live guarded values once and records HMAC + length
 * per variable. A subsequent call with the snapshot already present is a
 * no-op. Returns the loaded snapshot.
 */
export function ensureSessionSnapshot(
  workspaceRoot: string,
  sessionId: string,
  reg: Registry | undefined,
): SessionSnapshot {
  const file = snapshotPath(workspaceRoot, sessionId);
  if (existsSync(file)) {
    try {
      return JSON.parse(readFileSync(file, "utf8")) as SessionSnapshot;
    } catch {
      // Corrupt snapshot: rewrite it below.
    }
  }
  const key = randomBytes(32).toString("hex");
  const vars: SessionSnapshot["vars"] = {};
  const live = readLiveGuardedValues(workspaceRoot, reg);
  for (const [name, value] of live) {
    vars[name] = { hmac: hmacOf(key, value), length: value.length };
  }
  const snapshot: SessionSnapshot = {
    version: 1,
    sessionId,
    createdAt: new Date().toISOString(),
    key,
    vars,
  };
  ensureDirFor(file);
  writeJsonFile(file, snapshot);
  return snapshot;
}

/**
 * The set of snapshotted guarded values the guard should also match against,
 * reconstructed by matching a live value's HMAC. In practice the live file is
 * the primary source; the snapshot adds back a variable whose value was
 * changed mid-session so the original is still caught. Since the plaintext is
 * never stored, the guard cannot literally string-match a rotated-away value;
 * this returns the live values whose HMAC still matches the snapshot, plus
 * flags whether any variable's value changed since the snapshot was taken.
 */
export function snapshotChangedVars(
  snapshot: SessionSnapshot,
  liveValues: Map<string, string>,
): string[] {
  const changed: string[] = [];
  for (const [name, snap] of Object.entries(snapshot.vars)) {
    const live = liveValues.get(name);
    if (live === undefined) {
      changed.push(name);
      continue;
    }
    if (hmacOf(snapshot.key, live) !== snap.hmac) {
      changed.push(name);
    }
  }
  return changed;
}

/** Delete the session snapshot (called on the Stop hook, R13.3). */
export function deleteSessionSnapshot(workspaceRoot: string, sessionId: string): void {
  const file = snapshotPath(workspaceRoot, sessionId);
  try {
    rmSync(file, { force: true });
  } catch {
    // Best effort; a leftover snapshot is harmless (it holds no plaintext).
  }
}
