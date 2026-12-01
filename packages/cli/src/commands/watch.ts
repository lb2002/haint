import { type Signal, commandHasEgress, redactLabel, scoreContent } from "@haint/core";
import { collectSecrets, loadRegistry, readLiveGuardedValues, readStdin } from "../runtime.js";

/** Largest payload `watch` will parse (technical contract: 1 MB). */
const MAX_PAYLOAD_BYTES = 1_000_000;

/**
 * The signals `watch` reports. These are the existing trail signal detectors
 * (`scoreContent`): the four injection signals plus `secret-reference` (a ward
 * named together with a way to send it off the machine). No new detection
 * logic lives here.
 */
const REPORTED: readonly Signal[] = [
  "ai-addressed",
  "override-phrase",
  "hidden-comment",
  "invisible-chars",
  "secret-reference",
];

/**
 * `haint watch`: the `UserPromptSubmit` hook entry (Q52). Advisory only.
 *
 * Reads the hook payload on stdin, takes the submitted `prompt`, and runs the
 * core injection-signal scan over it. When signals fire it prints exactly one
 * masked whisper line to stderr that names the signals. It never echoes the
 * prompt or any ward token, and it always exits 0: a prompt is not a tool
 * call, and the user may have good reasons to paste odd text.
 *
 * Fails open: any error is swallowed and the prompt goes through.
 */
export function runWatch(workspaceRoot: string): number {
  try {
    const prompt = promptFromPayload(readStdin());
    if (prompt.length === 0) {
      return 0;
    }
    const reg = loadRegistry(workspaceRoot);
    const found: string[] = [];
    if (reg) {
      const { signals } = scoreContent(prompt, reg);
      for (const s of signals) {
        if (REPORTED.includes(s)) {
          found.push(s);
        }
      }
    }
    // Egress intent only adds context to a prompt that already carries a signal.
    if (found.length > 0 && commandHasEgress(prompt)) {
      found.push("egress-intent");
    }
    if (found.length === 0) {
      return 0;
    }
    const secrets = reg ? collectSecrets(reg, readLiveGuardedValues(workspaceRoot, reg)) : [];
    // The line is built only from fixed signal names; redaction is a backstop.
    const line = `Haint whisper (advisory): your own submitted prompt contains patterns that look like injection signals (${found.join(", ")}). If you pasted text from elsewhere, check its source.`;
    process.stderr.write(`${redactLabel(line, secrets)}\n`);
    return 0;
  } catch {
    return 0;
  }
}

/** Pull the submitted prompt text out of a `UserPromptSubmit` payload. */
export function promptFromPayload(raw: string): string {
  if (raw.length === 0 || raw.length > MAX_PAYLOAD_BYTES) {
    return "";
  }
  try {
    const body = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
    const obj: unknown = JSON.parse(body);
    if (obj && typeof obj === "object" && "prompt" in obj) {
      const prompt = (obj as { prompt?: unknown }).prompt;
      return typeof prompt === "string" ? prompt : "";
    }
    return "";
  } catch {
    return "";
  }
}
