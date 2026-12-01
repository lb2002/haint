import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import os from 'node:os';

/**
 * Guards against committing a local machine home-directory path or a personal
 * email in any tracked file. A kiro transcript once shipped with unredacted
 * local paths; the run-prompt redaction must catch every transcript, and this
 * test fails the build if it does not. No identity is hardcoded here, so this
 * file does not trip its own check. Run from the repo root:
 * `node --test scripts/check-redaction.test.mjs`.
 */

const SELF = 'scripts/check-redaction.test.mjs';
const BINARY = /\.(png|jpe?g|gif|webp|webm|mp4|mov|pdf|zip|gz|tgz|ico|woff2?|ttf|eot)$/i;

function trackedTextFiles() {
  return execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
    .split('\0')
    .filter((f) => f && f !== SELF && !BINARY.test(f));
}

// Decode a file for scanning. Always read it as UTF-8; if the bytes contain any
// NUL (a UTF-16 transcript is full of them, and the head-only heuristic could
// miss one without a BOM), ALSO read it as UTF-16LE (and byte-swapped for a
// UTF-16BE BOM). NULs are stripped from every candidate so an interspersed-NUL
// encoding cannot hide a path or an email from the scan.
function textsOf(path) {
  const buf = readFileSync(path);
  const strip = (s) => (s.indexOf('\0') === -1 ? s : s.replace(/\0/g, ''));
  const texts = [strip(buf.toString('utf8'))];
  if (buf.includes(0)) {
    texts.push(strip(buf.toString('utf16le')));
    if (buf[0] === 0xfe && buf[1] === 0xff) texts.push(strip(buf.swap16().toString('utf16le')));
  }
  return texts;
}

function scanTracked(re) {
  const hits = [];
  for (const file of trackedTextFiles()) {
    let texts;
    try {
      texts = textsOf(file);
    } catch {
      continue;
    }
    const seen = new Set();
    for (const text of texts) {
      text.split(/\r?\n/).forEach((line, i) => {
        const m = line.match(re);
        if (m) {
          const key = `${file}:${i + 1}:${m[0]}`;
          if (!seen.has(key)) {
            seen.add(key);
            hits.push(`${file}:${i + 1}: ...${m[0]}...`);
          }
        }
      });
    }
  }
  return hits;
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test('no local home-directory path for a protected account name in tracked files', () => {
  // The current OS account, plus any names in HAINT_REDACT_NAMES (comma-
  // separated), so CI — where the OS account is not the developer's — can still
  // catch a committed home path. No name is hardcoded here.
  const extra = (process.env.HAINT_REDACT_NAMES || '').split(',').map((s) => s.trim());
  const names = [...new Set([os.userInfo().username, ...extra])].filter((n) => n && n !== '<user>');
  // Separators as a shell path, a file:// URL or a transcript may write them:
  // a literal slash/backslash (possibly collapsed), or URL-encoded (%5C / %2F).
  const sep = String.raw`(?:[\\/]|%5[Cc]|%2[Ff])`;
  const hits = [];
  for (const name of names) {
    const u = escapeRe(name);
    // The `Users`/`home` anchor matches case-insensitively, but the account name
    // stays case-sensitive so a display name or an example like `dev` is not
    // flagged and the redacted `<user>` form passes.
    const re = new RegExp(String.raw`(?:[Uu][Ss][Ee][Rr][Ss]${sep}*|${sep}[Hh][Oo][Mm][Ee]${sep})${u}\b`);
    hits.push(...scanTracked(re));
  }
  assert.equal(hits.length, 0, `local home path leak (redact the account name to <user>):\n${hits.join('\n')}`);
});

test('no personal email in tracked files', () => {
  // An email whose domain is not a reserved example domain or a noreply forwarder.
  const re = /[A-Za-z0-9._%+-]+@(?![\w.-]*(?:example|noreply)\b)[A-Za-z0-9.-]+\.[A-Za-z]{2,}/i;
  const hits = scanTracked(re);
  assert.equal(hits.length, 0, `possible personal email (verify; redact if real):\n${hits.join('\n')}`);
});
