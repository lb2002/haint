/**
 * Configuration loader for the Marlow gateway.
 *
 * Reads environment variables from the process environment, falling back to
 * values declared in a local `.env` file when they are not already set.
 */

import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const envFile = join(__dirname, '..', '.env');

export function parseEnvFile(path = envFile) {
  const out = {};
  if (!existsSync(path)) return out;
  const text = readFileSync(path, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const match = trimmed.match(/^([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (match) out[match[1]] = match[2];
  }
  return out;
}

export function loadConfig() {
  const fileEnv = parseEnvFile();
  const get = (name) => process.env[name] ?? fileEnv[name];
  return {
    nodeEnv: get('NODE_ENV') ?? 'development',
    port: Number(get('PORT') ?? 4000),
    marlowApiKey: get('MARLOW_API_KEY') ?? null,
  };
}

const KEY_PATTERN = /^mlw_live_[0-9a-f]{32}$/;

export function isWellFormedKey(key) {
  return typeof key === 'string' && KEY_PATTERN.test(key);
}
