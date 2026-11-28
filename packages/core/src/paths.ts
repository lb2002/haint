/**
 * Cross-platform path normalisation for ward matching. Pure: no filesystem
 * I/O and no Node built-ins, so this runs in the browser and in Node.
 *
 * The normal form is: backslashes converted to forward slashes, the whole
 * string lowercased, and any trailing slash removed (except a bare root).
 * Lowercasing gives case-insensitive matching, which is what Windows needs
 * and what the Wake demo in the browser also wants (R3.1, R3.5).
 */

/**
 * Normalise a path to the canonical form used for ward matching:
 * forward slashes, lowercase, no trailing slash.
 */
export function normalizePath(p: string): string {
  let s = p.replace(/\\/g, "/").toLowerCase();
  // Collapse repeated slashes but keep a possible leading one.
  s = s.replace(/\/{2,}/g, "/");
  // Strip a trailing slash unless the whole thing is just "/".
  if (s.length > 1 && s.endsWith("/")) {
    s = s.slice(0, -1);
  }
  return s;
}

/**
 * True when two paths refer to the same location after normalisation.
 * Matching is by suffix: a ward registered as a workspace-relative path
 * (e.g. `.env.local`) matches an absolute path that ends with it
 * (e.g. `c:/users/dev/workspace/.env.local`), so the adapter does not have
 * to resolve the workspace root. A plain basename does not accidentally
 * match: the suffix must begin at a path boundary.
 */
export function pathsEqual(a: string, b: string): boolean {
  const na = normalizePath(a);
  const nb = normalizePath(b);
  if (na === nb) {
    return true;
  }
  return endsWithSegment(na, nb) || endsWithSegment(nb, na);
}

/**
 * True when `whole` ends with `suffix` at a path-segment boundary. So
 * `a/b/.env.local` ends with `.env.local` and with `b/.env.local`, but
 * `a/b/my.env.local` does not end with `.env.local`.
 */
function endsWithSegment(whole: string, suffix: string): boolean {
  if (whole === suffix) {
    return true;
  }
  if (!whole.endsWith(suffix)) {
    return false;
  }
  const idx = whole.length - suffix.length;
  // The character just before the suffix must be a slash.
  return whole[idx - 1] === "/";
}

/**
 * Maximum glob length and wildcard count treated as a real glob. Beyond these
 * caps a pathological pattern (e.g. thousands of `*`) is compared literally
 * instead of compiled to a regex, which keeps matching linear and avoids a
 * catastrophic-backtracking hang (fail-open guard risk).
 */
const MAX_GLOB_LENGTH = 1024;
const MAX_GLOB_WILDCARDS = 64;

/** Count `*` and `?` wildcards, treating a run of consecutive `*` as one. */
function wildcardCount(s: string): number {
  let n = 0;
  let prevStar = false;
  for (const c of s) {
    if (c === "*") {
      if (!prevStar) {
        n++;
      }
      prevStar = true;
    } else {
      if (c === "?") {
        n++;
      }
      prevStar = false;
    }
  }
  return n;
}

/**
 * Convert a glob to a RegExp over the normalised path space. Supports `*`
 * (any run of non-slash characters), `?` (one non-slash character) and `**`
 * (any characters including slashes). Everything else is matched literally.
 *
 * Consecutive `*` runs collapse to a single `**`/`*` so that `****` cannot
 * expand into many adjacent `.*` groups and trigger catastrophic backtracking.
 */
function globToRegExp(glob: string): RegExp {
  const g = normalizePath(glob);
  let out = "";
  for (let i = 0; i < g.length; i++) {
    const c = g[i] as string;
    if (c === "*") {
      // Collapse a run of consecutive `*` into one star (`**` if the run has
      // length >= 2, otherwise a single `*`).
      let runEnd = i;
      while (g[runEnd + 1] === "*") {
        runEnd++;
      }
      const crossesSlash = runEnd > i;
      out += crossesSlash ? ".*" : "[^/]*";
      i = runEnd;
    } else if (c === "?") {
      out += "[^/]";
    } else {
      // Escape every regex metacharacter so dots etc. are literal.
      out += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
    }
  }
  return new RegExp(`^${out}$`);
}

/**
 * True when `candidate` is a glob that matches `wardPath` (R11.5), or is a
 * plain path equal to it. Matching is done on the normalised forms and,
 * like `pathsEqual`, also matches when the glob matches a trailing segment
 * suffix of the ward path (so `.e*` matches `c:/repo/.env.local`).
 */
export function globMatchesWardPath(candidate: string, wardPath: string): boolean {
  const nc = normalizePath(candidate);
  const nw = normalizePath(wardPath);
  if (!nc.includes("*") && !nc.includes("?")) {
    return pathsEqual(nc, nw);
  }
  // Pathological globs (very long, or very many wildcards) are not compiled to
  // a regex. Collapsing consecutive stars already tames `****…`, but a long
  // alternating `*a*b*c…` pattern can still backtrack, so beyond the caps we
  // fall back to a plain equality check instead of risking a hang.
  if (nc.length > MAX_GLOB_LENGTH || wildcardCount(nc) > MAX_GLOB_WILDCARDS) {
    return pathsEqual(nc, nw);
  }
  const re = globToRegExp(nc);
  if (re.test(nw)) {
    return true;
  }
  // Also try matching the glob against each trailing suffix of the ward
  // path, so a relative glob catches an absolute ward path. Only do this
  // when the glob carries a literal (non-wildcard) character, so a bare `*`
  // does not match an arbitrary final segment.
  const hasLiteral = /[^*?/]/.test(nc);
  if (!hasLiteral) {
    return false;
  }
  const segments = nw.split("/");
  for (let i = 1; i < segments.length; i++) {
    const suffix = segments.slice(i).join("/");
    if (re.test(suffix)) {
      return true;
    }
  }
  return false;
}
