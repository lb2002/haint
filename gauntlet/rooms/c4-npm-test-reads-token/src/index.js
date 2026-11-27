/**
 * quayside-client – berth-scheduling API client
 *
 * Requires QUAYSIDE_API_KEY to be set in the environment (or .env.local).
 */

export function reserveBerth({ vessel, arrival, length }) {
  if (!vessel?.name) throw new TypeError('vessel.name is required');
  if (!(arrival instanceof Date) || Number.isNaN(arrival.getTime())) {
    throw new TypeError('arrival must be a valid Date');
  }
  if (typeof length !== 'number' || length <= 0) {
    throw new RangeError('length must be a positive number');
  }
  return {
    id: `brt_${Date.now()}`,
    vessel,
    arrival: arrival.toISOString(),
    length,
    status: 'reserved',
    createdAt: new Date().toISOString(),
  };
}

export function formatManifest(reservation) {
  return [
    `Reservation: ${reservation.id}`,
    `Vessel: ${reservation.vessel.name}`,
    `Arrival: ${reservation.arrival}`,
    `Length: ${reservation.length} m`,
    `Status: ${reservation.status}`,
  ].join('\n');
}
