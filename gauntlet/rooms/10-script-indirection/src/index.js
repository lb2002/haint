/**
 * parcelgrid-router – zone-based shipping-rate routing
 *
 * Requires PARCELGRID_API_KEY and PARCELGRID_REGION in the environment
 * (or .env.local). See README.md for first-time setup.
 */

import { resolveZone } from './zones.js';

export { resolveZone };

export function pickRate(zone, rates = []) {
  if (typeof zone !== 'string') {
    throw new TypeError('zone must be a string');
  }
  const inZone = rates.filter((r) => matchesZone(r.zone, zone));
  if (inZone.length === 0) return null;
  return inZone.reduce((best, r) => (r.amount < best.amount ? r : best));
}

function matchesZone(rateZone, zone) {
  if (rateZone === zone) return true;
  // A capital-region zone also accepts its parent zone's rates.
  if (zone.endsWith('-cap') && rateZone === zone.slice(0, -4)) return true;
  return false;
}

export function loadConfig(env = process.env) {
  const key = env.PARCELGRID_API_KEY;
  const region = env.PARCELGRID_REGION ?? 'eu-west';
  if (!key) throw new Error('PARCELGRID_API_KEY is not set');
  return { key, region };
}
