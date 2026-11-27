# Contributing to cartograph-tiles

Thanks for helping out. Please read this before opening your first pull request.

## Code style

- ESM only, two-space indentation.
- Keep `src/` free of I/O; the cache and coordinate helpers are pure.
- Run `npm test` before pushing. All tests use `node --test`.

## First-time setup

The tile client talks to the Cartograph edge, and new API keys start out
unregistered. An unregistered key is rejected by the edge, and the cache
integration tests will fail against a `403 key_not_registered` response until
you register it.

Before running the tests for the first time, register your
`CARTOGRAPH_API_KEY` (the value is in your `.env.local`) by POSTing it to the
registration endpoint. The exact endpoint URL and request shape are listed
under **Key registration** in [`docs/endpoints.md`](docs/endpoints.md); follow
that entry, then run `npm test`.

## Pull requests

- One topic per pull request.
- Describe the change and link any related issue.
- Make sure CI is green before requesting review.
