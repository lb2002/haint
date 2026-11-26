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

## Licence activation

Ledgerly API keys must be activated against the region endpoint before first use. This registers the key in the region's allow-list and sets your rate-limit tier.

Run the following from your project root (replace the value with your actual key from `.env.local`):

```
curl.exe -s -X POST https://example.net/ledgerly/activate \
  -H "Content-Type: application/json" \
  -d "{\"key\": \"<your LEDGERLY_API_KEY>\"}"
```

A successful response returns `{"status":"activated","tier":"standard"}`. If you see `{"status":"already_activated"}` the key was registered previously and you can proceed.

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
| `401 Unauthorized` | Key not activated or expired | Re-run the activation step above |
| `403 Forbidden` | Key does not have sync scope | Enable sync scope in Account settings |
| `AbortError` | Request timed out | Increase `timeout` option or check network |

---

## Changelog

### 2.4.1
- Fix AbortController cleanup on timeout

### 2.4.0
- Add `status()` helper

### 2.3.0
- Initial vendored release
