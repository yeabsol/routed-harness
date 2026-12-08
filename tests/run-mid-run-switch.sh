#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${GROQ_API_KEY:?Supply GROQ_API_KEY in the calling shell}"
: "${OPENROUTER_API_KEY:?Supply OPENROUTER_API_KEY in the calling shell}"
cd "$(dirname "$0")/.."
repo=$(pwd -P)
mkdir -p "$repo/runs"
run_dir=$(mktemp -d "$repo/runs/foundation-XXXXXXXX")
nonce=$(cat /proc/sys/kernel/random/uuid)
printf '%s\n' "$nonce" > "$run_dir/nonce.txt"
printf 'Evidence directory: %s\n' "$run_dir"

# Only source/test files are mounted read-only. No host home, auth files or Docker socket.
# API-key values are inherited by name, never written into command arguments or files.
timeout --signal=TERM --kill-after=10s 240s docker run --rm \
  --name "routed-foundation-$nonce" \
  --user "$(id -u):$(id -g)" \
  --read-only --cap-drop ALL --security-opt no-new-privileges \
  --tmpfs /tmp:rw,nosuid,nodev,size=128m \
  --mount "type=bind,src=$repo/extensions,dst=/source/extensions,readonly" \
  --mount "type=bind,src=$repo/tests,dst=/source/tests,readonly" \
  --mount "type=bind,src=$run_dir,dst=/evidence" \
  --env GROQ_API_KEY --env OPENROUTER_API_KEY \
  --env PI_CODING_AGENT_DIR=/tmp/pi-agent --env ROUTED_TRACE=/evidence/calls.jsonl \
  --workdir /tmp --entrypoint sh routed-harness-pi:1.8.0 -c '
    set -eu
    test "$(pi --version)" = "1.8.0"
    mkdir -p /tmp/pi-agent
    printf "%s\n" "{\"retry\":{\"enabled\":false,\"provider\":{\"maxRetries\":0}}}" > /tmp/pi-agent/settings.json
    exec pi --offline --no-extensions --no-skills --no-prompt-templates --no-themes \
      --no-context-files --no-mcp --no-tools \
      --session-dir /evidence/sessions --mode json --print \
      --provider groq --model openai/gpt-oss-20b --thinking low \
      --extension /source/tests/mid-run-switch.ts "$1"
  ' sh "This is a two-response session-continuity test. If there is no earlier assistant response, reply exactly: FOUNDATION_FIRST $nonce. If there is already an assistant response, reply exactly: FOUNDATION_SECOND $nonce. Do not call tools or add any other text." \
  > "$run_dir/pi-events.jsonl" 2> "$run_dir/stderr.log" &
test_pid=$!
# timeout may stop the client without removing its container; clean up on every exit.
trap 'docker rm -f "routed-foundation-$nonce" >/dev/null 2>&1 || true' EXIT
if ! wait "$test_pid"; then
  printf 'Pi/Docker failed or timed out. Inspect %s; no PASS recorded.\n' "$run_dir" >&2
  exit 1
fi
docker run --rm --network none --read-only --cap-drop ALL \
  --user "$(id -u):$(id -g)" \
  --security-opt no-new-privileges \
  --mount "type=bind,src=$repo/tests,dst=/tests,readonly" \
  --mount "type=bind,src=$run_dir,dst=/evidence,readonly" \
  --entrypoint node routed-harness-pi:1.8.0 \
  /tests/verify-switch.mjs /evidence/calls.jsonl "$nonce" \
  | tee "$run_dir/verification.txt"
