# Supplementary R6 and R9 verification

These integration fixtures are outside the official held-out evaluation. Keep their evidence separate from RESULTS.md and frozen prediction scoring.

| Phase | Observed outcome |
| --- | --- |
| 8 | The trusted exit-7 command activated genuine failed-test escalation in the original implementation. Lightning returned HTTP 200. Flash-Lite's request reached Google, which returned HTTP 400 for an unsigned foreign function call. |
| 12 | On the hash-checked Google patch, Lightning and Flash-Lite both returned HTTP 200 in one native session. Flash-Lite recovered the exact nonce and gave the wrong exit code. The overall verifier failed. |
| 12C | Revision 8aa33df7ee1e3a37ad86442b17a6d703a4ce4fb5. The same approved exit-7 command and prompt are retained. The verifier checks the genuine exit, visible exit status and nonce, patched tool history, escalation, estimates, provider responses and one-session receipt. All 13 live checks passed with two actual requests, one per provider. The genuine exit code 7 and exact nonce survived the patched switch. [Live evidence](../SUPPLEMENTARY_EVIDENCE.md#phase-12c) |

The fixture uses Pi 1.8.0 in the same pinned image with a hash-checked Google adapter, the rules engine, frozen v1 and an unrelated workspace. The new file-error rule is inactive here. Expect one request on each provider and cap all transport attempts at four. Retries and paid fallback are disabled. The live launcher takes the original shared lock, records only new reservations without resetting counters, and writes a separate evidence directory. A positive provider-reported charge stops dispatch. Omitted billing remains unknown.

Phase 12C establishes the trusted-test escalation and exact tool-result continuity for one Lightning-to-Flash-Lite session. Original held-out runtime coverage, the reverse live direction, and experimental v2 live behavior remain separate. [Sanitized evidence](../SUPPLEMENTARY_EVIDENCE.md) · [Offline Harbor outcome](../runs/harbor-offline-fixture/final-pair-summary.json)
