import { describe, expect, it } from "vitest";
import { mask, redact } from "../src/index.js";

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
