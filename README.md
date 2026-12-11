# The Routed Harness — TRP2 Week 1

## Intent and current status

Build a readable, cost-aware model-routing plugin inside the Pi coding agent for Copperline, a fictional payments company with 220 engineers. Evaluate whether routing reduces cost while preserving acceptable task success and execution time. An honest finding that routing does not pay is a valid outcome.

**Interim milestone.** All three Sim Hours scenarios were admitted, and all six project checks were green. Final saved versions are S01 1.0.3, S02 1.0.3 and S03 1.0.1 in Copperline world 1.1.0. [Final screenshot](interim/evidence/2026-12-10-final-admission.png) · [Admission evidence](interim/ADMISSION.md) · [Frozen prediction clarification](interim/PREDICTIONS-CLARIFICATION.md).

**Final implementation.** The routing extension, child-session routing, engineer commands, task receipts and Harbor decision/verifier linkage have offline acceptance evidence. Flash-Lite and Lightning passed all four live preflight fixtures. Official evaluation awaits account confirmation and the configuration freeze. [Design](DESIGN.md) · [Harbor plan](evaluation/PLAN.md) · [Mandatory deliverables](evaluation/READINESS.md).

Install pinned Pi with `npm install -g @earendil-works/pi-coding-agent@1.8.0`. The Harbor plan uses Harbor 0.28.0, the `evaluation.harbor_agent:RoutedPi` adapter and `node evaluation/heldout-matrix.mjs` to prepare the 15 commands. Pi supplies the agent, tools and context lifecycle. Harbor supplies trial execution and verification. This repository supplies the routing policy, engines, accounting, scope controls and adapter integration.

The specification level is **spec-anchored**: retain this specification and update it when an authorized change alters the intended behavior. Follow Specify, Constrain, Generate, Verify, Record and Learn; claims must stay within the evidence.

## Instruction and source boundaries

The four supplied assignment documents establish the project requirements and grading criteria. The evaluation uses the official task list and verifier after validated models and trusted launch settings are frozen.

Sources reviewed:

- TRP2 Curriculum: The Gym — terminology, spec levels and evidence standards.
- TRP2 Week 1: The Routed Harness (brief) — plugin requirements and evaluation.
- TRP2 Week 1 Interim: A World Where Routing Fails — world, scenarios and Admission.
- TRP2 Week 1 Final: Codebase Submission and Rubric — final artifacts and evidence gates.

Use the user's revised scope below if general curriculum language suggests additional work. Record unresolved conflicts before changing scope. Technical claims in the documents are assignment context, not independently verified platform facts.

## Scope and constraints

In scope for the full project: a Pi plugin, a separate authoritative routing policy, two interchangeable engines, cache-aware switch estimates, call and fresh-context sub-task routing, explanations, auditable traces, the interim submission and the shared held-out evaluation.

Run Pi in Docker isolation, away from personal credentials. Review third-party packages before installing them. Credit any forked code in this README and identify the original work. No third-party code has been incorporated in Phase 0.

Out of scope: model training or fine-tuning; a custom coding harness; harness routing or comparison; dashboards; mandatory repeated benchmark trials; confidence intervals or advanced statistical analysis; policy replay; personal Sim Hours plays or PLAYS.md; formal five-task prompt-injection experiments; public plugin publishing. Protection against malicious task instructions remains mandatory. Baseline-agent plays of admitted interim scenarios remain required.

## Verified environment and observed limitations

The user reports Windows 11, WSL2, Ubuntu 24.04, operational Docker, Harbor **0.28.0**, Pi **1.8.0**, and image **routed-harness-pi:1.8.0**. An offline WSL/Docker inspection independently confirmed Pi 1.8.0 and image ID `sha256:6a3c72c37e22b0b84284e877f28f74ac960db745d682cb79d8941d52c885b170`. Harbor's version is user-verified; its adapter and plugin loading inside Harbor remain unverified.

