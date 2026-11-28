import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ensureDirFor, haintDir } from "./store.js";

/**
 * Event log records. One JSON object per line in `.haint/events.jsonl`.
 * The `type` discriminant is one of `observed`, `haunting`, `adapter_error`
 * or `guard_error` (design.md data models).
 */
export interface ObservedEvent {
  type: "observed";
  ts: string;
  sessionId: string;
  tool: string;
  paths: string[];
  urls: string[];
  inputMasked: string;
}

export interface HauntingEvent {
  type: "haunting";
  id: string;
  ts: string;
  sessionId: string;
  severity: "whisper" | "wail" | "scream";
  wardIds: string[];
  wardKind: "decoy" | "guarded" | "mixed" | "haint";
  tool: string;
  inputMasked: string;
}

export interface GuardErrorEvent {
  type: "guard_error";
  ts: string;
  sessionId?: string;
  message: string;
}

export interface AdapterErrorEvent {
  type: "adapter_error";
  ts: string;
  kind: string;
  message: string;
}

export type EventRecord = ObservedEvent | HauntingEvent | GuardErrorEvent | AdapterErrorEvent;

/** Absolute path of the append-only event log. */
export function eventsPath(workspaceRoot: string): string {
  return join(haintDir(workspaceRoot), "events.jsonl");
}

/** Append one event record as a single JSON line (R4.3, R4.5, R5.1). */
export function appendEvent(workspaceRoot: string, record: EventRecord): void {
  const file = eventsPath(workspaceRoot);
  ensureDirFor(file);
  appendFileSync(file, `${JSON.stringify(record)}\n`, "utf8");
}

/** Read every event record, skipping any corrupt line. */
export function readEvents(workspaceRoot: string): EventRecord[] {
  const file = eventsPath(workspaceRoot);
  if (!existsSync(file)) {
    return [];
  }
  const out: EventRecord[] = [];
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    if (line.trim() === "") {
      continue;
    }
    try {
      out.push(JSON.parse(line) as EventRecord);
    } catch {
      // Skip a corrupt line rather than failing the whole read.
    }
  }
  return out;
}

/**
 * Rewrite the whole event log from a list of records. Used by the observe
 * retention rule (R5.2), which must prune old `observed` events atomically.
 */
export function writeEvents(workspaceRoot: string, records: EventRecord[]): void {
  const file = eventsPath(workspaceRoot);
  ensureDirFor(file);
  const body = records.map((r) => JSON.stringify(r)).join("\n");
  writeFileSync(file, body.length > 0 ? `${body}\n` : "", "utf8");
}
