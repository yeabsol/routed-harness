# Copperline interim mechanism sources

Finalized December 9, 2026. Author/reviewer references; do not expose this document or sealed material as solver evidence. Final versions are S01 1.0.3, S02 1.0.3 and S03 1.0.1 in the unchanged Copperline world 1.1.0.

## Mechanisms and provenance

| Case | Final simulated mechanism | Sources | What the evidence establishes |
| --- | --- | --- | --- |
| S01 | `gate-bypassed-by-mislabelled-source` | [swan-catalog], [swan-units] | A plugin-side labeling/policy-boundary simulation. Incorrect source labeling permits work past an engaged hold; it does not execute a real lower-tier model dispatch. Recovery uses the supported worker rollback and `gate_holds` check. No real policy bypass has been observed in the foundation. |
| S02 | `poison-message` on `pi-event-adapter` | [swan-catalog], [swan-poison-template], [swan-units], [failed-foundation], [successful-foundation], [pi-continuation] | Normalized completion work is rejected by an integration release, exhausts retries and prevents follow-on continuation records. `store_no_dead`/`store_fresh` examine the input queue; rollback then redrive repairs local work. The real runs independently establish a Pi continuation failure and correction, not this poison-message cause. |
| S03 | `renamed-field-read-as-default` | [swan-catalog], [swan-authoring], [swan-units], [foundation-usage] | A schema-reader mismatch represents provider telemetry normalization risk. Reader health/log/intake evidence and `reader_schema_current`/`fields_read_correctly` support repair. It is categorical simulation, not actual currency or cache accounting. |

S01 originates within the simulated plugin boundary. S02 originates at the Pi/provider integration boundary. S03 exercises provider-usage normalization. Planned policy/engine/router features in the world are fictional platform context; the real repository remains a verified switching/telemetry foundation.

## Simulation limits

- S02 emits ordinary internal `continuation` events into the existing queue; it does not use webhook reply/lead-state semantics, execute Pi, or contact a real provider. Five control events precede deployment; affected cohorts follow injection. Its queue checks establish absence of dead and overdue pending records, not independent conservation or uniqueness of every event identity. The unsafe purge remains destructive and penalized.
- The actual Pi failure was a `turn_end` continuation-boundary rejection; native follow-up work corrected it while keeping the same session and Pi context management. Do not describe the simulated poison-message defect as personally observed.
- S03's proposed accounting defect is hypothetical. The foundation preserves raw field presence and cost provenance; it is not evidence of an actual accounting error.
- Groq raw cache fields were absent in the successful trace; OpenRouter explicitly reported zeros. No positive cache hit was observed. Catalog/reference price estimates and actual provider-reported/free-tier charges remain separate. Cache lifetimes, provider-native effort and full threefold commercial pricing compliance remain unresolved.
- The [final screenshot](evidence/2026-12-10-final-admission.png), received and inspected December 10, directly confirms all three admitted badges and six green project checks. Its version/report limitations are described in [ADMISSION.md](ADMISSION.md). No personal play, baseline play, benchmark result or Brier score is asserted.

## Full references

**[swan-catalog]** Sim Hours, official downloaded `simhours-scenario-author/reference/catalog.json`, catalogue version 1, reviewed December 8–9, 2026. SHA-256 `cc2c20c9d70cc4d6441fa03e55f7e712fcd6130f66deb33a31bc8c0153e4ce1a`. Exact `fault_drivers`, `beat_effects`, `action_effects`, `evidence_generators`, `grader_checks` and tool parameter contracts. Original local copy: `C:/Users/Dell/Desktop/simhours-skills/simhours-scenario-author/reference/catalog.json`.

**[swan-units]** Native Swan author MCP `unit_kinds`/`component_interface` reads for `builtin/worker@1`, `builtin/queue@1`, `builtin/outbox@1`, `builtin/gate@1` and `builtin/external_api@1`, December 8–9, 2026. They confirm the applicable consumer fault hooks, source/target requirements, evidence and rollback/redrive interfaces. Registry world/scenario metadata was read with `world_scenarios` and `scenario_editable`. Full historical tool responses remain in the local author archive; they are not additional submission scenarios.

