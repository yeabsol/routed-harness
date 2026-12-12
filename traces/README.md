# Official evaluation traces

Each `routing-*.jsonl` preserves the trial’s structured routing records and adds the independent Harbor verifier outcome using the original trial and parent session IDs. The two invalid Best attempts have no linked Pi export. Their Harbor results and collection failures are preserved in [FAILURES.md](../FAILURES.md).

[Best decision records](best-decisions.jsonl) join the original policy decision, comparison where present, actual dispatch and usage, blocking rule and verifier outcome. The `source` and `decisionId` identify the underlying event. The original evidence remains in [FuseSoC Best](routing-01a2684d-62d3-71f8-8e4e-a9915dec1dcf.jsonl). The opening scope blocks in Best Copier and ytmusicapi generated no policy decision or request. [Copier](routing-01a26849-644b-7288-adc6-4e1759a4a11a.jsonl) · [ytmusicapi](routing-01a26856-8bdf-73bd-ad98-3de57cd5fbb1.jsonl)

## Five Best decisions for review

All five are from the same FuseSoC session. The rules engine recommended Lightning at medium because the trusted test-failure latch and command-failure count were clear. Policy selected the permitted local `low` setting for Lightning, which uses NVIDIA's endpoint-default reasoning on the wire. The saved verifier reward is zero for the trial. [Decision evidence](best-decisions.jsonl#L1-L5) · [Wire guard](../extensions/routing/providers.ts#L18-L23)

| Decision / request | Actual model action | Observed prompt / cache read / output tokens | Stay estimate |
| --- | --- | --- | --- |
| 1 / 3 | First Lightning dispatch | 2,061 / 0 / 174 | No previous dispatch. Cold Lightning forecast was $0.0001064 at commercial rates with a zero-write assumption and unknown write tariff. |
| 4 / 5 | Kept Lightning | 2,261 / 2,112 / 43 | The decision took the stay branch directly and emitted no comparison. |
| 6 / 7 | Kept Lightning | 2,332 / 2,112 / 34 | The decision took the stay branch directly and emitted no comparison. |
| 8 / 9 | Kept Lightning | 2,392 / 2,112 / 63 | The decision took the stay branch directly and emitted no comparison. |
| 10 / 11 | Kept Lightning | 2,482 / 2,112 / 55 | The decision took the stay branch directly and emitted no comparison. |

These decisions did not report actual billed amounts. The initial model selection is excluded from the switch count. The final decision had no dispatch because of the local trial cap. [Final decision](best-decisions.jsonl#L61) · [Stay branch](../extensions/routing/session.ts#L238-L242)

The [trace reconstruction](../TRACE_SUMMARY.md#five-original-best-decisions) records the five original Best examples with prompt and output assumptions, dispatch reference estimates and verified token drift. The [request audit CSV](original-request-economics.csv) contains all 252 joins. The corrected trial traces remain under the separate [corrected evidence](../SUPPLEMENTARY_EVIDENCE.md#both-corrected-best-attempts).