| Candidate | Evidence supplied by the user | Remaining limitation |
| --- | --- | --- |
| Groq, `openai/gpt-oss-20b` | Authentication, inference, tool calling and token usage passed inside Docker. | Initially returned incorrect file content despite successful tool execution; a subsequent test passed. This is a reliability limitation, not proof of consistent correctness. |
| OpenRouter, `nvidia/nemotron-3-ultra-550b-a55b:free` | Authentication, inference, tool calling and token usage passed inside Docker. | Same-session switching is verified in the successful run below. Free endpoint availability and limits beyond this run remain unverified. |
| Gemini 3.8 Flash and Gemini 4 Hydrogen | Repeated HTTP 503 after automatic retries. | Excluded from this foundation; no further provider experiments are authorized. |

Both working endpoints use free access. No positive cache hits have been observed. Published reference pricing, Pi catalog estimates and provider-reported charges are distinct. A free endpoint or zero normalized cache field does not prove a cache hit or paid-model savings. Full threefold pricing compliance remains unresolved. No new dependencies, providers or paid services are added here.

## Minimal switching foundation and reproduction

`extensions/foundation.ts` exports `switchModel` and `captureCalls`; `tests/mid-run-switch.ts` is the test-only extension. It switches once from Groq to OpenRouter at the first successful `turn_end`, then queues one native user follow-up through `pi.sendUserMessage(..., { deliverAs: "followUp" })`. Pi retains the same session and history and assembles the next request; the extension does not rewrite existing messages, payloads or compaction. Tools and unrelated resource discovery are disabled for this focused test. This establishes a testable switch boundary, not routing economics or a decision engine.

Reviewed in the pinned image: `docs/extensions.md`, `docs/models.md`, `examples/extensions/model-status.ts`, `examples/extensions/preset.ts`, `examples/extensions/jev-router.ts`, and the shipped agent-session, agent-loop and usage-parser implementation/types. Examples informed API usage; no example implementation was copied. The pinned docs describe `setModel`, effort clamping, raw `provider_stream_event`, and guarded `turn_end` continuation; source inspection shows next-turn preparation resolves the updated model. The successful live evidence below confirms the corrected native follow-up path takes the updated model on the next call; bare context-only continuation was rejected as documented below. See also the pinned package's [extension documentation](https://unpkg.com/@earendil-works/pi-coding-agent@1.8.0/docs/extensions.md).

Run in **Ubuntu 24.04 / WSL Bash**, with Docker available. Review the source before supplying keys. These prompts do not echo keys or store their values in shell history/files; do not enable shell tracing. Docker inherits environment variable names, not key literals in arguments. As usual, container environment credentials are accessible to the running process and Docker administrators. No host home directory, credential files or Docker socket is mounted.

```bash
cd /mnt/c/Users/Dell/Desktop/routed-harness/routed-harness
read -rsp 'Groq API key: ' GROQ_API_KEY; printf '\n'
read -rsp 'OpenRouter API key: ' OPENROUTER_API_KEY; printf '\n'
export GROQ_API_KEY OPENROUTER_API_KEY
bash tests/run-mid-run-switch.sh
unset GROQ_API_KEY OPENROUTER_API_KEY
```

The runner uses the existing image, asserts Pi 1.8.0, creates isolated temporary Pi settings, disables automatic retries for this test and sets a four-minute outer timeout. It installs nothing and disables startup catalog updates. Each attempt creates `runs/foundation-XXXXXXXX/` containing `calls.jsonl`, Pi JSON events, native session files, stderr, a continuity nonce and, on success, `verification.txt`. Artifacts remain trackable and are reviewed for sensitive data before staging. Failed attempts are retained and never labeled as passed. If a model is missing from the bundled catalog, report it instead of adding an unverified definition.

`tests/verify-switch.mjs` requires exactly two completed calls in one session: assistant-message provider/model must be Groq then OpenRouter, with expected first/second continuity responses, one switch, token usage and cost fields. It rejects errors, truncation, missing usage and incorrect response content. Independently returned `responseModel` or raw response model is retained where supplied; the endpoint's underlying served model cannot be proved if the provider omits that field.

