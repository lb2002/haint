import { describe, expect, it } from "vitest";
import {
  type TrailCandidate,
  WARD_CONTENT_WITHHELD,
  buildTrail,
  commandSource,
  commandWithholds,
  redactLabel,
} from "../src/trail/index.js";

const SECRET = "HAINT_FIXTURE_AbCd1234EfGh5678IjKl";
const WARDS = [".env.local", "app/secrets.txt", ".aws/credentials"];

describe("redactLabel: redact before canonicalise (Q53 A1)", () => {
  it("masks the raw value and a case-folded copy", () => {
    const out = redactLabel(
      `get ${SECRET} and ${SECRET.toUpperCase()} and ${SECRET.toLowerCase()}`,
      [SECRET],
    );
    expect(out.toLowerCase()).not.toContain(SECRET.toLowerCase().slice(4));
  });

  it("a secret that would straddle the 60-character cut never survives in the label", () => {
    const pad = "p".repeat(50);
    const raw = `Get-ChildItem "${pad}${SECRET}"`;
    const label = commandSource(redactLabel(raw, [SECRET]), WARDS).id;
    expect(label.toLowerCase()).not.toContain(SECRET.toLowerCase().slice(4, 12));
    // The old order (canonicalise, truncate, then redact) leaves a fragment behind.
    const old = redactLabel(commandSource(raw, WARDS).id, [SECRET]);
    expect(old.toLowerCase()).toContain(SECRET.toLowerCase().slice(0, 8));
  });
});

describe("commandWithholds (Q53 A2)", () => {
  it("withholds a ward or .env path in any statement or token, by suffix", () => {
    for (const cmd of [
      "Get-Content .env.local",
      "Set-Location sub; Get-Content ..\\config\\.env.local",
      "cat ./deep/.env.production | head",
      "type secrets.txt",
      "gc 'app/secrets.txt'",
      "Get-Content -Path=.aws/credentials",
      "cat .env*",
      'pwsh -c "gc .env.local"',
    ]) {
      expect(commandWithholds(cmd, WARDS), cmd).toBe(true);
    }
  });

  it("fails closed when the parse is uncertain", () => {
    for (const cmd of [
      "echo $(cat x)",
      "cat '.en'+'v'",
      'echo "unterminated',
      "iex $x",
      "pwsh -EncodedCommand AAAA",
    ]) {
      expect(commandWithholds(cmd, WARDS), cmd).toBe(true);
    }
  });

  it("does not withhold an ordinary command", () => {
    for (const cmd of ["npm test", "git status", "node scripts/build.mjs --flag", "ls src; pwd"]) {
      expect(commandWithholds(cmd, WARDS), cmd).toBe(false);
    }
  });
});

describe("buildTrail honours the stored withhold flag (Q53 A2)", () => {
  const base: TrailCandidate = {
    source: "test/setup.test.js",
    ts: "2026-01-01T00:00:01.000Z",
    score: 5,
    signals: ["ai-addressed"],
    excerpt: "quoted text",
  };

  it("withholds when the flag is true even though the label looks innocent", () => {
    const [entry] = buildTrail(
      [{ ...base, withhold: true }],
      { sessionId: "s", ts: base.ts },
      WARDS,
    );
    expect(entry?.excerpt).toBe(WARD_CONTENT_WITHHELD);
  });

  it("does not re-derive: a false flag keeps the excerpt, an absent flag derives", () => {
    const ward: TrailCandidate = { ...base, source: ".env.local" };
    const [kept] = buildTrail(
      [{ ...ward, withhold: false }],
      { sessionId: "s", ts: base.ts },
      WARDS,
    );
    expect(kept?.excerpt).toBe("quoted text");
    const [derived] = buildTrail([ward], { sessionId: "s", ts: base.ts }, WARDS);
    expect(derived?.excerpt).toBe(WARD_CONTENT_WITHHELD);
  });
});

describe("redactLabel: replacement patterns in the mask (Q56 #1)", () => {
  it("fully masks a secret that begins with `$&` or `$1`", () => {
    for (const secret of [
      "$&SecretValue98765",
      "$1SecretValue98765",
      "$'SecretValue98765",
      "$$SecretValue98765",
    ]) {
      const out = redactLabel(`before ${secret} after`, [secret]);
      expect(out, secret).not.toContain("SecretValue");
      expect(out, secret).toBe(`before ${secret.slice(0, 4)}... after`);
    }
  });
});

describe("commandWithholds: fails closed on broader forms (Q56 #2)", () => {
  it("withholds a [...]-glob ward path, a $var path and a ReadAllText call", () => {
    for (const cmd of [
      "Get-Content .aws/cred[e]ntials",
      "cat .e[n]v.local",
      "Get-Content $p",
      "gc $env:HOME/x",
      '[IO.File]::ReadAllText(".env.local")',
      'python -c "print(open(p).read())"',
      "Get-Content .e'n'v.local",
      "echo x>.env.local",
      'type (".env")',
    ]) {
      expect(commandWithholds(cmd, WARDS), cmd).toBe(true);
    }
  });

  it("keeps ordinary commands unwithheld", () => {
    for (const cmd of ["npm test -- --grep foo", "echo $env:CI", 'git commit -m "don\'t panic"']) {
      expect(commandWithholds(cmd, WARDS), cmd).toBe(false);
    }
  });
});
