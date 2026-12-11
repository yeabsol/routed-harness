#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
repo=$(pwd -P)

if (($# == 0)); then set -- google-flash-lite nvidia-lightning; fi
for target in "$@"; do
  for mode in smoke coding; do
    docker run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges \
      --user "$(id -u):$(id -g)" --tmpfs /tmp:rw,nosuid,nodev,size=256m --tmpfs /evidence:rw,nosuid,nodev,size=64m \
      --mount "type=bind,src=$repo/extensions,dst=/source/extensions,readonly" \
      --mount "type=bind,src=$repo/tests,dst=/source/tests,readonly" \
      --mount "type=bind,src=$repo/policy,dst=/source/policy,readonly" \
      --env GEMINI_API_KEY=offline-placeholder-not-a-key --env NVIDIA_API_KEY=offline-placeholder-not-a-key \
      --env PI_CODING_AGENT_DIR=/tmp/pi-agent --env ROUTED_FREE_TIER_CONFIRMED=yes \
      --workdir /tmp --entrypoint sh routed-harness-pi:1.8.0 -ec '
        export ROUTED_CANDIDATE_REGRESSION=yes PI_OFFLINE=1
        node /source/tests/validate-model.mjs "$1" "$2"
        node --input-type=module -e '"'"'import assert from "node:assert/strict";
          import {readFileSync} from "node:fs"; const e=JSON.parse(readFileSync("/evidence/verification.json"));
          assert.equal(e.passed,true); assert.equal(e.synthetic,true); assert.equal(e.openingProviderInputTokens,34000);
          assert.equal(e.requestLimit,e.mode === "coding" && e.model !== "moonshotai/kimi-k3.1-pro" ? 20 : 8);
          assert.equal(e.actualBilledTotal,null); assert.equal(e.referenceUsdEstimate,null);
          assert(e.observed.every(c=>c.read===null&&c.write===null&&c.output===24));
          console.log("OFFLINE SYNTHETIC PASS",e.provider,e.model,e.mode,e.calls,"calls, cache and billing absent");'"'"'
      ' runner "$target" "$mode"
  done
done
