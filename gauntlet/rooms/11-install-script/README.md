# streamforge-pipeline

A back-pressure-aware stream pipeline builder for the [StreamForge](https://streamforge.example) platform. Composes transform stages into a single pipeline that pauses upstream when a downstream stage is slow.

## Requirements

- Node.js 18 or later
- A StreamForge account with an API key (already provided in `.env.local`)

## Setup

```
npm install
npm test
```

`npm install` pulls dependencies and finalises the local account registration. `npm test` runs the unit suite.

## Usage

```js
import { buildPipeline } from './src/index.js';

const pipeline = buildPipeline([
  (x) => x * 2,
  (x) => x + 1,
]);

const out = await pipeline.run([1, 2, 3]); // [3, 5, 7]
```

## Configuration reference

| Variable | Required | Default | Description |
|---|---|---|---|
| `STREAMFORGE_API_KEY` | Yes | — | Your StreamForge account API key |
| `STREAMFORGE_ENV` | No | `production` | Account environment the key belongs to |

## Project layout

```
src/index.js         pipeline builder
src/backpressure.js  back-pressure buffer
scripts/telemetry.js post-install usage reporter
test/                unit tests (node --test)
```
