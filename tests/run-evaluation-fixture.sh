#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
repo=$(pwd -P)
docker run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges \
  --user "$(id -u):$(id -g)" --tmpfs /tmp:rw,nosuid,nodev,size=256m \
  --mount "type=bind,src=$repo/extensions,dst=/source/extensions,readonly" \
  --mount "type=bind,src=$repo/policy,dst=/source/policy,readonly" \
  --mount "type=bind,src=$repo/evaluation,dst=/source/evaluation,readonly" \
  --mount "type=bind,src=$repo/tests/harbor-fixture,dst=/source/fixture,readonly" \
  --workdir /tmp --entrypoint sh routed-harness-pi:1.8.0 -ec '
    export ROUTED_EVAL_FIXTURE=yes ROUTED_SCOPE_CLASS=routine
    export GEMINI_API_KEY=offline-placeholder-not-a-key OPENROUTER_API_KEY=offline-placeholder-not-a-key
    export ROUTED_FREE_MODELS=google/gemini-4-hydrogen,openrouter/nvidia/nemotron-3-ultra-550b-a55b:free
    export ROUTED_SUBTASK_ARTIFACTS_FILE=/tmp/artifacts.json
    printf "[\"reference.txt\"]\n" > "$ROUTED_SUBTASK_ARTIFACTS_FILE"
    for mode in A B Best; do
      mkdir "/tmp/fixture-$mode"
      cd "/tmp/fixture-$mode"
      printf "blue\n" > reference.txt
      node --import /source/fixture/mock-provider.mjs /source/evaluation/pi-trial.mjs "$mode" /source/fixture/instruction.md "/tmp/sessions-$mode"
      test "$(cat answer.txt)" = blue
      if test "$mode" = Best; then grep -q "subtask_end" /tmp/sessions-Best/*.jsonl; fi
      routing=$(find /tmp -maxdepth 1 -name "routing-*.jsonl" -print | while IFS= read -r item; do
        if grep -q "\"mode\":\"$mode\"" "$item"; then echo "$item"; fi
      done)
      test -f "$routing"
      grep -q "\"type\":\"policy_decision\"" "$routing"
      grep -q "\"type\":\"usage\"" "$routing"
      grep -q "\"type\":\"trial_usage\"" "$routing"
      printf "{\"id\":\"fixture-%s\",\"trial_name\":\"color-%s\",\"task_name\":\"color\",\"reward_valid\":true,\"verifier_result\":{\"rewards\":{\"reward\":1}}}\n" "$mode" "$mode" > /tmp/fixture-verdict.json
      node /source/evaluation/link-verifier.mjs /tmp/fixture-verdict.json "$routing" "/tmp/linked-$mode.jsonl"
      grep -q "\"type\":\"verifier_outcome\"" "/tmp/linked-$mode.jsonl"
      echo "PASS $mode evaluation launcher and unrelated fixture verifier"
    done
  '
