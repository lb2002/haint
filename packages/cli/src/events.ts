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
  /**
   * The withhold decision for this call's trail source, made once at observe time
   * from the full decoded command (or the file path). When true the excerpt is
   * never quoted. The CLI trail summary and the core trail both read this flag
   * and never derive it again. Absent on records written before it existed.
   */
  withhold?: boolean;
  /**
   * The decoded shell command, with every secret variant redacted. The guard
   * replays it to rebuild derived-file taint (archive then upload) across
   * calls. Absent for tools that run no shell command.
   */
  commandMasked?: string;
  /**
   * Possession-trail summary computed from the content read at observe time
   * (R6.2, R6.8). The full content is never stored — only the source id, the
   * injection signals, a 200-char excerpt, the matched line, and the score.
   * Absent on events whose content carried no scannable text.
   */
  trailSummary?: {
    /** File path, command ref, or fetched URL (R6.8). */
    source: string;
    score: number;
    signals: string[];
    excerpt: string;
    line?: number;
    /** True when a file source path was shortened to `dir/file` (no workspace cwd). */
    shortened?: boolean;
  };
}

export interface HauntingEvent {
  type: "haunting";
  /** `guard_bypass`: a self-protection hit the developer flag allowed through (audit record). */
  kind?: "guard_bypass" | "lure";
  // `lure`: an egress scream answered with a decoy-swapped call (experimental, HAINT_LURE=1).
  /** Short human-readable note, shown in the vigil report. */
  note?: string;
  /** lure: ids of the decoy wards whose values were served (never the values). */
  servedWardIds?: string[];
  id: string;
  ts: string;
  sessionId: string;
  severity: "whisper" | "wail" | "scream";
  wardIds: string[];
  wardKind: "decoy" | "guarded" | "mixed" | "haint";
  tool: string;
  inputMasked: string;
  /**
   * The ranked possession trail for this haunting (R6.1, design data model).
   * Each entry stores only the source id, score, signals, a 200-char excerpt,
   * and the matched line — never full file content (R6.6).
   */
  trail?: Array<{
    target: string;
    ts: string;
    score: number;
    signals: string[];
    excerpt: string;
    line?: number;
    primeSuspect?: boolean;
  }>;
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

/** Advisory record written by the `SubagentStop` hook. Never carries tool input. */
export interface SubagentStopEvent {
  type: "subagent_stop";
  ts: string;
  sessionId: string;
  /** Masked, length-capped agent name when the payload carries one. */
  agent?: string;
  /** Hauntings recorded for this session so far. */
  hauntings: number;
}

export type EventRecord =
  | ObservedEvent
  | HauntingEvent
  | GuardErrorEvent
  | AdapterErrorEvent
  | SubagentStopEvent;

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
