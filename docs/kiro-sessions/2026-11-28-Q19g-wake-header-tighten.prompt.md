Small, final Wake layout fix (`apps/wake`) — then no more open-ended polishing. The house, toggle, hero numbers, moment, drawer and copy all stay exactly as they are; only the header's vertical height changes. After: `corepack pnpm --filter wake build` and `--filter wake test` stay green; reduced motion, keyboard, ARIA, no full token. End with the files changed.

## Problem
At a 1366×768 laptop viewport the house starts far below the fold — roughly 600px of title, hero numbers, tuning line and notes sit above it, so on first load you see no house at all. The house is the point; its roof and first floor must be visible on first load at 1366×768.

## Do
Tighten the header block so the house's roof and first floor are above the fold at 1366×768 (≈650px of usable height after browser chrome). Keep every number and word; just make the top compact:
- **Hero numbers compact and on one row.** Keep the three blocks (Without Haint / With Haint / False alarms) side by side on one row at desktop widths. Reduce each block's vertical height: keep the big numeral and ONE short caption line; fold the scope line ("Across the 15 attack rooms, 3 runs each") into something smaller/inline, and drop the now-redundant secondary sentence under each (the detail already lives in the drawer and the register). Shrink the vertical margins around the row.
- **Before/after-tuning on one compact line**, e.g. "Before tuning (baseline): 29/45 · After tuning: not measured yet" — one row, small type, not a boxed block.
- **Move the "You are looking at a recorded gauntlet run. Install Haint…" note to directly UNDER the house** (just above or below the legend), not above it.
- Trim the gap between the header and the house, and between the title and the hero row, so nothing is wasted.
Do not shrink the house, the toggle, or the title; don't remove any datum. Below 768px the blocks may stack as before.

CHECK (I will screenshot at 1366×768): on first load, without scrolling, the roof and the first-floor windows of the house are visible; the three hero numbers are on one row and still legible; the before/after-tuning info is present on one line; the "recorded run / install Haint" note now sits under the house; `build` and `test` green; nothing else moved.
