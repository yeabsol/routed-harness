# Flash-Lite and Lightning candidate

The [latest Kimi probe](../runs/kimi-probe-70iJFUBb/probe.json) sent one 237-byte request and timed out after 55,685 ms without an HTTP status. Kimi testing ended there. The historical policies and run evidence are preserved.

The [evaluation configuration](flash-lite-lightning.candidate.json) assigns validated tier-2 Flash-Lite to A and validated tier-1 Lightning to B. Best uses the rules engine. All four live verdicts are available. The [policy](../policy/routing.flash-lite-lightning.v1.json) requires account confirmation and a freeze before official Harbor execution.

| Route | Commercial input | Commercial output | Commercial cache read |
| --- | ---: | ---: | ---: |
| A · `gemini-3.1-flash-lite` | $0.25 | $1.50 | $0.025 |
| B · `nvidia/nemotron-3.5-lightning-30b-a3b` | $0.05 | $0.20 | $0.01 |

Prices are USD per million tokens. Input and output ratios are 5× and 7.5×. Lightning's rates are the Fireworks commercial reference. NVIDIA Build's free endpoint is the evaluation route. Lightning reported cache reads in validation. NVIDIA cache lifetime, cache-write pricing and actual billed totals remain unknown. [Google pricing](https://aistudio.google.com/docs/pricing#gemini-3.1-flash-lite) · [Fireworks pricing](https://fireworks.ai/models/fireworks/nemotron-lightning-3p5-30b-a3b).

The December 10 Terminal-Bench 4.1 snapshot shows the same rounded score for both thinking variants under Mini-SWE-Agent. Flash-Lite completed the controlled coding fixture in six requests. Lightning completed it in eleven after two capped attempts, with different tool exposure and request headroom. This supports preferring Flash-Lite as an operational escalation route pending a controlled comparison. Neither the fixture data, the independent benchmark nor prices establish a coding-quality ordering for these exact routes. [Artificial Analysis benchmark](https://artificialanalysis.ai/evaluations/terminalbench-4-1) · [Leaderboard snapshot](https://atlas.village.dev/benchmarks/terminal-bench-4-1-artificial-analysis) · [Flash-Lite coding evidence](../runs/model-validation-2ZB9xzPm/verification.json).

NVIDIA advertises a free endpoint, a 1M context window, tool calling and reasoning. Its sample enables thinking with `chat_template_kwargs.enable_thinking` and uses the optional `reasoning_budget`. Lightning runs at endpoint defaults. The live traces verified SSE, tool roundtrips and usage reporting. [NVIDIA Build](https://build.nvidia.com/nvidia/nemotron-3.5-lightning-30b-a3b) · [API reference](https://build.nvidia.com/nvidia/nemotron-3.5-lightning-30b-a3b/apireference).

The [initial Lightning probe](../runs/lightning-probe-u75CXqjn/probe.json) received HTTP 200, the expected model ID and streamed usage in 1,377 ms. Completion usage reached the configured `max_tokens: 64`. The saved probe did not retain a provider finish reason or Pi stop reason, so token exhaustion is the leading explanation. The corrected probe requests up to 1,024 output tokens and records both reasons. It still requires a completed stream with visible text.

The [corrected live probe](../runs/lightning-probe-jp1LSGKg/probe.json) completed with both stop reasons `stop` and 130 total tokens. [Live smoke](../runs/model-validation-0vMETbU4/verification.json) passed with 34,621 opening input tokens. The two eight-request coding failures preceded the passing 20-request protocol. The [successful coding run](../runs/model-validation-2bu7JUQg/verification.json) paused 32.824 seconds before request nine, completed with a normal `stop` on request eleven, and passed all five external tests. It reported 34,503 opening input tokens, 393,069 total prompt tokens, 346,368 cache-read tokens and 2,692 completion tokens. Cache writes and provider-billed cost were absent. The commercial estimate remains unknown. [Call trace](../runs/model-validation-2bu7JUQg/calls.jsonl) · [Coding tests](../runs/model-validation-2bu7JUQg/coding-tests.txt) · [Failure record](../FAILURES.md).

Flash-Lite's existing coding verdict remains valid for the freeze gate because it passed under the tighter cap with the same completion and correctness checks. Its preflight usage and elapsed time are unsuitable for comparing against a Lightning run with different tool exposure and request headroom.

The operator confirmed the free Google and NVIDIA routes and reported no known charges. NVIDIA's model-specific RPM, daily cap, remaining allowance, reset and token rate are undisclosed. The conditional freeze records these fields as unknown and uses local ceilings of 10 RPM and 500 requests per rolling 24 hours. The source is an operator attestation and provider-billed telemetry remains unknown. The challenge brief and final rubric do not prescribe verified numeric NVIDIA quotas as a freeze condition. [Operator attestation](free-route-attestation.json).

```bash
export ROUTED_NVIDIA_RPM=10 ROUTED_NVIDIA_RPD=500 ROUTED_TRIAL_CALL_LIMIT=60
export ROUTED_ALTERNATIVE_BILLING_CONFIRMED=yes ROUTED_NVIDIA_QUOTA_MODE=local-ceilings ROUTED_ENGINE=rules
docker run --rm --network none --user "$(id -u):$(id -g)" \
  --mount "type=bind,src=$PWD,dst=/source" --workdir /source \
  --env ROUTED_ALTERNATIVE_BILLING_CONFIRMED --env ROUTED_NVIDIA_RPM --env ROUTED_NVIDIA_RPD \
  --env ROUTED_TRIAL_CALL_LIMIT --env ROUTED_NVIDIA_QUOTA_MODE --env ROUTED_ENGINE \
  --entrypoint node routed-harness-pi:1.8.0 evaluation/freeze-alternative.mjs --lightning \
  runs/flash-lite-lightning-frozen.json runs/model-validation-0vMETbU4 runs/model-validation-2bu7JUQg \
  runs/model-validation-eVzTrbBp runs/model-validation-2ZB9xzPm
```

The freeze binds the manifest, reference pricing and verdict digests, policy, rules engine, shared per-trial ceiling, and the operator attestation. [NVIDIA NIM quota FAQ](https://forums.developer.nvidia.com/t/nvidia-nim-faq/300317) · [Serial launch](PLAN.md#later-official-runs).
