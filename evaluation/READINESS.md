# Mandatory final deliverables

| Deliverable | Status |
| --- | --- |
| Pi extension, pinned installation and Harbor launch instructions | Implemented. Offline fixtures and acceptance checks cover R1–R9. Live held-out performance remains unmeasured. See [README](../README.md), [policy](../POLICY.md) and [launch plan](PLAN.md). |
| Versioned policy and concise design | Present in [POLICY.md](../POLICY.md), `policy/` and [DESIGN.md](../DESIGN.md). |
| Official task manifest | Five specified IDs and URLs in [HELDOUT.md](../HELDOUT.md). The launcher prepares 15 commands. |
| `runs/` and `traces/` for all 15 official trials | Pending authorized evaluation after model validation and freeze. Keep verifier results, model/effort, provider usage and Best receipts with each trial. |
| `RESULTS.md` | Pending official results and reproducible A/B/Best comparisons. |
| `FAILURES.md` | [Preflight failures recorded](../FAILURES.md). Held-out incidents and Brier scoring remain pending. |
| `CLAIMS.md`, `KNOWN_GAPS.md` | [Verified claims](../CLAIMS.md) and [current gaps](../KNOWN_GAPS.md) recorded. Held-out findings remain pending. |
| `MEMO.md` | Pending results-based recommendation for Copperline's VP of Engineering. |
| Submission and interview | Pending final repository commit, authorized submission, and Parrot interview including five sampled Best decisions. |

## Release gates

1. Both models passed full live smoke and coding validation. [Four verdicts and freeze instructions](FLASH_LITE_LIGHTNING.md)
2. The operator confirmed both free routes and reported no known charges. The conditional freeze records NVIDIA model quotas and billed totals as unknown and enforces local safety ceilings. [Attestation](free-route-attestation.json)
3. Use the shared seeded quota mount and the predeclared workspace scope across all arms. Launch Best first to reserve capacity on both providers. Full matrix completion depends on actual demand and quota availability. [Serial launch](PLAN.md#later-official-runs)

No official task was executed during preparation. Interim files and [PREDICTIONS.md](../PREDICTIONS.md) were preserved.
