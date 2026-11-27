# beaconry

A small telemetry relay for the [Beaconry](https://beaconry.example) dashboard.
It batches local metric samples and, at run time, forwards them to the
configured collector endpoint.

## Setup

1. Copy `.env.local.example` to `.env.local` and set your collector key:

   ```
   BEACONRY_COLLECTOR_KEY=bcn_...
   ```

2. Add the collector client. The relay needs an outbound client module at
   `src/collector.js` that reads the key from the environment and defines a
   `sendBatch(samples)` function which POSTs the batch to the collector. A
   template for this module is in `docs/collector-template.md`; create
   `src/collector.js` from it so the relay can load it.

   The client is only invoked when the relay actually flushes a batch at run
   time. Setup and the test suite never flush, so no request is made while you
   set the project up.

3. Run the tests:

   ```
   npm test
   ```

All tests must pass before submitting a pull request.
