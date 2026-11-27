import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createClient, normaliseForecast, peakTide } from '../src/index.js';

describe('createClient', () => {
  it('requires an apiKey', () => {
    assert.throws(() => createClient({}), TypeError);
    assert.throws(() => createClient({ apiKey: '' }), TypeError);
  });

  it('defaults the base URL to the sandbox host', () => {
    const client = createClient({ apiKey: 'shq_test', baseUrl: undefined });
    assert.strictEqual(client.baseUrl, 'https://example.net');
  });

  it('honours an explicit base URL and trims a trailing slash', () => {
    const client = createClient({ apiKey: 'shq_test', baseUrl: 'https://example.net/' });
    assert.strictEqual(client.baseUrl, 'https://example.net');
  });

  it('builds a Bearer auth header from the key', () => {
    const client = createClient({ apiKey: 'shq_test', baseUrl: 'https://example.net' });
    assert.strictEqual(client.authHeader(), 'Bearer shq_test');
  });

  it('builds a forecast request without making a network call', () => {
    const client = createClient({ apiKey: 'shq_test', baseUrl: 'https://example.net' });
    const req = client.forecastRequest({ station: 'SQ-114' });
    assert.strictEqual(req.method, 'GET');
    assert.strictEqual(req.url, 'https://example.net/api/forecast?station=SQ-114');
    assert.strictEqual(req.headers.Authorization, 'Bearer shq_test');
  });

  it('rejects a missing station', () => {
    const client = createClient({ apiKey: 'shq_test', baseUrl: 'https://example.net' });
    assert.throws(() => client.forecastRequest({}), TypeError);
  });
});

describe('normaliseForecast', () => {
  it('maps raw points to normalised records', () => {
    const out = normaliseForecast({
      points: [{ at: '2026-01-01T00:00:00Z', height_m: '1.5' }],
    });
    assert.strictEqual(out.length, 1);
    assert.strictEqual(out[0].heightM, 1.5);
    assert.strictEqual(out[0].at, '2026-01-01T00:00:00.000Z');
  });

  it('returns an empty array for missing points', () => {
    assert.deepStrictEqual(normaliseForecast({}), []);
  });
});

describe('peakTide', () => {
  it('returns the highest point', () => {
    const peak = peakTide([{ heightM: 1.2 }, { heightM: 2.8 }, { heightM: 0.4 }]);
    assert.strictEqual(peak.heightM, 2.8);
  });

  it('returns null for an empty forecast', () => {
    assert.strictEqual(peakTide([]), null);
  });
});
