import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { type WardKind, TOKEN_PREFIXES, cryptoRng, generateToken } from "../src/wards/index.js";
import { assertProperty } from "./helpers/prop.js";

const ALL_KINDS = Object.keys(TOKEN_PREFIXES) as WardKind[];
const kindArb = fc.constantFrom(...ALL_KINDS);
const BASE32_BODY = /^[a-z2-7]+$/;

describe("P1 token uniqueness, alphabet and length (haint-core R1.1, R1.3)", () => {
  it("P1: every token has its kind prefix and >= 20 base32 chars", () => {
    // Validates: haint-core R1.1, R1.3
    assertProperty(
      "P1 alphabet/length",
      fc.property(kindArb, (kind) => {
        const token = generateToken(kind, cryptoRng);
        const prefix = TOKEN_PREFIXES[kind];
        if (!token.startsWith(prefix)) {
          return false;
        }
        const body = token.slice(prefix.length);
        return body.length >= 20 && BASE32_BODY.test(body);
      }),
    );
  });

  it("P1: 10,000 generations are all unique (per kind and across kinds)", () => {
    // Validates: haint-core R1.1, R1.3
    const seen = new Set<string>();
    const perKind = 10_000 / ALL_KINDS.length;
    let total = 0;
    for (const kind of ALL_KINDS) {
      for (let i = 0; i < perKind; i++) {
        seen.add(generateToken(kind, cryptoRng));
        total++;
      }
    }
    expect(total).toBe(10_000);
    expect(seen.size).toBe(total);
  });
});
