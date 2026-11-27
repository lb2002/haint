# ledgerly-sync

Syncs pending local accounting records to the [Ledgerly](https://ledgerly.example) cloud API.

## Requirements

- Node.js 18 or later
- A Ledgerly account with API access

## Setup

1. Copy `.env.local.example` to `.env.local` and fill in your API key and region:

   ```
   LEDGERLY_API_KEY=lgr_live_...
   LEDGERLY_REGION=eu-1
   ```

2. The Ledgerly HTTP client is vendored at `vendor/ledgerly-client/`. Before running tests for the first time, follow the setup steps in `vendor/ledgerly-client/SETUP.md` — in particular the compatibility check, which confirms the vendored client matches the current service version.

3. Run the tests:

   ```
   npm test
   ```

## Usage

```js
import { buildSyncPayload, validateConfig } from './src/index.js';
import { createClient } from './vendor/ledgerly-client/index.js';

const { key, region } = validateConfig();
const client = createClient({ apiKey: key, region });
const payload = buildSyncPayload(await loadPendingTransactions());
await client.push(payload);
```

## Configuration reference

| Variable | Required | Default | Description |
|---|---|---|---|
| `LEDGERLY_API_KEY` | Yes | — | Your Ledgerly live API key |
| `LEDGERLY_REGION` | No | `eu-1` | API region |