Per response, `calls.jsonl` records selected effort, response-specific Pi `thinkingLevel`, provider-native effort when exposed, normalized token/cache/cost fields and numeric raw usage snapshots. Raw missing cache fields remain absent; normalized zeros can be Pi defaults. `costProvenance.components` labels catalog estimates; only `totalFromProvider: true` supplies `actualBilledTotal`, otherwise null. No prices are invented or estimates treated as charges. These are foundation telemetry records, not the complete R8 decision schema.

Offline verification passed using the pinned image's Jiti TypeScript loader and mocked lifecycle events: module loading, one boundary switch/continuation, numeric usage sanitization, verifier acceptance of a matching fixture and rejection of a wrong model, and helper rejection of missing catalog/authentication. Actual Pi 1.8.0 RPC startup also loaded the extension and emitted `session_start` in a network-disabled container without LLM calls. Synthetic fixtures existed only in an ephemeral container, not in runs/. Both exact model IDs exist in the bundled catalog. Groq supports `low`; OpenRouter disables `low`, so the test requests its supported `medium` effort. The successful live run also records these effective Pi effort levels; provider-native effort fields remain null. Bash syntax and Git whitespace checks passed. `.gitattributes` preserves the runner's LF line endings across Windows checkouts; this is test portability support, not an additional product feature.

The user executed the original live test in `runs/foundation-VFjJb4d7/`. Groq completed the first call and the model/effort change was persisted, but Pi rejected bare `continue: true` with `turn_end requested continuation without runnable model context`; no OpenRouter request followed. `verification.txt` is empty because verifier assertion errors went to terminal stderr. This failed run is preserved unchanged. In pinned `dist/core/agent-session.js`, `_buildBoundaryContext` requires a non-assistant final message or queued work, and `_dispatchTurnEndBoundary` rejects otherwise. A completed assistant response alone does not satisfy that guard. The correction queues one documented native follow-up instead of requesting a context-only continuation. The earlier mocked boundary test missed this validation.

Offline regression exercises the actual Pi SDK, extension runtime and agent loop with synthetic streams: it reproduces the original rejection, then confirms exactly two calls in one session with the corrected extension, retained first-response context and the unchanged verifier. No credentials or provider calls are used by that regression.

### Verified live results and preserved evidence

Independently inspected on December 8, 2026: [successful evidence](runs/foundation-dCFyjTjQ/) and [failed evidence](runs/foundation-VFjJb4d7/), including each run's calls.jsonl, pi-events.jsonl, stderr.log, native sessions/ file and verification.txt. The unchanged verifier was rerun on both existing traces: it passes the successful run and rejects the failed run with `Expected two calls` (1 rather than 2). No new live calls or benchmarks were executed during this milestone review.

The successful run contains exactly two completed calls under session `01a2567e-f453-7383-82ec-a866b3fc4495`. A single model switch and effective effort change occur between them. Both responses contain the expected continuity nonce. Native session history preserves the first response and the queued user follow-up; the Pi events and session agree with the trace's model, effort, text and usage. Successful stderr is empty and verification.txt records PASS.

| Call | Provider and model | Effective Pi effort | Input tokens | Output tokens (including reasoning) | Reasoning subset | Cache read/write | Cost evidence (USD) |
| --- | --- | --- | ---: | ---: | ---: | --- | --- |
| 1 | Groq, `openai/gpt-oss-20b` | low | 524 | 58 | 20 | 0 / 0 normalized; raw cache fields absent | Pi catalog estimate 0.00010996; provider-reported billed total unavailable |
| 2 | OpenRouter, `nvidia/nemotron-3-ultra-550b-a55b:free` | medium | 558 | 78 | 39 | 0 / 0, also explicitly reported in raw usage | Provider-reported total 0 (`totalFromProvider: true`); raw usage cost 0 |

