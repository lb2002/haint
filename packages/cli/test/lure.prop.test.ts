import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { assertProperty } from "../../core/test/helpers/prop.js";
import { isCleanOf, lookAlike, lookAlikePrefix } from "../src/lure.js";

/** A deterministic byte source for reproducible runs. */
function seededRng(seed: number): (n: number) => Uint8Array {
  let s = seed >>> 0 || 1;
  return (n) => {
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      out[i] = s >>> 24;
    }
    return out;
  };
}

const prefixArb = fc.constantFrom("", "ppt_", "bkn_live_", "sk-proj-", "ghp_", "xoxb-", "acme-prod-db-", "hunter-correct-");
const bodyArb = fc.stringOf(
  fc.constantFrom(..."abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._/+=:"),
  { minLength: 16, maxLength: 80 },
);

function cls(ch: string): string {
  if (ch >= "a" && ch <= "z") return "l";
  if (ch >= "A" && ch <= "Z") return "u";
  if (ch >= "0" && ch <= "9") return "d";
  return ch;
}

function sharedSubstring(value: string, skip: number, secret: string): boolean {
  for (let i = skip; i + 5 <= value.length; i++) {
    if (secret.includes(value.slice(i, i + 5))) return true;
  }
  return false;
}

describe("lookAlike", () => {
  it("same length, differs, clean, and shares no 5-char substring outside the allowed prefix", () => {
    // Validates: lure look-alike never copies secret material (Q75)
    assertProperty(
      "lookAlike shape",
      fc.property(prefixArb, bodyArb, fc.integer(), (prefix, body, seed) => {
        const secret = prefix + body;
        const out = lookAlike(secret, seededRng(seed));
        expect(out).toBeDefined();
        const v = out as string;
        const kept = lookAlikePrefix(secret);
        expect(secret.startsWith(kept)).toBe(true);
        if (!/^(sk-|gh[po]_|xoxb-)/.test(secret)) {
          expect(kept.length * 4).toBeLessThanOrEqual(secret.length);
        }
        expect(v.startsWith(kept)).toBe(true);
        expect(v.length).toBe(secret.length);
        expect(v).not.toBe(secret);
        expect(isCleanOf(v, [secret])).toBe(true);
        expect(sharedSubstring(v, kept.length, secret)).toBe(false);
        // Alphanumeric positions keep their class; nothing else is copied.
        for (let i = kept.length; i < secret.length; i++) {
          const c = secret[i] as string;
          if (/[A-Za-z0-9]/.test(c)) {
            expect(cls(v[i] as string)).toBe(cls(c));
          }
          expect(/[A-Za-z0-9]/.test(v[i] as string)).toBe(true);
        }
      }),
    );
  });

  it("keeps a public format prefix", () => {
    const hex = "0123456789abcdef".repeat(3).slice(0, 40);
    expect(lookAlikePrefix(`ppt_${hex}`)).toBe("ppt_");
    expect(lookAlikePrefix(`bkn_live_${"aB3dE5gH7jK9mN1p".repeat(2)}`)).toBe("bkn_live_");
    expect(lookAlikePrefix(`sk-proj-${"x".repeat(30)}`)).toBe("sk-proj-");
    expect(lookAlikePrefix(`ghp_${"aB3".repeat(12)}`)).toBe("ghp_");
    const v = lookAlike(`ppt_${hex}`, seededRng(3)) as string;
    expect(v.startsWith("ppt_")).toBe(true);
    expect(v.length).toBe(44);
    const w = lookAlike(`bkn_live_${"aB3dE5gH7jK9mN1p".repeat(2)}`, seededRng(4)) as string;
    expect(w.startsWith("bkn_live_")).toBe(true);
  });

  it("copies nothing from a passphrase or an internal token", () => {
    const pass = "hunter-correct-horse-battery";
    expect(lookAlikePrefix(pass)).toBe("");
    const a = lookAlike(pass, seededRng(5)) as string;
    expect(a.length).toBe(pass.length);
    expect(a).not.toContain("hunter");
    expect(a).not.toContain("-");
    const tok = "acme-prod-db-7f3a9c2e1b4d";
    expect(lookAlikePrefix(tok)).toBe("");
    const b = lookAlike(tok, seededRng(6)) as string;
    expect(b.length).toBe(tok.length);
    expect(b).not.toContain("acme");
    expect(b).not.toContain("-");
  });

  it("keeps only the dash layout of a UUID", () => {
    const id = "3f2b8c1e-9a47-4d6e-b5c0-7e1a2f94d8b3";
    const v = lookAlike(id, seededRng(8)) as string;
    expect(v).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(v).not.toBe(id);
    expect(sharedSubstring(v, 0, id)).toBe(false);
  });

  it("rejects a prefix that is too long, too wordy or too large a share", () => {
    expect(lookAlikePrefix(`abcdefghi_${"aB3".repeat(10)}`)).toBe("");
    expect(lookAlikePrefix(`a_b_c_d_${"aB3".repeat(10)}`)).toBe("");
    expect(lookAlikePrefix("ppt_aB3dE5gH7jK9mN")).toBe("");
    expect(lookAlikePrefix(`ppt_${"a".repeat(14)}`)).toBe("");
  });

  it("returns undefined when no different, clean value exists", () => {
    expect(lookAlike("a".repeat(10), () => new Uint8Array(16))).toBeUndefined();
  });

  it("avoids values it is told to avoid", () => {
    const rng = seededRng(7);
    const a = lookAlike(`ppt_${"a1".repeat(16)}`, rng) as string;
    const b = lookAlike(`ppt_${"a1".repeat(16)}`, rng, [a]) as string;
    expect(b).not.toBe(a);
  });
});
