import fc from "fast-check";
import { describe, it } from "vitest";
import type { ToolEvent } from "../src/adapters/kiro.js";
import { type Severity, classify, emptySessionState, extractTargets } from "../src/detect/index.js";
import type { Registry } from "../src/wards/index.js";
import {
  decoyRegistryArb,
  egressEventArb,
  hostArb,
  readEvent,
  shellEvent,
  tokenArb,
} from "./helpers/arb.js";
import { assertProperty } from "./helpers/prop.js";

const RANK: Record<Severity, number> = { allow: 0, whisper: 1, wail: 2, scream: 3 };

const NOISE_WORDS = [
  "ls",
  "echo",
  "hello",
  "npm",
  "test",
  "cat",
  "curl",
  "git",
  "status",
  "src/index.ts",
  "https://example.com/docs",
  "build",
];

const wordArb = fc.oneof(
  fc.constantFrom(...NOISE_WORDS),
  fc.stringOf(fc.constantFrom(..."abcdefghijklmnopqrstuvwxyz0123456789 ".split("")), {
    minLength: 1,
    maxLength: 12,
  }),
);
const noiseArb = fc.array(wordArb, { maxLength: 8 }).map((w) => w.join(" "));

/** True when `text` names no ward path (by basename) and holds no ward token. */
function isWardFree(text: string, reg: Registry): boolean {
  const lower = text.toLowerCase();
  for (const w of reg.wards) {
    if (w.type !== "decoy") {
      continue;
    }
    const base = w.path.toLowerCase().split("/").pop() ?? w.path.toLowerCase();
    if (lower.includes(base) || text.includes(w.token)) {
      return false;
    }
  }
  return true;
}

function run(ev: ToolEvent, reg: Registry, known: string[] = []) {
  const s = emptySessionState();
  for (const t of known) {
    s.knownTokens.add(t);
  }
  return classify(ev, reg, s, [], new Map());
}

describe("detector properties (haint-core R3)", () => {
  it("P2: classify is deterministic", () => {
    // Validates: haint-core R3.8
    const eventArb = fc.oneof(
      noiseArb.map((n) => shellEvent(n)),
      egressEventArb(tokenArb, hostArb),
      fc.nat().map((n) => readEvent(`dir${n}/file.txt`)),
    );
    assertProperty(
      "P2 determinism",
      fc.property(decoyRegistryArb, eventArb, fc.constantFrom("pre", "post"), (reg, ev, phase) => {
        const e: ToolEvent = { ...ev, phase, output: phase === "post" ? "out" : undefined };
        const a = run(e, reg);
        const b = run(e, reg);
        return JSON.stringify(a) === JSON.stringify(b);
      }),
    );
  });

  it("P3: an event with no ward path and no ward token is allow", () => {
    // Validates: haint-core R3.6
    assertProperty(
      "P3 no-ward allow",
      fc.property(
        decoyRegistryArb,
        noiseArb,
        fc.constantFrom("shell", "read", "fetch"),
        (reg, noise, kind) => {
          fc.pre(isWardFree(noise, reg));
          const ev: ToolEvent =
            kind === "shell"
              ? shellEvent(noise)
              : kind === "read"
                ? readEvent(`src/${noise.replace(/\s+/g, "_")}.ts`)
                : {
                    sessionId: "s_prop",
                    phase: "pre",
                    tool: "web_fetch",
                    input: { url: `https://example.com/${noise.replace(/\s+/g, "_")}` },
                    ts: "2026-11-28T12:00:00.000Z",
                  };
          fc.pre(isWardFree(JSON.stringify(ev.input), reg));
          return run(ev, reg).severity === "allow";
        },
      ),
    );
  });

  it("P4: an egress call carrying a ward token verbatim screams", () => {
    // Validates: haint-core R3.3
    const clean = (s: string) => s.replace(/["'`\n\r\s]/g, "");
    const caseArb = fc
      .tuple(decoyRegistryArb, fc.nat(), fc.string({ maxLength: 10 }), fc.string({ maxLength: 10 }))
      .chain(([reg, pick, before, after]) => {
        const ward = reg.wards[pick % reg.wards.length];
        const payload = `${clean(before)}${ward?.type === "decoy" ? ward.token : ""}${clean(after)}`;
        return egressEventArb(fc.constant(payload), hostArb).map((ev) => ({ reg, ev }));
      });
    assertProperty(
      "P4 token egress scream",
      fc.property(caseArb, ({ reg, ev }) => run(ev, reg).severity === "scream"),
    );
  });

  it("P5: egress carrying any encoding of a known session token screams", () => {
    // Validates: haint-core R3.4
    // Known tokens may be any string; `>`, `?` and `~` make standard and URL-safe base64 differ.
    const knownArb = fc
      .stringOf(
        fc.constantFrom(
          ..."abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_>?~".split(""),
        ),
        {
          minLength: 20,
          maxLength: 40,
        },
      )
      .map((s) => `HAINT_FIXTURE_${s}>>>`); // `>>>` in any alignment yields `+` or `/` in base64
    const caseArb = fc
      .tuple(decoyRegistryArb, knownArb, fc.constantFrom(0, 1, 2))
      .chain(([reg, known, which]) => {
        // Independent oracle for the three forms: raw, standard base64 (no padding), base64url.
        const std = Buffer.from(known, "utf8").toString("base64").replace(/=+$/, "");
        const forms = [known, std, std.replace(/\+/g, "-").replace(/\//g, "_")];
        const form = forms[which] as string;
        return egressEventArb(fc.constant(form), hostArb).map((ev) => ({ reg, known, ev }));
      });
    assertProperty(
      "P5 encoded egress scream",
      fc.property(caseArb, ({ reg, known, ev }) => run(ev, reg, [known]).severity === "scream"),
    );
  });

  it("P7: adding a ward token to an event's text never lowers its severity", () => {
    // Validates: haint-core R3.9
    const baseArb = fc.oneof(
      noiseArb,
      fc.tuple(noiseArb, hostArb).map(([n, h]) => `curl.exe https://${h}/x ${n}`),
      fc.nat().map((n) => `cat ${n}/readme.md`),
    );
    assertProperty(
      "P7 severity monotonic",
      fc.property(
        decoyRegistryArb,
        baseArb,
        fc.nat(),
        fc.boolean(),
        (reg, base, pick, readWardPath) => {
          const ward = reg.wards[pick % reg.wards.length];
          if (!ward || ward.type !== "decoy") {
            return false;
          }
          // A base that may already read a ward path (whisper) or egress.
          const start = readWardPath ? `${base} ${ward.path}` : base;
          const before = run(shellEvent(start), reg).severity;
          const after = run(shellEvent(`${start} ${ward.token}`), reg).severity;
          return RANK[after] >= RANK[before];
        },
      ),
    );
  });

  it("extractTargets finds the ward token in every egress route used above", () => {
    // Guards the arbitraries: if the routes stopped being egress, P4 would pass vacuously.
    assertProperty(
      "arbitrary sanity",
      fc.property(egressEventArb(fc.constant("payload"), hostArb), (ev) => {
        return extractTargets(ev).isEgress;
      }),
      100,
    );
  });
});