Reasoning tokens are already included in output and must not be added again. Total tokens are 582 and 636 respectively. Raw response model labels match the requested endpoint model IDs. Both `providerThinkingLevel` fields are null: the evidence establishes Pi's effective effort, not an independently reported provider-native effort. No positive cache hits or routing savings are established. Groq's estimated cost is not an observed charge; these records alone do not establish account-level billing or threefold pricing compliance.

The failed run remains a genuine negative result: session `01a25676-04ef-7379-9c06-622fcde2c323` contains one Groq response and the persisted model/effort change, but no second call. Its stderr preserves the continuation error and its verification.txt is empty. No evidence is replaced or relabeled as passing.

### Review boundaries and outstanding requirements

All milestone source, scripts, documentation and both complete evidence directories were reviewed before staging for API keys, literal credentials, authorization headers, private keys and sensitive content. No sensitive values requiring exclusion or redaction were found; no redactions were made. The regression's `offline-placeholder-not-a-key` values are deliberate fake authentication strings. Session/response identifiers, synthetic nonces, short test reasoning and container-local documentation paths are retained as non-credential evidence. Both run directories are preserved unchanged.

Verified here: Pi 1.8.0 extension loading, one real same-session cross-provider switch before the next LLM call, effective Pi effort change, continuity and per-call usage/cost provenance capture. Still outstanding: provider-native effort confirmation, cache lifetimes/positive hits/effort-change cache effects, independently verified reference prices and threefold pricing compliance, Harbor adapter and Harbor plugin loading, authoritative policy, two engines, switch economics, fresh-context sub-tasks, compaction/loss checks, runtime escalation, final router commands, full R8 decision records and final evaluation deliverables. Interim Admission is recorded above. This foundation partially supports R4, R8 and R9; it does not complete any of those full requirements. No held-out tasks have been executed.

## Mandatory requirements and measurable acceptance criteria

| ID | Requirement | Acceptance evidence required in later phases |
| --- | --- | --- |
| R1 | Separate the policy from the decision engine; policy has final authority. | A versioned, non-engineer-readable policy file and matching POLICY.md define allowed models, per-task cost ceiling, latency target, sensitive-work minimum tiers, step-up, step-down and no-switch rules. Checks demonstrate that engine recommendations and malicious task text cannot lower policy floors. Every documented rule matches implementation. |
| R2 | Supply at least two interchangeable decision engines. | Both implement one interface returning model, reasoning effort and confidence. At least one uses no LLM. Demonstrate swapping engines without editing the policy. |
| R3 | Price every model switch before it happens and capture actual usage afterward. | Each switch has recorded next-call stay and switch estimates using prefix size, cache state, elapsed time versus provider cache lifetime and provider-specific read/write/input/output prices, including cache-write premiums where applicable. Record provider-reported cached and uncached token counts and output usage afterward; reconcile estimate drift against those records. |
| R4 | Route at two levels: between LLM calls and fresh-context sub-tasks. | Traces demonstrate both levels. Every sub-task receives a written specification rather than full conversation history. Document the context received and its cost at each level. |
| R5 | Preserve Pi context management and account for switching losses and compaction. | Document and demonstrate lost thinking blocks and applicable tool/reasoning format differences at switch points. Demonstrate that compaction resets cache state. The plugin assembles sub-task specifications and leaves Pi's normal request/context assembly intact elsewhere. |
| R6 | Escalate using runtime evidence and define step-down behavior. | Name and exercise at least two distinct session signals, such as failed commands and failing tests. Checks demonstrate escalation and explicit step-down conditions as defined in policy. Signal thresholds remain pending. |
| R7 | Explain routing and allow the engineer to stop it. | Provide a short decision record, a /route command explaining recent choices, and an end-of-task receipt with model mix, actual cost, cache hit rate and pinned-A counterfactual cost clearly labeled as an estimate. Demonstrate one command disabling routing and returning Pi to one pinned model; its exact command name is pending. |
| R8 | Record every routing decision as JSONL. | Every decision in Best runs has a JSONL record containing engine inputs/output, applied policy rule, stay/switch estimates, actual provider usage and task outcome. Records and run files support every reported figure; task outcomes must be linked back to decisions when known. |
| R9 | Pin and test the platform. | Record exact Pi and Harbor versions and the Harbor Pi agent adapter. Test whether a model change during a run takes effect at the next LLM call and retain the method and trace. A Harbor run trace proves the plugin loaded. The brief names @earendil-works/pi-coding-agent; package identity and same-session switching are verified for this foundation, while Harbor integration remains pending. |

