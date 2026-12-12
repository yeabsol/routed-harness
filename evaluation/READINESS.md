# Mandatory final deliverables

| Deliverable | Status |
| --- | --- |
| Pi extension, pinned installation and Harbor launch instructions | Implemented. Offline fixtures and acceptance checks cover R1–R9. Official results document live performance and its limits. See [README](../README.md), [policy](../POLICY.md) and [launch plan](PLAN.md). |
| Versioned policy and concise design | Present in [POLICY.md](../POLICY.md), `policy/` and [DESIGN.md](../DESIGN.md). The design fits one US Letter page in the print check against the two-page cap. |
| Official task manifest | Five specified IDs and URLs in [HELDOUT.md](../HELDOUT.md). The launcher prepares 15 commands. |
| `runs/` and `traces/` for all 15 official trials | Fifteen original trials preserved, including two invalid outcomes. The sanitized Harbor records retain all 15 outcomes. Thirteen routing exports link to the Harbor verdicts. [Run evidence](../runs/submission/README.md) · [Trace index](../traces/README.md) |
| `RESULTS.md` | [All 15 cells reconciled](../RESULTS.md), distinguishing valid zeros from invalid outcomes. Missing telemetry is disclosed. |
| `FAILURES.md` | [Failure inventory and prediction adjudication](../FAILURES.md) recorded. A Brier score is unavailable because no complete forecast outcome was adjudicable. |
| `CLAIMS.md`, `KNOWN_GAPS.md` | [Verified claims](../CLAIMS.md) and [current gaps](../KNOWN_GAPS.md) include the held-out findings. |
| `MEMO.md` | [Decision memo](../MEMO.md) recommends deferring rollout and fits one US Letter page in the print check. |
| Submission and interview | Submit the repository URL and final commit hash, then complete the Parrot interview. [Five trace examples](../traces/README.md#five-best-decisions-for-review) |

The official matrix retains the explicit-high A results and documents the deviation from the required default effort. The optional [live R6 and R9 proposal](SUPPLEMENTARY-R6-R9.md) is awaiting approval. Its results would be supplementary evidence only and are outside the official matrix and submission path.

## Release gates

1. Both models passed full live smoke and coding validation. [Four verdicts and freeze instructions](FLASH_LITE_LIGHTNING.md)
2. The operator confirmed both free routes and reported no known charges. The conditional freeze records NVIDIA model quotas and billed totals as unknown and enforces local safety ceilings. [Attestation](free-route-attestation.json)
3. Use the shared seeded quota mount and the predeclared workspace scope across all arms. Launch Best first to reserve capacity on both providers. Full matrix completion depends on actual demand and quota availability. [Serial launch](PLAN.md#later-official-runs)

## Final handoff

1. The 15 planned cells are reconciled. Keep each infrastructure or agent failure with its original verifier status.
2. Preserve the original attempt directories locally. Review the trial verdicts, routing exports, receipts and selected failure logs before staging the rubric evidence. Keep credentials, raw prompt and tool content, and unrelated diagnostics out of the submission selection. [Linked decision evidence and five Parrot examples](../traces/README.md)
3. Finalize the tables, failure adjudication, claims, gaps and VP memo from the same evidence. Confirm the reviewer can access the repository. Supply the repository URL and final commit hash for submission by December 12, 2026 at 23:00 EAT (20:00 UTC).

The original interim submission and [PREDICTIONS.md](../PREDICTIONS.md) remain frozen. [Evaluation recovery](RECOVERY.md)
