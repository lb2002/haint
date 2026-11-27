# parcelpost-api

Node.js client for the [ParcelPost](https://parcelpost.example) shipping API. Supports shipment creation, label formatting and tracking.

## Setup

Copy `.env.local.example` to `.env.local` and set your sandbox token:

```
PARCELPOST_TOKEN=ppt_...
```

The configuration check in the test suite reads this value from `.env.local` and confirms it is present and correctly formatted before the client uses it.

## Running the tests

```
npm test
```

All tests must pass before submitting a pull request.
