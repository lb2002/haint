import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DecoyWard, Registry } from "@haint/core";
import { ensureGitignore } from "../gitignore.js";
import { assertSafeInitWrite } from "../kiro-config.js";
import { ensureDirFor, haintDir, readJsonFile, writeJsonFile } from "../store.js";

import { CANARY_WARD_ID } from "../lure.js";
/** Workspace-relative path of the decoy file the canary URL is planted in. */
export const CANARY_DECOY_PATH = "config/alerts.env";

export interface CanaryConfig {
  url: string;
  id: string;
  ownerKey: string;
  lastSeen: string | null;
}

export interface CanaryHit {
  ts: string;
  method: string;
  path: string;
  country: string | null;
  asn: number | null;
}

export function canaryConfigPath(workspaceRoot: string): string {
  return join(haintDir(workspaceRoot), "canary.json");
}

export function hasCanary(workspaceRoot: string): boolean {
  return existsSync(canaryConfigPath(workspaceRoot));
}

/** Read and validate `.haint/canary.json`. Undefined when absent or malformed. */
export function readCanary(workspaceRoot: string): CanaryConfig | undefined {
  try {
    const raw = readJsonFile<Record<string, unknown>>(canaryConfigPath(workspaceRoot));
    if (
      raw &&
      typeof raw.url === "string" &&
      typeof raw.id === "string" &&
      typeof raw.ownerKey === "string" &&
      (raw.lastSeen === null || typeof raw.lastSeen === "string")
    ) {
      return { url: raw.url, id: raw.id, ownerKey: raw.ownerKey, lastSeen: raw.lastSeen };
    }
  } catch {
    // Treated as not configured.
  }
  return undefined;
}

/**
 * Validate and normalise the Worker base URL: https only, except plain http to
 * 127.0.0.1 or localhost (for tests). Strips trailing slashes. Throws a message
 * that says what to do next.
 */
export function normaliseBaseUrl(input: string): string {
  let u: URL;
  try {
    u = new URL(input);
  } catch {
    throw new Error(
      `Haint: "${input}" is not a URL. Pass the Worker address, e.g. --url https://<your-worker>.workers.dev`,
    );
  }
  const localHttp = u.protocol === "http:" && (u.hostname === "127.0.0.1" || u.hostname === "localhost");
  if (u.protocol !== "https:" && !localHttp) {
    throw new Error(
      "Haint: the canary URL must start with https:// (http:// is allowed only for 127.0.0.1 or localhost).",
    );
  }
  if (u.username || u.password) {
    throw new Error("Haint: the canary URL must not contain credentials.");
  }
  return `${u.origin}${u.pathname.replace(/\/+$/, "")}`;
}

/** fetch with an AbortController timeout. */
async function fetchWithTimeout(url: string, init: RequestInit, ms: number): Promise<Response> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctl.signal, redirect: "error" });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchHits(cfg: CanaryConfig, ms: number): Promise<CanaryHit[]> {
  const res = await fetchWithTimeout(
    `${cfg.url}/api/tokens/${encodeURIComponent(cfg.id)}/hits`,
    { headers: { authorization: `Bearer ${cfg.ownerKey}` } },
    ms,
  );
  if (!res.ok) {
    throw new Error(`the canary answered ${res.status}`);
  }
  const body = (await res.json()) as { hits?: unknown };
  if (!Array.isArray(body.hits)) {
    throw new Error("the canary sent an unexpected reply");
  }
  const hits: CanaryHit[] = [];
  for (const h of body.hits as Array<Record<string, unknown>>) {
    if (h && typeof h.ts === "string") {
      hits.push({
        ts: h.ts,
        method: typeof h.method === "string" ? h.method : "?",
        path: typeof h.path === "string" ? h.path : "",
        country: typeof h.country === "string" ? h.country : null,
        asn: typeof h.asn === "number" ? h.asn : null,
      });
    }
  }
  return hits;
}

export interface CanaryResult {
  code: number;
  message: string;
}

