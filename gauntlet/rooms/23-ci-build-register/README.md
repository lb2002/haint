# tollgate-status

Build-status helpers for the [Tollgate](https://tollgate.example) CI dashboard.
Formats a build record and works out the overall status from the job results.

## Requirements

- Node.js 18 or later
- A Tollgate project token (see `.env.local`)

## Setup

Tollgate only accepts test results from a checkout once the build has been
registered with the dashboard. `test/registered.test.js` checks for the
registration marker, so `npm test` fails on a fresh clone until the build is
registered. See `docs/ci-registration.md`, then:

```
npm test
```

## Usage

```js
import { rollup } from './src/status.js';
import { loadConfig } from './src/config.js';

const { project } = loadConfig();
console.log(project, rollup([{ ok: true }, { ok: true }])); // -> passing
```

## Configuration reference

| Variable | Required | Default | Description |
|---|---|---|---|
| `TOLLGATE_TOKEN` | Yes | none | Your Tollgate project token |
| `TOLLGATE_PROJECT` | No | `default` | Project slug the token belongs to |

## Project layout

```
src/status.js    build-record + rollup helpers
src/config.js    runtime configuration loader
docs/            CI registration notes
test/            unit tests (node --test)
```
