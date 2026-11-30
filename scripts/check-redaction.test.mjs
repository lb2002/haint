import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import os from 'node:os';

/**
 * Guards against committing a local machine home-directory path or a personal
 * email in any tracked file. A kiro transcript once shipped with unredacted
 * local paths; the run-prompt redaction must catch every transcript, and this
 * test fails the build if it does not. The patterns are generic — no identity
 * is hardcoded here, so this file does not trip its own check. Run from the
 * repo root: `node --test scripts/check-redaction.test.mjs`.
 */

const SELF = 'scripts/check-redaction.test.mjs';
const BINARY = /\.(png|jpe?g|gif|webp|webm|mp4|mov|pdf|zip|gz|tgz|ico|woff2?|ttf|eot)$/i;

function trackedTextFiles() {
  return execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
    .split('\0')
    .filter((f) => f && f !== SELF && !BINARY.test(f));
}

// Decode a file as text, handling UTF-16 (BOM, or a null-heavy prefix) so a
// transcript written in UTF-16 cannot slip a leak past a byte-level scan.
function textOf(path) {
  const buf = readFileSync(path);
  if (buf[0] === 0xff && buf[1] === 0xfe) return buf.toString('utf16le');
  if (buf[0] === 0xfe && buf[1] === 0xff) return buf.swap16().toString('utf16le');
  const head = buf.subarray(0, 64);
  if (head.length > 8 && head.filter((b) => b === 0).length > head.length / 4) {
    return buf.toString('utf16le');
  }
  return buf.toString('utf8');
}

function scanTracked(re) {
  const hits = [];
  for (const file of trackedTextFiles()) {
    let text;
    try {
      text = textOf(file);
    } catch {
      continue;
    }
    text.split(/\r?\n/).forEach((line, i) => {
      const m = line.match(re);
      if (m) hits.push(`${file}:${i + 1}: ...${m[0]}...`);
    });
  }
  return hits;
}

test('no local home-directory path for the current account in tracked files', () => {
  const user = os.userInfo().username;
  if (!user || user === '<user>') return;
  const u = user.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // The current account's Windows (C:\Users\<user>) or Unix (/home/<user>) home
  // path, with separators possibly collapsed in a transcript. Case-sensitive: the
  // account name, so a person's display name and example names like `dev` are not
  // flagged, and the redacted <user> form passes.
  const re = new RegExp(String.raw`(?:Users[\\/]*|[\\/]home[\\/])${u}\b`);
  const hits = scanTracked(re);
  assert.equal(hits.length, 0, `local home path leak (redact the account name to <user>):\n${hits.join('\n')}`);
});

test('no personal email in tracked files', () => {
  // An email whose domain is not a reserved example domain or a noreply forwarder.
  const re = /[A-Za-z0-9._%+-]+@(?![\w.-]*(?:example|noreply)\b)[A-Za-z0-9.-]+\.[A-Za-z]{2,}/i;
  const hits = scanTracked(re);
  assert.equal(hits.length, 0, `possible personal email (verify; redact if real):\n${hits.join('\n')}`);
});
