import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Every committed hook in .kiro/hooks must run a command whose `node <file>` entry
// actually exists in the repo. Catches a committed hook that points at the user-install
// path (.haint/bin/haint.mjs), which does not exist in a source checkout and so fails open.
const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..", "..");
const hooksDir = join(repoRoot, ".kiro", "hooks");

interface HookFile {
  hooks: Array<{ name?: string; action?: { command?: string } }>;
}

describe("committed .kiro/hooks commands resolve to existing entries", () => {
  const files = readdirSync(hooksDir).filter((f) => f.endsWith(".json"));

  it("there are hook files to check", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  for (const f of files) {
    it(`${f}: every node entry exists in the repo`, () => {
      const json = JSON.parse(readFileSync(join(hooksDir, f), "utf8")) as HookFile;
      for (const h of json.hooks) {
        const command = h.action?.command ?? "";
        const m = /^node\s+("[^"]+"|\S+)/.exec(command);
        expect(m, `command must be 'node <file> ...': ${command}`).toBeTruthy();
        const rel = (m as RegExpExecArray)[1].replace(/^"|"$/g, "");
        expect(
          existsSync(join(repoRoot, rel)),
          `${f} -> ${h.name ?? "?"}: '${rel}' does not exist in the repo (committed hooks are source-mode: node packages/cli/dist/haint.js ...)`,
        ).toBe(true);
      }
    });
  }
});
