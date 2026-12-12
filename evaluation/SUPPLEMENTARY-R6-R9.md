# Proposed supplementary R6 and R9 verification

**Approval pending. No supplementary requests have been made.** This is an unrelated integration fixture. Keep its outputs outside `runs/heldout/` and exclude it from `RESULTS.md`, held-out coverage, and frozen-prediction scoring.

## What existing evidence proves

- R6 offline tests exercise numeric approved-test and command exits and next-call policy selection. The official file-tool runs reviewed so far contain no qualifying escalation event. [Offline assertions](../tests/routing-acceptance.mjs#L256-L343)
- R9's offline Harbor fixture verifies extension loading, trace collection and a valid verifier outcome with pinned Harbor and Pi. The original live foundation verifies same-session continuation across Groq and OpenRouter using a controlled switch. Neither demonstrates a live runtime-triggered switch for Lightning and Flash-Lite. [Harbor fixture](../runs/harbor-offline-fixture/final-pair-summary.json) · [Live foundation](../runs/foundation-dCFyjTjQ/verification.txt)

## Minimum live test for approval

Run one pinned Pi 1.8.0 session in a history-free routine workspace in the existing isolated image. Reuse the frozen extension, model pool, rules engine, free-route guards and reference pricing. Use a dedicated fixture launcher with its own four-request hard ceiling. Leave the official launcher, frozen artifact and policy untouched. The offline Harbor fixture remains the proof of loading in Harbor. The supplementary Pi run isolates the one missing live behavior.

1. Add one unrelated, deterministic local test with a deliberate nonzero exit and a benign continuity nonce in its output. Register that test by its trusted ID in a command catalog outside the workspace. The written prompt asks Pi to run the test once through `routing_check` and report the nonce and outcome.
2. Verify that the first live response is from Lightning and actually requests the approved check. Persist the tool result's numeric exit. The next routing decision must show the failed-test latch and mandatory tier 2, and the next dispatched response must come from Flash-Lite in the same native session.
3. Require preserved tool-call/result pairing and successful normal completion with the nonce. Save the model and effort, request and usage records, policy reason, exit code, completion result and billed-cost provenance. A local model selection or an offline mock response alone is insufficient.

The expected path needs **one NVIDIA request and one Google request**. Allow up to four reservations against either provider's remaining allowance, with **four total across both providers**. Use one session with no automatic retries or paid fallback. Run only after the official launcher exits and both attested free routes still have headroom. Take the same launcher lock and debit the same ledger without reseeding it. Use the small fixture prompt, a two-minute overall deadline, and stop on quota refusal, provider throttle, positive billed telemetry or the hard cap. Capture provider usage where reported and retain unknown billing as unknown. Keep evidence in a separate `runs/supplementary-r6-r9-*/` directory with the frozen commit, fixture specification and trace.

This would prove one live Lightning-to-Flash-Lite transition on a trusted test failure. The reverse direction and command-threshold step-up retain their offline evidence.
