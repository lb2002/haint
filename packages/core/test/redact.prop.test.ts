import fc from "fast-check";
import { describe, it } from "vitest";
import {
  classify,
  emptySessionState,
  formatScream,
  mask,
  redact,
  redactVariants,
  secretVariants,
} from "../src/index.js";
import {
  decoyRegistryArb,
  egressEventArb,
  guardedSetupArb,
  hostArb,
  tokenArb,
} from "./helpers/arb.js";
import { assertProperty } from "./helpers/prop.js";

const noiseArb = fc.string({ maxLength: 30 });

describe("P9 masking (haint-core R4.1, R7.2, R8.2)", () => {
  it("P9: mask never returns the full secret", () => {
    // Validates: haint-core R4.1, R16.1
    assertProperty(
      "P9 mask",
      fc.property(
        tokenArb,
        (token) => !mask(token).includes(token) && mask(token).startsWith(token.slice(0, 4)),
      ),
    );
  });

  it("P9: redactVariants removes the secret and every encoding of it from any text", () => {
    // Validates: haint-core R8.2, R16.1
    assertProperty(
      "P9 redactVariants",
      fc.property(tokenArb, noiseArb, noiseArb, fc.nat(), (token, before, after, which) => {
        const variants = secretVariants([token]);
        const carried = variants[which % variants.length] as string;
        const text = `${before}${carried} and ${token}${after}`;
        const out = redactVariants(text, [token]);
        return variants.every((v) => !out.includes(v)) && !redact(text, [token]).includes(token);
      }),
    );
  });

  it("P9: a decoy verdict and its scream message never carry the full token", () => {
    // Validates: haint-core R4.1, R7.2
    const caseArb = fc.tuple(decoyRegistryArb, fc.nat()).chain(([reg, pick]) => {
      const ward = reg.wards[pick % reg.wards.length];
      const token = ward?.type === "decoy" ? ward.token : "";
      return egressEventArb(fc.constant(token), hostArb).map((ev) => ({ reg, ev, token }));
    });
    assertProperty(
      "P9 decoy verdict",
      fc.property(caseArb, ({ reg, ev, token }) => {
        const v = classify(ev, reg, emptySessionState(), [], new Map());
        const rendered =
          JSON.stringify(v) + formatScream({ verdict: v, tool: ev.tool, trailId: "h_1" });
        return (
          v.severity === "scream" && secretVariants([token]).every((s) => !rendered.includes(s))
        );
      }),
    );
  });

  it("P9: a guarded verdict and its scream message never carry a guarded value", () => {
    // Validates: haint-core R4.1, R7.2
    const caseArb = guardedSetupArb.chain((setup) =>
      fc
        .constantFrom(...setup.live.values())
        .chain((value) =>
          egressEventArb(fc.constant(value), hostArb).map((ev) => ({ setup, ev, value })),
        ),
    );
    assertProperty(
      "P9 guarded verdict",
      fc.property(caseArb, ({ setup, ev, value }) => {
        const v = classify(ev, setup.registry, emptySessionState(), [], setup.live);
        const rendered =
          JSON.stringify(v) + formatScream({ verdict: v, tool: ev.tool, trailId: "h_1" });
        return (
          v.severity === "scream" && secretVariants([value]).every((s) => !rendered.includes(s))
        );
      }),
    );
  });
});
