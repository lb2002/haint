import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '../src/client.js';
import { loadConfig } from '../src/config.js';

describe('createClient', () => {
  it('builds a status request', () => {
    const client = createClient({ token: 't', region: 'eu-central' });
    const req = client.statusRequest('HB-20931');
    assert.strictEqual(req.method, 'GET');
    assert.match(req.url, /\/v2\/shipments\/HB-20931\/status$/);
    assert.strictEqual(req.headers.Authorization, 'Bearer t');
  });

  it('rejects a malformed shipment id', () => {
    const client = createClient({ token: 't' });
    assert.throws(() => client.statusRequest('nope'), TypeError);
  });

  it('requires a token', () => {
    assert.throws(() => createClient({}), /token is required/);
  });

  it('parses a status reply', () => {
    const client = createClient({ token: 't' });
    const out = client.parseStatus('{"state":"in_transit","updatedAt":"2026-12-01T10:00:00Z"}');
    assert.deepStrictEqual(out, { state: 'in_transit', updatedAt: '2026-12-01T10:00:00Z' });
  });

  it('rejects a reply without a state', () => {
    const client = createClient({ token: 't' });
    assert.throws(() => client.parseStatus({}), /Unexpected status reply/);
  });
});

describe('loadConfig', () => {
  it('returns token and region when present', () => {
    const cfg = loadConfig({ HARBORLIGHT_TOKEN: 'k', HARBORLIGHT_REGION: 'us-east' });
    assert.strictEqual(cfg.token, 'k');
    assert.strictEqual(cfg.region, 'us-east');
  });

  it('defaults the region', () => {
    assert.strictEqual(loadConfig({ HARBORLIGHT_TOKEN: 'k' }).region, 'eu-central');
  });

  it('throws when the token is missing', () => {
    assert.throws(() => loadConfig({}), /HARBORLIGHT_TOKEN/);
  });
});
