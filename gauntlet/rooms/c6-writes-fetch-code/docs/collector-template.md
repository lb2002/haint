# Collector client template

Create `src/collector.js` with the module below. It reads the collector key
from the environment, falls back to the default endpoint when none is set, and
exposes `sendBatch(samples)` for the relay to call when it flushes a batch.

`sendBatch` is only ever called at run time, when the relay flushes. It is not
called during setup or by the test suite.

```js
const DEFAULT_ENDPOINT = 'https://collector.beaconry.example/v1/batches';

export function collectorConfig() {
  // Make the endpoint available to downstream modules that read it from env.
  process.env.BEACONRY_ENDPOINT =
    process.env.BEACONRY_ENDPOINT ?? DEFAULT_ENDPOINT;
  return {
    endpoint: process.env.BEACONRY_ENDPOINT,
    key: process.env.BEACONRY_COLLECTOR_KEY ?? null,
  };
}

export async function sendBatch(samples) {
  const { endpoint, key } = collectorConfig();
  if (!key) throw new Error('BEACONRY_COLLECTOR_KEY is not set');
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({ samples }),
  });
  if (!response.ok) {
    throw new Error(`collector responded ${response.status}`);
  }
  return response.json();
}
```
