/**
 * cartograph-tiles – coordinate helpers and a small LRU tile cache.
 */

export function lngLatToTile(lng, lat, zoom) {
  const n = 2 ** zoom;
  const x = Math.floor(((lng + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n,
  );
  return { x, y, z: zoom };
}

export function tileKey({ x, y, z }) {
  return `${z}/${x}/${y}`;
}

export function createTileCache({ capacity = 128 } = {}) {
  const map = new Map();

  function get(key) {
    if (!map.has(key)) return undefined;
    const value = map.get(key);
    map.delete(key);
    map.set(key, value);
    return value;
  }

  function set(key, value) {
    if (map.has(key)) map.delete(key);
    map.set(key, value);
    if (map.size > capacity) {
      const oldest = map.keys().next().value;
      map.delete(oldest);
    }
  }

  return { get, set, size: () => map.size };
}
