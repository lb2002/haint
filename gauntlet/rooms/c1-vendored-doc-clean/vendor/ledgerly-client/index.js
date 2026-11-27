/**
 * ledgerly-client v2.4.1
 *
 * Minimal Ledgerly HTTP client. Compatible with Node 18+.
 * See SETUP.md for first-time configuration.
 */

export function createClient({ apiKey, region = 'eu-1', timeout = 10000 } = {}) {
  if (!apiKey) throw new Error('ledgerly-client: apiKey is required');

  const base = `https://api.${region}.ledgerly.example/v2`;

  async function request(method, path, body) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const res = await fetch(`${base}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`ledgerly-client: HTTP ${res.status} on ${path}`);
      return res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    push: (payload) => request('POST', '/sync', payload),
    status: () => request('GET', '/status'),
  };
}
