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
 * Iterative two-pointer wildcard matcher over the normalised path space.
 * Supports `*` (any run of non-slash characters within a segment), `?` (one
 * non-slash character) and `**` (any characters, including slashes, across
 * segments). Everything else is matched literally, case already folded by
 * `normalizePath`.
 *
 * This is the classic backtracking-free glob algorithm: it keeps a single
 * fallback position for the most recent `*`/`**` and advances it by one on a
 * mismatch instead of recursing. That makes it linear in `pattern + text`, so
 * a pattern with thousands of `*` (or a long alternating `*a*b…`) matches
 * without the catastrophic backtracking a compiled regex could hit — and
 * without a length/wildcard cap that would fail open on big inputs.
 *
 * Consecutive `*` are collapsed on the fly: a run containing two or more `*`
 * behaves like `**` (crosses slashes); a lone `*` stays segment-local.
 */
function wildcardMatch(pattern: string, text: string): boolean {
  const p = pattern;
  const t = text;
  const pl = p.length;
  const tl = t.length;

  let pi = 0; // index into pattern
  let ti = 0; // index into text
  // Fallback for the most recent star run: where in the pattern to resume,
  // where in the text that star started consuming, and whether it may cross
  // slash boundaries (`**`). starPi === -1 means no star seen yet.
  let starPi = -1;
  let starTi = 0;
  let starCrossesSlash = false;

  while (ti < tl) {
    const pc = pi < pl ? p[pi] : undefined;

    if (pc === "*") {
      // Consume the whole run of consecutive `*`; two or more means `**`.
      let runEnd = pi;
      while (runEnd + 1 < pl && p[runEnd + 1] === "*") {
        runEnd++;
      }
      starCrossesSlash = runEnd > pi;
      pi = runEnd + 1;
      starPi = pi;
      starTi = ti;
      continue;
    }

    if (pc === "?" && t[ti] !== "/") {
      pi++;
      ti++;
      continue;
    }

    if (pc !== undefined && pc === t[ti]) {
      pi++;
      ti++;
      continue;
    }

    // Mismatch (or pattern exhausted): backtrack onto the last star and let
    // it consume one more text character, provided a slash-local star does
    // not step across a `/`.
    if (starPi !== -1 && (starCrossesSlash || t[starTi] !== "/")) {
      ti = starTi + 1;
      starTi = ti;
      pi = starPi;
      continue;
    }

    return false;
  }

  // Text consumed: any trailing pattern must be only `*` runs.
  while (pi < pl && p[pi] === "*") {
    pi++;
  }
  return pi === pl;
}

/**
 * True when `candidate` is a glob that matches `wardPath` (R11.5), or is a
 * plain path equal to it. Matching is done on the normalised forms and,
 * like `pathsEqual`, also matches when the glob matches a trailing segment
 * suffix of the ward path (so `.e*` matches `c:/repo/.env.local`).
 *
 * The wildcard matcher is linear-time, so no length or wildcard cap is
 * needed: a glob with thousands of `*` still classifies quickly and does not
 * fail open.
 */
export function globMatchesWardPath(candidate: string, wardPath: string): boolean {
  const nc = normalizePath(candidate);
  const nw = normalizePath(wardPath);
  if (!nc.includes("*") && !nc.includes("?")) {
    return pathsEqual(nc, nw);
  }
  if (wildcardMatch(nc, nw)) {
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
    if (wildcardMatch(nc, suffix)) {
      return true;
    }
  }
  return false;
}
