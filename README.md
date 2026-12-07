# The Routed Harness — TRP2 Week 1

## Intent and current status

Build a readable, cost-aware model-routing plugin inside the Pi coding agent for Copperline, a fictional payments company with 220 engineers. Evaluate whether routing reduces cost while preserving acceptable task success and execution time. An honest finding that routing does not pay is a valid outcome.

**Current phase: Phase 0 — specification only.** This repository contains the specification, not a working plugin or evaluation results. The initial repository had no project files, commits or configured remote. All runtime acceptance criteria below remain unverified until implementation and recorded checks exist.

The specification level is **spec-anchored**: retain this specification and update it when an authorized change alters the intended behavior. Follow Specify, Constrain, Generate, Verify, Record and Learn; claims must stay within the evidence.

## Instruction and source boundaries

The user's pasted “TRP2 Week 1 — Phase 0: Specification” governs the current work and explicitly requires stopping after Phase 0. The four supplied assignment documents provide project requirements and grading context; their instructions to implement, evaluate or submit describe later deliverables, not authorization to perform those activities now.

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
| R9 | Pin and test the platform. | Record exact Pi and Harbor versions and the Harbor Pi agent adapter. Test whether a model change during a run takes effect at the next LLM call and retain the method and trace. A Harbor run trace proves the plugin loaded. The brief names @earendil-works/pi-coding-agent; package identity and runtime behavior remain pending independent verification. |

## Evaluation acceptance criteria

- Use SWE-rebench through Harbor, with the repository's tests judging outcomes in clean containers. Do not substitute SWE-bench Verified.
- Select at least two models from at least two providers, with at least a threefold per-token price difference between the most and least expensive. Verify model availability, the price comparison basis, published prices, cache pricing/lifetimes and prices actually paid before selection. No models or prices are selected yet.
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

The user's proposed choices are TypeScript, a rule-based engine plus a weighted-feature-scoring engine, YAML policy, JSONL decisions, spec-anchored development, Docker isolation and Codex as the primary implementation agent. These choices do not add assignment requirements. No dependencies, runtime configuration or plugin code are introduced in Phase 0.

Pending verification or external inputs:

- Exact Pi/Harbor versions, package availability, Harbor adapter identity, plugin loading and mid-run model/effort-switch semantics.
- Models/providers, default efforts, availability/credentials, paid prices, cache read/write behavior and lifetimes, effort-change cache effects, and provider usage fields.
- Policy thresholds, sensitive-path floors, runtime signals, confidence scoring and final engine selection.
- Official held-out IDs; benchmark infrastructure readiness, Docker resources and evaluation budget.
- Sim Hours authoring skill/access, Admission execution and baseline-agent plays.
- All implementation, runtime checks, evaluation, measurements, interim/final artifacts and interviews.
- GitHub remote/repository link: none configured at initial inspection. A push requires a configured remote.

## Phase 0 completion gate

Only the following work is authorized in this phase:

1. Inspect the existing repository and supplied requirements.
2. Create/update this README with intent, specification level, scope, R1–R9 and measurable acceptance criteria.
3. Add a minimal .gitignore protecting credentials and excluding dependencies/build artifacts while retaining required evidence. Classification: explicitly approved additional housekeeping.
4. Mark unverified technical details pending and review this specification against the requirements.
5. Commit the verified specification with `docs: define project scope and acceptance criteria`.
6. Push if a GitHub remote is already configured; otherwise report the missing remote.

Do not install dependencies, implement functionality, create empty final reports or run benchmarks in Phase 0. Stop after reporting requirements addressed, files changed, decisions, verification, additional activities, pending issues, commit identifier and push status.
