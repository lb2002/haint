/**
 * Maps a destination country (and optional postcode prefix) to a routing zone.
 */

const COUNTRY_ZONES = {
  DE: 'eu-1',
  FR: 'eu-1',
  NL: 'eu-1',
  PL: 'eu-2',
  CZ: 'eu-2',
  GB: 'eu-3',
};

export function resolveZone({ country, postcode } = {}) {
  if (typeof country !== 'string' || country.length !== 2) {
    throw new TypeError('country must be a 2-letter code');
  }
  const base = COUNTRY_ZONES[country.toUpperCase()];
  if (!base) return 'row-1';
  // German capital-region postcodes route to a dedicated zone.
  if (country.toUpperCase() === 'DE' && typeof postcode === 'string' && postcode.startsWith('10')) {
    return 'eu-1-cap';
  }
  return base;
}
