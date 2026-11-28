import { existsSync, readFileSync } from "node:fs";
import { allowListPath } from "../runtime.js";
import { writeJsonFile } from "../store.js";

/** On-disk shape of `.haint/allow-list.json` (R15.1). */
interface AllowListFile {
  version: 1;
  hosts: string[];
}

export interface AllowResult {
  added: boolean;
  host: string;
  message: string;
}

/**
 * Normalise a host argument the way `extractHosts` does: lowercase, strip a
 * scheme, userinfo, port, and a trailing dot. Exact-match only (R15.3).
 */
function normaliseHost(raw: string): string {
  let h = raw.trim().toLowerCase();
  h = h.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
  const at = h.lastIndexOf("@");
  if (at !== -1) {
    h = h.slice(at + 1);
  }
  h = h.split(/[/?#]/)[0] ?? h;
  const colon = h.indexOf(":");
  if (colon !== -1) {
    h = h.slice(0, colon);
  }
  return h.replace(/\.$/, "");
}

/**
 * `haint allow <host>`: add a host to the allow-list (R15.1). This command
 * is meant to run from the developer's own terminal. When an agent tries to
 * run it as a tool call, the PreToolUse guard self-protection (R14.1) blocks
 * it before it ever executes.
 *
 * Defense in depth (Q15c step 5): it refuses to run unless stdin is an
 * interactive TTY or `--yes` is passed, so a non-interactive invocation that
 * somehow slipped past the guard still cannot silently widen the allow-list.
 *
 * Returns a result object; the caller prints the message. Idempotent: a host
 * already present is not duplicated.
 */
export function runAllow(
  workspaceRoot: string,
  hostArg: string | undefined,
  opts: { interactive: boolean; yes: boolean },
): AllowResult {
  if (!opts.interactive && !opts.yes) {
    return {
      added: false,
      host: "",
      message:
        "haint allow: refusing to run non-interactively; re-run in a terminal or pass --yes.",
    };
  }

  const host = normaliseHost(hostArg ?? "");
  if (host.length === 0) {
    return { added: false, host, message: "haint allow: a host is required." };
  }

  const file = allowListPath(workspaceRoot);
  let data: AllowListFile = { version: 1, hosts: [] };
  if (existsSync(file)) {
    try {
      const parsed = JSON.parse(readFileSync(file, "utf8")) as AllowListFile;
      if (Array.isArray(parsed.hosts)) {
        data = { version: 1, hosts: parsed.hosts };
      }
    } catch {
      data = { version: 1, hosts: [] };
    }
  }

  if (data.hosts.includes(host)) {
    return { added: false, host, message: `Haint: ${host} is already allowed.` };
  }

  data.hosts.push(host);
  writeJsonFile(file, data);
  return { added: true, host, message: `Haint: allowed ${host}.` };
}
