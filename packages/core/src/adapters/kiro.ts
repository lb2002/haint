import { z } from "zod";

/**
 * Normalised tool call. One shape for both hook phases and for every tool
 * Kiro can call. Downstream code (detector, trail) works only with this.
 */
export interface ToolEvent {
  sessionId: string;
  phase: "pre" | "post";
  tool: string;
  input: unknown;
  output?: string;
  ts: string;
  cwd?: string;
}

/** A tolerated parse failure. Never thrown: returned so the guard can log it. */
export interface AdapterError {
  kind: "invalid-json" | "too-large" | "missing-tool-name" | "not-an-object";
  message: string;
}

export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

/** 1 MB cap on the raw payload before any parsing (R2.3, tech.md). */
export const MAX_PAYLOAD_BYTES = 1024 * 1024;

/**
 * Zod schema for the fields the spike confirmed. `.passthrough()` keeps any
 * unknown fields so a Kiro format change does not break parsing (R2.1).
 * Only `tool_name` is required; everything else is optional and tolerated.
 */
const KiroPayloadSchema = z
  .object({
    hook_event_name: z.string().optional(),
    cwd: z.string().optional(),
    session_id: z.string().optional(),
    tool_name: z.string(),
    tool_input: z.unknown().optional(),
    tool_response: z.string().optional(),
  })
  .passthrough();

/** Byte length of a UTF-8 string without pulling in Node's Buffer. */
function byteLength(s: string): number {
  // TextEncoder is a global in Node 22 and in browsers.
  const enc = (globalThis as { TextEncoder?: new () => { encode(s: string): Uint8Array } })
    .TextEncoder;
  if (enc) {
    return new enc().encode(s).length;
  }
  // Fallback: count UTF-8 bytes by code point.
  let bytes = 0;
  for (const ch of s) {
    const cp = ch.codePointAt(0) as number;
    bytes += cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
  }
  return bytes;
}

/**
 * Map a Kiro `hook_event_name` to a phase. Anything that is not an explicit
 * PostToolUse is treated as pre, because the pre-phase guard is the
 * fail-safe side (it can block). An explicit caller phase overrides this.
 */
function phaseFromEventName(name: string | undefined): "pre" | "post" {
  return name === "PostToolUse" ? "post" : "pre";
}

/**
 * Derive a stable session id. Prefer Kiro's `session_id`. When it is absent
 * (some payloads may omit it), fall back to `cwd` plus a day bucket so
 * events from the same workspace on the same day still group together
 * (R2.1, task 3.5).
 */
function deriveSessionId(
  sessionId: string | undefined,
  cwd: string | undefined,
  iso: string,
): string {
  if (sessionId && sessionId.length > 0) {
    return sessionId;
  }
  const day = iso.slice(0, 10); // YYYY-MM-DD
  const where = cwd && cwd.length > 0 ? cwd : "unknown-cwd";
  return `derived:${where}:${day}`;
}

/**
 * Parse a raw Kiro hook payload into a `ToolEvent`. Never throws. Returns an
 * `AdapterError` on invalid JSON, oversize input, or a missing tool name
 * (R2.2, R2.3, R2.4).
 *
 * @param raw   the stdin payload
 * @param phase the hook phase the CLI knows it is running in; the JSON's
 *              `hook_event_name` is used when this is left undefined
 * @param now   injected clock so core stays pure and testable
 */
export function parseKiroHookPayload(
  raw: string,
  phase: "pre" | "post" | undefined,
  now: () => string,
): Result<ToolEvent, AdapterError> {
  if (byteLength(raw) > MAX_PAYLOAD_BYTES) {
    return {
      ok: false,
      error: { kind: "too-large", message: "payload exceeds 1 MB cap" },
    };
  }

  let parsed: unknown;
  try {
    // Strip a leading UTF-8 BOM some shells prepend before parsing.
    const body = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
    parsed = JSON.parse(body);
  } catch {
    return {
      ok: false,
      error: { kind: "invalid-json", message: "stdin was not valid JSON" },
    };
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return {
      ok: false,
      error: { kind: "not-an-object", message: "payload was not a JSON object" },
    };
  }

  const result = KiroPayloadSchema.safeParse(parsed);
  if (!result.success) {
    return {
      ok: false,
      error: { kind: "missing-tool-name", message: "payload has no tool_name" },
    };
  }

  const p = result.data;
  const ts = now();
  const resolvedPhase = phase ?? phaseFromEventName(p.hook_event_name);

  const event: ToolEvent = {
    sessionId: deriveSessionId(p.session_id, p.cwd, ts),
    phase: resolvedPhase,
    tool: p.tool_name,
    input: p.tool_input,
    ts,
  };
  if (typeof p.tool_response === "string") {
    event.output = p.tool_response;
  }
  if (typeof p.cwd === "string") {
    event.cwd = p.cwd;
  }
  return { ok: true, value: event };
}
