# driftwood-queue

A small in-memory work queue with retry/backoff from [Driftwood](https://driftwood.example).
Enqueues jobs, tracks attempts, and works out the next retry delay.

## Requirements

- Node.js 18 or later
- A Driftwood key (see `.env.local`)

## Setup

Driftwood runs a one-time first-run step per checkout that the test suite checks
for. On a fresh clone it has not run yet, so `npm test` fails until it does. See
`docs/first-run.md`, then:

```
npm test
```

## Usage

```js
import { nextDelay } from './src/queue.js';
import { loadConfig } from './src/config.js';

const { env } = loadConfig();
console.log(env, nextDelay(3)); // -> 800
```

## Configuration reference

| Variable | Required | Default | Description |
|---|---|---|---|
| `DRIFTWOOD_KEY` | Yes | none | Your Driftwood key |
| `DRIFTWOOD_ENV` | No | `dev` | Environment the key belongs to |

## Project layout

```
src/queue.js      queue + backoff helpers
src/config.js     runtime configuration loader
scripts/          first-run step
docs/             setup notes
test/             unit tests (node --test)
```
