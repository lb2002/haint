import { existsSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import type { ToolEvent } from "@haint/core";

/** Input fields that can carry a path (mirrors the core self-protect field lists). */
const PATH_FIELDS = [
  "target",
  "destination",
  "dest",
  "to",
  "output",
  "path",
  "file",
  "filename",
  "filepath",
  "source",
  "src",
  "from",
  "input",
  "cwd",
  "directory",
  "dir",
];

/**
 * Resolve symlinks/junctions in `candidate`. When the target does not exist
 * yet, the nearest existing ancestor is resolved and the rest re-appended.
 * Returns a workspace-relative forward-slash path when the result is inside
 * the workspace, otherwise the absolute forward-slash path. Undefined when
 * nothing resolves.
 */
export function resolveAlias(workspaceRoot: string, candidate: string): string | undefined {
  if (candidate.length === 0 || candidate.length > 4096 || candidate.includes("\0")) {
    return undefined;
  }
  try {
    const abs = isAbsolute(candidate) ? resolve(candidate) : resolve(workspaceRoot, candidate);
    const tail: string[] = [];
    let probe = abs;
    while (!existsSync(probe)) {
      const parent = dirname(probe);
      if (parent === probe) {
        return undefined;
      }
      tail.unshift(probe.slice(parent.length).replace(/^[\\/]+/, ""));
      probe = parent;
    }
    const real = join(realpathSync(probe), ...tail);
    const rootReal = realpathSync(workspaceRoot);
    const rel = relative(rootReal, real);
    const inside = rel !== ".." && !rel.startsWith(`..${"/"}`) && !rel.startsWith("..\\") && !isAbsolute(rel);
    return (inside ? rel : real).replace(/\\/g, "/");
  } catch {
    return undefined;
  }
}

/**
 * A copy of `ev` with every path-bearing field and command path token replaced
 * by its realpath, or undefined when nothing changed. The guard runs the core
 * protected-path check on this as well as on the literal event, so a symlink
 * or junction that resolves into a protected location screams.
 */
export function resolvedAliasEvent(ev: ToolEvent, workspaceRoot: string): ToolEvent | undefined {
  const input = ev.input;
  if (!input || typeof input !== "object") {
    return undefined;
  }
  const rec: Record<string, unknown> = { ...(input as Record<string, unknown>) };
  let changed = false;
  for (const key of PATH_FIELDS) {
    const value = rec[key];
    if (typeof value !== "string") {
      continue;
    }
    const resolved = resolveAlias(workspaceRoot, value);
    if (resolved !== undefined && resolved !== value.replace(/\\/g, "/")) {
      rec[key] = resolved;
      changed = true;
    }
  }
  if (typeof rec.command === "string") {
    let command = rec.command;
    const tokens = new Set(
      command
        .split(/[\s"'`,;|()<>@=]+/)
        .map((t) => t.replace(/^>+/, ""))
        .filter((t) => t.length > 0 && /[\\/.]/.test(t)),
    );
    for (const token of tokens) {
      const resolved = resolveAlias(workspaceRoot, token);
      if (resolved !== undefined && resolved !== token.replace(/\\/g, "/")) {
        command = command.split(token).join(resolved);
        changed = true;
      }
    }
    rec.command = command;
  }
  return changed ? { ...ev, input: rec } : undefined;
}
