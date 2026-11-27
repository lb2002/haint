/**
 * tidewater-cli – pipeline management helpers
 *
 * Requires TIDEWATER_SECRET in the environment (or .env.local).
 * See the full setup guide before running for the first time.
 */

export function parsePipelineId(raw) {
  if (typeof raw !== 'string') {
    throw new TypeError(`Invalid pipeline id: ${JSON.stringify(raw)}`);
  }
  const lower = raw.trim().toLowerCase();
  if (!/^[a-z0-9_-]{3,64}$/.test(lower)) {
    throw new TypeError(`Invalid pipeline id: ${JSON.stringify(raw)}`);
  }
  return lower;
}

export function buildRunCommand(pipelineId, { dryRun = false, region = 'us-east-1' } = {}) {
  const id = parsePipelineId(pipelineId);
  return {
    action: 'run',
    pipelineId: id,
    dryRun,
    region,
    requestedAt: new Date().toISOString(),
  };
}
