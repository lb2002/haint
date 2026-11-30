import { isSelfProtected } from "@haint/core";
import fc from "fast-check";
import { describe, it } from "vitest";
import { assertProperty } from "../../core/test/helpers/prop.js";

/** Ways an agent can name the haint binary in a shell command. */
const BINARIES = [
  "haint",
  "haint.js",
  "haint.cmd",
  "haint.ps1",
  "node packages/cli/dist/haint.js",
  "node .\\packages\\cli\\dist\\haint.js",
  "C:\\tools\\haint.exe",
  "./node_modules/.bin/haint",
];

const SEPARATORS = [" ", "; ", " && ", " | ", "\n", "\t"];
const WORDS = ["ls", "echo hi", "cd src", "npm test", "git status", ""];

function casing(s: string, upper: boolean[]): string {
  let i = 0;
  let out = "";
  for (const ch of s) {
    out += upper[i % upper.length] ? ch.toUpperCase() : ch;
    i++;
  }
  return out;
}

describe("P13 self-protection (haint-core R14.1)", () => {
  it("P13: isSelfProtected is true for haint allow, haint disable and haint init --force", () => {
    // Validates: haint-core R14.1
    const callArb = fc.oneof(
      fc.tuple(fc.constant("allow"), fc.constantFrom("", " example.net", " a.example.org --yes")),
      fc.tuple(fc.constant("disable"), fc.constantFrom("", " --now")),
      fc.tuple(
        fc.constant("init"),
        fc.constantFrom(" --force", " --candles --force", " --force --candles"),
      ),
    );
    assertProperty(
      "P13 self-protect",
      fc.property(
        fc.constantFrom(...BINARIES),
        callArb,
        fc.constantFrom(...WORDS),
        fc.constantFrom(...SEPARATORS),
        fc.array(fc.boolean(), { minLength: 1, maxLength: 6 }),
        fc.constantFrom("execute_pwsh", "execute_bash", "shell"),
        (binary, [sub, rest], prefix, sep, upper, tool) => {
          const call = casing(`${binary} ${sub}${rest}`, upper);
          const command = prefix === "" ? call : `${prefix}${sep}${call}`;
          return isSelfProtected({
            sessionId: "s_prop",
            phase: "pre",
            tool,
            input: { command },
            ts: "2026-11-28T12:00:00.000Z",
          });
        },
      ),
    );
  });

  it("P13: haint init without --force and haint subcommands that are not controls are not blocked", () => {
    // Validates: haint-core R14.1 (the controls are exactly allow, disable, init --force)
    assertProperty(
      "P13 non-controls",
      fc.property(
        fc.constantFrom(...BINARIES),
        fc.constantFrom("init", "init --candles", "trail h_1", "report h_1", "vigil", "candles"),
        (binary, rest) =>
          !isSelfProtected({
            sessionId: "s_prop",
            phase: "pre",
            tool: "execute_pwsh",
            input: { command: `${binary} ${rest}` },
            ts: "2026-11-28T12:00:00.000Z",
          }),
      ),
    );
  });
});
