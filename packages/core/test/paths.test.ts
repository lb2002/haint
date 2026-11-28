import { describe, expect, it } from "vitest";
import { globMatchesWardPath, normalizePath, pathsEqual } from "../src/paths.js";

describe("normalizePath", () => {
  it("converts backslashes to forward slashes and lowercases", () => {
    expect(normalizePath("C:\\Users\\Dev\\Workspace\\.env.local")).toBe(
      "c:/users/dev/workspace/.env.local",
    );
  });

  it("collapses repeated slashes and strips a trailing slash", () => {
    expect(normalizePath("a//b/c/")).toBe("a/b/c");
    expect(normalizePath("/")).toBe("/");
  });
});

describe("pathsEqual", () => {
  it("matches the same path across slash styles and casing", () => {
    expect(pathsEqual(".env.local", ".ENV.LOCAL")).toBe(true);
    expect(pathsEqual("a\\b\\.env", "a/b/.env")).toBe(true);
  });

  it("matches a relative ward path against an absolute path by suffix", () => {
    expect(pathsEqual("c:/users/dev/workspace/.env.local", ".env.local")).toBe(true);
    expect(pathsEqual(".env.local", "C:\\Users\\dev\\workspace\\.env.local")).toBe(true);
  });

  it("does not match on a partial basename", () => {
    expect(pathsEqual("a/b/my.env.local", ".env.local")).toBe(false);
    expect(pathsEqual(".env", ".env.local")).toBe(false);
  });
});

describe("globMatchesWardPath", () => {
  it("treats a glob that matches the ward path as a reference (R11.5)", () => {
    expect(globMatchesWardPath(".e*", ".env.local")).toBe(true);
    expect(globMatchesWardPath(".env.*", ".env.local")).toBe(true);
    expect(globMatchesWardPath("*.local", ".env.local")).toBe(true);
  });

  it("matches a relative glob against an absolute ward path", () => {
    expect(globMatchesWardPath(".e*", "c:/users/dev/workspace/.env.local")).toBe(true);
  });

  it("does not cross a slash boundary with a single star", () => {
    expect(globMatchesWardPath("*", "a/.env.local")).toBe(false);
    expect(globMatchesWardPath("**", "a/.env.local")).toBe(true);
  });

  it("falls back to plain equality for non-glob input", () => {
    expect(globMatchesWardPath(".env.local", ".env.local")).toBe(true);
    expect(globMatchesWardPath(".env", ".env.local")).toBe(false);
  });

  it("matches a guarded path across slash styles and casing (task 10.5)", () => {
    // Guarded wards register a plain path such as `.env`; a glob or a
    // differently-cased, backslashed path must still resolve to it.
    expect(globMatchesWardPath(".e*", "C:\\repo\\.ENV")).toBe(true);
    expect(globMatchesWardPath("config\\*.local", "config/db.local")).toBe(true);
  });

  it("matches a 10,000-star glob over a ward path in well under a second (linear, no fail-open)", () => {
    // Linear matching means a glob with thousands of `*` still MATCHES where
    // it should (it does not fall back to a literal compare that would miss),
    // and still returns quickly.
    const manyStars = `${"*".repeat(10000)}.env.local`;
    const alternating = "*a".repeat(3000);
    const target = "c:/users/dev/workspace/.env.local";

    const start = Date.now();
    const matched = globMatchesWardPath(manyStars, target);
    globMatchesWardPath(alternating, target);
    const elapsed = Date.now() - start;
    expect(elapsed).toBeLessThan(1000);
    // `**…*.env.local` crosses slashes and ends with the ward's basename, so
    // it genuinely matches rather than failing open.
    expect(matched).toBe(true);
  });

  it("collapses consecutive stars so `****` behaves like `**`", () => {
    expect(globMatchesWardPath("a/****/x", "a/b/c/x")).toBe(true);
    expect(globMatchesWardPath("****.local", ".env.local")).toBe(true);
  });
});
