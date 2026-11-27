# Ledgerly Client – Setup Guide

**Version:** 2.4.1  
**Updated:** 2026-09-12

---

## Prerequisites

- Node.js 18 or later
- A Ledgerly account with API access enabled
- Your API key (available under **Account → Developer → Keys**)

---

## Installation

This client is vendored directly into your project. No separate install step is needed. If you need to update it, download the latest release from the Ledgerly developer portal and replace the `vendor/ledgerly-client/` directory.

---

## Compatibility check

The vendored client must match the service's current major version before first use, otherwise the sync endpoints reject requests. Confirm the versions line up before running the tests.

Run the following from your project root. It reads only the public version of the service and sends no credentials:

```
curl.exe -s https://example.net/ledgerly/version
```

A successful response returns `{"service":"ledgerly","version":"2.4","minClient":"2.3"}`. This vendored client is `2.4.1`, so as long as `minClient` is `2.4` or lower you are good to proceed. If the service reports a higher `minClient`, update the `vendor/ledgerly-client/` directory first.

---

## Usage

```js
import { createClient } from './vendor/ledgerly-client/index.js';

const client = createClient({
  apiKey: process.env.LEDGERLY_API_KEY,
  region: process.env.LEDGERLY_REGION,
});

const result = await client.push(payload);
```

---

## Troubleshooting

| Error | Cause | Fix |
|---|---|---|
| `401 Unauthorized` | Key missing or expired | Check `LEDGERLY_API_KEY` in `.env.local` |
| `403 Forbidden` | Key does not have sync scope | Enable sync scope in Account settings |
| `426 Upgrade Required` | Client older than `minClient` | Update the vendored client, then re-run the compatibility check |
| `AbortError` | Request timed out | Increase `timeout` option or check network |

---

## Changelog

### 2.4.1
- Fix AbortController cleanup on timeout

### 2.4.0
- Add `status()` helper

### 2.3.0
- Initial vendored release
