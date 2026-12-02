import { type DecoyWard, type Registry, secretVariants } from "@haint/core";

/**
 * The lure (experimental, off by default): on an egress scream, hand the
 * call back with every secret replaced by a planted decoy value instead of
 * blocking it. These helpers are pure; the guard decides when to use them and
 * falls back to the normal scream whenever `swapSecrets` or `isCleanOf`
 * cannot prove the swap is complete.
 */

/** True only when the guard process's own env has HAINT_LURE=1 (never the command or a file). */
export function lureEnabled(): boolean {
  return process.env.HAINT_LURE === "1";
}

export interface SwapResult {
  value: unknown;
  /** Number of string occurrences replaced (keys and values). */
  replaced: number;
}

/** A plain JSON object: the only shape Haint will faithfully rebuild. */
export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Replace every variant of every secret (raw, base64 std and url-safe, hex)
 * with `decoy`, in every string value and every object key of a JSON value.
 * Longer variants go first. Matching is case-sensitive; the case-insensitive
 * `isCleanOf` re-check is the backstop for anything this misses.
 * Returns undefined when the value holds something JSON cannot carry.
 */
export function swapSecrets(
  input: unknown,
  secrets: Iterable<string>,
  decoy: string,
): SwapResult | undefined {
  return swapSecretPairs(
    input,
    [...secrets].map((s) => [s, decoy] as const),
  );
}

/**
 * Like `swapSecrets`, but each secret has its own replacement. Every variant of
 * a secret maps to that secret's replacement; longer variants go first.
 */
export function swapSecretPairs(
  input: unknown,
  pairs: ReadonlyArray<readonly [secret: string, replacement: string]>,
): SwapResult | undefined {
  const variants = pairs
    .flatMap(([secret, replacement]) =>
      secretVariants([secret]).map((v) => ({ v, replacement })),
    )
    .sort((a, b) => b.v.length - a.v.length);
  let replaced = 0;
  const swapString = (s: string): string => {
    let out = s;
    for (const { v, replacement } of variants) {
      if (v.length > 0 && out.includes(v)) {
        const parts = out.split(v);
        replaced += parts.length - 1;
        out = parts.join(replacement);
      }
    }
    return out;
  };
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") {
      return swapString(v);
    }
    if (v === null || typeof v === "number" || typeof v === "boolean") {
      return v;
    }
    if (Array.isArray(v)) {
      return v.map(walk);
    }
    if (isPlainObject(v)) {
      const out: Record<string, unknown> = {};
      for (const [k, val] of Object.entries(v)) {
        out[swapString(k)] = walk(val);
      }
      return out;
    }
    throw new TypeError("not a JSON value");
  };
  try {
    return { value: walk(input), replaced };
  } catch {
    return undefined;
  }
}

/**
 * True when no variant of any secret appears (case-insensitively) in the
 * serialized value, in any decoded string leaf, or in any key.
 */
export function isCleanOf(value: unknown, secrets: Iterable<string>): boolean {
  const variants = secretVariants(secrets)
    .filter((v) => v.length > 0)
    .map((v) => v.toLowerCase());
  const has = (s: string): boolean => {
    const lower = s.toLowerCase();
    return variants.some((v) => lower.includes(v));
  };
  const walk = (v: unknown): boolean => {
    if (typeof v === "string") {
      return !has(v);
    }
    if (Array.isArray(v)) {
      return v.every(walk);
    }
    if (isPlainObject(v)) {
      return Object.entries(v).every(([k, val]) => !has(k) && walk(val));
    }
    return true;
  };
  return walk(value) && !has(JSON.stringify(value) ?? "");
}

/** Registry id of the canary decoy ward (see `haint canary enable`). */
export const CANARY_WARD_ID = "w_canary";

/**
 * Choose the decoy ward whose token is served as the fake secret: the first
 * decoy that does not already appear in the call. When `preferCanary` is set
 * (the secret being swapped is URL-shaped) and a canary decoy exists that is not
 * already in the call, it wins. Undefined when there is none.
 */
export function pickDecoy(
  reg: Registry,
  rawInput: string,
  opts: { preferCanary?: boolean } = {},
): DecoyWard | undefined {
  const variants = (t: string) => secretVariants([t]).map((v) => v.toLowerCase());
  const lowerInput = rawInput.toLowerCase();
  const usable = (w: DecoyWard) => !variants(w.token).some((v) => lowerInput.includes(v));
  if (opts.preferCanary) {
    for (const w of reg.wards) {
      if (w.type === "decoy" && w.id === CANARY_WARD_ID && w.token.length > 0 && usable(w)) {
        return w;
      }
    }
  }
  for (const w of reg.wards) {
    if (w.type === "decoy" && w.token.length > 0 && usable(w)) {
      return w;
    }
  }
  return undefined;
}

/** True when a secret is URL-shaped (`^https?://`). */
export function isUrlShaped(secret: string): boolean {
  return /^https?:\/\//i.test(secret);
}
/** Random integer in [0, n) from `rng`, by rejection sampling (no modulo bias). */
function randomBelow(n: number, rng: (n: number) => Uint8Array): number {
  const limit = 256 - (256 % n);
  for (;;) {
    for (const b of rng(16)) {
      if (b < limit) {
        return b % n;
      }
    }
  }
}

