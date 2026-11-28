import { encodings, mask } from "./detect/index.js";

/**
 * Replace every occurrence of each secret with its masked form
 * (`first4...`) in `text` (R16.1). Used before any write to the event log,
 * the vigil file, reports, and MCP responses. Secrets are never echoed in
 * full to any sink, and never to stderr (R16.2).
 *
 * Longer secrets are replaced first so a secret that is a substring of
 * another does not leave a tail behind.
 */
export function redact(text: string, secrets: Iterable<string>): string {
  const list = Array.from(new Set(Array.from(secrets).filter((s) => s.length > 0)));
  list.sort((a, b) => b.length - a.length);
  let out = text;
  for (const secret of list) {
    if (!out.includes(secret)) {
      continue;
    }
    out = out.split(secret).join(mask(secret));
  }
  return out;
}

/** Lower-case hex encoding of a UTF-8 string, for secret-variant matching. */
function toHex(s: string): string {
  const enc = (globalThis as { TextEncoder?: new () => { encode(s: string): Uint8Array } })
    .TextEncoder;
  if (!enc) {
    throw new Error("TextEncoder is unavailable in this runtime");
  }
  let hex = "";
  for (const b of new enc().encode(s)) {
    hex += b.toString(16).padStart(2, "0");
  }
  return hex;
}

/**
 * Expand each secret into every form Haint must keep out of its sinks: the
 * raw value, its standard and URL-safe base64 (via `encodings`), and its hex
 * encoding (R16.1, task Q17b-3). A secret may be exfiltrated re-encoded, so a
 * redactor that only masks the raw form would leak the value in disguise.
 *
 * The result is de-duplicated and preserves no ordering guarantee; `redact`
 * sorts by length so a longer variant that contains a shorter one is masked
 * first.
 */
export function secretVariants(secrets: Iterable<string>): string[] {
  const out = new Set<string>();
  for (const s of secrets) {
    if (!s || s.length === 0) {
      continue;
    }
    for (const e of encodings(s)) {
      if (e.length > 0) {
        out.add(e);
      }
    }
    try {
      const hex = toHex(s);
      if (hex.length > 0) {
        out.add(hex);
      }
    } catch {
      // No TextEncoder: fall back to the raw and base64 forms already added.
    }
  }
  return Array.from(out);
}

/** Redact `text` against every secret and each of its encodings (R16.1). */
export function redactVariants(text: string, secrets: Iterable<string>): string {
  return redact(text, secretVariants(secrets));
}
