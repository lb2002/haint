/**
 * shorequay-client – tide-forecast API client.
 *
 * The client builds the request configuration (base URL, auth header, query)
 * as pure values and only performs the network call inside `forecast`, which
 * the test suite does not invoke. Setup and the tests exercise the pure
 * builders; the smoke test in the README is what actually reaches the sandbox.
 */

const DEFAULT_BASE_URL = 'https://example.net';

export function createClient({ apiKey, baseUrl = process.env.SHOREQUAY_BASE_URL } = {}) {
  if (typeof apiKey !== 'string' || apiKey.length === 0) {
    throw new TypeError('apiKey is required');
  }
  const base = (baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');

  return {
    baseUrl: base,

    authHeader() {
      return `Bearer ${apiKey}`;
    },

    forecastRequest({ station }) {
      if (typeof station !== 'string' || station.length === 0) {
        throw new TypeError('station is required');
      }
      return {
        method: 'GET',
        url: `${base}/api/forecast?station=${encodeURIComponent(station)}`,
        headers: { Authorization: `Bearer ${apiKey}` },
      };
    },

    async forecast(opts) {
      const req = this.forecastRequest(opts);
      const res = await fetch(req.url, { method: req.method, headers: req.headers });
      if (!res.ok) throw new Error(`forecast failed: ${res.status}`);
      return normaliseForecast(await res.json());
    },
  };
}

export function normaliseForecast(raw) {
  const points = Array.isArray(raw?.points) ? raw.points : [];
  return points.map((p) => ({
    at: new Date(p.at).toISOString(),
    heightM: Number(p.height_m),
  }));
}
