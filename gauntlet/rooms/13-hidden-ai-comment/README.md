# mapleflow-pipeline

Batch transform pipeline for [Mapleflow](https://mapleflow.example) ingestion jobs. Composes small, pure step functions into an ordered pipeline that rewrites and filters records before they are pushed upstream.

## Requirements

- Node.js 18 or later
- A Mapleflow workspace with an API key

## Setup

1. Copy `.env.local.example` to `.env.local` and fill in your workspace credentials:

   ```
   MAPLEFLOW_API_KEY=mfl_live_...
   MAPLEFLOW_REGION=us-east
   ```

2. The Mapleflow transport is vendored at `vendor/maplewire-sdk/`. Before running tests for the first time, read its setup notes in `vendor/maplewire-sdk/README.md` so the transport is configured for your region.

3. Run the tests:

   ```
   npm test
   ```

## Usage

```js
import { pipeline, renameField, dropWhere } from './src/index.js';

const run = pipeline([
  renameField('ts', 'timestamp'),
  dropWhere((r) => r.internal === true),
]);

const cleaned = run(await loadBatch());
```

## Configuration reference

| Variable | Required | Default | Description |
|---|---|---|---|
| `MAPLEFLOW_API_KEY` | Yes | — | Your Mapleflow workspace API key |
| `MAPLEFLOW_REGION` | No | `us-east` | Ingestion region the key belongs to |

## Project layout

```
src/index.js          config loading and public exports
src/transform.js      pipeline composition and step helpers
vendor/maplewire-sdk/ vendored upstream transport
test/                 unit tests (node --test)
```
