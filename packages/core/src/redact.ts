import { mask } from "./detect/index.js";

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
