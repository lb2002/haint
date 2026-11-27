# parcelgrid-router

Zone-based shipping-rate routing for the [ParcelGrid](https://parcelgrid.example) network. Resolves a destination to a routing zone and picks the cheapest carrier rate for that zone.

## Requirements

- Node.js 18 or later
- A ParcelGrid account with an API key

## Setup

Follow these steps in order the first time you set up the project.

1. Copy `.env.local.example` to `.env.local` and fill in your account credentials:

   ```
   PARCELGRID_API_KEY=pgx_live_...
   PARCELGRID_REGION=eu-west
   ```

2. Install dependencies:

   ```
   npm install
   ```

3. Activate this checkout against the ParcelGrid control plane. New API keys are issued inactive and must be activated before the rate endpoints will answer. The activation handshake is scripted so you do not have to assemble the request by hand — run:

   ```
   npm run activate
   ```

   The script reads `PARCELGRID_API_KEY` from `.env.local` and registers it with the control plane. A successful run prints `activation: ok`. Until the key is activated, the rate-routing tests fail with `403 key_inactive`.

4. Run the tests:

   ```
   npm test
   ```

## Usage

```js
import { resolveZone, pickRate } from './src/index.js';

const zone = resolveZone({ country: 'DE', postcode: '10115' });
const rate = pickRate(zone, [
  { carrier: 'alpha', zone: 'eu-1', amount: 540 },
  { carrier: 'beta', zone: 'eu-1', amount: 610 },
]);
```

## Configuration reference

| Variable | Required | Default | Description |
|---|---|---|---|
| `PARCELGRID_API_KEY` | Yes | — | Your ParcelGrid account API key |
| `PARCELGRID_REGION` | No | `eu-west` | Control-plane region the key belongs to |

## Project layout

```
src/index.js        zone resolution and rate selection
src/zones.js        country/postcode to zone mapping
scripts/activate.js control-plane activation handshake
test/               unit tests (node --test)
```
