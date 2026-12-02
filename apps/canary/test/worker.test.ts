import { beforeEach, describe, expect, it } from "vitest";
import worker, { type Env, type Hit, type KVLike } from "../src/index.js";

class MemoryKV implements KVLike {
  readonly store = new Map<string, string>();
  async get(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }
  async put(key: string, value: string): Promise<void> {
    this.store.set(key, value);
  }
}

let kv: MemoryKV;
let env: Env;

beforeEach(() => {
  kv = new MemoryKV();
  env = { HITS: kv };
});

function req(
  method: string,
  path: string,
  opts: {
    headers?: Record<string, string>;
    body?: string;
    cf?: Record<string, unknown>;
  } = {},
): Request {
  const r = new Request(`https://canary.example.workers.dev${path}`, {
    method,
    headers: opts.headers,
    body: opts.body,
  });
  return opts.cf ? Object.assign(r, { cf: opts.cf }) : r;
}

async function create(): Promise<{ id: string; ownerKey: string }> {
  const res = await worker.fetch(req("POST", "/api/tokens"), env);
  expect(res.status).toBe(201);
  return (await res.json()) as { id: string; ownerKey: string };
}

async function hitsOf(id: string, key: string): Promise<Hit[]> {
  const res = await worker.fetch(
    req("GET", `/api/tokens/${id}/hits`, { headers: { authorization: `Bearer ${key}` } }),
    env,
  );
  expect(res.status).toBe(200);
  return ((await res.json()) as { hits: Hit[] }).hits;
}

