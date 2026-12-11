# SWE-rebench evaluation launch and quota plan

Deadline is **December 12, 2026 at 23:00 EAT** (20:00 UTC). The task inventory for later evaluation is [HELDOUT.md](../HELDOUT.md). No held-out task has been opened, downloaded or run by this preparation.

| Configuration | Trusted control | Official trials |
| --- | --- | ---: |
| A | Google AI Studio Gemini 3.1 Flash-Lite, pinned at high effort | 5 |
| B | NVIDIA NIM Nemotron 3.5 Lightning, pinned with endpoint-default reasoning | 5 |
| Best | Rules engine selected before seeing held-out outcomes, with same-session routing and bounded child delegation | 5 |

Use the official Harbor verifier and an independent trial for each task and configuration. A and B have one allowed model and effort, with child delegation disabled. A pinned route can stop if policy requires a higher tier or the workspace cannot be authorized. All four live verdicts passed. Account confirmation and freeze remain before evaluation. [Configuration and freeze steps](FLASH_LITE_LIGHTNING.md).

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

The fixture invokes Pi 1.8.0 in the pinned local image with no internet and synthetic providers. The final-pair Docker fixture passed in A, B and Best and persisted eleven reservations across both providers. The final-pair Harbor 0.28.0 Best run returned verifier reward `1.0`, zero exceptions, one completed child subtask and five shared quota reservations. [Final-pair Harbor summary](../runs/harbor-offline-fixture/final-pair-summary.json) · [Linked decisions, usage, receipt and verifier reward](../runs/harbor-offline-fixture/final-pair-linked.jsonl).

## Later official runs

After freezing, use the same trusted scope for each task in all three arms. `routine` is for a reviewed routine workspace. Sensitive work requires `sensitive`, and the Tier 1 baseline can fail the sensitive floor by design. The file-tool launcher blocks access to `.git` and leaves it in place for Harbor's verifier. Operator-approved command manifests still require a separate compliant workspace; use the same command controls for every arm. Keep the artifact allowlist fixed before examining outcomes. Supply both existing free-route API keys via the environment. [Freeze command](FLASH_LITE_LIGHTNING.md).

```bash
export ROUTED_EVAL_FROZEN_FILE="$PWD/runs/flash-lite-lightning-frozen.json"
test -s "$ROUTED_EVAL_FROZEN_FILE"
export ROUTED_FREE_MODELS='google/gemini-3.1-flash-lite,nvidia/nvidia/nemotron-3.5-lightning-30b-a3b'
read -rp 'Predeclared scope (routine or sensitive): ' ROUTED_EVAL_SCOPE_CLASS
case "$ROUTED_EVAL_SCOPE_CLASS" in routine|sensitive) ;; *) return 1 2>/dev/null || exit 1 ;; esac
export ROUTED_EVAL_SCOPE_CLASS
# Create once. Reuse this directory across all trials and restarts.
export ROUTED_EVAL_QUOTA_HOST_DIR="$(mktemp -d /tmp/routed-eval-quota-XXXXXXXX)"
export ROUTED_EVAL_MOUNTS="$(python3 -c 'import json,sys; print(json.dumps([dict(type="bind",source=sys.argv[1],target="/tmp/routed-eval-quota")]))' "$ROUTED_EVAL_QUOTA_HOST_DIR")"
docker run --rm --network none --mount "type=bind,src=$PWD,dst=/source,readonly" --workdir /source \
  --entrypoint node routed-harness-pi:1.8.0 evaluation/heldout-matrix.mjs > runs/heldout-launch.sh
# Review the 15 emitted commands, then run serially after authorization.
ROUTED_EVAL_ARMED=yes bash -e runs/heldout-launch.sh
```

The generated commands declare the exact inference host for each pinned route and both hosts for Best. Harbor cannot automatically infer endpoints selected inside the custom agent.

1. Preflight the Google no-billing project and the exact NVIDIA Build free endpoint. Confirm model-specific NVIDIA limits before freezing. Check dashboards before every trial and keep one serial run active. Reserve headroom for Best to use either provider. Keep credentials out of manifests.
2. The shared local quota ledger coordinates all three configurations and parent/child sessions. Google uses 15 RPM, a 200,000 input TPM pacing target below the 250,000 ceiling, and a conservative rolling 24-hour 500-call limit. NVIDIA uses the confirmed model-specific limits from the freeze. Input reservations use 120% of the context estimate plus 1,024 tokens and reconcile against provider-reported prompt tokens. Unreported usage retains its reservation. The ledger tracks only requests routed through this mount, so account usage outside the launcher still requires dashboard checks. Reuse the same directory across trials and restarts. A missing, busy or invalid ledger fails closed.
3. Pacing can wait twice for a combined maximum of 60 seconds before a new dispatch. HTTP 429 records the longer reported delay and distinguishes daily, minute-level, and unclassified throttling. Daily and unclassified throttle states stop the affected route while active. A failed inference is never replayed automatically. The frozen per-trial ceiling applies equally to all arms and includes child calls. [Saved quota evidence](../runs/model-validation-JxC5LGwT/calls.jsonl).
4. Deduct validation calls and other account usage first. Reserve NVIDIA capacity for five B trials plus Best, and Google capacity for five A trials plus Best. Record an incomplete matrix if quotas or the deadline prevent completion. If a launcher error stops the shell, preserve the artifacts and resume at the next unexecuted command only after checking the shared ledger and account usage.
5. Preserve each official verifier result, version/configuration, routing JSONL and parent/child calls. `node evaluation/link-verifier.mjs TRIAL_RESULT ROUTING_JSONL DESTINATION` links one Harbor trial's reward to the routed session in a new file. The trial totals already include child calls once. Keep billed totals, commercial estimates and unknown fields separate.

```bash
shopt -s nullglob
mkdir -p traces
for result in runs/heldout/*/*/result.json; do
  for route in "${result%/result.json}"/agent/pi/routing-*.jsonl; do
    output="traces/${route##*/}"
    test -e "$output" || node evaluation/link-verifier.mjs "$result" "$route" "$output"
  done
done
```
