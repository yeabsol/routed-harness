#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
repo=$(pwd -P)

docker run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges \
  --user "$(id -u):$(id -g)" --tmpfs /tmp:rw,nosuid,nodev,size=384m \
  --mount "type=bind,src=$repo/extensions,dst=/source/extensions,readonly" \
  --mount "type=bind,src=$repo/policy,dst=/source/policy,readonly" \
  --mount "type=bind,src=$repo/tests,dst=/source/tests,readonly" \
  --mount "type=bind,src=$repo/evaluation,dst=/source/evaluation,readonly" \
  --mount "type=bind,src=$repo/HELDOUT.md,dst=/source/HELDOUT.md,readonly" \
  --mount "type=bind,src=$repo/runs,dst=/source/runs,readonly" \
  --env PI_OFFLINE=1 --env PI_CODING_AGENT_DIR=/tmp/pi-agent \
  --env ROUTED_REQUIRE_VALIDATION_EVIDENCE \
  --workdir /tmp --entrypoint sh routed-harness-pi:1.8.0 -ec '
    pi --version
    node /source/tests/routing-economics.mjs
    node /source/tests/routing-acceptance.mjs
    node /source/tests/routing-subtask.mjs
    node /source/tests/routing-quota.mjs
    node /source/tests/routing-lightning.mjs
    if test -f /source/tests/routing-alternative.mjs; then node /source/tests/routing-alternative.mjs; fi
    node /source/tests/continuation-regression.mjs
    node /source/tests/validate-model.mjs offline smoke
    node /source/tests/routing-workspace.mjs
    node /source/tests/routing-file-errors.mjs
    python3 -I -B /source/tests/corrected-best-launch.py
    python3 -I -B /source/tests/routing-workspace-classification.py
    stock=/usr/local/lib/node_modules/@earendil-works/pi-coding-agent
    cp -a "$stock" /tmp/pi-coding-agent-patched
    patched=/tmp/pi-coding-agent-patched
    node /source/evaluation/patch-google-adapter.mjs "$patched"
    node /source/evaluation/patch-google-adapter.mjs --check "$patched"
    node /source/tests/routing-google-compat.mjs "$patched" "$stock"
    node /source/evaluation/patch-google-adapter.mjs "$patched"
    printf "\\n" >> "$patched/node_modules/@earendil-works/pi-ai/dist/api/google-shared.js"
    if node /source/evaluation/patch-google-adapter.mjs --check "$patched" > /tmp/patch-tamper.log 2>&1; then
      echo "Modified adapter passed verification" >&2
      exit 1
    fi
    grep -q "does not match expected hashes" /tmp/patch-tamper.log
    echo "PASS patched adapter verification rejects tampering"
  '
