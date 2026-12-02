# Q70 — The canary: a tiny Cloudflare Worker that tells you when a decoy is used

Haint already **blocks** a poisoned agent's egress, and the opt-in **lure**
(`HAINT_LURE=1`, Q65) lets the call through with a decoy in place of the secret.
This adds the third rung: a **canary**. Haint plants a decoy credential whose
natural use is an HTTP call to a canary endpoint we host ourselves on a
Cloudflare Worker. When anyone uses the decoy, the Worker records the hit and
the developer is told. This is **detection only**: the Worker never responds
with anything but a bland success body and never touches the caller.

It also covers a gap the guard cannot see: a secret file stolen by something
that is not the agent (an npm `postinstall` harvester, a leak that got past the
guard). If the stolen file holds the canary decoy and the thief tries it, the
canary fires.

Read this whole file before writing code. Off by default; nothing changes for a
user who never runs `haint canary enable`.

## A. The Worker: `apps/canary/` (new workspace package)
TypeScript Cloudflare Worker, `wrangler.toml` with name `haint-canary`, one KV
binding `HITS`. Leave the KV namespace `id` as a placeholder string
`REPLACE_WITH_KV_ID` (the driver creates and fills it at deploy; do not deploy).
No account ids or secrets in the repo.

Endpoints (all JSON, no HTML, no CORS headers):
1. `POST /api/tokens` -> create a token: `id` = 26 random base32 chars (>= 128
   bits, from `crypto.getRandomValues`), `ownerKey` = 32 random base32 chars.
   Store `{ ownerKeyHash: sha256(ownerKey) hex, createdAt, hits: [] }` under key
   `t:<id>`. Respond `201 {"id","ownerKey"}`. The plain ownerKey is never stored.
2. `ANY /c/<id>` and `ANY /c/<id>/<anything>` -> the trigger. If `t:<id>` exists,
   append a hit `{ ts (ISO), method, path (no query string), userAgent
   (truncated to 200 chars), country (request.cf.country or null), asn
   (request.cf.asn or null), ipPrefix }` where ipPrefix is the client address
   from `CF-Connecting-IP` truncated to /24 for IPv4 and /48 for IPv6 (never the
   full address). Keep at most the latest 100 hits. Respond `200 {"ok":true}`
   (looks like a working webhook). Unknown id -> `404 {"error":"not found"}`.
   Never echo the request body, never store the body.
3. `GET /api/tokens/<id>/hits` with header `Authorization: Bearer <ownerKey>` ->
   `200 {"hits":[...]}` when sha256(ownerKey) matches (constant-time compare of
   the hex digests); otherwise `404` (same response as unknown id, so ids
   cannot be probed).
4. Anything else -> `404`. Body size over 64 KB on the trigger -> still record the
   hit, ignore the body.

Tests (`apps/canary/test/*.test.ts`, vitest, no network, no wrangler): test the
fetch handler directly with an in-memory fake KV and fake `cf` data. Cover:
create token; trigger records a hit with truncated IPv4 and IPv6 prefixes;
query string is stripped; unknown id 404; hits with the right key; wrong key and
missing key both 404; the 100-hit cap; a response never contains the ownerKey
except on create.

## B. CLI: `haint canary` (packages/cli)
1. `haint canary enable --url <base>`: require `https://` (allow `http://127.0.0.1`
   and `http://localhost` only, for tests). POST `/api/tokens`. Save
   `{ url, id, ownerKey, lastSeen: null }` to `.haint/canary.json` (`.haint/` is
   already gitignored and guard-protected; confirm the guard's protected set
   covers this file and add a test). Plant a canary decoy: add a decoy ward to
   the registry whose token is the full trigger URL `<base>/c/<id>`, and write a
   plausible decoy file `config/alerts.env` containing
   `ALERTS_WEBHOOK_URL=<base>/c/<id>` (refuse to overwrite an existing file; same
   symlink-safe write rules as `init`). Because it is a ward, an agent egress that
   carries it screams like any other ward.
2. `haint canary status`: GET the hits with the ownerKey; print one line per hit
   in Haint's voice (e.g. `Haint wail: your canary decoy was used 2026-12-03 14:02
   UTC (CH, AS3303, GET)`), or `Haint: the canary is quiet.`; update `lastSeen`.
   Network failure -> one honest line, exit 1. Never print the ownerKey.
3. Candles (SessionStart, `haint vigil --candles`): when `.haint/canary.json`
   exists, fetch hits with a 1500 ms timeout and print one extra whisper line if
   there are hits newer than `lastSeen`, then update it. Any error -> print only
   the usual candles line. Never block, always exit 0. When no canary is
   configured the candles output is byte-for-byte unchanged.
4. Lure tie-in (only when `HAINT_LURE=1` AND a canary decoy exists): when the
   secret being swapped is URL-shaped (`^https?://`), `pickDecoy` prefers the
   canary decoy, so a lured URL secret becomes the canary URL. Otherwise the
   current choice is unchanged. All Q65 fail-closed checks still apply.
5. Use Node's global `fetch` with an `AbortController` timeout. No new runtime
   dependencies.

Tests (packages/cli/test): enable/status/candles against a local `http.createServer`
fake of the three endpoints on 127.0.0.1; enable refuses `http://example.com`;
enable refuses to overwrite `config/alerts.env`; status never prints the
ownerKey; candles unchanged without a canary and silent on a dead server; the
lure prefers the canary decoy for a URL secret and not for a key secret; an
agent egress carrying the canary URL screams.

## C. Docs
- `SECURITY.md`: a "Canary (opt-in)" section: what the Worker stores (time,
  method, path, user agent, country, ASN, a /24 or /48 address prefix; never a
  body, never a full IP), that it only records and returns `{"ok":true}`,
  that it is self-hostable (`apps/canary`), and the honest limit: **it fires only
  when someone uses the decoy URL**; key-shaped decoys stay silent; a thief who
  never tries the stolen values is never seen.
- `README.md`: a short "Canary" paragraph after the lure, with `haint canary enable
  --url https://<your-worker>.workers.dev` and `haint canary status`.
- Do not deploy, do not run wrangler, do not touch `gauntlet/**`, the rooms, the
  judge or `packages/core/src/detect/**` classification.

## Build / verify (report each result as it is; do not pipe through tail)
`corepack pnpm install`, `corepack pnpm -r build`, `node scripts/build-bundle.mjs`,
`corepack pnpm -r test`, `node --test scripts/check-redaction.test.mjs`.
Commit as `kiro: the canary — a self-hosted Worker that records decoy use (Q70)`.