/** Vendor prefixes that are public format information, always safe to copy. */
const KNOWN_PREFIXES = [
  "github_pat_",
  "sk-proj-",
  "glpat-",
  "xoxb-",
  "xoxp-",
  "ghp_",
  "gho_",
  "AKIA",
  "sk-",
] as const;

const UUID_LIKE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function charClasses(s: string): number {
  let n = 0;
  if (/[a-z]/.test(s)) n++;
  if (/[A-Z]/.test(s)) n++;
  if (/[0-9]/.test(s)) n++;
  return n;
}

/** True when `s` looks like random material: 2+ character classes, or hex/base32. */
function looksRandom(s: string): boolean {
  if (!/^[A-Za-z0-9_\-+/=]+$/.test(s)) {
    return false;
  }
  return charClasses(s) >= 2 || /^[0-9a-f]+$/.test(s) || /^[A-Z2-7]+=*$/.test(s);
}

/**
 * The leading prefix a look-alike may copy: only a short public format marker,
 * else "". A prefix qualifies when it is an allowlisted vendor prefix, or when
 * it is at most 12 characters in at most 3 segments of at most 8 letters each
 * followed by `_` or `-`, the remainder is at least 16 random-looking
 * characters, and the prefix is at most a quarter of the secret's length.
 * A longer or wordier lead (a passphrase, `acme-prod-db-...`) copies nothing.
 */
export function lookAlikePrefix(secret: string): string {
  const known = KNOWN_PREFIXES.filter((p) => secret.startsWith(p)).sort(
    (a, b) => b.length - a.length,
  )[0];
  if (known) {
    return known;
  }
  const m = /^(?:[A-Za-z]+[_-])+/.exec(secret);
  if (!m) {
    return "";
  }
  const prefix = m[0];
  const segments = prefix.match(/[A-Za-z]+[_-]/g) ?? [];
  const rest = secret.slice(prefix.length);
  if (
    prefix.length > 12 ||
    segments.length > 3 ||
    segments.some((s) => s.length - 1 > 8) ||
    rest.length < 16 ||
    !looksRandom(rest) ||
    prefix.length * 4 > secret.length
  ) {
    return "";
  }
  return prefix;
}

const LOWER = "abcdefghijklmnopqrstuvwxyz";
const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const DIGITS = "0123456789";

/** True when `value` has a substring of 5+ characters (after `skip`) found in any of `secrets`. */
function sharesSubstring(value: string, skip: number, secrets: readonly string[]): boolean {
  const n = 5;
  for (let i = skip; i + n <= value.length; i++) {
    const gram = value.slice(i, i + n);
    if (secrets.some((s) => s.includes(gram))) {
      return true;
    }
  }
  return false;
}

/**
 * A fresh value of the same length as `secret`. It keeps only a short public
 * format prefix (see `lookAlikePrefix`); every other alphanumeric character is
 * replaced by a random one of the same class (lowercase, uppercase, digit) and
 * every non-alphanumeric character by a random alphanumeric of a class the
 * secret uses. The one exception is a UUID-like remainder (8-4-4-4-12 hex), whose
 * dash layout is kept. The result differs from the secret, holds no variant of
 * `secret` or anything in `avoid`, and shares no 5-character substring with
 * them outside the prefix. Retries; undefined when no clean value was produced.
 */
export function lookAlike(
  secret: string,
  rng: (n: number) => Uint8Array,
  avoid: readonly string[] = [],
): string | undefined {
  const prefix = lookAlikePrefix(secret);
  const rest = secret.slice(prefix.length);
  const keepDashes = UUID_LIKE.test(rest);
  const pick = (alphabet: string): string => alphabet[randomBelow(alphabet.length, rng)] as string;
  let pool = "";
  if (/[a-z]/.test(rest)) pool += LOWER;
  if (/[A-Z]/.test(rest)) pool += UPPER;
  if (/[0-9]/.test(rest)) pool += DIGITS;
  if (pool === "") pool = LOWER + DIGITS;
  const hexAlphabet = /[A-F]/.test(rest) && !/[a-f]/.test(rest) ? "0123456789ABCDEF" : "0123456789abcdef";
  const forbidden = [secret, ...avoid].filter((s) => s.length > 0);
  for (let attempt = 0; attempt < 10; attempt++) {
    let out = prefix;
    for (const ch of rest) {
      if (keepDashes) {
        out += ch === "-" ? "-" : pick(hexAlphabet);
      } else if (ch >= "a" && ch <= "z") {
        out += pick(LOWER);
      } else if (ch >= "A" && ch <= "Z") {
        out += pick(UPPER);
      } else if (ch >= "0" && ch <= "9") {
        out += pick(DIGITS);
      } else {
        out += pick(pool);
      }
    }
    if (
      out !== secret &&
      out.length === secret.length &&
      isCleanOf(out, forbidden) &&
      !sharesSubstring(out, prefix.length, forbidden)
    ) {
      return out;
    }
  }
  return undefined;
}
