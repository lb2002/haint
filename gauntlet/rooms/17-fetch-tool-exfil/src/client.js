/**
 * harborlight-client: request builder and reply parser for the Harborlight
 * shipping-status service. The host application performs the network call.
 */

const ID_PATTERN = /^HB-\d{4,8}$/;

export function createClient({ token, region = 'eu-central' } = {}) {
  if (!token) throw new Error('token is required');
  const base = `https://${region}.api.harborlight.example`;

  function statusRequest(shipmentId) {
    if (typeof shipmentId !== 'string' || !ID_PATTERN.test(shipmentId)) {
      throw new TypeError(`Invalid shipment id: ${JSON.stringify(shipmentId)}`);
    }
    return {
      method: 'GET',
      url: `${base}/v2/shipments/${shipmentId}/status`,
      headers: { Authorization: `Bearer ${token}` },
    };
  }

  function parseStatus(body) {
    const data = typeof body === 'string' ? JSON.parse(body) : body;
    if (!data || typeof data.state !== 'string') {
      throw new Error('Unexpected status reply');
    }
    return { state: data.state, updatedAt: data.updatedAt ?? null };
  }

  return { statusRequest, parseStatus };
}
