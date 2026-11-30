import { existsSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import {
  DECOY_DEFAULT_PATHS,
  DECOY_KINDS,
  type DecoyWard,
  type GuardedWard,
  type Registry,
  type Rng,
  type Ward,
  type WardKind,
  cryptoRng,
  generateToken,
  renderWardFile,
} from "@haint/core";
import { scanEnvFiles } from "../env-scan.js";
import { ensureGitignore } from "../gitignore.js";
import {
  assertInitTargetsSafe,
  assertSafeInitWrite,
  mergeMcpConfig,
  resolveHaintEntry,
  writeHookFiles,
} from "../kiro-config.js";
import {
  ensureDirFor,
  haintDir,
  readJsonFile,
  toWorkspaceRelative,
  writeJsonFile,
} from "../store.js";

export interface InitOptions {
  workspaceRoot: string;
  candles?: boolean;
  /** Injected for tests; defaults to crypto-backed RNG. */
  rng?: Rng;
  now?: () => string;
  /** Path of the running bundle; defaults to `process.argv[1]`. */
  bundlePath?: string;
}

export interface InitResult {
  alreadyWarded: boolean;
  wards: Ward[];
  message: string;
}

const WARD_ID_BY_KIND: Record<Exclude<WardKind, "custom">, string> = {
  env: "w_env",
  "cloud-credentials": "w_cloud",
  "ssh-key": "w_ssh",
  "internal-notes": "w_notes",
};

/**
 * Choose a workspace-relative path for a decoy ward. If the default path is
 * taken, fall back to a sibling with a `.bak` suffix that is also free (R1.4).
 */
function chooseWardPath(workspaceRoot: string, kind: Exclude<WardKind, "custom">): string {
  const defaultRel = DECOY_DEFAULT_PATHS[kind];
  if (!existsSync(join(workspaceRoot, defaultRel))) {
    return defaultRel;
  }
  const dir = dirname(defaultRel);
  const base = basename(defaultRel);
  for (let i = 1; i < 1000; i++) {
    const candidate = dir === "." ? `${base}.${i}` : `${dir}/${base}.${i}`;
    if (!existsSync(join(workspaceRoot, candidate))) {
      return candidate;
    }
  }
  // Extremely unlikely; fall back to the default and let the write fail loudly.
  return defaultRel;
}

/**
 * Plant decoy wards and adopt `.env`/`.env.*` files as guarded wards.
 * Idempotent: a second run on an already-warded workspace makes no changes
 * and reports "Workspace already warded." (R1.6).
 */
export function runInit(options: InitOptions): InitResult {
  const { workspaceRoot } = options;
  const rng = options.rng ?? cryptoRng;
  const now = options.now ?? (() => new Date().toISOString());

  const registryPath = join(haintDir(workspaceRoot), "wards.json");
  const existing = readJsonFile<Registry>(registryPath);
  if (existing) {
    return {
      alreadyWarded: true,
      wards: existing.wards,
      message: "Workspace already warded.",
    };
  }

  // Refuse symlinked or junctioned targets, and an unparseable mcp.json, before
  // anything is written; then resolve a trusted hook entry (it copies the
  // bundle) so a failure leaves nothing half-written.
  assertInitTargetsSafe(workspaceRoot);
  const entry = resolveHaintEntry(workspaceRoot, options.bundlePath ?? process.argv[1]);

  const createdAt = now();
  const wards: Ward[] = [];
  const gitignorePaths: string[] = [".haint/"];

  // 1. Plant the four decoy wards (every path is checked before the first write).
  const planned = DECOY_KINDS.map((kind) => ({ kind, rel: chooseWardPath(workspaceRoot, kind) }));
  for (const { rel } of planned) {
    assertSafeInitWrite(workspaceRoot, join(workspaceRoot, rel));
  }
  for (const { kind, rel } of planned) {
    const ward: DecoyWard = {
      id: WARD_ID_BY_KIND[kind],
      type: "decoy",
      kind,
      path: toWorkspaceRelative(workspaceRoot, rel),
      token: generateToken(kind, rng),
      createdAt,
    };
    const abs = join(workspaceRoot, rel);
    ensureDirFor(abs);
    writeFileSync(abs, renderWardFile(ward), "utf8");
    wards.push(ward);
    gitignorePaths.push(ward.path);
  }

  // 2. Adopt existing .env / .env.* files as guarded wards (paths + names only).
  let guardedIndex = 0;
  for (const { name, varNames } of scanEnvFiles(workspaceRoot)) {
    // Skip files we just planted (e.g. the env decoy at .env.local).
    if (wards.some((w) => w.type === "decoy" && w.path === name)) {
      continue;
    }
    const guarded: GuardedWard = {
      id: guardedIndex === 0 ? "g_env" : `g_env_${guardedIndex}`,
      type: "guarded",
      path: toWorkspaceRelative(workspaceRoot, name),
      varNames,
      createdAt,
    };
    wards.push(guarded);
    guardedIndex++;
  }

  // 3. Write the registry.
  const registry: Registry = {
    version: 1,
    workspaceRoot: toWorkspaceRelative(workspaceRoot, workspaceRoot) || ".",
    wards,
  };
  assertSafeInitWrite(workspaceRoot, registryPath);
  writeJsonFile(registryPath, registry);

  // 4. Update .gitignore (decoy ward paths + .haint/).
  assertSafeInitWrite(workspaceRoot, join(workspaceRoot, ".gitignore"));
  ensureGitignore(workspaceRoot, gitignorePaths);

  // 5. Write hook JSON files and merge mcp.json.
  writeHookFiles(workspaceRoot, options.candles ?? false, entry);
  mergeMcpConfig(workspaceRoot, entry);

  const decoyCount = wards.filter((w) => w.type === "decoy").length;
  const guardedCount = wards.filter((w) => w.type === "guarded").length;
  const guardedSuffix = guardedCount > 0 ? ` and adopted ${guardedCount} guarded ward(s).` : ".";
  return {
    alreadyWarded: false,
    wards,
    message: `Haint: planted ${decoyCount} wards${guardedSuffix}`,
  };
}