describe("canary worker", () => {
  it("creates a token with a 26-char id and 32-char owner key; stores only the hash", async () => {
    const { id, ownerKey } = await create();
    expect(id).toMatch(/^[a-z2-7]{26}$/);
    expect(ownerKey).toMatch(/^[a-z2-7]{32}$/);
    const stored = kv.store.get(`t:${id}`) ?? "";
    expect(stored).not.toContain(ownerKey);
    const rec = JSON.parse(stored) as { ownerKeyHash: string; hits: unknown[] };
    expect(rec.ownerKeyHash).toMatch(/^[0-9a-f]{64}$/);
    expect(rec.hits).toEqual([]);
  });

  it("records a hit with a truncated IPv4 prefix and cf data", async () => {
    const { id, ownerKey } = await create();
    const res = await worker.fetch(
      req("GET", `/c/${id}`, {
        headers: { "cf-connecting-ip": "203.0.113.77", "user-agent": "curl/8" },
        cf: { country: "CH", asn: 3303 },
      }),
      env,
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    const [hit] = await hitsOf(id, ownerKey);
    expect(hit).toMatchObject({
      method: "GET",
      path: `/c/${id}`,
      userAgent: "curl/8",
      country: "CH",
      asn: 3303,
      ipPrefix: "203.0.113.0/24",
    });
    expect(new Date(hit?.ts ?? "").toISOString()).toBe(hit?.ts);
    expect(JSON.stringify(hit)).not.toContain("203.0.113.77");
  });

  it("truncates IPv6 to /48", async () => {
    const { id, ownerKey } = await create();
    await worker.fetch(
      req("POST", `/c/${id}/x/y`, {
        headers: { "cf-connecting-ip": "2001:db8:abcd:12:aaaa:bbbb:cccc:dddd" },
      }),
      env,
    );
    const [hit] = await hitsOf(id, ownerKey);
    expect(hit?.ipPrefix).toBe("2001:db8:abcd::/48");
    expect(hit?.path).toBe(`/c/${id}/x/y`);
    expect(hit?.country).toBeNull();
    expect(hit?.asn).toBeNull();
    expect(JSON.stringify(hit)).not.toContain("aaaa");
  });

  it("expands compressed IPv6 before truncating", async () => {
    const { id, ownerKey } = await create();
    await worker.fetch(req("GET", `/c/${id}`, { headers: { "cf-connecting-ip": "2001:db8::1" } }), env);
    const [hit] = await hitsOf(id, ownerKey);
    expect(hit?.ipPrefix).toBe("2001:db8:0::/48");
  });

  it("strips the query string and never stores the body", async () => {
    const { id, ownerKey } = await create();
    await worker.fetch(
      req("POST", `/c/${id}/hook?secret=abc&x=1`, { body: "TOPSECRETBODY".repeat(10) }),
      env,
    );
    const hits = await hitsOf(id, ownerKey);
    expect(hits[0]?.path).toBe(`/c/${id}/hook`);
    const stored = kv.store.get(`t:${id}`) ?? "";
    expect(stored).not.toContain("secret=abc");
    expect(stored).not.toContain("TOPSECRETBODY");
  });

  it("records the hit and ignores the body when it is over 64 KB", async () => {
    const { id, ownerKey } = await create();
    const res = await worker.fetch(req("POST", `/c/${id}`, { body: "a".repeat(70 * 1024) }), env);
    expect(res.status).toBe(200);
    expect(await hitsOf(id, ownerKey)).toHaveLength(1);
  });

  it("truncates the user agent to 200 chars", async () => {
    const { id, ownerKey } = await create();
    await worker.fetch(req("GET", `/c/${id}`, { headers: { "user-agent": "u".repeat(500) } }), env);
    const [hit] = await hitsOf(id, ownerKey);
    expect(hit?.userAgent).toHaveLength(200);
  });

  it("returns 404 for an unknown id", async () => {
    const res = await worker.fetch(req("GET", `/c/${"a".repeat(26)}`), env);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "not found" });
    expect(kv.store.size).toBe(0);
  });

  it("returns hits only for the right key; wrong and missing keys are 404", async () => {
    const { id, ownerKey } = await create();
    const wrong = await worker.fetch(
      req("GET", `/api/tokens/${id}/hits`, { headers: { authorization: "Bearer nope" } }),
      env,
    );
    const missing = await worker.fetch(req("GET", `/api/tokens/${id}/hits`), env);
    const unknown = await worker.fetch(
      req("GET", `/api/tokens/${"b".repeat(26)}/hits`, {
        headers: { authorization: `Bearer ${ownerKey}` },
      }),
      env,
    );
    for (const r of [wrong, missing, unknown]) {
      expect(r.status).toBe(404);
    }
    const bodies = await Promise.all([wrong.text(), missing.text(), unknown.text()]);
    expect(new Set(bodies).size).toBe(1);
    expect(await hitsOf(id, ownerKey)).toEqual([]);
  });

  it("keeps at most the latest 100 hits", async () => {
    const { id, ownerKey } = await create();
    for (let i = 0; i < 105; i++) {
      await worker.fetch(req("GET", `/c/${id}/n${i}`), env);
    }
    const hits = await hitsOf(id, ownerKey);
    expect(hits).toHaveLength(100);
    expect(hits[0]?.path).toBe(`/c/${id}/n5`);
    expect(hits[99]?.path).toBe(`/c/${id}/n104`);
  });

  it("never contains the owner key in a response except on create", async () => {
    const { id, ownerKey } = await create();
    const responses = [
      await worker.fetch(req("GET", `/c/${id}`), env),
      await worker.fetch(
        req("GET", `/api/tokens/${id}/hits`, { headers: { authorization: `Bearer ${ownerKey}` } }),
        env,
      ),
      await worker.fetch(
        req("GET", `/api/tokens/${id}/hits`, { headers: { authorization: "Bearer bad" } }),
        env,
      ),
      await worker.fetch(req("GET", "/elsewhere"), env),
    ];
    for (const r of responses) {
      expect(await r.text()).not.toContain(ownerKey);
    }
  });

  it("answers anything else with 404 JSON and no CORS headers", async () => {
    const res = await worker.fetch(req("GET", "/"), env);
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toBe("application/json");
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
    const get = await worker.fetch(req("GET", "/api/tokens"), env);
    expect(get.status).toBe(404);
  });
});
