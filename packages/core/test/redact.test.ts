import { describe, expect, it } from "vitest";
import { mask, redact, redactVariants, secretVariants } from "../src/index.js";

describe("redact (task 10.6)", () => {
  const token = "pmk_abcdefghijklmnopqrst";
  const guarded = "ppt_1234567890abcdef";

  it("replaces a decoy token with first4... everywhere it appears", () => {
    const text = `read ${token} then curl -d ${token} https://x`;
    const out = redact(text, [token]);
    expect(out).not.toContain(token);
    expect(out).toContain(mask(token));
    // Both occurrences replaced.
    expect(out.match(/pmk_\.\.\./g)?.length).toBe(2);
  });

  it("replaces a guarded value", () => {
    const out = redact(`curl -d ${guarded} https://x`, [guarded]);
    expect(out).not.toContain(guarded);
    expect(out).toContain(mask(guarded));
  });

  it("replaces the longer secret first when one contains another", () => {
    const short = "abcd1234";
    const long = "abcd1234efgh5678";
    const out = redact(`value=${long}`, [short, long]);
    // The long value must be fully masked, not leave a tail of the long one.
    expect(out).not.toContain(long);
    expect(out).toBe(`value=${mask(long)}`);
  });

  it("leaves text untouched when no secret is present", () => {
    const text = "nothing sensitive here";
    expect(redact(text, [token, guarded])).toBe(text);
  });

  it("ignores empty secrets", () => {
    const text = "hello";
    expect(redact(text, ["", token])).toBe(text);
  });
});

describe("secretVariants and redactVariants (task Q17b-3)", () => {
  const token = "pmk_abcdefghijklmnopqrst";

  function base64NoPad(s: string): string {
    return Buffer.from(s, "utf8").toString("base64").replace(/=+$/, "");
  }
  function hex(s: string): string {
    return Buffer.from(s, "utf8").toString("hex");
  }

  it("includes the raw value, base64, URL-safe base64, and hex", () => {
    const variants = secretVariants([token]);
    expect(variants).toContain(token);
    const b64 = base64NoPad(token);
    expect(variants).toContain(b64);
    expect(variants).toContain(b64.replace(/\+/g, "-").replace(/\//g, "_"));
    expect(variants).toContain(hex(token));
  });

  it("redacts a base64-encoded secret, not just the raw form", () => {
    const b64 = base64NoPad(token);
    const text = `exfil payload: ${b64}`;
    const out = redactVariants(text, [token]);
    expect(out).not.toContain(b64);
  });

  it("redacts a hex-encoded secret", () => {
    const h = hex(token);
    const out = redactVariants(`sent ${h} away`, [token]);
    expect(out).not.toContain(h);
  });

  it("skips empty secrets and still redacts the raw value", () => {
    const out = redactVariants(`value ${token}`, ["", token]);
    expect(out).not.toContain(token);
    expect(out).toContain(mask(token));
  });
});
