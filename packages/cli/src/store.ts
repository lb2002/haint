import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

/**
 * Normalise a workspace path for the registry: make it workspace-relative,
 * use forward slashes, and drop any leading `./`. Casing is preserved on disk
 * but matching elsewhere is case-insensitive (see core detect, task 3.1).
 */
export function toWorkspaceRelative(workspaceRoot: string, p: string): string {
  const abs = isAbsolute(p) ? p : resolve(workspaceRoot, p);
  let rel = relative(workspaceRoot, abs);
  if (sep === "\\") {
    rel = rel.replace(/\\/g, "/");
  }
  rel = rel.replace(/^\.\//, "");
  return rel;
}

/** Ensure a directory exists for a file path. */
export function ensureDirFor(filePath: string): void {
  mkdirSync(dirname(filePath), { recursive: true });
}

export function haintDir(workspaceRoot: string): string {
  return join(workspaceRoot, ".haint");
}

export function readJsonFile<T>(filePath: string): T | undefined {
  if (!existsSync(filePath)) {
    return undefined;
  }
  return JSON.parse(readFileSync(filePath, "utf8")) as T;
}

export function writeJsonFile(filePath: string, value: unknown): void {
  ensureDirFor(filePath);
  writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}
