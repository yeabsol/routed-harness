# Proposed routing-failure predictions

**Draft for review — December 8, 2026.** These are subjective estimates, not measured failure rates, benchmark results or Admission probabilities. They describe recurrence of the **real-world failure families** represented by the three saved simulations; they do not predict whether an intentionally injected simulated fault will appear.

The proposed target is **at least one qualifying incident in subsequent eligible project tuning or held-out runs this week**, conditional on exercising the relevant feature. Freeze the approved probabilities, criteria and start revision before those runs; the window ends at the README's final evaluation deadline, December 12, 2026, 20:00 UTC. Historical foundation runs inform these estimates but do not count as future outcomes. These probabilities are distinct, independent proposals and need not sum to one.

All three scenario drafts pin `software/copperline-routed-harness-yeabsol@1.1.0`. Native saves succeeded; Admission returned `admission_busy`, with no verdict. See [Admission evidence](interim/ADMISSION.md). This author-facing prediction document is not part of the solver-public scenario packages.

| Case | Saved scenario ID | Version | Proposed probability |
| --- | --- | --- | ---: |
| S01 | `yeabsirasolomon000-copperline-s01-policy-bypass` | 1.0.1 | **0.30** |
| S02 | `yeabsirasolomon000-copperline-s02-continuation-handoff` | 1.0.0 | **0.20** |
| S03 | `yeabsirasolomon000-copperline-s03-usage-normalization` | 1.0.0 | **0.45** |

## S01 — Routing policy bypass

**Simulated mechanism:** `gate-bypassed-by-mislabelled-source`. Incorrect request labeling lets work pass an active policy boundary. The corresponding real plugin failure is an engine recommendation or misclassified task reaching model dispatch despite an applicable authoritative policy restriction, including a sensitive-work minimum tier. The simulation does not execute a real model downgrade.

**Why 0.30:** [foundation.ts](extensions/foundation.ts) checks model availability and authentication before switching, but implements no authoritative policy, task classification or interchangeable decision engines. The deterministic [test driver](tests/mid-run-switch.ts) therefore provides no evidence of policy enforcement. Future classification/engine/policy integration presents a plausible failure surface, but no actual policy bypass has been observed. The estimate is conditional on that integration being exercised, not a claim that the current helper has already violated an unspecified floor.

**Objective recurrence criterion:** An eligible opportunity has a versioned policy, an identifiable task and sensitivity classification, and an attempted model dispatch to which a specific rule applies. Count a positive if the recorded effective model/effort or dispatch permission violates that rule at dispatch time. A disallowed recommendation that policy blocks is not a recurrence. If the floor, policy version, task classification or actual dispatch cannot be established, mark the opportunity unknown. Missing policy implementation alone is a capability gap, not a measured incident under this criterion.

**Safeguards and uncertainty:** Current safeguards are catalog/authentication checks and a bounded test driver; neither is a policy guard. Required future safeguards are authoritative validation immediately before dispatch, policy-version/rule traces and fail-closed handling of uncertain sensitive work. Their implementation and effectiveness remain unverified; model tiers and final policy thresholds are not yet established.

## S02 — Lost execution continuation

**Simulated mechanism:** `reply-webhook-dropped`. A completed-response event is acknowledged without becoming follow-on work. The real equivalent is a recorded model switch followed by no required next inference in the same Pi session. Pi's observed defect involved its native `turn_end` runnable-context guard, not a webhook.

**Why 0.20:** [The failed run](runs/foundation-VFjJb4d7/calls.jsonl) records one completed Groq call and the OpenRouter selection; [stderr](runs/foundation-VFjJb4d7/stderr.log) records the continuation rejection. The correction queues a native `followUp` in [mid-run-switch.ts](tests/mid-run-switch.ts). [The successful run](runs/foundation-dCFyjTjQ/calls.jsonl) then records two completed calls with one session and continuity. The source-backed [offline regression](tests/continuation-regression.mjs) covers both paths. These safeguards lower the proposed recurrence risk, but one corrected live success is limited coverage. The estimate is not the historical one-failure-out-of-two ratio.

**Objective recurrence criterion:** An eligible opportunity completes a response, records a successful switch, and requires further inference under the task/test contract. Count a positive if the same session settles without the next inference starting, or its predeclared harness timeout expires with complete traces proving no next start. The existing foundation harness uses a 240-second whole-run timeout; freeze any later harness limit before evaluation. Corroborate turn-start telemetry with native inference/request events where available. A request that starts and then receives a provider error is a separate availability failure. Intentional stopping, user cancellation or incomplete logs are excluded or unknown, not successful continuation.

**Safeguards and uncertainty:** The native follow-up correction preserves Pi's session/context management; the verifier requires two responses, correct models, continuity and usage. The regression reproduces the original guard. Repeated switching, tool-heavy turns, errors, aborts and Harbor integration remain unverified. No additional live test was run for these predictions.

## S03 — Incorrect provider telemetry normalization

**Simulated mechanism:** `renamed-field-read-as-default`. An outdated reader substitutes a default for a populated field under a newer provider contract. The real equivalent is incorrect field-presence or provenance handling in routing/accounting: for example, treating absent cache telemetry as confirmed zero or reporting catalog estimates as actual billed charges. The simulator uses categories, not real token pricing or billing.

**Why 0.45:** [The successful trace](runs/foundation-dCFyjTjQ/calls.jsonl) already exposes a concrete integration hazard: Groq raw cache counts are absent while normalized cache counts are zero; OpenRouter explicitly reports cache read/write zeros. Groq's approximately USD 0.00010996 total is catalog-derived with `actualBilledTotal:null`; OpenRouter reports cost zero with provider provenance. The foundation preserves these distinctions, so this is not an observed accounting defect. The higher estimate reflects the unresolved downstream normalization, switch-economics and reporting work that must consume these different shapes.

**Objective recurrence criterion:** Compare each eligible call's retained raw usage and field-presence/provenance evidence with the values actually consumed by a routing decision or emitted as accounting claims. Count a positive if a populated supported field is lost/defaulted through a mapping mismatch, an absent cache field is asserted as known zero, or a catalog estimate is labeled an actual provider charge. Record the specific subtype and affected decision/report. A normalized zero accompanied by retained missing-field information and no false downstream assertion is not a recurrence. Missing raw evidence makes the comparison unknown. A genuine provider-reported zero is not an error.

**Safeguards and uncertainty:** [captureCalls](extensions/foundation.ts) retains numeric raw usage separately and labels cost provenance; only a provider-reported total supplies `actualBilledTotal`. Consumers must preserve unknown versus zero and estimate versus bill, validate provider schemas and avoid adding reasoning tokens to output again. Consumer enforcement, positive cache behavior, provider-native effort, cache lifetimes and full 3x commercial pricing compliance remain unverified. Free access and reference prices are separate facts; neither supplies missing billed-cost evidence.

## Later outcome recording and scoring

Record run/task ID, tuning versus held-out phase, code/policy version, session/call IDs, eligibility, outcome and supporting trace paths. Keep phase-level outcomes separate. For each scenario, the window outcome is 1 if any qualifying recurrence occurs; use 0 only after the planned eligible exposure is complete with sufficient evidence and no recurrence. No eligible exposure or unresolved evidence is **not evaluable**, never an automatic zero.

After review, preserve the approved prediction revision for later Brier scoring: `(probability - outcome)^2` for each evaluable binary outcome. Do not revise frozen predictions or definitions after examining held-out outcomes. No held-out task, new Admission check or benchmark was run to prepare this file; no outcome or score is asserted here.
