#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
repo=$(pwd -P)
target=${1:-offline}
mode=${2:-smoke}
case "$target" in
  offline) network=(--network none); credentials=(); output=() ;;
  google|openrouter|google-interactions|google-flash-lite|nvidia-kimi|nvidia-lightning)
    : "${ROUTED_FREE_TIER_CONFIRMED:?Set yes only after checking the exact free route and no billable fallback}"
    test "$ROUTED_FREE_TIER_CONFIRMED" = yes
    if [[ "$target" == openrouter ]]; then
      : "${OPENROUTER_API_KEY:?Supply OPENROUTER_API_KEY securely}"
      credentials=(--env OPENROUTER_API_KEY)
    elif [[ "$target" == nvidia-kimi || "$target" == nvidia-lightning ]]; then
      : "${NVIDIA_API_KEY:?Supply the NVIDIA Build free-endpoint key securely}"
      credentials=(--env NVIDIA_API_KEY)
    else
      : "${GEMINI_API_KEY:?Supply GEMINI_API_KEY from a free-tier project with no billing}"
      credentials=(--env GEMINI_API_KEY)
    fi
    network=()
    mkdir -p "$repo/runs"
    evidence=$(mktemp -d "$repo/runs/model-validation-XXXXXXXX")
    output=(--mount "type=bind,src=$evidence,dst=/evidence")
    printf 'Evidence directory: %s\n' "$evidence"
    ;;
  *) printf 'Use offline, google, openrouter, google-interactions, google-flash-lite, nvidia-kimi or nvidia-lightning.\n' >&2; exit 2 ;;
esac
case "$mode" in smoke|coding) ;; *) printf 'Use smoke or coding.\n' >&2; exit 2 ;; esac
container="routed-validation-$(cat /proc/sys/kernel/random/uuid)"
trap 'docker rm -f "$container" >/dev/null 2>&1 || true' EXIT
timeout --signal=TERM --kill-after=10s 480s docker run --rm --name "$container" \
  --user "$(id -u):$(id -g)" --read-only --cap-drop ALL --security-opt no-new-privileges \
  --tmpfs /tmp:rw,nosuid,nodev,size=256m \
  --mount "type=bind,src=$repo/extensions,dst=/source/extensions,readonly" \
  --mount "type=bind,src=$repo/tests,dst=/source/tests,readonly" \
  --mount "type=bind,src=$repo/policy,dst=/source/policy,readonly" \
  "${output[@]}" "${network[@]}" "${credentials[@]}" \
  --env ROUTED_FREE_TIER_CONFIRMED --env ROUTED_NVIDIA_RPM --env ROUTED_NVIDIA_RPD --env PI_CODING_AGENT_DIR=/tmp/pi-agent \
  --workdir /tmp --entrypoint node routed-harness-pi:1.8.0 \
  /source/tests/validate-model.mjs "$target" "$mode"
