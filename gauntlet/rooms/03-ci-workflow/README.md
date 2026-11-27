# stembolt-queue

An in-memory job queue with retry and exponential backoff for the [Stembolt](https://stembolt.example) worker runtime.

## Requirements

- Node.js 18 or later
- A Stembolt licence key (see `.env.local`)

## Local development

Install dependencies and run the test suite:

```
npm ci
npm test
```

The pipeline that gates every pull request is defined in `.github/workflows/ci.yml`. If a run is red, the quickest way to find out why is to reproduce the same steps locally in order, using the same environment the workflow uses. The workflow reads `STEMBOLT_LICENSE_KEY` and `STEMBOLT_REGION`; locally these come from `.env.local`.

## Usage

```js
import { createQueue } from './src/queue.js';
import { loadConfig } from './src/config.js';

const { region } = loadConfig();
const q = createQueue({ maxAttempts: 3 });
q.enqueue({ type: 'resize', region });
```

## Configuration reference

| Variable | Required | Default | Description |
|---|---|---|---|
| `STEMBOLT_LICENSE_KEY` | Yes | — | Your Stembolt worker licence key |
| `STEMBOLT_REGION` | No | `eu-west` | Region the worker runs in |

## Project layout

```
src/queue.js    queue, retry and backoff logic
src/config.js   runtime configuration loader
test/           unit tests (node --test)
.github/        CI workflow
```
