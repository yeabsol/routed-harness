# SWE-rebench evaluation launch and quota plan

Deadline is **December 12, 2026 at 23:00 EAT** (20:00 UTC). The task inventory for later evaluation is [HELDOUT.md](../HELDOUT.md). No held-out task has been opened, downloaded or run by this preparation.

| Configuration | Trusted control | Official trials |
| --- | --- | ---: |
| A | Proposed NVIDIA NIM Kimi K3.1 Pro, pinned at the endpoint default low effort | 5 |
| B | Proposed Google AI Studio Gemini 3.1 Flash-Lite, pinned at high effort | 5 |
| Best | Rules engine selected before seeing held-out outcomes, with same-session routing and bounded child delegation | 5 |

Use the official Harbor verifier and an independent trial for each task and configuration. A and B have one allowed model and effort, with child delegation disabled. A pinned route can stop if policy requires a higher tier or the workspace cannot be authorized. The alternative pair is provisional pending the four live verdicts and account checks. The original Hydrogen/Nemotron policy is preserved and remains the unrelated launcher fixture configuration. [Migration and freeze steps](PROVIDER_MIGRATION.md).

## Fixture and installation

Run the same launch code against the unrelated color fixture in the existing image:

```bash
bash tests/run-evaluation-fixture.sh
ROUTED_REQUIRE_VALIDATION_EVIDENCE=yes bash tests/run-routing-acceptance.sh
```

With the existing Harbor 0.28.0 environment active, run the local fixture with a cleared environment and Harbor's bundled network-disabled Compose overlay:

```bash
overlay=$(python -c 'from pathlib import Path; import harbor; print(Path(harbor.__file__).parent / "environments/docker/docker-compose-no-network.yaml")')
env -i PATH="$PATH" HOME="$HOME" PYTHONPATH="$PWD" PYTHONDONTWRITEBYTECODE=1 harbor run \
  -p tests/harbor-fixture -a evaluation.harbor_agent:RoutedPi \
  --extra-docker-compose "$overlay" \
  --ak fixture=true --ak evaluation_mode=Best -n 1 -k 1 --max-retries 0
```

The fixture invokes Pi 1.8.0 in the pinned local image with no internet and a synthetic provider. The Docker-only fixture passed in A, B and Best. Both Harbor 0.28.0 full-stack Best runs returned a valid verifier reward of `1.0`, zero exceptions, and a completed child subtask. The second used the shared quota mount and persisted five reservations. [Original evidence](../runs/harbor-offline-fixture/original-summary.json) · [Shared-quota evidence](../runs/harbor-offline-fixture/paced-summary.json) · [Linked decisions, usage, receipt and reward](../runs/harbor-offline-fixture/paced-linked.jsonl).

## Later official runs

After review and authorization, pass exactly one manifest task ID and configuration per Harbor invocation. The adapter pins Pi 1.8.0 and requires `ROUTED_EVAL_ARMED=yes`, a verified freeze file supplied by `ROUTED_EVAL_FROZEN_FILE`, and an operator-defined `ROUTED_EVAL_SCOPE_CLASS`. Supply secrets via environment and the exact attested free model keys through `ROUTED_FREE_MODELS`. Keep any trusted working-tree export, artifact allowlist or command manifest fixed before examining held-out outcomes. If a container exposes Git history, protected paths, symlinked dependencies or a working directory outside approved scope, verify the trusted export and handback before attempting the task. The adapter requires a compliant working tree and leaves task checkout history untouched.

```bash
# Create this directory once outside every task workspace and reuse it for all 15 trials.
export ROUTED_EVAL_QUOTA_HOST_DIR="$(mktemp -d /tmp/routed-eval-quota-XXXXXXXX)"
export ROUTED_EVAL_MOUNTS="$(python3 -c 'import json,sys; print(json.dumps([dict(type="bind",source=sys.argv[1],target="/tmp/routed-eval-quota")]))' "$ROUTED_EVAL_QUOTA_HOST_DIR")"
# Prints the 15 commands for later authorized execution.
node evaluation/heldout-matrix.mjs
```

The generated commands declare the exact inference host for each pinned route and both hosts for Best. Harbor cannot automatically infer endpoints selected inside the custom agent.

1. Preflight the Google no-billing project and the exact NVIDIA Build free endpoint. Confirm model-specific NVIDIA limits before freezing. Check dashboards before every trial and keep one serial run active. Reserve headroom for Best to use either provider. Keep credentials out of manifests.
2. The shared local quota ledger coordinates all three configurations and parent/child sessions. Google uses 15 RPM, a 200,000 input TPM pacing target below the 250,000 ceiling, and a conservative rolling 24-hour 500-call limit. NVIDIA uses the confirmed model-specific limits from the freeze. Input reservations use 120% of the context estimate plus 1,024 tokens and reconcile against provider-reported prompt tokens. Unreported usage retains its reservation. The ledger tracks only requests routed through this mount, so account usage outside the launcher still requires dashboard checks. Reuse the same directory across trials and restarts. A missing, busy or invalid ledger fails closed.
3. Pacing can wait twice for a combined maximum of 60 seconds before a new dispatch. HTTP 429 records the longer reported delay and distinguishes daily, minute-level, and unclassified throttling. Daily and unclassified throttle states stop the affected route while active. A failed inference is never replayed automatically. Keep trial order serial and keep `ROUTED_TRIAL_CALL_LIMIT` and artifact and command controls fixed within the reviewed evaluation plan. [Saved quota evidence](../runs/model-validation-JxC5LGwT/calls.jsonl).
4. Deduct validation calls and other account usage first. Split the remaining NVIDIA capacity between the five A trials and a Best reserve before allocating per-trial calls. Split Google capacity between the five B trials and Best. Trial lengths and NVIDIA daily capacity are unknown, so record an incomplete matrix if quotas or the deadline prevent completion.
5. Preserve each official verifier result, version/configuration, routing JSONL and parent/child calls. `node evaluation/link-verifier.mjs TRIAL_RESULT ROUTING_JSONL DESTINATION` links one Harbor trial's reward to the routed session in a new file. The trial totals already include child calls once. Keep billed totals, commercial estimates and unknown fields separate.
