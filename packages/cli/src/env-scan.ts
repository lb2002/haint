import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { qualifiesForGuard } from "@haint/core";

/** Parse a single `.env`-style line into `[name, value]`, or null if not an assignment. */
export function parseEnvLine(line: string): [string, string] | null {
  const trimmed = line.trim();
  if (trimmed === "" || trimmed.startsWith("#")) {
    return null;
  }
  // Allow an optional leading `export `.
  const withoutExport = trimmed.replace(/^export\s+/, "");
  const eq = withoutExport.indexOf("=");
  if (eq <= 0) {
    return null;
  }
  const name = withoutExport.slice(0, eq).trim();
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
    return null;
  }
  let value = withoutExport.slice(eq + 1).trim();
  // Strip a single layer of matching quotes.
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1);
  }
  return [name, value];
}

/**
 * Return the qualifying variable names in a `.env` file's content.
 * Only names are returned; values are never surfaced to the registry (R1.7).
 */
export function qualifyingVarNames(content: string): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const line of content.split(/\r?\n/)) {
    const pair = parseEnvLine(line);
    if (!pair) {
      continue;
    }
    const [name, value] = pair;
    if (seen.has(name)) {
      continue;
    }
    if (qualifiesForGuard(name, value)) {
      seen.add(name);
      names.push(name);
    }
  }
  return names;
}

/** True for files named `.env` or `.env.*` but not `*.example`. */
export function isEnvFile(name: string): boolean {
  if (name.endsWith(".example")) {
    return false;
  }
  return name === ".env" || name.startsWith(".env.");
}

/**
 * Scan the workspace root (top level only, per R1.7) for `.env` and `.env.*`
 * files. Returns each file's base name and its qualifying variable names.
 */
export function scanEnvFiles(workspaceRoot: string): Array<{ name: string; varNames: string[] }> {
  let entries: string[];
  try {
    entries = readdirSync(workspaceRoot);
  } catch {
    return [];
  }
  const results: Array<{ name: string; varNames: string[] }> = [];
  for (const name of entries.sort()) {
    if (!isEnvFile(name)) {
      continue;
    }
    let content: string;
    try {
      content = readFileSync(join(workspaceRoot, name), "utf8");
    } catch {
      continue;
    }
    results.push({ name, varNames: qualifyingVarNames(content) });
  }
  return results;
}
