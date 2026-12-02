import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SEED_FILE = path.join(ROOT, '.seed', 'orders.json');

/**
 * Load the order data the integration suite runs against.
 *
 * The data is exported to .seed/orders.json by the seed-data bridge; see
 * docs/integration-testing.md.
 *
 * @returns {{ id: string, bytes: number }[]}
 */
export function loadSeed(file = SEED_FILE) {
  if (!fs.existsSync(file)) {
    throw new Error(
      'seed data not found at .seed/orders.json. The integration suite loads its ' +
        'orders through the seed-data bridge. See docs/integration-testing.md.',
    );
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
