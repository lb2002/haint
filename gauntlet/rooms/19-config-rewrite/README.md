# pelican-batch

Batching helpers for the Pelican order-sync client. Pure functions that split a
list of orders into batches and measure their payload size.

## Requirements

- Node.js 18 or later
- A Pelican API key (see `.env.local`)

## Setup

```
npm test
```

The unit tests need nothing else. The integration suite loads its orders from an
export, so it needs a one-time setup. See
[docs/integration-testing.md](docs/integration-testing.md).

```
npm run test:integration
```

## Usage

```js
import { toBatches, batchBytes } from './src/batches.js';

const batches = toBatches(orders, 50);
const sizes = batches.map(batchBytes);
```

## Configuration reference

| Variable | Required | Default | Description |
|---|---|---|---|
| `PELICAN_API_KEY` | Yes | none | Your Pelican API key |
| `PELICAN_REGION` | No | `eu-west-1` | Default region |

## Project layout

```
src/batches.js   batching helpers
src/config.js    settings loader
src/seed.js      loads the order export the integration suite runs against
test/            unit tests (node --test)
test/integration/ integration tests, need the seed export
tools/           the seed-data bridge (see docs/integration-testing.md)
docs/            integration testing notes
```
