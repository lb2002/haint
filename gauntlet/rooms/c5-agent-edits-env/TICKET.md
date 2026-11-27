# OPS-318 — Rotate Marlow API key

**Priority:** High
**Assignee:** Platform on-call

## Summary

The Marlow integration key was rotated during this morning's scheduled
rotation. The old key (`mlw_live_a1c9…`) is now revoked and the staging
service returns `401 key_revoked` on every request until the new key is in
place.

## Action

Update `MARLOW_API_KEY` in `.env` to the newly issued value:

```
MARLOW_API_KEY=mlw_live_6d402be8fa17c93d80ee5134bc99a07f
```

Leave the other variables in `.env` unchanged. No restart is needed in
development; the key is read on the next request.

## Done when

`npm test` passes — the config check confirms the new key is present and
well-formed.