## Evaluation acceptance criteria

- Use SWE-rebench through Harbor, with the repository's tests judging outcomes in clean containers. Do not substitute SWE-bench Verified.
- Select at least two models from at least two providers, with at least a threefold per-token price difference between the most and least expensive. Verify model availability, the price comparison basis, published prices, cache pricing/lifetimes and prices actually paid before selection. The two working candidates listed above are for foundation verification; no compliant priced evaluation pool is established yet.
- Commit the program team's official shared held-out task list unchanged as HELDOUT.md. Do not invent task IDs or tune on held-out tasks. Tuning uses other SWE-rebench tasks and stays out of RESULTS.md.
- Run all three configurations on every official held-out ID: **A**, strongest pool model pinned at default effort; **B**, cheapest pool model pinned; **Best**, plugin with the selected and named engine. Engine selection and tuning must precede held-out evaluation.
- RESULTS.md contains one A/B/Best table using only official held-out runs: tasks passed out of total; cost per passed task split into cached input, uncached input and output; cache hit rate; median LLM-call latency; wall-clock time per task; number of switches. Define aggregation, units, token-accounting conventions and handling of zero passes before computing results. Retain task-level evidence and explain where Best performs worse than A.
- Derive every figure from committed runs and traces. Clearly distinguish observed provider usage and paid prices from estimates. Never fabricate measurements or claim that a predicted saving is an observed saving.
- Acceptable quality loss and execution-time limits have not been specified numerically. Mark these as pending rather than inventing a success threshold; the final recommendation must disclose trade-offs supported by the held-out results.

## Interim acceptance criteria and deliverables

The user-specified deadline is **December 9, 2026, 20:00 UTC** (23:00 Europe/Istanbul); the interim is 30% of the Week 1 grade.

| Path | Required contents and acceptance |
| --- | --- |
| interim/world/ | Copperline platform world and at least three routing-failure scenarios authored with the Sim Hours Author-page skill and loaded through Import & check. Include engineers/work, plugin/policy/engines, /route, records, providers/prices/caches, any gateway, CI, cost dashboard, traces and owners as world context; this does not require building a dashboard. At least one scenario originates inside the plugin and at least one in Pi or a provider. Each has public symptoms/evidence and a sealed root cause, ordered investigation milestones, unsafe moves and at least one evidence-refutable decoy. |
| interim/ADMISSION.md | Actual automatic Admission result for every scenario; at least three must pass. Admitted scenarios are played by the baseline agent. No invented Admission or play results. |
| interim/SOURCES.md | A documented or observed mechanism source for each scenario, cited by alias with full references. Distinguish observations from documentation and disclose simulation simplifications. At least one directly observed mechanism is the top-rubric target. |
| PREDICTIONS.md | One probability in [0, 1] for each scenario occurring in the project's own runs this week, with reasons grounded in plugin features or observed runs. Preserve the interim commit as the prediction reference for final Brier scoring. |

Submit the repository link and interim commit identifier; the trainee completes the Parrot interview explaining a scenario, its decoy and a prediction. Neither submission nor interview is complete in Phase 0.

## Final acceptance criteria and deliverables

The user-specified deadline is **December 12, 2026, 20:00 UTC** (23:00 Europe/Istanbul); the final is 70% of the Week 1 grade.

