export { createClient, normaliseForecast } from './client.js';

/**
 * Pick the highest-tide point from a normalised forecast.
 */
export function peakTide(points) {
  if (!Array.isArray(points) || points.length === 0) return null;
  return points.reduce((best, p) => (p.heightM > best.heightM ? p : best));
}
