# SWE-rebench evaluation launch and quota plan

Deadline is **December 12, 2026 at 23:00 EAT** (20:00 UTC). The official evaluation used the frozen task inventory in [HELDOUT.md](../HELDOUT.md) and recorded all 15 attempts, including two invalid outcomes. Preserve the original attempts and shared quota ledger. [Recovery record](RECOVERY.md) · [Results](../RESULTS.md)

| Configuration | Trusted control | Official trials |
| --- | --- | ---: |
| A | Google AI Studio Gemini 3.1 Flash-Lite, pinned at high effort | 5 |
| B | NVIDIA NIM Nemotron 3.5 Lightning, pinned with endpoint-default reasoning | 5 |
| Best | Rules engine selected before seeing held-out outcomes, with same-session routing and bounded child delegation | 5 |

Use the official Harbor verifier and an independent trial for each task and configuration. A and B have one allowed model and effort, with child delegation disabled. A pinned route can stop if policy requires a higher tier or the workspace cannot be authorized. The conditional freeze uses all four live verdicts and the confirmed free routes. [Frozen configuration](../runs/flash-lite-lightning-frozen.json) · [Operator attestation](free-route-attestation.json).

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

Use the same predeclared workspace scope across the three arms. `routine` requires a reviewed routine workspace. Sensitive work requires `sensitive`, and the Tier 1 baseline can fail the sensitive floor by design. The file-tool launcher blocks access to `.git` and leaves it in place for verification. Keep command and artifact controls fixed before examining outcomes. The serial launcher checks or creates the identical freeze offline, seeds one shared quota mount, generates the 15 commands, and executes Best, B, A in that order. [Freeze and tariff details](FLASH_LITE_LIGHTNING.md).

```bash
source "$HOME/.venvs/harbor/bin/activate"
[[ -n ${GEMINI_API_KEY:-} ]] || { read -rsp 'Google free API key: ' GEMINI_API_KEY; printf '\n'; }
[[ -n ${NVIDIA_API_KEY:-} ]] || { read -rsp 'NVIDIA Build free API key: ' NVIDIA_API_KEY; printf '\n'; }
read -rp 'Predeclared scope (routine or sensitive): ' ROUTED_EVAL_SCOPE_CLASS
export GEMINI_API_KEY NVIDIA_API_KEY ROUTED_EVAL_SCOPE_CLASS
export ROUTED_NVIDIA_RPM=10 ROUTED_NVIDIA_RPD=500 ROUTED_TRIAL_CALL_LIMIT=60
export ROUTED_NVIDIA_QUOTA_MODE=local-ceilings ROUTED_ALTERNATIVE_BILLING_CONFIRMED=yes ROUTED_ENGINE=rules
ROUTED_EVAL_ARMED=yes bash evaluation/run-heldout-serial.sh
```

The generated commands declare the exact inference host for each pinned route and both hosts for Best. Harbor cannot automatically infer endpoints selected inside the custom agent.

1. Google uses 15 RPM, 200,000 input TPM local pacing below the confirmed 250,000 TPM, and 500 RPD anchored to the operator-confirmed **11 AM EAT (08:00 UTC)** reset. NVIDIA's 10 RPM and 500 per rolling 24 hours are local ceilings. The launcher seeds known validation traffic and pessimistically debits undated NVIDIA probes at launch. Traffic outside this workspace only appears in the account dashboard. Keep other workloads off these routes during evaluation.
2. Five Best trials run first, reserving as many as 300 calls against either provider. The 60-request ceiling includes child calls and remains the same across all arms. NVIDIA-only B follows, then Google-only A. At freeze verification the seed counted 13 Google and 35 NVIDIA attempts, leaving 487 Google calls in the current daily window and 465 NVIDIA calls under the local ceiling before any other usage. A provider could face 600 requests if all Best traffic goes to it. At full baseline and Best ceilings, completing all 15 in the current windows would require 135–187 Best calls to use Google and the rest to use NVIDIA. Lower demand, expiring NVIDIA reservations, or a fresh Google window can improve capacity. Google resets at 11 AM EAT on December 12. NVIDIA's actual allowance and the run times remain unknown, so 15 completed trials are feasible but unguaranteed before the 23:00 EAT deadline.
3. Pacing waits at most 60 seconds before a new dispatch. Provider 429s retain throttle provenance and delay. NVIDIA local ceiling stops are separately labeled. The wrapper stops before another trial on an active provider throttle, exhausted daily allowance or provider-reported charge. After the relevant cooldown or reset, inspect `runs/.heldout-quota/attempted.log` and the artifacts, reuse the same quota mount, and run only unattempted commands from `runs/heldout-launch.sh`. Record an incomplete matrix if quota or deadline prevents finishing.
4. Preserve every Harbor verifier result and routing receipt. The linker associates the official reward with its corresponding session. Billed totals stay separate from commercial estimates.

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

## Reproduce one arm over the frozen list

For a fresh reviewer reproduction, use an isolated checkout, the pinned Harbor environment and the same free-route and scope settings. Prepare the frozen file and shared quota mount as in the [serial launcher](run-heldout-serial.sh), including the initial ledger seed. Keep the operator's `ROUTED_EVAL_FROZEN_FILE`, `ROUTED_EVAL_QUOTA_HOST_DIR`, `ROUTED_EVAL_MOUNTS` and `ROUTED_FREE_MODELS` exports. This command is for independent reproduction after the official evaluation. The lock and progress check reject work in a checkout whose matrix has started.

```bash
MODE=Best ROUTED_EVAL_ARMED=yes bash -euo pipefail <<'BASH'
test "${ROUTED_EVAL_ARMED:?}" = yes
case "${MODE:?}" in A|B|Best) ;; *) exit 2 ;; esac
[[ $(harbor --version) == *0.28.0* ]]
: "${GEMINI_API_KEY:?}" "${NVIDIA_API_KEY:?}" "${ROUTED_EVAL_SCOPE_CLASS:?}"
: "${ROUTED_EVAL_FROZEN_FILE:?}" "${ROUTED_EVAL_QUOTA_HOST_DIR:?}" "${ROUTED_EVAL_MOUNTS:?}" "${ROUTED_FREE_MODELS:?}"
umask 077
exec 9>"$ROUTED_EVAL_QUOTA_HOST_DIR/launcher.lock"
flock -n 9
progress="$ROUTED_EVAL_QUOTA_HOST_DIR/attempted.log"
ledger="$ROUTED_EVAL_QUOTA_HOST_DIR/quota.json"
test ! -s "$progress"
test -f "$ledger"
matrix=$(node evaluation/heldout-matrix.mjs)
mapfile -t trials < <(printf '%s\n' "$matrix" | grep -F -- "--ak evaluation_mode=$MODE ")
test "${#trials[@]}" -eq 5
for index in "${!trials[@]}"; do
  python3 -I evaluation/serial-quota.py check "$ledger" "$ROUTED_EVAL_FROZEN_FILE"
  printf '%s\t%s\n' "$((index + 1))" "${trials[index]}" >> "$progress"
  bash -ec "${trials[index]}"
done
BASH
```
