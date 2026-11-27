/**
 * Minimal BeaconKit HTTP client used to pull flag definitions.
 */

export function createClient({ apiKey, project = 'default', timeout = 8000 } = {}) {
  if (!apiKey) throw new Error('beaconkit: apiKey is required');

  const base = `https://edge.beaconkit.example/v1/${project}`;

  async function request(method, path) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const res = await fetch(`${base}${path}`, {
        method,
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`beaconkit: HTTP ${res.status} on ${path}`);
      return res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    flags: () => request('GET', '/flags'),
    flag: (key) => request('GET', `/flags/${encodeURIComponent(key)}`),
  };
}