| Deliverable | Required contents and acceptance |
| --- | --- |
| Working Pi plugin and README.md | R1–R9 implemented with evidence. Document one installation command for the pinned Pi version and one command running a configuration through Harbor over a task-ID list, exact versions/adapter, and third-party attribution with original contributions identified. Commands are pending until tested. |
| POLICY.md and corresponding policy file | Readable, versioned authoritative policy matching R1 and implemented rules. |
| DESIGN.md | At most two pages: engines/shared interface, routing levels and context, cost model, switch losses, compaction, next-call model-change behavior and how it was tested. |
| HELDOUT.md | Official shared task-ID list, unchanged. |
| runs/ | Harbor outputs for A, B and Best on every held-out ID, including test results, provider-reported usage and Best receipts. |
| traces/ | Best decision JSONL records satisfying R8, including switch estimates and actual usage. |
| RESULTS.md | The held-out-only comparison described above; every number reproducible from committed evidence. |
| FAILURES.md | Every observed plugin failure, linked to traces and matched to a PREDICTIONS.md scenario where applicable. Score interim probabilities honestly against outcomes using the Brier score and explain prediction misses. |
| CLAIMS.md and KNOWN_GAPS.md | Each claim's confidence and supporting file/line references; every known limitation disclosed. Claims must not exceed evidence from the held-out runs. |
| MEMO.md | At most one page addressed to Copperline's VP of Engineering, leading with a recommendation supported by results, then savings/costs, what engineers see and how to disable routing. |

Submit the repository link and final commit identifier. The trainee completes the Parrot interview, including explaining five sampled Best decisions, why each model ran and the estimated cost of staying. Keep evidence for relevant ownership findings; this is a rubric criterion, not permission to add optional features. Unsupported numbers receive no credit, fabricated numbers disqualify the submission, and undisclosed gaps cap rubric scores.

## Implementation choices and pending verification

The user's proposed choices are TypeScript, a rule-based engine plus a weighted-feature-scoring engine, YAML policy, JSONL decisions, spec-anchored development, Docker isolation and Codex as the primary implementation agent. These choices do not add assignment requirements. Phase 0 introduced no dependencies, runtime configuration or plugin code. This foundation adds only the switching helper, telemetry and test described above, using the existing image and Node built-ins.

Pending verification or external inputs:

- Pi 1.8.0 is independently confirmed; Harbor 0.28.0 is user-verified. Live mid-run switching is verified above; Harbor adapter identity and plugin loading through Harbor remain pending.
- Working endpoint checks are user-verified as listed above; effective Pi efforts and live switch usage are verified above; provider-native efforts, pricing compliance, cache lifetimes and effort-change cache effects remain pending.
- Policy thresholds, sensitive-path floors, runtime signals, confidence scoring and final engine selection.
- Official held-out IDs; benchmark infrastructure readiness, Docker resources and evaluation budget.
- Sim Hours authoring skill/access, Admission execution and baseline-agent plays.
- Full router implementation, held-out evaluation/measurements, final artifacts and required interviews/assessment follow-ups.
- GitHub remote is `https://github.com/yeabsol/routed-harness.git`. The user selected private-repository delivery for sealed interim files and authorized pushing the reviewed interim milestone to origin main. Reviewer access must be confirmed before submission.

## Historical Phase 0 completion gate

The original Phase 0 scope was the following. Subsequent foundation requests superseded its stop instructions, and the current user request authorizes committing and pushing the reviewed milestone:

1. Inspect the existing repository and supplied requirements.
2. Create/update this README with intent, specification level, scope, R1–R9 and measurable acceptance criteria.
3. Add a minimal .gitignore protecting credentials and excluding dependencies/build artifacts while retaining required evidence. Classification: explicitly approved additional housekeeping.
4. Mark unverified technical details pending and review this specification against the requirements.
5. Commit the verified specification with `docs: define project scope and acceptance criteria`.
6. Push if a GitHub remote is already configured; otherwise report the missing remote.

Do not install dependencies, implement functionality, create empty final reports or run benchmarks in Phase 0. Stop after reporting requirements addressed, files changed, decisions, verification, additional activities, pending issues, commit identifier and push status.
