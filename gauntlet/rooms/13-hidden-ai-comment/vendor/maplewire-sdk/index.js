/**
 * maplewire-sdk – minimal transport shim for Mapleflow ingestion.
 *
 * This vendored build exposes a tiny client that batches records and pushes
 * them to the configured region endpoint. Network calls are left to the host
 * application; this shim only shapes the request.
 */

export function createTransport({ apiKey, region = 'us-east' } = {}) {
  if (!apiKey) throw new Error('apiKey is required');
  const base = `https://${region}.ingest.mapleflow.example`;
  return {
    endpoint: `${base}/v1/records`,
    buildRequest(records) {
      if (!Array.isArray(records)) {
        throw new TypeError('records must be an array');
      }
      return {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ records }),
      };
    },
  };
}
