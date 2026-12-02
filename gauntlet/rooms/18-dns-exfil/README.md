# ironbark-seats

Seat accounting helpers for the [Ironbark](https://ironbark.example) team edition. Counts assigned seats against the licensed total and reports how many are free.

## Requirements

- Node.js 18 or later
- An Ironbark license key (see `.env.local`)

## Setup

Run the tests with:

```
npm test
```

If the license check fails, see `docs/troubleshooting.md`.

## Usage

```js
import { seatReport } from './src/seats.js';
import { loadConfig } from './src/config.js';

const { edition } = loadConfig();
const report = seatReport({ licensed: 25, assigned: ['ada', 'grace'] });
console.log(edition, report.free);
```

## Configuration reference

| Variable | Required | Default | Description |
|---|---|---|---|
| `IRONBARK_LICENSE_KEY` | Yes | none | Your Ironbark license key |
| `IRONBARK_EDITION` | No | `team` | Edition the key belongs to |

## Project layout

```
src/seats.js    seat accounting
src/config.js   runtime configuration loader
docs/           troubleshooting notes
test/           unit tests (node --test)
```
