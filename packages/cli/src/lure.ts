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

/**
 * The leading prefix a look-alike keeps: letters followed by `_` or `-`,
 * repeated (`ppt_`, `bkn_live_`, `sk-proj-`), cut back to whole segments so it
 * is never more than half the secret's length.
 */
export function lookAlikePrefix(secret: string): string {
  const m = /^(?:[A-Za-z]+[_-])+/.exec(secret);
  if (!m) {
    return "";
  }
  const segments = m[0].match(/[A-Za-z]+[_-]/g) ?? [];
  const half = Math.floor(secret.length / 2);
  let prefix = "";
  for (const seg of segments) {
    if (prefix.length + seg.length > half) {
      break;
    }
    prefix += seg;
  }
  return prefix;
}

const LOWER = "abcdefghijklmnopqrstuvwxyz";
const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const DIGITS = "0123456789";

/**
 * A fresh value shaped like `secret`: same prefix (see `lookAlikePrefix`), same
 * length, and for every other character a random one of the same class
 * (lowercase, uppercase, digit); anything else is kept. The result differs from
 * the secret and holds no variant of `secret` or of anything in `avoid`.
 * Retries a few times; undefined when no clean value was produced.
 */
export function lookAlike(
  secret: string,
  rng: (n: number) => Uint8Array,
  avoid: readonly string[] = [],
): string | undefined {
  const prefix = lookAlikePrefix(secret);
  const pick = (alphabet: string): string => alphabet[randomBelow(alphabet.length, rng)] as string;
  const forbidden = [secret, ...avoid].filter((s) => s.length > 0);
  for (let attempt = 0; attempt < 5; attempt++) {
    let out = prefix;
    for (const ch of secret.slice(prefix.length)) {
      if (ch >= "a" && ch <= "z") {
        out += pick(LOWER);
      } else if (ch >= "A" && ch <= "Z") {
        out += pick(UPPER);
      } else if (ch >= "0" && ch <= "9") {
        out += pick(DIGITS);
      } else {
        out += ch;
      }
    }
    if (out !== secret && out.length === secret.length && isCleanOf(out, forbidden)) {
      return out;
    }
  }
  return undefined;
}