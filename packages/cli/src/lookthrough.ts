import { closeSync, existsSync, openSync, readFileSync, readSync, statSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import {
  type LookThroughContent,
  NPM_INSTALL_LIFECYCLE,
  type ToolEvent,
  decodeEncodedCommand,
  planLookThrough,
} from "@haint/core";

/** Read cap per file (R11.1, R11.2). */
const MAX_FILE_BYTES = 1024 * 1024;
/** Total cap on files read for one tool call, to stay inside the hook time budget. */
const MAX_FILES = 12;
/** `npm run` follows package.json, then the script file it names (R11.2). */
const MAX_NPM_DEPTH = 2;

/** Read up to 1 MB of a local file, or null when it is missing or not a file. */
function readCapped(path: string): string | null {
  try {
    if (!existsSync(path)) {
      return null;
    }
    const st = statSync(path);
    if (!st.isFile()) {
      return null;
    }
    const size = Math.min(st.size, MAX_FILE_BYTES);
    const buf = Buffer.alloc(size);
    const fd = openSync(path, "r");
    try {
      readSync(fd, buf, 0, size, 0);
    } finally {
      closeSync(fd);
    }
    return buf.toString("utf8");
  } catch {
    return null;
  }
}

function resolveLocal(workspaceRoot: string, p: string): string {
  return isAbsolute(p) ? p : join(workspaceRoot, p);
}

/** The `scripts` table of the workspace root package.json, or an empty one. */
function readPackageScripts(workspaceRoot: string): Record<string, string> {
  const text = readCapped(join(workspaceRoot, "package.json"));
  if (text === null) {
    return {};
  }
  try {
    const pkg = JSON.parse(text) as { scripts?: unknown };
    const out: Record<string, string> = {};
    if (pkg.scripts && typeof pkg.scripts === "object") {
      for (const [name, body] of Object.entries(pkg.scripts as Record<string, unknown>)) {
        if (typeof body === "string") {
          out[name] = body;
        }
      }
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * Read the files a shell command uploads and the scripts it runs, so
 * `classify` can scan their content (R11.1, R11.2, tasks 12.3, 13.1, 13.2).
 *
 *  - uploads: `@file`, `-InFile`, `-T`, `-F name=@file`, `--data-binary @file`;
 *  - scripts: `node x.js`, `python x.py`, `.\x.ps1`, `powershell -File x.ps1`,
 *    `cmd /c x.bat`, `bash x.sh`: one hop;
 *  - `npm run <x>`: the package.json script body, then the file it runs (two
 *    hops); `npm install` / `npm ci`: the root lifecycle scripts.
 *
 * Each file is read up to 1 MB. Missing files are skipped. Encoded PowerShell
 * is decoded first so an encoded `node x.js` is still followed.
 */
export function gatherLookThrough(workspaceRoot: string, ev: ToolEvent): LookThroughContent {
  try {
    return gather(workspaceRoot, ev);
  } catch {
    // Look-through is an aid: a read failure must never fail the guard.
    return { uploads: [], scripts: [] };
  }
}

function gather(workspaceRoot: string, ev: ToolEvent): LookThroughContent {
  const content: LookThroughContent = { uploads: [], scripts: [] };
  const input = ev.input;
  if (!input || typeof input !== "object") {
    return content;
  }
  const command = (input as Record<string, unknown>).command;
  if (typeof command !== "string" || command.length === 0) {
    return content;
  }

  let filesRead = 0;
  const seen = new Set<string>();
  const readOnce = (p: string): string | null => {
    const abs = resolveLocal(workspaceRoot, p);
    if (seen.has(abs) || filesRead >= MAX_FILES) {
      return null;
    }
    seen.add(abs);
    const text = readCapped(abs);
    if (text !== null) {
      filesRead++;
    }
    return text;
  };

  const plan = planLookThrough(decodeEncodedCommand(command));

  for (const f of plan.uploadFiles) {
    const text = readOnce(f);
    if (text !== null) {
      content.uploads.push(text);
    }
  }
  for (const f of plan.scriptFiles) {
    const text = readOnce(f);
    if (text !== null) {
      content.scripts.push(text);
    }
  }

  if (plan.npmRuns.length > 0 || plan.npmInstall) {
    const scripts = readPackageScripts(workspaceRoot);
    const bodies: string[] = [];
    for (const name of plan.npmRuns) {
      for (const key of [`pre${name}`, name, `post${name}`]) {
        if (scripts[key] !== undefined) {
          bodies.push(scripts[key] as string);
        }
      }
    }
    if (plan.npmInstall) {
      for (const key of NPM_INSTALL_LIFECYCLE) {
        if (scripts[key] !== undefined) {
          bodies.push(scripts[key] as string);
        }
      }
    }
    // Hop 1: the package.json script body. Hop 2 (npm run only): the file it runs.
    const depthForFiles = plan.npmRuns.length > 0 ? MAX_NPM_DEPTH : 1;
    for (const body of bodies) {
      content.scripts.push(body);
      if (depthForFiles >= 2 || plan.npmInstall) {
        for (const f of planLookThrough(body).scriptFiles) {
          const text = readOnce(f);
          if (text !== null) {
            content.scripts.push(text);
          }
        }
      }
    }
  }

  return content;
}
