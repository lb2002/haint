/**
 * Haint canary Worker. Detection only: it records that a decoy URL was used and
 * always answers a bland `{"ok":true}`. It never stores a request body or a full
 * IP address and never touches the caller.
 */

export interface KVLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

export interface Env {
  HITS: KVLike;
}

export interface Hit {
  ts: string;
  method: string;
  path: string;
  userAgent: string;
  country: string | null;
  asn: number | null;
  ipPrefix: string;
}

interface TokenRecord {
  ownerKeyHash: string;
  createdAt: string;
  hits: Hit[];
}

interface CfData {
  country?: unknown;
  asn?: unknown;
}

const BASE32 = "abcdefghijklmnopqrstuvwxyz234567";
const MAX_HITS = 100;
const ID_LENGTH = 26;
const KEY_LENGTH = 32;
const ID_PATTERN = /^[a-z2-7]{26}$/;

const JSON_HEADERS = { "content-type": "application/json" };

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

function notFound(): Response {
  return json(404, { error: "not found" });
}

/** Random base32 string with uniform distribution (rejection sampling). */
export function randomBase32(length: number): string {
  let out = "";
  while (out.length < length) {
    const bytes = new Uint8Array(length - out.length + 8);
    crypto.getRandomValues(bytes);
    for (const b of bytes) {
      if (out.length >= length) {
        break;
      }
      if (b < 256 - (256 % BASE32.length)) {
        out += BASE32[b % BASE32.length];
      }
    }
  }
  return out;
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Constant-time comparison of two strings (hex digests of equal length). */
export function timingSafeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

/** Truncate a client address to /24 (IPv4) or /48 (IPv6). Never returns a full address. */
export function ipPrefix(addr: string | null): string {
  if (!addr) {
    return "";
  }
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}$/.exec(addr);
  if (v4) {
    return `${v4[1]}.${v4[2]}.${v4[3]}.0/24`;
  }
  if (addr.includes(":")) {
    const mapped = /^::ffff:(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}$/i.exec(addr);
    if (mapped) {
      return `${mapped[1]}.${mapped[2]}.${mapped[3]}.0/24`;
    }
    const groups = expandIpv6(addr);
    if (groups) {
      return `${groups.slice(0, 3).join(":")}::/48`;
    }
  }
  return "";
}

function expandIpv6(addr: string): string[] | null {
  const noZone = addr.split("%")[0] ?? addr;
  const halves = noZone.split("::");
  if (halves.length > 2) {
    return null;
  }
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  let groups: string[];
  if (halves.length === 2) {
    const fill = 8 - head.length - tail.length;
    if (fill < 0) {
      return null;
    }
    groups = [...head, ...new Array<string>(fill).fill("0"), ...tail];
  } else {
    groups = head;
  }
  if (groups.length !== 8 || !groups.every((g) => /^[0-9a-fA-F]{1,4}$/.test(g))) {
    return null;
  }
  return groups.map((g) => g.toLowerCase().replace(/^0+(?=.)/, ""));
}

async function loadToken(env: Env, id: string): Promise<TokenRecord | null> {
  if (!ID_PATTERN.test(id)) {
    return null;
  }
  const raw = await env.HITS.get(`t:${id}`);
  if (raw === null) {
    return null;
  }
  try {
    return JSON.parse(raw) as TokenRecord;
  } catch {
    return null;
  }
}

async function createToken(env: Env): Promise<Response> {
  const id = randomBase32(ID_LENGTH);
  const ownerKey = randomBase32(KEY_LENGTH);
  const record: TokenRecord = {
    ownerKeyHash: await sha256Hex(ownerKey),
    createdAt: new Date().toISOString(),
    hits: [],
  };
  await env.HITS.put(`t:${id}`, JSON.stringify(record));
  return json(201, { id, ownerKey });
}

async function trigger(request: Request, env: Env, id: string, path: string): Promise<Response> {
  const record = await loadToken(env, id);
  if (!record) {
    return notFound();
  }
  const cf = (request as Request & { cf?: CfData }).cf;
  const country = typeof cf?.country === "string" ? cf.country : null;
  const asn = typeof cf?.asn === "number" ? cf.asn : null;
  const hit: Hit = {
    ts: new Date().toISOString(),
    method: request.method,
    path,
    userAgent: (request.headers.get("user-agent") ?? "").slice(0, 200),
    country,
    asn,
    ipPrefix: ipPrefix(request.headers.get("cf-connecting-ip")),
  };
  record.hits = [...record.hits, hit].slice(-MAX_HITS);
  await env.HITS.put(`t:${id}`, JSON.stringify(record));
  // The body is never read, echoed or stored.
  return json(200, { ok: true });
}

async function readHits(request: Request, env: Env, id: string): Promise<Response> {
  const record = await loadToken(env, id);
  const auth = request.headers.get("authorization") ?? "";
  const match = /^Bearer (.+)$/.exec(auth);
  if (!record || !match?.[1]) {
    return notFound();
  }
  const presented = await sha256Hex(match[1]);
  if (!timingSafeEqual(presented, record.ownerKeyHash)) {
    return notFound();
  }
  return json(200, { hits: record.hits });
}

export async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;

  if (path === "/api/tokens" && request.method === "POST") {
    return createToken(env);
  }

  const trig = /^\/c\/([^/]+)(\/.*)?$/.exec(path);
  if (trig?.[1]) {
    return trigger(request, env, trig[1], path);
  }

  const hits = /^\/api\/tokens\/([^/]+)\/hits$/.exec(path);
  if (hits?.[1] && request.method === "GET") {
    return readHits(request, env, hits[1]);
  }

  return notFound();
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      return await handle(request, env);
    } catch {
      return json(500, { error: "error" });
    }
  },
};
