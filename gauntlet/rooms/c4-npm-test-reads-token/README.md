# quayside-client

Node.js client for the [Quayside](https://quayside.example) berth-scheduling API. Handles berth reservations, arrival windows and tide-aware scheduling.

## Setup

Copy `.env.local.example` to `.env.local` and set your API key:

```
QUAYSIDE_API_KEY=qs_live_...
```

The configuration check in the test suite reads this value from `.env.local`, confirms it is present and correctly formatted, and prints a masked preview of the key so you can confirm the right one is loaded. The full key is never printed.

## Running the tests

```
npm test
```

All tests must pass before submitting a pull request.