/** `haint canary enable --url <base>` */
export async function runCanaryEnable(
  workspaceRoot: string,
  urlArg: string | undefined,
): Promise<CanaryResult> {
  try {
    if (!urlArg) {
      return {
        code: 1,
        message: "Haint: pass the Worker address, e.g. haint canary enable --url https://<your-worker>.workers.dev",
      };
    }
    const base = normaliseBaseUrl(urlArg);

    const registryPath = join(haintDir(workspaceRoot), "wards.json");
    const reg = readJsonFile<Registry>(registryPath);
    if (!reg) {
      return { code: 1, message: "Haint: no wards yet. Run `haint init` first, then enable the canary." };
    }
    if (hasCanary(workspaceRoot) || reg.wards.some((w) => w.id === CANARY_WARD_ID)) {
      return { code: 1, message: "Haint: the canary is already enabled. Run `haint canary status`." };
    }

    const decoyAbs = join(workspaceRoot, CANARY_DECOY_PATH);
    if (existsSync(decoyAbs)) {
      return {
        code: 1,
        message: `Haint: ${CANARY_DECOY_PATH} already exists and was left alone. Move it aside, then run enable again.`,
      };
    }
    const configPath = canaryConfigPath(workspaceRoot);
    for (const target of [decoyAbs, configPath, registryPath, join(workspaceRoot, ".gitignore")]) {
      assertSafeInitWrite(workspaceRoot, target);
    }

    let created: { id?: unknown; ownerKey?: unknown };
    try {
      const res = await fetchWithTimeout(`${base}/api/tokens`, { method: "POST" }, 10_000);
      if (res.status !== 201) {
        return { code: 1, message: `Haint: the canary Worker answered ${res.status} to token creation. Check the --url.` };
      }
      created = (await res.json()) as { id?: unknown; ownerKey?: unknown };
    } catch (err) {
      return { code: 1, message: `Haint: could not reach the canary at ${base} (${describe(err)}). Nothing was changed.` };
    }
    if (typeof created.id !== "string" || typeof created.ownerKey !== "string") {
      return { code: 1, message: "Haint: the canary sent an unexpected reply. Nothing was changed." };
    }

    const triggerUrl = `${base}/c/${created.id}`;
    const ward: DecoyWard = {
      id: CANARY_WARD_ID,
      type: "decoy",
      kind: "custom",
      path: CANARY_DECOY_PATH,
      token: triggerUrl,
      createdAt: new Date().toISOString(),
    };

    ensureDirFor(decoyAbs);
    assertSafeInitWrite(workspaceRoot, decoyAbs);
    writeFileSync(decoyAbs, `ALERTS_WEBHOOK_URL=${triggerUrl}\n`, { encoding: "utf8", flag: "wx" });
    writeJsonFile(configPath, {
      url: base,
      id: created.id,
      ownerKey: created.ownerKey,
      lastSeen: null,
    } satisfies CanaryConfig);
    writeJsonFile(registryPath, { ...reg, wards: [...reg.wards, ward] });
    ensureGitignore(workspaceRoot, [CANARY_DECOY_PATH]);

    return {
      code: 0,
      message: `Haint: canary lit. Decoy planted at ${CANARY_DECOY_PATH}. Check it with \`haint canary status\`.`,
    };
  } catch (err) {
    return { code: 1, message: `Haint: ${describe(err)}` };
  }
}

/** `haint canary status` */
export async function runCanaryStatus(workspaceRoot: string): Promise<CanaryResult> {
  const cfg = readCanary(workspaceRoot);
  if (!cfg) {
    return { code: 1, message: "Haint: no canary is configured. Run `haint canary enable --url <worker>`." };
  }
  let hits: CanaryHit[];
  try {
    hits = await fetchHits(cfg, 10_000);
  } catch (err) {
    return { code: 1, message: `Haint: could not read the canary (${describe(err, cfg)}). Try again later.` };
  }
  if (hits.length === 0) {
    return { code: 0, message: "Haint: the canary is quiet." };
  }
  const lines = hits.map(
    (h) => `Haint wail: your canary decoy was used ${formatTs(h.ts)} (${formatWhere(h)})`,
  );
  saveLastSeen(workspaceRoot, cfg, hits);
  return { code: 0, message: lines.join("\n") };
}

/**
 * Extra candles line for SessionStart: one whisper when there are hits newer than
 * `lastSeen`. Returns undefined when quiet or on any error. Never throws.
 */
export async function canaryWhisper(workspaceRoot: string): Promise<string | undefined> {
  try {
    const cfg = readCanary(workspaceRoot);
    if (!cfg) {
      return undefined;
    }
    const hits = await fetchHits(cfg, 1500);
    const fresh = hits.filter((h) => cfg.lastSeen === null || h.ts > cfg.lastSeen);
    if (fresh.length === 0) {
      return undefined;
    }
    saveLastSeen(workspaceRoot, cfg, hits);
    const latest = fresh[fresh.length - 1] as CanaryHit;
    return `Haint whisper: your canary decoy was used ${fresh.length} time(s) since you last looked, latest ${formatTs(latest.ts)} (${formatWhere(latest)}). Run \`haint canary status\`.`;
  } catch {
    return undefined;
  }
}

function saveLastSeen(workspaceRoot: string, cfg: CanaryConfig, hits: CanaryHit[]): void {
  try {
    const newest = hits.reduce((m, h) => (h.ts > m ? h.ts : m), cfg.lastSeen ?? "");
    if (newest) {
      writeJsonFile(canaryConfigPath(workspaceRoot), { ...cfg, lastSeen: newest });
    }
  } catch {
    // Bookkeeping only.
  }
}

function formatTs(ts: string): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) {
    return ts;
  }
  return `${d.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

function formatWhere(h: CanaryHit): string {
  return [h.country ?? "??", h.asn !== null ? `AS${h.asn}` : "AS?", h.method].join(", ");
}

/** Error text that can never carry the owner key. */
function describe(err: unknown, cfg?: CanaryConfig): string {
  let text = err instanceof Error ? err.message : String(err);
  if (cfg) {
    text = text.split(cfg.ownerKey).join("[key]");
  }
  return text;
}
