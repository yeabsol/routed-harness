# Phase 4: repository audit and model-validation preparation

Reviewed December 11, 2026. Deadline is December 12, **23:00 EAT = 20:00 UTC = 23:00 Europe/Istanbul**. Repository and implementation status below reflect the Phase 4 audit before Phase 5.

**Both selected models passed native Pi 1.8.0 smoke and coding validation.** Each opening request reported more than 33,000 input tokens. The earlier Hydrogen HTTP 503s remain part of the record. The operator confirmed Hydrogen's free project, absence of configured billing and that the unchanged key used for both runs matched that project. The policy lists Hydrogen as eligible for tier 2, subject to the launcher attesting the exact free route. [Sanitized billing attestation](runs/model-validation-billing-attestation.md).

## Repository and platform

- Branch: `main`; initial working tree clean.
- Local HEAD and remote `refs/heads/main`: `de7eeb2df89be9bf6751183bb89f17eb26e26a2d`.
- Submitted interim files and frozen `PREDICTIONS.md` are untouched. Prediction SHA-256 remains `a12f9300831e656e03412df4c74abfecec37e0451a011c98c38d4edb9a6c0afc`.
- Existing image: `routed-harness-pi:1.8.0`, ID `sha256:6a3c72c37e22b0b84284e877f28f74ac960db745d682cb79d8941d52c885b170`. Offline inspection confirms Pi and pi-ai **1.8.0**, bundled Google SDK **3.6.1**, Node **22.23.5**, Docker server **29.10.1**.
- Docker daemon was initially unavailable; the existing user installation was started successfully. No image was pulled.
- The operator confirmed Harbor **0.28.0**. The executable did not resolve on the WSL PATH used for this audit. An extension-loaded run through Harbor remains unverified.
- Static review of official [Harbor 0.28.0 Pi adapter](https://raw.githubusercontent.com/harbor-framework/harbor/v0.28.0/src/harbor/agents/installed/pi.py) identifies `harbor.agents.installed.pi.Pi`, supports selecting a Pi package version, and otherwise installs latest. A future Harbor run must explicitly pin 1.8.0. Its optional MCP adapter supports a different Pi range; do not enable that integration for this test or assume it supports 1.8.0. No Harbor run proving our extension loaded exists yet.

## R1–R9 implementation audit

Sim Hours world/scenario features are simulations and are not counted as implemented routing features.

| Requirement | Status | Actual evidence and missing work |
| --- | --- | --- |
| R1 Separate authoritative policy | Missing | No versioned runtime policy, policy loader, decision enforcement, sensitive-work floor or malicious-task override checks. |
| R2 Two interchangeable engines | Missing | The deterministic test driver is not a recommendation engine. No engine interface returning model/effort/confidence or two implementations. |
| R3 Price switches; capture usage | Partial, usage tested | Existing per-call usage and cost provenance are recorded. No prefix/cache-lifetime state, stay/switch estimate, cache-write economics or pre-switch comparison. Gemini raw usage capture is added for validation only. |
| R4 Two routing levels | Partial, same-session switch tested | The successful foundation run proves Groq to OpenRouter between native calls in one session. No fresh-context sub-task routing with written specs/cost evidence. |
| R5 Context integrity | Partial, continuity tested | Pi owns ordinary context assembly; follow-up correction preserves a session. No demonstrated thinking-block loss matrix, tool-format compatibility matrix, compaction-triggered cache reset or sub-task context construction. |
| R6 Runtime escalation/step-down | Missing | No two runtime signals driving escalation, thresholds or explicit step-down implementation. |
| R7 Explain and disable | Missing | No `/route`, task receipt, pinned-A counterfactual receipt, or routing-off command. Test traces are not those product features. |
| R8 Decision JSONL | Partial, call telemetry tested | Calls/model selections/effort/raw usage/cost provenance exist. Engine inputs/output, policy rule, stay/switch estimates and linked task outcomes do not. |
| R9 Pinned/tested platform | Partial, Pi tested | Pi image/catalog/source and real switch evidence verified; offline continuation regression passes. Harbor pin/adapter execution and extension-loaded Harbor trace remain outstanding. |

The original failed run and corrected successful run remain preserved. The small two-call success is not a 33K-opening, coding-quality, cache-hit, savings or Harbor test. The foundation's `usage.input` is uncached input; output already includes reasoning. Missing raw cache fields must not be turned into confirmed cache zeros. Provider-reported totals and catalogue estimates remain separate.

## Selected model pool and commercial reference profiles

| Configuration | Exact Pi provider/model | Published reference USD per million input/output/cache-read | Pi effort choices |
| --- | --- | --- | --- |
| A | `google` / `gemini-4-hydrogen` | Google Standard **1.50 / 7.50 / 0.075**; free tier is separately listed free of charge | `low`, `medium`, `high`, `xhigh`; default high |
| B | `openrouter` / `nvidia/nemotron-3-ultra-550b-a55b:free` | Runtime free endpoint **0 / 0**, no cache price supplied by current public metadata. The proposed commercial KT reference is **0.25 / 2.00 / 0.10** | Provider `none`, `medium`, `high`; Pi maps `off` to `none`; default high |

Both exact IDs are already in the pinned catalog. Google has 1,048,576 context tokens; Pi's free Nemotron entry has 1,000,000. The current free endpoint also reports 1,000,000. These limits do not guarantee free-tier request acceptance or tool correctness. Pi's Nemotron catalog maps low/minimal/xhigh/max to unsupported entries; use supported levels deliberately. Validation requests explicitly use high for both, matching documented/provider defaults rather than Pi's potentially different startup setting.

The [Google pricing table](https://ai.google.dev/gemini-api/docs/pricing) confirms the proposed Standard reference rates. [The commercial OpenRouter page](https://openrouter.ai/nvidia/nemotron-3-ultra-550b-a55b) displays the quoted KT rates; they are not provider-independent. Its public [models API](https://openrouter.ai/api/v1/models), read without a key/inference, currently advertises **0.30 / 1.20 / 0.06** for the commercial model default. The two reference profiles give input/output ratios **6 / 3.75** (KT) or **5 / 6.25** (metadata default), respectively. Both meet the tutor's input/output threshold, but the chosen reference profile and check date must accompany any estimate. Never infer actual free charges from a commercial reference or overwrite Pi's zero-priced free catalog entry with paid rates.

Sources checked December 11: [Hydrogen model/effort documentation](https://aistudio.google.com/docs/models/gemini-4-hydrogen), [thinking defaults](https://aistudio.google.com/docs/thinking), [Nemotron free endpoint](https://openrouter.ai/nvidia/nemotron-3-ultra-550b-a55b:free), and the public models API's `reasoning.supported_efforts/default_effort`. A is a proposed higher-cost tier; superior coding quality has not been established by price or smoke tests.

## Interactions compatibility and the previous 503s

The pinned adapter `pi-ai/dist/api/google-generative-ai.js:46` calls `client.models.generateContentStream`. Its provider ID is `google`, API name `google-generative-ai`, base URL `https://generativelanguage.googleapis.com/v1beta`. It forwards raw chunks and normalizes `usageMetadata`. The existing SDK exposes Interactions, but the Pi adapter does not call it. No built-in Interactions transport was found in that pinned API implementation.

[Google documents Interactions](https://aistudio.google.com/docs/interactions-overview) as recommended while GenerateContent remains supported. Direct REST uses `POST https://generativelanguage.googleapis.com/v1beta/interactions`, `x-goog-api-key`, and a different request/response/tool/thought representation. Changing only Pi's base URL is not a valid migration. A 503 does not itself prove protocol incompatibility; endpoint availability must be tested, and a successful tiny Interactions probe does not prove Pi/full-context/tool compatibility. The tutor's PDF reports success through Interactions, but does not identify a matching adapter implementation for our pinned image.

The optional prepared probe makes one short, stateless (`store:false`) direct Interactions call with low effort and a bounded output. It logs status, returned model and numeric usage, but is explicitly not a Pi or tool test. No custom provider adapter, SDK upgrade, server-side conversation chaining or context rewrite was added. If native Pi still returns 503 while Interactions succeeds, ask the tutor for the tested Pi version/adapter before committing to A; a reviewed adapter change would be separate work.

## Minimal prepared changes

1. `extensions/foundation.ts`: retain numeric Gemini `usageMetadata` fields and reported `modelVersion`, alongside existing OpenAI fields. This preserves absent versus explicit-zero raw cache evidence and does not change normalization, pricing, switching or context management.
2. `tests/model-validation.ts`: reuse `captureCalls`; log request hash/size, wire effort, numeric HTTP status and completed tool metadata. Preserve native instructions/tools/history; cap output at 8192 and requests at eight. The free OpenRouter request also sets documented `provider.max_price` ceilings to zero for prompt, completion and request charges. It is a test guard, not the project policy engine. File execution is confined to the public fixture; native shell tools are advertised but blocked in this bounded validation.
3. `tests/run-model-validation.sh`: reuse the existing Docker image, read-only source mounts, no host home/socket, ephemeral agent/session directories, one selected key inherited by environment name and bounded runtime. Offline mode disables Docker networking. No automatic key/provider fallback or repeated retry loop is added.
4. `tests/validate-model.mjs`: prepare native Pi smoke and coding fixtures, sanitized stdout/stderr, verification and reference estimates. Smoke requires real file read/write and correct data. Coding requires a source repair plus five unchanged Node built-in tests. The external verifier runs tests with API keys removed. The optional direct Interactions diagnostic remains clearly separate.

The native Pi first request keeps native system/tool declarations and adds public repeated context to exercise a large request. Its actual provider-reported input must be **at least 33,000 tokens**; byte counts/padding counts are not token proof. The exact result is recorded, not assumed to equal 33K. This controlled payload is not a claim that a Harbor task has that size. Tools, context length or quota must never be reduced/bypassed just to label a failed full-opening request successful.

The validator rejects errors/truncation, wrong models, absent provider identity/usage, missing native file-tool completion, wrong output files, modified coding tests, failed coding tests, and nonzero/missing provider-reported OpenRouter costs. Selected/wire effort and provider-reported effort are separate observations. Reasoning is not added to output twice. Positive cache hits are not required or inferred. Reference estimates use normalized counters and flag raw-cache uncertainty.

Google reports tokens, not a billed USD total: `actualBilledTotal` remains null. Free-project/no-billing state and post-run dashboard confirmation are required to support zero expenditure. The confirmation environment variable is operator attestation, not an API proof of billing state. The OpenRouter `:free` pin and zero-price filter fail closed if no free route qualifies. No billing or paid model fallback is enabled. See [provider price-ceiling contract](https://github.com/OpenRouterTeam/docs/blob/main/guides/routing/provider-selection.mdx).

## Checks executed here

- Existing pinned-Pi continuation regression, `--network none`: passed both the legacy rejection reproduction and corrected two-synthetic-call continuation.
- New offline regression: passed numeric Google/OpenAI usage, missing versus zero, reasoning/output accounting, provider model version and unknown billed-total handling; passed native-context preservation, fixture tool scope and request/output/zero-price guards.
- An initial shell quoting error was caught and corrected before the successful offline run. It made no model request.
- The preparation checks above were offline. The retained live smoke, coding and Interactions results are listed below. The four successful runs use the independent native Pi validation driver. A live routed session or an extension-loaded Harbor run remains unverified.

## Live evidence

| Model and exercise | Opening input tokens | Calls | Successful native tools | Fixture result | Billing provenance |
| --- | ---: | ---: | ---: | --- | --- |
| [Hydrogen smoke](runs/model-validation-r3XZXnhf/verification.json) | 34,419 | 3 | 2 | Correct read/write and result | No provider USD total |
| [Hydrogen coding](runs/model-validation-JsF55Uy3/verification.json) | 34,463 | 4 | 8 | Correct result and 5/5 tests | No provider USD total |
| [Nemotron smoke](runs/model-validation-5sLbQDf7/verification.json) | 34,738 | 3 | 2 | Correct read/write and result | Provider-reported $0 on every call |
| [Nemotron coding](runs/model-validation-xxwxVxFh/verification.json) | 34,783 | 4 | 5 | Correct result and 5/5 tests | Provider-reported $0 on every call |

The saved traces corroborate each verdict, including exact request and returned model IDs, wire effort high, provider input/output usage and completed native tool results. The fixtures returned the expected nonce and total. The coding test logs report five passes and no failures for each repair. An independent rerun of the same tests on both saved repairs also passed 5/5 in the pinned image with networking disabled. The traces establish the requested wire effort. They do not independently establish how much reasoning effort each provider applied.

Both providers reported positive cache reads on later calls. Hydrogen coding reported 32,414, 32,966 and 33,620 cached input tokens in calls 2–4. Its opening cache field was absent in both runs. Nemotron coding reported 0, 30,688, 35,072 and 35,072 cached input tokens, and explicit zero cache-write tokens on each call. These single-model runs do not establish cache lifetime, cache behavior across switches, or realized savings. [Hydrogen coding trace](runs/model-validation-JsF55Uy3/calls.jsonl), [Nemotron coding trace](runs/model-validation-xxwxVxFh/calls.jsonl).

Google reports token usage but supplies no billed USD total in these traces. Both manifests record a free-tier attestation. The operator's subsequent check confirmed that the unchanged Ubuntu key belonged to `Routed-harness-project`, which had no billing account or configured spend. The traces contain no Google project identifier. OpenRouter's dashboard confirmed zero expenditure in addition to the per-call zero totals. [Sanitized billing attestation](runs/model-validation-billing-attestation.md).

- Three native Hydrogen smoke attempts returned HTTP **503 UNAVAILABLE** on the opening GenerateContent request. The latest requested 204,079 bytes at Pi's request hook. None produced raw usage or tool activity. The zero-filled token counters represent unavailable measurements. The verifier now reports the HTTP error ahead of the unchanged roundtrip and token assertions. [First trace](runs/model-validation-ZPHkEDg0/calls.jsonl), [second trace](runs/model-validation-MKZSZch3/calls.jsonl), [latest trace](runs/model-validation-nbrNkL0N/calls.jsonl).
- The short Interactions diagnostic also returned HTTP 503. It retained the status without the error body. The subsequent native GenerateContent successes resolve native availability for those runs without establishing the original cause or validating Interactions. [Diagnostic result](runs/model-validation-b13Me6qq/interactions.json), [Google REST example](https://aistudio.google.com/docs/thinking).
- Keep compact call traces, manifests, verdicts, fixture results, coding test logs and repaired fixture files as evidence. Keep verbose Pi event dumps and stderr logs local.
- If the probe passes, the smallest documented Pi integration point is a separate provider registered with `pi.registerProvider` and a custom `streamSimple`, as described in the pinned image's `docs/custom-provider.md`. A bounded, non-streaming Interactions request can supply Pi's assistant event stream. The adapter must serialize Pi's transcript and tool schemas, preserve provider thought steps and tool call IDs across stateless turns, map tool results and usage, and forward request hooks and cancellation. Pi continues to execute tools and own session history. Google requires the model-generated steps to be replayed unchanged with `store:false`. A base URL change alone still uses GenerateContent. See [Google's stateless function calling contract](https://aistudio.google.com/docs/function-calling#stateless-function-calling).
- Conditional alternate high-tier candidate: `gemini-3.6-flash` **Priority**. Google's December pricing lists Free Tier access and commercial references of **$1.35 input / $6.75 output per million tokens**. Against the Nemotron KT reference ($0.25 / $2.00), that gives **5.4× / 3.375×**. Standard ($0.75 / $3.75) gives **3× / 1.875×** and fails the output threshold. Pi catalogs the model with Standard rates, while Google documents Priority via Interactions with `service_tier: "priority"`. Treat this as a pricing-qualified candidate conditional on actual account access, the tutor accepting the matching Priority reference, and a successful full Pi smoke. No fallback has been configured. See [Google pricing](https://aistudio.google.com/docs/pricing#gemini-3.6-flash), [Priority API](https://aistudio.google.com/docs/priority-inference) and [Nemotron KT rates](https://openrouter.ai/nvidia/nemotron-3-ultra-550b-a55b).

## Reproduction commands (WSL Ubuntu Bash)

Check the existing tools first; activate your original Harbor environment if its command is missing. Do not install or upgrade anything as part of these commands.

```bash
cd /mnt/c/Users/Dell/Desktop/routed-harness/routed-harness
docker version
docker image inspect routed-harness-pi:1.8.0 --format '{{.Id}}'
command -v harbor
harbor --version
bash tests/run-model-validation.sh offline
```

Before live tests, verify on the selected project/account dashboards that Google uses a free-tier project **with billing disabled**, OpenRouter uses the exact free endpoint, and sufficient legitimate quota remains. Do not use paid credits, paid endpoints or additional keys/accounts to evade limits. Do not send private repositories, sealed scenarios or confidential information through these public fixture tests.

Supply secrets silently, without putting values in commands/history/files. Never enable shell tracing:

```bash
read -rsp 'Google free-project key: ' GEMINI_API_KEY; printf '\n'; export GEMINI_API_KEY
read -rsp 'OpenRouter key: ' OPENROUTER_API_KEY; printf '\n'; export OPENROUTER_API_KEY
read -rp 'Verified both accounts are free/no-billing and have quota? Type yes: ' ROUTED_FREE_TIER_CONFIRMED
export ROUTED_FREE_TIER_CONFIRMED
```

Run each smoke independently and inspect its printed evidence directory before continuing:

```bash
bash tests/run-model-validation.sh google smoke
bash tests/run-model-validation.sh openrouter smoke
```

Each produces `manifest.json`, `calls.jsonl`, sanitized `pi-events.jsonl`/`stderr.log`, a result file, and `verification.json` **only on success**. Require the observed opening token count, correct file-tool roundtrip and explicit PASS; process completion alone is insufficient. For Google also check the dashboard after the test. Preserve failures honestly. A 413 is a request-size blocker; a 429 requires waiting for legitimate quota/backoff; a 503 is availability evidence, not an invitation to run unlimited retries.

Only if native Google fails and transport diagnosis is needed, make the single optional diagnostic:

```bash
bash tests/run-model-validation.sh google-interactions
```

After both native smoke tests pass, run the subsequent bounded real code-repair exercise independently on each candidate:

```bash
bash tests/run-model-validation.sh google coding
bash tests/run-model-validation.sh openrouter coding
unset GEMINI_API_KEY OPENROUTER_API_KEY ROUTED_FREE_TIER_CONFIRMED
```

The authored coding fixture is a small genuine source repair, not evidence of general SWE-rebench quality. It is not a held-out task and creates no RESULTS.md claim. Do not choose the final pool or claim tutor compliance until the live evidence and zero-charge state are reviewed. No live A-to-B switching or Harbor extension test is covered by these independent validation runs.

## Interview questions and short answers

- **Is the router implemented?** No. We have tested same-session switching/telemetry; authoritative policy, engines and most product behavior are missing.
- **Why these providers?** Google direct and OpenRouter are distinct API providers; both exact models are already cataloged and offer free routes. Final acceptance depends on our own full-request/tool/coding evidence.
- **Does 6x/3.75x mean savings?** No. Those ratios compare the specified KT commercial reference rates. Actual free charges and counterfactual reference costs are separate; they establish neither measured savings nor a quality tradeoff.
- **Can cached B cost more than cached A?** Under the proposed KT profile, B cached input is 0.10/M versus A 0.075/M. Cached-state/provider differences make uncached-price ratios insufficient for switch decisions.
- **Why did the original switch stop?** A completed assistant message did not make another turn runnable; queuing Pi's native follow-up fixed it without replacing context management.
- **Why not simply point Pi at Interactions?** The wire schema and tool/thought representations differ. SDK support alone does not change the adapter Pi actually calls.
- **Does zero normalized cache mean a known miss?** No. Check retained raw presence. Google output includes thinking; do not add it again. Google token usage alone does not report billed USD.
- **What does a 503 establish?** Service failure for that request, not invalid credentials, universal incompatibility or a successful retry. Record it, stop bounded tests and respect limits.
- **What remains before final delivery?** Live routing through the pinned Harbor integration, the remaining routing requirements, and the authorized held-out evaluation with supporting evidence.
