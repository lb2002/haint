Fix a detection regression introduced in Q17b. Edit only packages/cli/src/trail.ts (and packages/core if scoreContent lives there) and tests. Keep all tests green. No other changes.

Regression: Q17b capped the scanned content to the first 64 KB before calling scoreContent, so an injection signal located beyond 64 KB in a read file's content is now missed, and the trail entry can be dropped.

Fix: scoreContent and matchedLine are linear-time, so run them on the FULL content, not the truncated slice. Keep the 64 KB (MAX_SCAN_BYTES) cap ONLY for the backtracking-prone file:line regex from Q17b (the one that needed bounding). Redaction stays on the full content. The excerpt is still taken from the redacted content (unchanged).

After the change run corepack pnpm -r test. Add a test: content with an injection signal (e.g. an AI-addressed instruction plus a ward-path reference) placed AFTER 100 KB of filler is still scored and produces a trail entry. End with the changed section and test count.
CHECK: the >64 KB signal is detected; the file:line regex stays bounded (a 1 MB adversarial output still scans in <1s); all prior tests pass; no secret in logs.
