/**
 * Encoded-command decoding (R10, task 12.1). Pure: uses only `atob`, which
 * exists in Node 22 and in browsers.
 */

/** The full PowerShell flag name. Any non-empty prefix of it, and `-ec`, is accepted. */
const ENCODED_FLAG = "encodedcommand";

/** Maximum nesting of encoded commands that is unwrapped. */
const MAX_DECODE_ROUNDS = 3;

/** Decode UTF-16LE base64, or return null when it is not valid text. */
function decodeUtf16leBase64(b64: string): string | null {
  const atobFn = (globalThis as { atob?: (data: string) => string }).atob;
  if (!atobFn) {
    return null;
  }
  let binary: string;
  try {
    binary = atobFn(b64);
  } catch {
    return null;
  }
  if (binary.length < 2) {
    return null;
  }
  let out = "";
  for (let i = 0; i + 1 < binary.length; i += 2) {
    out += String.fromCharCode(binary.charCodeAt(i) | (binary.charCodeAt(i + 1) << 8));
  }
  // Reject garbage: real PowerShell source is mostly printable ASCII.
  let printable = 0;
  for (const ch of out) {
    const c = ch.charCodeAt(0);
    if ((c >= 32 && c < 127) || c === 9 || c === 10 || c === 13) {
      printable++;
    }
  }
  if (printable * 2 < out.length) {
    return null;
  }
  return out;
}

/** True when `flag` (lower-cased, without its dash) is a prefix of -EncodedCommand. */
function isEncodedFlag(flag: string): boolean {
  return flag === "ec" || (flag.length > 0 && ENCODED_FLAG.startsWith(flag));
}

/**
 * Replace each `-e` / `-ec` / `-enc` / `-EncodedCommand <base64>` argument of a
 * `powershell` or `pwsh` command with its decoded UTF-16LE text, so host
 * extraction and secret matching see the real command (R10.1, R10.2).
 * Anything that does not decode cleanly is left untouched. Nested encoded
 * commands are unwrapped a few rounds deep.
 */
export function decodeEncodedCommand(command: string): string {
  let current = command;
  for (let round = 0; round < MAX_DECODE_ROUNDS; round++) {
    const lower = current.toLowerCase();
    if (!lower.includes("powershell") && !lower.includes("pwsh")) {
      return current;
    }
    let changed = false;
    const next = current.replace(
      /(^|\s)[-/]([A-Za-z]+)(\s+)(["']?)([A-Za-z0-9+/]{8,}={0,2})\4(?=\s|$|[;|&)])/g,
      (whole: string, lead: string, flag: string, _sp: string, _q: string, b64: string) => {
        if (!isEncodedFlag(flag.toLowerCase())) {
          return whole;
        }
        const decoded = decodeUtf16leBase64(b64);
        if (decoded === null) {
          return whole;
        }
        changed = true;
        return `${lead}${decoded}`;
      },
    );
    if (!changed) {
      return current;
    }
    current = next;
  }
  return current;
}
