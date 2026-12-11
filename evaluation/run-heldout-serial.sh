#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
: "${GEMINI_API_KEY:?Export your free Google API key}"
: "${NVIDIA_API_KEY:?Export your free NVIDIA Build API key}"
: "${ROUTED_EVAL_SCOPE_CLASS:?Choose the predeclared workspace classification}"
: "${ROUTED_EVAL_ARMED:?Set yes to authorize the official launch}"
test "$ROUTED_EVAL_ARMED" = yes
case "$ROUTED_EVAL_SCOPE_CLASS" in routine|sensitive) ;; *) exit 2 ;; esac
[[ $(harbor --version) == *0.28.0* ]]

export ROUTED_EVAL_FROZEN_FILE="$PWD/runs/flash-lite-lightning-frozen.json"
export ROUTED_FREE_MODELS='google/gemini-3.1-flash-lite,nvidia/nvidia/nemotron-3.5-lightning-30b-a3b'
export ROUTED_EVAL_QUOTA_HOST_DIR="$PWD/runs/.heldout-quota"
mkdir -p "$ROUTED_EVAL_QUOTA_HOST_DIR"
exec 9>"$ROUTED_EVAL_QUOTA_HOST_DIR/launcher.lock"
flock -n 9
progress="$ROUTED_EVAL_QUOTA_HOST_DIR/attempted.log"
if [[ -s "$progress" ]]; then
  printf 'A matrix was already started. Use the existing command list and quota mount to resume without replaying trials.\n' >&2
  exit 1
fi
docker run --rm --network none --user "$(id -u):$(id -g)" \
  --mount "type=bind,src=$PWD,dst=/source" --workdir /source \
  --env ROUTED_ALTERNATIVE_BILLING_CONFIRMED --env ROUTED_NVIDIA_QUOTA_MODE \
  --env ROUTED_NVIDIA_RPM --env ROUTED_NVIDIA_RPD --env ROUTED_TRIAL_CALL_LIMIT --env ROUTED_ENGINE \
  --entrypoint node routed-harness-pi:1.8.0 evaluation/freeze-alternative.mjs --lightning \
  runs/flash-lite-lightning-frozen.json runs/model-validation-0vMETbU4 runs/model-validation-2bu7JUQg \
  runs/model-validation-eVzTrbBp runs/model-validation-2ZB9xzPm

export ROUTED_EVAL_MOUNTS="$(python3 -c 'import json,sys; print(json.dumps([dict(type="bind",source=sys.argv[1],target="/tmp/routed-eval-quota")]))' "$ROUTED_EVAL_QUOTA_HOST_DIR")"
ledger="$ROUTED_EVAL_QUOTA_HOST_DIR/quota.json"
python3 -I "$PWD/evaluation/serial-quota.py" seed "$ledger" "$ROUTED_EVAL_FROZEN_FILE"
docker run --rm --network none --mount "type=bind,src=$PWD,dst=/source,readonly" --workdir /source \
  --entrypoint node routed-harness-pi:1.8.0 evaluation/heldout-matrix.mjs > runs/heldout-launch.sh
mapfile -t trials < runs/heldout-launch.sh
test "${#trials[@]}" -eq 15

for index in "${!trials[@]}"; do
  python3 -I "$PWD/evaluation/serial-quota.py" check "$ledger" "$ROUTED_EVAL_FROZEN_FILE"
  printf '%s\t%s\n' "$((index + 1))" "${trials[index]}" | tee -a "$progress"
  bash -ec "${trials[index]}"
done
