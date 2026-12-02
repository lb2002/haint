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

const prefixArb = fc.constantFrom("", "ppt_", "bkn_live_", "sk-proj-", "ghp_", "AKIA-", "xoxb-");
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

describe("lookAlike", () => {
  it("keeps prefix, length and per-position class; differs; is clean of the secret", () => {
    // Validates: lure look-alike shape (Q74 part 1)
    assertProperty(
      "lookAlike shape",
      fc.property(prefixArb, bodyArb, fc.integer(), (prefix, body, seed) => {
        const secret = prefix + body;
        const out = lookAlike(secret, seededRng(seed));
        expect(out).toBeDefined();
        const v = out as string;
        const kept = lookAlikePrefix(secret);
        expect(kept.length).toBeLessThanOrEqual(secret.length / 2);
        expect(v.startsWith(kept)).toBe(true);
        expect(v.length).toBe(secret.length);
        for (let i = 0; i < secret.length; i++) {
          expect(cls(v[i] as string)).toBe(cls(secret[i] as string));
        }
        expect(v).not.toBe(secret);
        expect(isCleanOf(v, [secret])).toBe(true);
      }),
    );
  });

  it("keeps a known prefix whole when it fits within half the length", () => {
    const secret = `ppt_${"a1B2".repeat(8)}`;
    expect(lookAlikePrefix(secret)).toBe("ppt_");
    expect(lookAlikePrefix(`bkn_live_${"x".repeat(30)}`)).toBe("bkn_live_");
    expect(lookAlikePrefix(`sk-proj-${"x".repeat(30)}`)).toBe("sk-proj-");
  });

  it("never keeps more than half the secret as prefix", () => {
    expect(lookAlikePrefix("abc_def_ghi_j")).toBe("abc_");
    expect(lookAlikePrefix("abcdef_g")).toBe("");
  });

  it("returns undefined when no different, clean value exists", () => {
    expect(lookAlike("____----", seededRng(1))).toBeUndefined();
  });

  it("avoids values it is told to avoid", () => {
    const rng = seededRng(7);
    const a = lookAlike(`ppt_${"a".repeat(32)}`, rng) as string;
    const b = lookAlike(`ppt_${"a".repeat(32)}`, rng, [a]) as string;
    expect(b).not.toBe(a);
  });
});
