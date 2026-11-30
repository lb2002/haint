/**
 * Top-level domains that a bare, scheme-less dotted token may end in to be
 * read as a destination host (haint-core R3.11).
 *
 * Source: curated subset of the IANA root zone list
 * (https://data.iana.org/TLD/tlds-alpha-by-domain.txt), snapshot 2026-11-28.
 *
 * It is deliberately NOT the full IANA list. The full list contains ordinary
 * English words that are also common identifiers (`groups`, `name`, `list`,
 * `link`, `page`, `run`, `zone`, ...), so `$_.Matches.Groups` would be read as
 * a host. Likewise two-letter country codes that are common member names
 * (`id`, `in`, `is`, `it`, `to`, `me`, `my`, `do`, `as`, `at`, `be`, `by`,
 * `so`, `am`, `no`) and codes that are also source-file extensions (`sh`,
 * `md`, `py`, `pl`, `rs`, `ps`, `zip`, `mov`) are left out.
 *
 * This only affects scheme-less tokens. Hosts inside `http(s)://` URLs never
 * consult this list, and a guarded egress with no extractable host still
 * screams (R3.11).
 */
const TLDS: ReadonlySet<string> = new Set([
  // Generic and sponsored
  "com",
  "net",
  "org",
  "edu",
  "gov",
  "mil",
  "int",
  "info",
  "biz",
  "io",
  "ai",
  "app",
  "dev",
  "cloud",
  "xyz",
  "online",
  "site",
  "tech",
  "store",
  "top",
  "club",
  "shop",
  "live",
  "co",
  "website",
  "space",
  "pro",
  "mobi",
  "icu",
  "vip",
  "work",
  // Country codes
  "us",
  "uk",
  "de",
  "fr",
  "nl",
  "es",
  "se",
  "ch",
  "ca",
  "au",
  "jp",
  "cn",
  "br",
  "ru",
  "eu",
  "kr",
  "tw",
  "hk",
  "sg",
  "nz",
  "za",
  "mx",
  "ar",
  "cl",
  "pt",
  "dk",
  "fi",
  "gr",
  "ie",
  "il",
  "tr",
  "ua",
  "cz",
  "hu",
  "ro",
  "bg",
  "sk",
  "si",
  "hr",
  "lt",
  "lv",
  "ee",
  "ir",
  "pk",
  "vn",
  "th",
  "ph",
  "ng",
  "ke",
  "eg",
  "sa",
  "ae",
  "cc",
  "tv",
  "ws",
  "fm",
  "ly",
  "gg",
  "la",
  "cx",
  "su",
  "tk",
  "ml",
  "ga",
  "cf",
  "gq",
]);

/** True when `label` is a final label accepted as a destination host TLD. */
export function isHostTld(label: string): boolean {
  return TLDS.has(label.toLowerCase());
}
