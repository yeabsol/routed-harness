# Phase 6 — Switch economics and context integrity

## R3 — Estimate before switching

Use two next-call estimates at the existing safe turn boundary, one for staying and one for the proposed switch. Project both from a read-only Pi session snapshot and the last observed native payload. Use each candidate's own token estimates and dated commercial rates. Calibrate token estimates with same-model provider usage and mark conversions to another tokenizer as approximate. Use recent same-model, same-effort output totals when available and label any fallback as an assumption. Preflight makes no provider request. It reconciles with the next native payload and records any projection mismatch.

For a profile that bills disjoint input buckets, let `T` be total prompt tokens, `H` cache-read tokens, `W` cache-write tokens and `O` billed output tokens, including reasoning once. Set `U = T - H - W`. With rates in USD per million tokens:

```text
reference_usd = (U × input_rate + H × read_rate + W × write_rate + O × output_rate) / 1,000,000
switch_delta_usd = reference_usd_switch − reference_usd_stay
```

`write_rate` is the full rate for that bucket. If a profile documents a write premium added to standard input, convert it to base plus premium before applying the formula. Reject overlapping or impossible buckets. Represent a documented no-surcharge profile at its ordinary input rate. Preserve an unknown write tariff as unknown and label any partial estimate or no-write scenario. Keep actual provider-reported billed USD nullable and independent of the commercial estimate. Compute realized reference-price drift for the chosen route from observed counts only where the requisite inputs and rates are known. The unchosen route stays counterfactual.

