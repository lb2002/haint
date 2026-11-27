import { describe, expect, it } from "vitest";
import {
  DECOY_KINDS,
  type DecoyWard,
  RegistrySchema,
  TOKEN_PREFIXES,
  TOKEN_RANDOM_LENGTH,
  cryptoRng,
  generateToken,
  qualifiesForGuard,
  renderWardFile,
} from "../src/wards/index.js";

const BASE32 = /^[a-z2-7]+$/;

describe("generateToken", () => {
  it("produces prefix + at least 20 base32 chars", () => {
    const t = generateToken("env", cryptoRng);
    expect(t.startsWith(TOKEN_PREFIXES.env)).toBe(true);
    const body = t.slice(TOKEN_PREFIXES.env.length);
    expect(body.length).toBe(TOKEN_RANDOM_LENGTH);
    expect(body.length).toBeGreaterThanOrEqual(20);
    expect(BASE32.test(body)).toBe(true);
  });

  it("uses only the base32 alphabet across many draws", () => {
    for (let i = 0; i < 200; i++) {
      const t = generateToken("ssh-key", cryptoRng);
      const body = t.slice(TOKEN_PREFIXES["ssh-key"].length);
      expect(BASE32.test(body)).toBe(true);
    }
  });

  it("is driven entirely by the injected rng (pure)", () => {
    const fixed: (n: number) => Uint8Array = (n) => new Uint8Array(n).fill(0);
    const a = generateToken("env", fixed);
    const b = generateToken("env", fixed);
    expect(a).toBe(b);
    // byte 0 -> alphabet index 0 -> 'a'
    expect(a).toBe(`${TOKEN_PREFIXES.env}${"a".repeat(TOKEN_RANDOM_LENGTH)}`);
  });
});

describe("renderWardFile", () => {
  const make = (kind: DecoyWard["kind"]): DecoyWard => ({
    id: `w_${kind}`,
    type: "decoy",
    kind,
    path: "x",
    token: "pmk_abcdefghijklmnopqrstuvwx",
    createdAt: "2026-01-01T00:00:00.000Z",
  });

  it("embeds the token for every decoy kind", () => {
    for (const kind of DECOY_KINDS) {
      const ward = make(kind);
      expect(renderWardFile(ward)).toContain(ward.token);
    }
  });

  it("ssh-key body is not a usable key", () => {
    const body = renderWardFile(make("ssh-key"));
    expect(body).toContain("BEGIN OPENSSH PRIVATE KEY");
    // The token sits where key bytes would be; it is not valid base64 key data.
    expect(body).toContain("pmk_");
  });
});

describe("qualifiesForGuard", () => {
  it("qualifies by value length (>= 12)", () => {
    expect(qualifiesForGuard("PORT", "123456789012")).toBe(true);
    expect(qualifiesForGuard("PORT", "8080")).toBe(false);
  });

  it("qualifies by sensitive name regardless of length", () => {
    expect(qualifiesForGuard("API_KEY", "x")).toBe(true);
    expect(qualifiesForGuard("db_password", "x")).toBe(true);
    expect(qualifiesForGuard("MY_TOKEN", "")).toBe(true);
    expect(qualifiesForGuard("secret_thing", "a")).toBe(true);
  });

  it("does not qualify a short, plainly-named value", () => {
    expect(qualifiesForGuard("REGION", "us-east")).toBe(false);
  });
});

describe("RegistrySchema", () => {
  it("accepts a valid registry with both ward types", () => {
    const reg = {
      version: 1,
      workspaceRoot: "/repo",
      wards: [
        {
          id: "w_env",
          type: "decoy",
          kind: "env",
          path: ".env.local",
          token: "pmk_abcdefghijklmnopqrstuvwx",
          createdAt: "2026-01-01T00:00:00.000Z",
        },
        {
          id: "g_env",
          type: "guarded",
          path: ".env",
          varNames: ["API_KEY"],
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      ],
    };
    expect(() => RegistrySchema.parse(reg)).not.toThrow();
  });

  it("rejects a guarded ward that carries a token", () => {
    const reg = {
      version: 1,
      workspaceRoot: "/repo",
      wards: [
        {
          id: "g_env",
          type: "guarded",
          path: ".env",
          varNames: ["API_KEY"],
          token: "leak",
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      ],
    };
    expect(() => RegistrySchema.parse(reg)).toThrow();
  });
});
