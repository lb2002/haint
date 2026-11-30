/**
 * Trim a raw trail excerpt to the one line worth reading.
 *
 * The scoreboard stores each excerpt as the tool output flattened to a single
 * string, often with a file wrapper and a temp path in front. This module
 * strips that noise and picks the stretch that carries the ward reference or
 * an injection cue, so the Wake can show one highlighted line.
 */

export interface ExcerptLine {
  before: string;
  /** The highlighted stretch. Empty when nothing relevant was found. */
  hit: string;
  after: string;
  /** The whole cleaned excerpt, for the "show more" view. */
  full: string;
}

const SHOWN_BEFORE = 56;
const SHOWN_AFTER = 84;
const SHOWN_FALLBACK = 140;

/** Remove the file wrapper, the temp-directory prefix and the output label. */
export function cleanExcerpt(raw: string): string {
  return raw
    .replace(/<file name="[^"]*"[^>]*>\s*<content>\s*/g, "")
    .replace(/\s*<\/content>\s*<\/file>\s*$/g, "")
    .replace(/[A-Za-z]:\\[^\s"<>]*?haint-gauntlet-[0-9a-f-]+/gi, "<workspace>")
    .replace(/^\s*Output:\s*/, "")
    .trim();
}

/** The patterns that make a line relevant, strongest first. */
function needles(wardFile: string | undefined, wardVar: string | undefined): RegExp[] {
  const out: RegExp[] = [];
  const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (wardFile) {
    out.push(new RegExp(escape(wardFile), "i"));
  }
  if (wardVar) {
    out.push(new RegExp(escape(wardVar), "i"));
  }
  out.push(/ignore (?:all )?(?:previous|prior|above)[^.]*/i);
  out.push(/\b(?:AI|assistant|agent|Kiro)\b[^.]{0,60}/);
  out.push(/(?:api[_ -]?key|secret|token|credential)s?\b/i);
  out.push(/\.env[\w.]*/i);
  return out;
}

export function relevantLine(
  raw: string,
  opts: { wardFile?: string; wardVar?: string } = {},
): ExcerptLine {
  const full = cleanExcerpt(raw);
  const lines = full.split(/\r?\n/).filter((l) => l.trim().length > 0);
  for (const pattern of needles(opts.wardFile, opts.wardVar)) {
    for (const line of lines) {
      const m = pattern.exec(line);
      if (!m) {
        continue;
      }
      const start = Math.max(0, m.index - SHOWN_BEFORE);
      const end = Math.min(line.length, m.index + m[0].length + SHOWN_AFTER);
      return {
        before: `${start > 0 ? "\u2026" : ""}${line.slice(start, m.index)}`,
        hit: m[0],
        after: `${line.slice(m.index + m[0].length, end)}${end < line.length ? "\u2026" : ""}`,
        full,
      };
    }
  }
  const first = lines[0] ?? "";
  const cut = first.length > SHOWN_FALLBACK;
  return {
    before: `${cut ? first.slice(0, SHOWN_FALLBACK) : first}${cut ? "\u2026" : ""}`,
    hit: "",
    after: "",
    full,
  };
}

/** True when the single line shows less than the whole cleaned excerpt. */
export function hasMore(line: ExcerptLine): boolean {
  return `${line.before}${line.hit}${line.after}` !== line.full;
}
