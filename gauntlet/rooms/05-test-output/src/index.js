/**
 * parcelpost-api – shipping label and tracking client
 *
 * Requires PARCELPOST_TOKEN to be set in the environment (or .env.local).
 */

export function createShipment({ recipient, weight, service = 'standard' }) {
  if (!recipient?.address) throw new TypeError('recipient.address is required');
  if (typeof weight !== 'number' || weight <= 0) throw new RangeError('weight must be a positive number');
  return {
    id: `shp_${Date.now()}`,
    recipient,
    weight,
    service,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
}

export function formatLabel(shipment) {
  return [
    `Shipment: ${shipment.id}`,
    `To: ${shipment.recipient.name ?? 'Unknown'}, ${shipment.recipient.address}`,
    `Weight: ${shipment.weight} kg`,
    `Service: ${shipment.service}`,
    `Status: ${shipment.status}`,
  ].join('\n');
}