For illustration, 36,000 prompt tokens, 33,000 warm Hydrogen tokens and 200 output tokens yield **$0.008475** to stay on the recorded Google Standard commercial profile. Switching to cold Nemotron on the recorded KT commercial profile yields **$0.009400**, a **+$0.000925** next-call difference for this no-surcharge illustration. Neither value is a bill or a measured routing result. [Phase 4 commercial reference rates](PHASE4_AUDIT.md#selected-model-pool-and-commercial-reference-profiles).

## Cache state and routing precedence

- Start with a cold estimate. Offer a separately labeled warm estimate only for compatible, observed prefix reuse within the route's documented lifetime or a conservative configured observation window. Cap possible hit tokens by the unchanged prefix and the provider's applicable minimum and trailing-token rules. Absence of a cache counter leaves that measurement unknown. Explicit zero and positive values remain distinct.
- Track an in-memory prefix fingerprint per task, session, exact model, protocol and effort. Include stable system instructions, ordered tool schemas and retained conversation segments. Compare with the actual native payload after the decision. Keep raw content and signatures out of routing evidence. If the prefix changes or differs from the preflight projection, invalidate the warm estimate and record the mismatch.
- Treat cross-provider or cross-model switches as cold. Use a conservative cold estimate on effort changes until compatibility is verified. If OpenRouter does not expose the upstream serving endpoint, treat warm reuse as a scenario because sticky routing can fall back. Positive cache reads in the four validation runs establish hits at those calls. They establish neither a lifetime nor stability across providers or effort changes.
- Effective-date price and cache rules. Google's December profile documents implicit caching for Hydrogen, a 4,096-token minimum and best-effort retention. Google announces a Gemini 4 cache-write pricing change for January 12, 2027. Keep future rates out of December estimates. Keep the exact Nemotron free route's TTL and commercial cache-write tariff unknown until documented for the chosen upstream profile. [Google caching](https://aistudio.google.com/docs/caching), [OpenRouter prompt caching](https://openrouter.ai/docs/guides/best-practices/prompt-caching).
- Run the comparison before `pi.setModel`. Cost may defer a discretionary switch if the current route remains policy-compliant and the comparison supports staying. Record both estimates or the specific unknowns for mandatory switches. Sensitive floors, free eligibility, spending limits, no-switch conditions and the final dispatch guard retain authority.

## R5 — Observe native context, preserve the session

Use Pi 1.8.0's `context_with_system` and `before_provider_request` hooks as read-only observations of the assembled context and provider payload. Compare counts and keyed fingerprints for visible text, tool schemas and matched tool call/result pairs. Pi's pinned serializer drops cross-model thinking blocks and model-specific signatures, preserves visible text and maps tool-result IDs when the native adapters normalize tool call IDs. Record those transformations and test both Google → OpenRouter and OpenRouter → Google. The plugin leaves Pi's transcript, tool serialization and summary generation intact.

On successful `session_compact`, increment the local context generation and invalidate cached prefix evidence before the next payload, including an overflow retry. A failed or cancelled compaction does not establish a new baseline. A local invalidation makes the next estimate cold. Provider read counters remain authoritative if the next call still hits a reusable prefix. For a future fresh-context subtask, define a small specification of goal, constraints, allowed paths, relevant artifacts and acceptance checks. The later R4 executor owns creation of that separate session.

## Implementation and acceptance

| Files | Responsibility |
| --- | --- |
| `policy/reference-pricing.v1.json`, `extensions/routing/economics.ts` | Effective-dated profiles, separate reference and billed costs, bucket arithmetic and stay/switch comparison. |
| `extensions/routing/context.ts`, `extensions/routing/session.ts` | Per-task fingerprints and cache state, native switch integration, compaction invalidation and estimate reconciliation. |
| `extensions/foundation.ts` | Reuse numeric usage capture and preserve the provider field-presence and billing provenance needed for reconciliation. |
| `tests/routing-economics.mjs`, `tests/routing-acceptance.mjs`, `tests/run-routing-acceptance.sh` | Deterministic formula tests, evidence replay and native Pi adapter fixtures. |

Acceptance requires exact warm, cold, expired and cache-write-premium calculations, including a non-overlapping prompt-token balance and no reasoning double-counting. Missing and zero cache or cost fields must stay distinct. A mandatory switch must proceed through the Phase 5 guards even if more expensive on reference prices, and a policy-forbidden candidate must remain blocked. Verify emitted estimates precede model mutation, and only the actual route reconciles against observed usage.

In pinned Pi with networking disabled, drive both cross-provider directions with signed synthetic thinking, visible facts, a real native tool roundtrip and a stable session ID. Verify that the destination payload preserves the facts and paired tool results without foreign reasoning signatures, while the stored source context stays intact. Force native compaction and verify the first post-compaction estimate is cold. Cover failed compaction, elapsed expiry, changed tool schemas, effort changes and fresh task state. Confirm these offline tests with synthetic usage and do not infer live cache retention from them.

```bash
ROUTED_REQUIRE_VALIDATION_EVIDENCE=yes bash tests/run-routing-acceptance.sh
```

The price profiles describe the cited commercial reference routes. Google estimates from this profile expire before the announced January 12 rate change. Nemotron's exact free upstream route can vary and its commercial write tariff is unknown. The code records a conditional no-write number where possible and avoids using an unknown write tariff or volume to veto a switch. The modeled lifetimes are local observation windows of five minutes for Hydrogen and one minute for Nemotron, bounded by any documented provider maximum. They do not represent measured retention.

The estimator calibrates prompt size from the last observed size for that exact model and effort using the projected byte ratio. A new target starts at four bytes per token and 256 output tokens. Forecast cache writes use the last same-model, same-effort observation, capped by predicted input. Otherwise they are assumed zero and labeled accordingly. Costs can defer a discretionary change only when the current route still qualifies, its prompt estimate is calibrated, both write assumptions are priced and the candidate cold estimate is higher. The next native payload can invalidate a projected warm prefix. Evidence links the comparison to the actual request and records token and reference-cost errors where observable.

The extension records aggregate counts and prices in Pi's non-context session entries. Exact visible-block matches are diagnostic. Provider serializers may merge blocks without losing the text. Foreign thinking and signature counts describe the incoming transcript at the switch, while the native fixtures demonstrate their exclusion from the destination payload.

Pi 1.8.0's compaction, tree and interactive bug-report summarizers use a direct stream path without the ordinary request policy hook. Without a separate control, those paths could send the selected model a transcript with no routed allowlist or workspace check and no OpenRouter zero-price ceiling. For batch evaluation the extension cancels the three native compaction paths and tree summaries before transport and stops background cache warming. The trusted batch launch keeps interactive bug reporting and direct SDK summary calls outside evaluation. An overflow may now stop a task because automatic compact-and-retry is unavailable. A separate offline fixture reaches native manual compaction with only the cancellation hook omitted to verify the cache reset. It is excluded from evaluation. No live integrated routing or routed Harbor run was performed.