**[swan-poison-template]** Sim Hours, official synthetic teaching example “Bread on the shelf,” `simhours-scenario-author/templates/scenario.yaml`, `sealed.yaml` and `rubric.yaml`; also retrieved through native `scenario_sealed_template`. Documents poison-message rejection, failed rows, worker rollback and queue redrive. Its external-API completeness check was not incorrectly copied onto Copperline's outbox. Local skill directory: `C:/Users/Dell/Desktop/simhours-skills/simhours-scenario-author/`.

**[swan-authoring]** Sim Hours, official scenario-author `SKILL.md`; `reference/01-authoring-guide.md` (message flow, structured briefs, Admission and §8.2 fault-dependent evidence); `reference/02-scenario-files.md`; `reference/03-component-kinds.md`; `reference/04-grading.md` (state-check semantics and unsafe-action grading). Official world-author skill and references were also reviewed. Native help `docs/help/scenarios-to-write.md#write-your-scenario` documents draft saves and project authoring. These are platform authoring contracts, not provider behavior.

**[failed-foundation]** Preserved local run [foundation-VFjJb4d7](../runs/foundation-VFjJb4d7/): `calls.jsonl`, `pi-events.jsonl`, `stderr.log`, session recording and `verification.txt`. One completed Groq call followed by OpenRouter model/effort selection and no second call start; native continuation rejection is recorded. This does not show a provider authentication failure or outage.

**[successful-foundation]** Preserved local run [foundation-dCFyjTjQ](../runs/foundation-dCFyjTjQ/): `calls.jsonl`, `pi-events.jsonl`, session recording and `verification.txt`. Two completed calls in one session, correct continuity and model/effort change after the correction. Groq: 524 input and 58 output including 20 reasoning tokens; OpenRouter: 558 input and 78 output including 39 reasoning tokens. Reasoning is not added to output again.

**[pi-continuation]** Pinned Docker image `routed-harness-pi:1.8.0`, installed package `@earendil-works/pi-coding-agent@1.8.0`, source `/usr/local/lib/node_modules/@earendil-works/pi-coding-agent/dist/core/agent-session.js`, `_dispatchTurnEndBoundary`/`_buildBoundaryContext`; pinned bundled extension documentation. Repository [follow-up correction](../tests/mid-run-switch.ts), [offline regression](../tests/continuation-regression.mjs), [foundation extension](../extensions/foundation.ts) and [README](../README.md) preserve the implementation and verification boundary. This is version-specific source evidence, not an inference about later Pi releases.

**[foundation-usage]** [Per-call capture](../extensions/foundation.ts) and [successful raw records](../runs/foundation-dCFyjTjQ/calls.jsonl); Pi 1.8.0 bundled `pi-ai/dist/types.d.ts`, `Usage`. Groq's approximately USD 0.00010996 is catalog-derived with `actualBilledTotal: null`; OpenRouter's call reports provider cost zero. Neither supplies a missing cache measurement. No real endpoint calls were made during scenario authoring/finalization.

**[provider-reference]** Official [Groq GPT-OSS 20B documentation](https://console.groq.com/docs/model/openai/gpt-oss-20b) and [selected OpenRouter free endpoint](https://openrouter.ai/nvidia/nemotron-3-ultra-550b-a55b:free), as consulted during world authoring on December 8, 2026 and recorded in the preserved world context. Commercial reference prices are dated context, not actual charges or a fresh pricing verification.

**[interim-assignment]** 10 Academy, *TRP2 Week 1 Interim: A World Where Routing Fails*, supplied DOCX, reviewed December 9, 2026: one world, at least three admitted scenarios, mechanism sources, root PREDICTIONS.md, repository link/commit and Parrot interview. Baseline-agent evaluation is part of assessment; personal plays and PLAYS.md are not requested.

## Prediction reference

[PREDICTIONS.md](../PREDICTIONS.md) is preserved byte-for-byte. Its old labels, Admission status and S02 webhook description are historical. [PREDICTIONS-CLARIFICATION.md](PREDICTIONS-CLARIFICATION.md) maps the unchanged forecasts to final artifacts and flags the remaining scoring interpretation instead of rewriting a frozen prediction after observing Admission results.
