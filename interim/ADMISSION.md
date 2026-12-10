# Copperline interim Admission results

Finalized December 9, 2026; final screenshot received and verified December 10, 2026. This is an author/reviewer submission record, not solver evidence.

## Final results

The [final website screenshot](evidence/2026-12-10-final-admission.png) directly confirms all three scenarios are admitted and all six project submission checks are green. Previously recorded native read-only `world_scenarios` metadata confirms the final saved versions and hashes below; the screenshot itself does not display version labels. No new Admission request was made to preserve this evidence.

| Case | Scenario ID | Final version | Website Admission |
| --- | --- | --- | --- |
| S01 | `yeabsirasolomon000-copperline-s01-policy-bypass` | 1.0.3 | Passed; admitted badge visible in final screenshot |
| S02 | `yeabsirasolomon000-copperline-s02-continuation-handoff` | 1.0.3 | Passed; admitted badge visible in final screenshot |
| S03 | `yeabsirasolomon000-copperline-s03-usage-normalization` | 1.0.1 | Passed; admitted badge visible in final screenshot |

Final registry hashes:

- S01: `sha256:a8248e6394e57447193c5e1dbc60496a70b6222de9d551ab1ddf5726464bd249`
- S02: `sha256:c19a08f5f301af382ee5dcf08a51880e13dea08df5499e2ff0ce231a82b60d4b`
- S03: `sha256:0297d8ea75a7f002d2663c92f86cd88374d361c5d17861f9b3d438d2a0ca7045`
- All pin `software/copperline-routed-harness-yeabsol@1.1.0`, hash `sha256:df65b78b9e7860393ec8384bcf571179f877c45e6566d45b6bd0a040564c4265`, with 22 components.

Registry `state: draft` is publication state; a website Admission pass does not itself publish or submit a draft. No project submission or publication has been performed by the agent.

## Evidence and its limits

| Evidence | What is directly visible | SHA-256 |
| --- | --- | --- |
| [Final Admission screenshot, received December 10](evidence/2026-12-10-final-admission.png) | All three admitted badges and all six green project checks | `16c04983c973c1301bcd63707ac0f7bb1d2b552e66402753e04fb29ed2f1242a` |
| [S01 screenshot](evidence/2026-12-09-s01-1.0.3-admission.png) | S01 admitted badge and pass toast | `ac1d4121b851fdb8374af5916281d79d101aab59c0686026134f658e2e866edc` |
| [S01/S03 screenshot](evidence/2026-12-09-s01-s03-admitted-s02-symptom.png) | S01 and S03 admitted; S02's earlier `symptom_not_observed` failure | `ad6c938ebfe9354e2d5ac547b3784a642866f4afc6418ca4eb6abd32a7c22db9` |

The final screenshot is preserved byte-for-byte from the single image supplied in the December 10 message. Its capture time is not displayed; the filename records receipt date. The earlier images remain historical evidence and are superseded for current status by the final screenshot. The image contains no visible API keys, credentials or personal account details.

The six visible project checks confirm: the newest world compiles; the target domain is software; observability is present through decision-traces; there are 22 components against a minimum of 6; all 3 required scenarios are admitted; and all 3 admitted scenarios have complete sealed halves. The project shows a Submit button, not a submission receipt. Detailed per-scenario Admission reports, scores, seeds and job IDs were not supplied; none are invented. Six green project checks are not six independently inspected internal checks for every scenario.

## Corrections leading to these versions

S01 and S03 retained their agreed mechanisms. Conventional block YAML, a retained structured brief and omitted authored `instruction_md` allowed Swan's generated instruction field to remain inside one valid YAML mapping. The earlier JSON-object-plus-appended-YAML source was invalid. Native stored readback and the official strict loader verified the correction.

S02's earlier `reply-webhook-dropped` design compiled but failed `symptom_not_observed`: `webhooks_processed_once` already passed at paging. Timing/workload changes did not establish a completeness guarantee. With user approval, 1.0.3 models rejected normalized continuation events using `poison-message` on the existing adapter. The checks are `store_no_dead` and `store_fresh` on its existing input queue. Repair is adapter rollback followed by queue redrive; the oracle reads recovery evidence before submitting its finding and ending. This is an integration-event simulation, not the actual Pi lifecycle defect. See [mechanism sources](SOURCES.md).

The final S02 compatible offline scenario checks reported zero errors/warnings. Its stored source is one valid mapping with one generated instruction field, and private-file hashes match native metadata. File-based MCP checking still returned `world_compile` before queuing; this historical import-path error is superseded by the user's successful stored-scenario website result. The local packer's bundled catalogue did not contain Copperline; no forced package or world conversion was used.

## Preservation and remaining actions

The admitted scenario sources, world definitions and frozen predictions are unchanged. Current source paths are indexed in [world/README.md](world/README.md). Historical versions, full author-only investigation logs and diagnostic snapshots remain preserved locally; they are excluded from the curated commit rather than deleted.

[Prediction clarification](PREDICTIONS-CLARIFICATION.md) records the frozen document's historical version/status wording and S02 simulation mismatch without changing probabilities or scoring criteria.

All mandatory interim repository artifacts are present: the unchanged world and final scenario triplets under interim/world/, this Admission record and its final screenshot, SOURCES.md, and unchanged root PREDICTIONS.md with its separate clarification. The final screenshot confirms the six platform submission gates are satisfied. No personal scenario plays were performed and no `PLAYS.md` was created. No baseline-agent play report was supplied; the program's baseline evaluation and Parrot interview are separate assessment steps, not fabricated completed work. Confirm reviewer access to the private repository and submit its URL/final commit through the assignment workflow after review. This evidence update does not submit the project.
