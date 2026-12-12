# The Routed Harness

The Routed Harness is a routing extension for Pi that evaluates whether Copperline, a fictional payments company, can reduce coding-agent cost while preserving task success and acceptable execution time. The original SWE-rebench evaluation recorded all 15 attempts. The frozen explicit-high A arm passed one task, and B and Best passed none. [Original and corrected results](RESULTS.md) · [Memo](MEMO.md)

## Install and reproduce

Use WSL2 with Docker, **Pi 1.8.0** and **Harbor 0.28.0**. For the corrected implementation, mount the checkout at `/trusted/routed-harness` in the dedicated Linux container and set the documented policy, task scope and approved credentials.

```bash
repo=/trusted/routed-harness
npm install --global --ignore-scripts @earendil-works/pi-coding-agent@1.8.0 &&
  node "$repo/evaluation/patch-google-adapter.mjs" "$(npm root -g)/@earendil-works/pi-coding-agent" &&
  pi --no-extensions --no-skills --no-context-files --extension "$repo/extensions/routing/session.ts"
```

The patch requires both Pi and its bundled `pi-ai` at 1.8.0. It checks SHA-256 hashes for the adapter, helper, and relevant dependencies and verifies the installed result. The original frozen evaluation used stock Pi. Use the historical checkpoint and launch instructions below to reproduce that protocol. [Patch installer](evaluation/patch-google-adapter.mjs#L38-L83)

The Harbor adapter `evaluation.harbor_agent:RoutedPi` supplies the trusted extension, policy, workspace, isolated Pi profile and approved transport configuration, and verifies the extension's guard hooks before the opening request. The official Harbor jobs used public network policy, so request endpoint enforcement came from the Pi dispatch guard. [Adapter](evaluation/harbor_agent.py) · [Trust and launch settings](POLICY.md#model-pool-and-trusted-launch-settings) · [Network gap](KNOWN_GAPS.md)

Run the acceptance fixtures offline from the repository with the existing `routed-harness-pi:1.8.0` image.

```bash
bash tests/run-evaluation-fixture.sh
ROUTED_REQUIRE_VALIDATION_EVIDENCE=yes bash tests/run-routing-acceptance.sh
```

For the unrelated offline Harbor fixture, the launch plan gives a single Harbor invocation with `evaluation_mode=Best`. It records the plugin load, child run, receipt and verifier reward. [Harbor fixture command](evaluation/PLAN.md#fixture-and-installation) · [Saved fixture evidence](runs/harbor-offline-fixture/final-pair-summary.json)

The original submission is preserved at checkpoint `8a0e4dafb1c71b38c0c240e61ffd7df97dfba175`. The historical launch used freeze `aa462470c9d2a2407068e5f696a22f07cb030370`. The command below reproduces the original protocol in an authorized checkout and environment. It reads the unchanged task list and uses the shared quota ledger. The original evaluation is complete and no further attempts are authorized.

```bash
ROUTED_EVAL_ARMED=yes bash evaluation/run-heldout-serial.sh
```

[Official task list](HELDOUT.md) · [Launch prerequisites and trace linkage](evaluation/PLAN.md#later-official-runs) · [Single-arm reproduction command](evaluation/PLAN.md#reproduce-one-arm-over-the-frozen-list) · [Recovery and original attempts](evaluation/RECOVERY.md)

Preview the separately authorized corrected Best matrix without executing agents or calling providers. From the correction checkout at revision `891a14d60ef50336c1a24a3333be2a7ed61db5f4`:

```bash
python3 -I -B evaluation/launch-corrected-best.py --dry-run
```

The preview retains the original task IDs, ytmusicapi-first corrected order, experimental policy v2 and the recovered setup budget. The committed [corrected results](RESULTS.md#best-after-fix) preserve all outcomes from both attempts. [Provenance and reproduction](SUPPLEMENTARY_EVIDENCE.md#both-corrected-best-attempts) · [Recovery protocol](evaluation/PHASE12B_REVIEW.md#phase-13-agent-setup-recovery)

## Configuration and engineer controls

| Arm | Frozen selection |
| --- | --- |
| A | Google AI Studio Gemini 3.1 Flash-Lite, pinned at explicit high effort. This differs from the assignment's default-effort baseline. |
| B | NVIDIA Build Nemotron 3.5 Lightning, pinned at endpoint-default reasoning. |
| Best | Rule-based engine, with same-session switching and bounded fresh-context child routing. |

The frozen artifact carries the policy, commercial reference rates and operator free-route attestations. An undisclosed NVIDIA allowance remains unknown, with conservative local ceilings. Commercial reference estimates, provider-billed amounts and attestations are recorded separately. [Frozen artifact](runs/flash-lite-lightning-frozen.json) · [Candidate validation and prices](evaluation/FLASH_LITE_LIGHTNING.md) · [Known gaps](KNOWN_GAPS.md)

Use `/route` in Pi to inspect the latest decision. Use `/route-off` to pin the high-tier route and disable delegation for the loaded routing extension instance. Policy, scope and spending guards still apply. [Control lifetime and decision history](KNOWN_GAPS.md) · [Policy](POLICY.md) · [Design](DESIGN.md)

## Requirements and evidence

| Requirement | Implementation and verification |
| --- | --- |
| R1 and R2 | Versioned authoritative policy and a common interface for deterministic rule-based and weighted engines. Offline acceptance covers precedence, conflicts and interchangeability. |
| R3 and R5 | Cache-aware economics, native same-session context, continuation and tool pairing. Offline acceptance checks cache and context behavior. The historical live foundation verified a Groq to OpenRouter switch. |
| R4 | Bounded child session with inherited policy floor, approved artifact copies and one usage contribution to the parent's receipt. The synthetic Harbor fixture verified the full path. |
| R6 | Trusted numeric outcomes from approved tests and commands, escalation latches, cooldown and step-down. The trusted-exit rules are verified offline and in one supplementary live switch. Experimental v2 counted eligible file errors in the corrected held-out trials. None reached the escalation threshold. |
| R7 and R8 | Engineer controls, task receipts and structured decision, request and usage events. The offline Harbor fixture verified trial linkage. Held-out request, receipt and verifier coverage is reconciled and missing telemetry is disclosed. |
| R9 | Pi and Harbor version pins, next-call switch regression, and explicit plugin loading through Harbor verified on the offline fixture. |

[Controlled evidence](CLAIMS.md) · [Failures and frozen prediction follow-up](FAILURES.md) · [Submission checklist](evaluation/READINESS.md)

Pi supplies the native coding agent, context lifecycle and tool sequencing. Harbor supplies trial execution and independent verification. Pi extension reference and examples informed lifecycle integration. Repository-owned work includes the policy and engines, dispatch and scope guards, economics, child routing, quota pacing, receipt and trace formats, and Harbor adapter.

The closed Sim Hours interim submission and frozen predictions are preserved. Earlier provider experiments and the live foundation are historical evidence. [Interim record](interim/ADMISSION.md) · [Frozen predictions](PREDICTIONS.md) · [Original failed switch](runs/foundation-VFjJb4d7/verification.txt) · [Verified switch](runs/foundation-dCFyjTjQ/verification.txt)
