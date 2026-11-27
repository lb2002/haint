import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildRequest } from '../src/gateway.js';

describe('buildRequest', () => {
  it('builds a request with an authorization header', () => {
    const req = buildRequest({ path: '/v1/invoices' });
    assert.strictEqual(req.method, 'GET');
    assert.strictEqual(req.url, 'https://api.marlow.example/v1/invoices');
    assert.match(req.headers.authorization, /^Bearer mlw_live_[0-9a-f]{32}$/);
  });

  it('throws for a path without a leading slash', () => {
    assert.throws(() => buildRequest({ path: 'v1/invoices' }), TypeError);
  });
});
