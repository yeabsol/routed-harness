# Alternative provider migration

| Candidate | Pinned Pi transport | Wire effort | Commercial reference USD per million |
| --- | --- | --- | --- |
| NVIDIA Kimi K3.1 Pro | `nvidia/moonshotai/kimi-k3.1-pro` on `https://integrate.api.nvidia.com/v1`, native OpenAI-compatible adapter | Omitted by Pi 1.8.0, so NVIDIA applies its documented low default. NVIDIA offers low, high and max. | Moonshot $2.00 input, $10.00 output, $0.20 cache read |
| Google Gemini 3.1 Flash-Lite | `google/gemini-3.1-flash-lite` on the native Google GenerateContent adapter | High in smoke and coding. The routed policy also permits medium. | Google Standard $0.25 input, $1.50 output, $0.025 cache read |

The commercial input and output ratios are **8×** and **6.67×**. These are reference rates. Moonshot publishes its own cache-write tariffs, but these do not establish NVIDIA trial cache-write behavior or TTL. The model keeps the NVIDIA cache-write tariff and lifetime unknown. Google lists no free-tier context-caching price, so raw usage determines which counters are known in each run. The NVIDIA catalog labels this exact endpoint free. Model-specific quota and account billing still require verification. [NVIDIA NIM API](https://build.nvidia.com/moonshotai/kimi-k3_1-pro/apireference) · [Moonshot international API](https://www.kimi.ai/resources/model-api) · [Google Standard pricing](https://aistudio.google.com/docs/pricing#gemini-3.1-flash-lite).

## Live validation commands

In WSL at the repository root, after confirming these exact free endpoints and checking that no billable fallback is in use:

```bash
read -rsp 'NVIDIA Build free API key: ' NVIDIA_API_KEY; printf '\n'; export NVIDIA_API_KEY
read -rsp 'Google no-billing project key: ' GEMINI_API_KEY; printf '\n'; export GEMINI_API_KEY
export ROUTED_FREE_TIER_CONFIRMED=yes

bash tests/run-model-validation.sh nvidia-kimi smoke
bash tests/run-model-validation.sh google-flash-lite smoke
```

Run each coding test only after its corresponding smoke verdict passes. Leave a full quiet minute after the last Google request and honor any longer provider retry delay. Stop on a rate limit, unavailable route or unexpected charge. Preserve each evidence directory printed by the script.

```bash
bash tests/run-model-validation.sh nvidia-kimi coding
bash tests/run-model-validation.sh google-flash-lite coding
```

The synthetic smoke and coding fixtures passed through both pinned native transports with networking disabled. Those verdicts are flagged synthetic and cannot authorize held-out evaluation. If Kimi fails live, the screened NVIDIA alternatives do not yet provide a confirmed replacement. NVIDIA Kimi K3 is deprecated. Step 5 Preview has an available free endpoint but its $2.70 commercial output rate is below the required $4.50. No fallback is configured. [NVIDIA Kimi K3](https://build.nvidia.com/moonshotai/kimi-k3/build) · [NVIDIA Step 5 Preview](https://build.nvidia.com/stepfun-ai/step-5-preview/build) · [Step 5 Preview rates](https://vercel.com/ai-gateway/models/step-5-preview).

## Live attempts on December 11, 2026

- **Kimi smoke** timed out on the opening request after 300 seconds with `Request timed out.: This operation was aborted (20)`. The trace records a 203,777-byte native chat-completions payload and no HTTP status or provider usage. NVIDIA still lists the free endpoint, and the trace does not establish where the timeout originated. [Call trace](../runs/model-validation-afD5xR1L/calls.jsonl) · [Sanitized diagnostic](../runs/model-validation-afD5xR1L/diagnostic.json) · [NVIDIA Build](https://build.nvidia.com/moonshotai/kimi-k3_1-pro/build).
- **Flash-Lite smoke** passed with successful `read` and `write` tools. The six calls report 34,375 opening input tokens, 210,072 total input tokens, and 1,074 output tokens including reasoning. Five calls report a combined 161,766 cache-read tokens. The opening cache-read counter, all cache-write counters, and provider-reported billed totals are unknown. [Verification](../runs/model-validation-eVzTrbBp/verification.json).
- **Flash-Lite coding** received HTTP `429 RESOURCE_EXHAUSTED` on the opening request. Google named `generativelanguage.googleapis.com/generate_content_free_tier_input_token_count` (`GenerateContentInputTokensPerModelPerMinute-FreeTier`, 250,000, global) and advised retrying in `44.296903182s` (`RetryInfo`: `44s`). The smoke used 210,072 input tokens shortly before coding. The rejected request supplied no usage, so these traces cannot reconstruct the project's exact quota balance. [Call trace](../runs/model-validation-JxC5LGwT/calls.jsonl) · [Sanitized diagnostic](../runs/model-validation-JxC5LGwT/diagnostic.json) · [Google rate limits](https://aistudio.google.com/docs/rate-limits).
- **Flash-Lite coding subsequently passed** with 34,423 reported opening input tokens and successful read, edit and write calls. Provider-reported billed cost remains unknown. [Verification](../runs/model-validation-2ZB9xzPm/verification.json).

### One-shot Kimi diagnosis

```bash
read -rsp 'NVIDIA Build free API key: ' NVIDIA_API_KEY; printf '\n'
export NVIDIA_API_KEY
ROUTED_FREE_TIER_CONFIRMED=yes bash tests/run-kimi-short-probe.sh
```

The diagnostic keeps the native Pi 1.8.0 streaming transport, sends a short prompt with no tools, caps output at 64 tokens, and aborts at 60 seconds with retry disabled. It saves status, timings, observed model and available counters to `runs/kimi-probe-*/probe.json`. A successful short stream confirms that endpoint and native streaming can work with those controls. Its input, tools and output budget differ from the full failing request, so it cannot isolate a size threshold. Continue with full validation only if the short check succeeds and quota is available.

## Freeze and prepare the matrix

After the four live tests pass, confirm both dashboards, record the verified NVIDIA model-specific RPM and RPD, and run the freeze helper in the pinned image. Substitute the four saved directory names. This writes an immutable-by-default local artifact and runs no tasks.

```bash
export ROUTED_ALTERNATIVE_BILLING_CONFIRMED=yes
# Supply the verified model-specific quota, then export both variables.
read -rp 'Verified NVIDIA model RPM: ' ROUTED_NVIDIA_RPM
read -rp 'Verified NVIDIA model RPD: ' ROUTED_NVIDIA_RPD
export ROUTED_NVIDIA_RPM ROUTED_NVIDIA_RPD
docker run --rm --network none --user "$(id -u):$(id -g)" \
  --mount "type=bind,src=$PWD,dst=/source" --workdir /source \
  --env ROUTED_ALTERNATIVE_BILLING_CONFIRMED --env ROUTED_NVIDIA_RPM --env ROUTED_NVIDIA_RPD \
  --entrypoint node routed-harness-pi:1.8.0 evaluation/freeze-alternative.mjs \
  runs/alternative-pair-frozen.json runs/NIM_SMOKE runs/NIM_CODING runs/GOOGLE_SMOKE runs/GOOGLE_CODING

docker run --rm --network none --mount "type=bind,src=$PWD,dst=/source,readonly" --workdir /source \
  --entrypoint node routed-harness-pi:1.8.0 evaluation/heldout-matrix.mjs
```

The matrix program prints fifteen Harbor commands without executing them. Keep the runner unarmed until the pair is frozen and the unrelated fixture has passed through Harbor. [Quota and Harbor launch plan](PLAN.md).
