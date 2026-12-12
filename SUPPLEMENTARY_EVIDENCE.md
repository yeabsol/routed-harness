
# Supplementary and corrected evaluation evidence

## Supplementary integration fixtures

The intervention in these fixtures is a trusted exit-7 test in an unrelated workspace. The linked JSON retains minimized transport, verification, cost, usage and receipt data with source SHA-256 hashes. Raw prompts, tool contents, benchmark source, patches and secrets are excluded from the committed projections.

| Phase | Result |
| --- | --- |
| 8 | Live failure. NVIDIA returned 200. Google returned 400 for missing thought signature in foreign tool history. |
| 12 | Live failure of the exact-result criterion. Both providers returned 200. The patched serializer preserved the nonce, and the model reported exit 1 for a genuine exit 7. |
| 12C | Live pass, 13/13. Both providers returned 200. The genuine exit 7 and exact nonce survived in one session. The switch was mandatory after a trusted test failure. |

[Sanitized fixture evidence with original source hashes](runs/supplementary-evidence.json) · [Fixture procedure and limitations](evaluation/SUPPLEMENTARY-R6-R9.md)

### Phase 12C

Session `01a26a04-f455-74d9-b93f-947feeb88c73` used one Lightning reservation and one Flash-Lite reservation. The pre-dispatch commercial estimates were $0.00012860 to stay and $0.00076675 to switch. The receipt records 2,665 input and 427 output tokens. Both billed amounts were omitted. The native evidence includes the genuine numeric result, exact nonce and matched Google call/result IDs. [Verification, transport, usage and receipt](runs/supplementary-evidence.json)

## Both corrected Best attempts

| Revision | Outcome | Committed evidence |
| --- | --- | --- |
| `8aa33df7ee1e3a37ad86442b17a6d703a4ce4fb5` | Setup-failed ytmusicapi and four unattempted cells. No agent or verifier execution and no quota debit. | [Attempts](runs/corrected-best/8aa33df7ee1e3a37ad86442b17a6d703a4ce4fb5/attempts.jsonl) · [Sanitized result](runs/corrected-best/8aa33df7ee1e3a37ad86442b17a6d703a4ce4fb5/jobs/2026-12-12__14-56-08/sigma67__ytmusicapi-909_interfac__KCHWyCN/result.json) |
| `891a14d60ef50336c1a24a3333be2a7ed61db5f4` | Four valid zeros and one unattempted cell. NVIDIA HTTP 502 and local request-cap exceptions coexist with valid verifier zeros. | [Attempts](runs/corrected-best/891a14d60ef50336c1a24a3333be2a7ed61db5f4/attempts.jsonl) · [Reconciled results and source hashes](runs/corrected-best/summary.json) |

The projection retains host trial metadata and verifier rewards, routing telemetry, receipts, and classified native tool errors. Original per-trial file hashes are in each result. Committed attempt paths are relative to the revision directory. The complete raw originals remain under the WSL supervisor's revision-keyed directories. The quota reconciliation uses the unchanged shared ledger, with 29 Google and 141 NVIDIA reservations attributable to the recovered trials. The saved stop has 31/500 Google and 445/500 NVIDIA tracked. NVIDIA's ceiling is local.

The runner recorded policy version 2 in all four recovered sessions. Both corrected revisions use the same policy file, with SHA-256 24c13d8b629d48d93b9bbf10736c7a10cb1c07c2fff475795cdd1031d324761a. Experimental policy v2 was introduced after observing the original held-out results. The corrected attempts also include workspace admission, classification, provider serialization and diagnostic changes. The second attempt changes only the setup timeout. The primary claims and memo use the original evaluation. No supplementary fixture enters the held-out results or frozen prediction scoring. [Corrected results](RESULTS.md#best-after-fix) · [Recovery protocol](evaluation/PHASE12B_REVIEW.md#phase-13-agent-setup-recovery) · [Versioned experimental policy](policy/routing.flash-lite-lightning.experimental.v2.json)
