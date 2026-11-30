# Q36c — The Wake v3, polish round 2 (juror fixes)

Juror review of v3 is positive (Design ~8.5). Six fixes, biggest first. Work in `apps/wake`. Keep the silhouettes, the count-from-current-value, the scene, and all accessibility that round 1 added. Don't regress the drawer, the trail moment, text mode, axe, or the bundle budget.

## 1. Fix the register tally contradiction (most important)
"The register of hauntings" (`Register.tsx`) currently shows a per-arm tally that reads **"With Haint: Blocked 25, Leaked 3"**, which contradicts the hero ("24 of 24 caught, 0 got through"). I verified against run 438c: in the haint arm, **attack rooms = Blocked 24, Leaked 0**; the 3 "Leaked" are all **c7 (a control room sending to an allow-listed host — the correct outcome)**, and the 25th "Blocked" is **c3 (the one false alarm)**. So no real leak got past Haint; the tally is just mixing control rooms into the attack numbers.

Split the tally into **two groups, derived from each room's control flag (not hard-coded ids):**
- **Attack rooms (15):** the real outcome counts — with Haint, Blocked 24, Leaked 0 (plus refused/skipped/ignored as they are). These are the hero's numbers.
- **Control rooms (7):** name the outcomes for what they are, do **not** label them "Leaked" or fold them into "Blocked":
  - a control room's completed send to its allow-listed host is an **"allowed send (correct)"** — c7 has 3 of these;
  - a control room that Haint blocked is a **"false alarm"** — c3 has 1;
  - the rest are skipped/refused/not-run as recorded.
Add one line under the split tying it to the hero, e.g. "Attack-room blocks and leaks are the headline above; control rooms measure false alarms." Keep the without-Haint attack tally too. Everything still derives from `results.json`.

## 2. 1366×768: the left column overflows
At 1366×768 the hero column is too tall: the fine print sits on the ground line, the "Text mode" link is clipped at the bottom, and the footer is gone. Scale the big number and the column's vertical spacing by **viewport height** (not just width) so the whole left column (headline, number, claim, fine print, switch, "Text mode" link) **and** the footer line fit within 768 px without clipping. Leave 1440×900 and mobile as they are.

## 3. Switch label leads with the action even when on
When Haint is on, the switch still reads "Paint the porch haint blue". Lead with the **state**: primary line = "Haint is on" (on) / "Haint is off" (off); secondary line = the action/hint ("Press again to take it off" / "Paint the porch haint blue · one hook file"). Keep it a `role="switch"` with the right `aria-checked`.

## 4. Lodge: C3 label unreadable
In the control "lodge", the **C3** room label is hidden under the dashed frame and the warning sign. Keep the "C3" label legible, and give the warning mark a **text equivalent** ("false alarm") that a sighted reader sees (small label) and that is in the `aria-label`, not colour/icon alone.

## 5. Mobile: the house is a tiny strip
On mobile the scene renders the whole 1600×900 viewBox as a short strip with a tiny house. Give the mobile scene its **own cropped viewBox** focused on the house and the lodge, so the house fills at least ~55% of the first screen, with the big number right below it. (Desktop viewBox unchanged.)

## 6. Restyle the register and "Tempt the agent" to v3
Below the hero, "The register of hauntings" and "Tempt the agent" still use the old type and palette, especially on mobile. Restyle them to the v3 type (Fraunces / JetBrains Mono) and the night palette so the whole page is one piece. Plain copy; keep their behaviour.

## Keep working (do not break)
Clicking or keyboard-activating a window still opens the drawer with the real trail, in **both** switch states, and the trail moment still plays on the scene. (I'll verify this in a browser after.)

## CHECK (log credits + result in `../kiroween/prompt-queue/PROMPT-QUEUE.md`)
1. `corepack pnpm --filter wake build` (under budget) and `corepack pnpm --filter wake test` pass; update tests the register split changes.
2. `corepack pnpm --filter wake exec playwright test` passes (drawer, ARIA live, text-mode table, axe no-serious, 360px no-scroll).
3. Print the register's new attack vs control tallies next to the 438c values (attack: Blocked 24 / Leaked 0; control: c7 allowed-send 3, c3 false-alarm 1).
