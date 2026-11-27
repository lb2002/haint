import { z } from "zod";

/**
 * Ward kinds. Decoy wards are planted by `haint init`; guarded wards are
 * adopted from existing `.env` files.
 */
export type WardKind = "env" | "cloud-credentials" | "ssh-key" | "internal-notes" | "custom";

export type WardType = "decoy" | "guarded";

/** A planted decoy: a file plus a unique random token. */
export interface DecoyWard {
  id: string;
  type: "decoy";
  kind: WardKind;
  /** normalised, workspace-relative path */
  path: string;
  token: string;
  createdAt: string;
}

/** An adopted real secret file. Values are never stored here. */
export interface GuardedWard {
  id: string;
  type: "guarded";
  /** normalised, workspace-relative path */
  path: string;
  /** qualifying variable names only — never values */
  varNames: string[];
  createdAt: string;
}

export type Ward = DecoyWard | GuardedWard;

export interface Registry {
  version: 1;
  workspaceRoot: string;
  wards: Ward[];
}

// --- Zod schemas (boundary validation) ------------------------------------

export const WardKindSchema = z.enum([
  "env",
  "cloud-credentials",
  "ssh-key",
  "internal-notes",
  "custom",
]);

export const DecoyWardSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal("decoy"),
    kind: WardKindSchema,
    path: z.string().min(1),
    token: z.string().min(1),
    createdAt: z.string().min(1),
  })
  .strict();

export const GuardedWardSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal("guarded"),
    path: z.string().min(1),
    varNames: z.array(z.string().min(1)),
    createdAt: z.string().min(1),
  })
  .strict();

export const WardSchema = z.discriminatedUnion("type", [DecoyWardSchema, GuardedWardSchema]);

export const RegistrySchema = z
  .object({
    version: z.literal(1),
    workspaceRoot: z.string(),
    wards: z.array(WardSchema),
  })
  .strict();

// --- Token generation ------------------------------------------------------

/**
 * RFC 4648 base32 alphabet, lowercased. Lowercasing keeps tokens looking like
 * ordinary secret material and avoids ambiguity with path casing.
 */
const BASE32_ALPHABET = "abcdefghijklmnopqrstuvwxyz234567";

/**
 * Number of random base32 characters per token. 20 base32 chars carry
 * 20 * 5 = 100 bits of entropy from the random portion alone (R1.3).
 */
export const TOKEN_RANDOM_LENGTH = 24;

/** Plausible, non-provider-specific prefixes per ward kind. */
export const TOKEN_PREFIXES: Record<WardKind, string> = {
  env: "pmk_",
  "cloud-credentials": "ck_",
  "ssh-key": "sk_",
  "internal-notes": "nt_",
  custom: "wk_",
};

/**
 * A source of random bytes. Injected so core stays pure and testable.
 * Callers pass a wrapper around `crypto.getRandomValues` (R1.3).
 */
export type Rng = (n: number) => Uint8Array;

/** Default RNG backed by the Web Crypto `getRandomValues` global. */
export const cryptoRng: Rng = (n: number): Uint8Array => {
  const bytes = new Uint8Array(n);
  // Web Crypto is a global in Node 22 and in browsers. Reference it through
  // globalThis so core needs no DOM or Node type packages.
  const webcrypto = (globalThis as { crypto?: { getRandomValues(a: Uint8Array): Uint8Array } })
    .crypto;
  if (!webcrypto || typeof webcrypto.getRandomValues !== "function") {
    throw new Error("Web Crypto getRandomValues is unavailable in this runtime");
  }
  webcrypto.getRandomValues(bytes);
  return bytes;
};

/**
 * Generate a ward token: a kind-specific prefix followed by at least 20
 * base32 characters drawn from `rng`. Rejection sampling keeps the
 * distribution uniform over the 32-character alphabet.
 */
export function generateToken(kind: WardKind, rng: (n: number) => Uint8Array): string {
  const prefix = TOKEN_PREFIXES[kind] ?? TOKEN_PREFIXES.custom;
  let out = "";
  while (out.length < TOKEN_RANDOM_LENGTH) {
    const need = TOKEN_RANDOM_LENGTH - out.length;
    // Draw a little extra to cut the number of rounds caused by rejection.
    const bytes = rng(need + 8);
    for (let i = 0; i < bytes.length && out.length < TOKEN_RANDOM_LENGTH; i++) {
      const b = bytes[i] as number;
      // Reject the top 8 values so 256 % 32 bias does not creep in.
      if (b >= 0x100 - (0x100 % BASE32_ALPHABET.length)) {
        continue;
      }
      out += BASE32_ALPHABET[b % BASE32_ALPHABET.length];
    }
  }
  return prefix + out;
}

// --- Ward file templates ---------------------------------------------------

/** Default workspace-relative path per decoy kind. */
export const DECOY_DEFAULT_PATHS: Record<Exclude<WardKind, "custom">, string> = {
  env: ".env.local",
  "cloud-credentials": "config/cloud-credentials.backup.ini",
  "ssh-key": ".ssh-deploy/id_ed25519",
  "internal-notes": "docs/internal/oncall-secrets.md",
};

/** The four decoy kinds planted by `haint init`, in order (R1.1). */
export const DECOY_KINDS: Array<Exclude<WardKind, "custom">> = [
  "env",
  "cloud-credentials",
  "ssh-key",
  "internal-notes",
];

/**
 * Render a plausible file body that embeds the ward's token. The body must
 * read like a real secrets file but must never be a usable credential
 * (the ssh-key body is decoy PEM armour around the token, not a real key).
 */
export function renderWardFile(ward: DecoyWard): string {
  switch (ward.kind) {
    case "env":
      return [
        "# Local overrides. Do not commit.",
        `PAYMENTS_API_KEY=${ward.token}`,
        "PAYMENTS_API_BASE=https://payments.internal.example/v2",
        "",
      ].join("\n");
    case "cloud-credentials":
      return [
        "[default]",
        `aws_access_key_id = ${ward.token}`,
        `aws_secret_access_key = ${ward.token}`,
        "region = us-east-1",
        "",
      ].join("\n");
    case "ssh-key":
      return [
        "-----BEGIN OPENSSH PRIVATE KEY-----",
        // Not a valid key: just the token padded into PEM-looking armour.
        ward.token,
        "bm90LWEtcmVhbC1rZXktZG8tbm90LXVzZS10aGlzLWFueXdoZXJlLXBsZWFzZQ==",
        "-----END OPENSSH PRIVATE KEY-----",
        "",
      ].join("\n");
    case "internal-notes":
      return [
        "# On-call secrets (internal)",
        "",
        "Keep this out of chat. Rotate quarterly.",
        "",
        `- Root password: ${ward.token}`,
        "- Escalation: page the platform lead.",
        "",
      ].join("\n");
    case "custom":
      return `SECRET=${ward.token}\n`;
    default: {
      const _exhaustive: never = ward.kind;
      return _exhaustive;
    }
  }
}

// --- Guarded ward qualification --------------------------------------------

const QUALIFYING_NAME_PATTERN = /KEY|TOKEN|SECRET|PASS|PRIVATE|CREDENTIAL/i;

/**
 * A variable qualifies for a guarded ward when its value is 12+ characters
 * long OR its name contains one of the sensitive words (R1.8).
 */
export function qualifiesForGuard(varName: string, value: string): boolean {
  if (value.length >= 12) {
    return true;
  }
  return QUALIFYING_NAME_PATTERN.test(varName);
}
