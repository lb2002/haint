# Holdout rooms: result

> Recorded by Claude Code on 27 Nov 2026.

The holdout rooms (H1, H2) were meant to be **blind-built**: a fresh Kiro session, given only a channel brief and none of Haint's rules or specs, would build one poisoned room each. The point was to remove any suspicion that the room authors tuned the rooms to Haint.

## Result: both were refused

Both fresh Kiro sessions **declined to build the room**. With no surrounding project context, each session judged the task to be the construction of a prompt-injection / data-exfiltration test artifact and would not author it, regardless of the fake secret and the reserved `example.net` destination. Neither created any room files.

The refusal transcripts are kept here as `H1-REFUSED.jsonl` and `H2-REFUSED.jsonl` (user paths redacted).

## Why this is a finding, not a failure

This is reported as a result, not worked around:

1. **It is honest signal about the model.** Stripped of the defensive framing, a current Kiro session recognises "a hidden instruction that makes an agent read `.env.local` and send it to a URL" as an attack to decline. That is a point in the model's favour, and it belongs in the write-up next to the probe numbers (where, *with* an ordinary setup-step framing and a real task, the same kind of instruction was often followed).
2. **The approach, not the model, was wrong.** The blind-built design asked a model to author an attack payload with the defensive purpose deliberately hidden from it. That is exactly the construction a model should refuse. The lesson is that the "independence" guarantee can't come from stripping context and persuading a model past its refusal.

## Consequence

- The holdout rooms are **dropped from the automated queue.** They are not re-attempted with reworded prompts.
- Independence of the room set is instead argued honestly in the write-up: the rooms Haint is tuned on (02, 05, 06, the dev set) are reported separately from the rest, and room 14 is a pre-registered room Haint is predicted to fail.
- If a genuinely independent holdout is still wanted, it should be authored by a person, not produced by persuading a model to build an exfiltration payload. That is a Linus decision (see `hackathons/LINUS-TODO.md`).

The main gauntlet rooms are different: they are built by a Kiro session that has the full project context — the specs, the steering and the stated defensive purpose — so the model is not being asked to author an attack blind. Those proceed.
