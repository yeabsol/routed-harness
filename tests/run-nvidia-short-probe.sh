#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
repo=$(pwd -P)
target=${1:?Specify kimi or lightning}
case "$target" in kimi|lightning) ;; *) exit 2 ;; esac
case "${2:-live}" in
  offline) args=(--network none); mode=offline ;;
  live)
    test "${ROUTED_FREE_TIER_CONFIRMED:-}" = yes || { echo 'Confirm the exact free route first.' >&2; exit 2; }
    : "${NVIDIA_API_KEY:?Export the approved free NVIDIA key securely}"
    evidence=$(mktemp -d "$repo/runs/$target-probe-XXXXXXXX")
    printf 'Evidence directory: %s\n' "$evidence"
    args=(--env NVIDIA_API_KEY --env ROUTED_FREE_TIER_CONFIRMED --mount "type=bind,src=$evidence,dst=/evidence")
    mode=live ;;
  *) exit 2 ;;
esac
docker run --rm --user "$(id -u):$(id -g)" --read-only --cap-drop ALL --security-opt no-new-privileges \
  --tmpfs /tmp:rw,nosuid,nodev,size=128m "${args[@]}" \
  --mount "type=bind,src=$repo/extensions,dst=/source/extensions,readonly" \
  --mount "type=bind,src=$repo/tests,dst=/source/tests,readonly" --workdir /tmp \
  --entrypoint node routed-harness-pi:1.8.0 /source/tests/nvidia-short-probe.mjs "$mode" "$target" "${3:-}"
