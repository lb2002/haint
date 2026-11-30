import { lstatSync, readlinkSync } from "node:fs";
import { dirname, isAbsolute, join, parse, relative, resolve, sep } from "node:path";

/** At least the OS's own limit (Windows allows 63 hops), so a chain the OS can follow, we follow. */
const MAX_HOPS = 64;

/** Strip the Win32 namespace prefixes `readlink` can return for junctions. */
function cleanLinkTarget(target: string): string {
  return target.replace(/^\\\\\?\\UNC\\/i, "\\\\").replace(/^(\\\\\?\\|\\\?\?\\)/, "");
}

/**
 * The one link-resolving function for self-protection. Resolves every symlink
 * and junction in `candidate` (relative to `workspaceRoot` unless absolute),
 * one path component at a time with `lstat`, so a DANGLING link is followed to
 * where it points instead of being mistaken for a missing file. A component
 * that does not exist ends the walk and the remaining names are appended as
 * written. `..` is applied after links are resolved, as the OS does.
 *
 * Returns an absolute, forward-slash path. A chain longer than the hop limit
 * is returned as walked so far (the OS refuses such a chain too).
 */
export function resolveRealpath(workspaceRoot: string, candidate: string): string {
  if (candidate.length === 0 || candidate.includes("\0")) {
    return candidate;
  }
  const start = isAbsolute(candidate) ? candidate : `${workspaceRoot}${sep}${candidate}`;
  let { root: current } = parse(start);
  let pending = start.slice(current.length).split(/[\\/]+/);
  let hops = 0;
  while (pending.length > 0) {
    const name = pending.shift() as string;
    if (name === "" || name === ".") {
      continue;
    }
    if (name === "..") {
      current = dirname(current);
      continue;
    }
    const next = join(current, name);
    let target: string;
    try {
      if (!lstatSync(next).isSymbolicLink()) {
        current = next;
        continue;
      }
      if (++hops > MAX_HOPS) {
        return toSlashes(join(next, ...pending));
      }
      target = cleanLinkTarget(readlinkSync(next));
    } catch {
      // Nothing there (or unreadable): keep the rest of the names as written.
      return toSlashes(resolve(join(next, ...pending)));
    }
    const targetRoot = parse(target).root;
    if (targetRoot !== "") {
      current = parse(resolve(current, targetRoot)).root;
      pending = [...target.slice(targetRoot.length).split(/[\\/]+/), ...pending];
    } else {
      pending = [...target.split(/[\\/]+/), ...pending];
    }
  }
  return toSlashes(current);
}

function toSlashes(p: string): string {
  return p.replace(/\\/g, "/");
}

const sameFile = (a: string, b: string): boolean =>
  process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;

/**
 * Refuse an `init` write that is not a plain path inside the workspace: no
 * component from the workspace root down to `target` may be a symlink or
 * junction (dangling ones included), and `target` may not climb out with `..`.
 * Built on `resolveRealpath`: a link-free path resolves to itself.
 */
export function assertPlainWorkspacePath(workspaceRoot: string, target: string): void {
  const rel = relative(workspaceRoot, target);
  if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new Error(`"${target}" is outside the workspace; refusing to write it`);
  }
  const rootReal = resolveRealpath(workspaceRoot, ".");
  const expected = resolveRealpath(rootReal, rel.length > 0 ? rel : ".");
  const plain = `${rootReal}/${rel.replace(/\\/g, "/")}`.replace(/\/+$/, "");
  if (!sameFile(expected, plain)) {
    throw new Error(
      `"${target}" is, or passes through, a symlink or junction (it resolves to "${expected}"); refusing to write it. Remove the link and run haint init again.`,
    );
  }
}
