import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Ensure each entry in `paths` is present in the workspace `.gitignore`.
 * Returns true if the file was changed. Existing entries are left untouched
 * and lines are appended under a Haint banner only when something is added.
 */
export function ensureGitignore(workspaceRoot: string, paths: string[]): boolean {
  const file = join(workspaceRoot, ".gitignore");
  const existing = existsSync(file) ? readFileSync(file, "utf8") : "";
  const present = new Set(
    existing
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l !== ""),
  );
  const missing = paths.filter((p) => !present.has(p));
  if (missing.length === 0) {
    return false;
  }
  let next = existing;
  if (next !== "" && !next.endsWith("\n")) {
    next += "\n";
  }
  next += "\n# Haint wards and runtime data\n";
  next += `${missing.join("\n")}\n`;
  writeFileSync(file, next, "utf8");
  return true;
}
