# Recorded failures

| Incident | Verified observation | Disposition |
| --- | --- | --- |
| Early cross-provider continuation | The selected model switched, but the original session issued only one inference call. | Lifecycle correction verified in a later run. Related to interim S02. [Failed run](runs/foundation-VFjJb4d7/verification.txt) · [Successful run](runs/foundation-dCFyjTjQ/verification.txt) |
| Flash-Lite initial coding validation | Opening request received HTTP 429 for free-tier input tokens per minute. | Subsequent coding passed. [Quota evidence](runs/model-validation-JxC5LGwT/diagnostic.json) · [Pass](runs/model-validation-2ZB9xzPm/verification.json) |
| Kimi validation | Full smoke and a 237-byte probe timed out without an HTTP status. | Route removed from the active candidate. [Smoke](runs/model-validation-afD5xR1L/diagnostic.json) · [Probe](runs/kimi-probe-70iJFUBb/probe.json) |
| Lightning initial probe | HTTP 200 with completion usage equal to the 64-token cap. The historical trace has no finish reason. | The corrected probe completed at a 1,024-token cap. [Initial probe](runs/lightning-probe-u75CXqjn/probe.json) · [Pass](runs/lightning-probe-jp1LSGKg/probe.json) |
| Lightning coding preflight | Eight HTTP 200 calls ended in `toolUse`. Two edits failed and two denied Bash attempts followed successful writes. Pi aborted request 9 before transport. | The next attempt exposed only the permitted file tools and directed the model to return control to the external verifier after the writes. [Call trace](runs/model-validation-nVBldzq0/calls.jsonl) · [Diagnostic](runs/model-validation-nVBldzq0/diagnostic.json) |
| Lightning coding retest | Eight HTTP 200 calls ended in `toolUse` over roughly 29 seconds. The sequence was two failed reads, one successful write, three successful reads, a failed edit, and a successful edit. On call 7 the assistant correctly described the required repair. The harness aborted before transporting request 9. | The removed container's temporary workspace was never copied to evidence. The next run passed under the 20-request protocol, with normal completion and all five tests passing. [Retest trace](runs/model-validation-pUdZqsfo/calls.jsonl) · [Diagnostic](runs/model-validation-pUdZqsfo/diagnostic.json) · [Pass](runs/model-validation-2bu7JUQg/verification.json) |

The Lightning coding trace spans about 31.4 seconds from the first call start to abort. The eight successful HTTP responses reported 292,796 prompt tokens and 2,390 completion tokens in total, with a maximum of 1,140 output tokens on any call against an 8,192 cap. Billed cost was absent. The SDK run has no separate `pi-events.jsonl`, and the saved tool records omit the two edit error details. The extension logged `Validation request limit reached`, then the SDK returned exit code 1. The external coding assertions did not run.

The next coding protocol increases the internal preflight ceiling to 20 requests for both candidates. The assignment brief and final rubric specify the held-out evaluation and evidence, and neither prescribes an eight-request limit. The coding fixture, prompt, opening-length floor, output cap, normal completion, nonce, and unchanged external tests retain the existing requirements. Future failed coding runs preserve the expected files for separate diagnosis. Smoke and held-out budgets are unchanged.

## Official evaluation incidents recorded so far

| Arm and task | Observed incident | Evidence and disposition |
| --- | --- | --- |
| Best / Hermes WebUI | Harbor timed out after 1,800 seconds during environment startup. The continuing BuildKit build later reported an error, with no exported environment. | Invalid verifier outcome. The original attempt is retained. [Harbor job](runs/submission/2026-12-11__23-47-08/job-excerpt.log) · [Recovery record](evaluation/RECOVERY.md#incident-record) |
| Best / pyinfra | The agent exited 1. Host-side collection failed in `getcwd()`, leaving no valid verifier outcome. Sixty NVIDIA reservations were added in the agent interval. The exact agent exit cause and completed request count are unverified. | Keep the incomplete attempt and shared reservations. [Harbor job](runs/submission/2026-12-12__00-18-00/job-excerpt.log) · [Recovery record](evaluation/RECOVERY.md#incident-record) |
| Best / Copier, initial start | The launcher lost its working directory before Harbor initialized a trial. | Record the launcher incident separately and use the resumed trial's own evidence when reconciling the cell. [Recovery record](evaluation/RECOVERY.md#incident-record) |
| Best / Copier and ytmusicapi | The opening workspace guard blocked both sessions with `workspace-scope` and no dispatched request. The trace omits the exact rejection condition. | Both are valid verifier zeros caused by a launch-time policy rejection. [Copier result](runs/submission/2026-12-12__06-22-42/copier-org__copier-2646__hn8vJiS/result.json) · [ytmusicapi result](runs/submission/2026-12-12__06-37-11/sigma67__ytmusicapi-909_interfac__FtKSBxq/result.json) |
| Best / FuseSoC | All 60 Lightning responses ended in tool use. Request 61 was blocked by the local cap. The trace recorded no qualifying command or test failure and no model switch after the opening selection. | Valid verifier zero. Preserve `provider-quota` as the raw diagnostic label and identify the local cap as the cause. [Verifier result](runs/submission/2026-12-12__06-27-28/olofk__fusesoc-776_interface__QQYr6Ko/result.json) · [Routing trace](traces/routing-01a2684d-62d3-71f8-8e4e-a9915dec1dcf.jsonl) |
| B / Hermes WebUI | All 60 Lightning responses ended in tool use. The local cap blocked request 61. The trace includes scope refusals and missing-file errors. | Valid verifier zero under the frozen tool and request limits. [Trial result](runs/submission/2026-12-12__06-41-01/nesquena__hermes-webui-330_inter__NqVTPaQ/result.json) |
| B / pyinfra | The trace records 60 Lightning responses with usage. The local cap then blocked the next request. | Valid verifier zero. This is separate from the original invalid Best attempt. [Trial result](runs/submission/2026-12-12__06-50-04/pyinfra-dev__pyinfra-1679_interf__MB6W34Z/result.json) |
| B / Copier | The opening guard reported `workspace-scope`. No inference was dispatched. | Valid verifier zero. [Trial result](runs/submission/2026-12-12__06-59-57/copier-org__copier-2646__KvW8md5/result.json) |
| B / FuseSoC | The saved Pi session records an NVIDIA HTTP 502 `Bad Gateway` on request 26. The first 25 requests have reported usage. | Valid verifier zero after a provider error. The official run retains its observed outcome. [Trial result](runs/submission/2026-12-12__07-04-27/olofk__fusesoc-776_interface__isxQBAR/result.json) · [Sanitized provider error](traces/b-fusesoc-provider-error.json) |
| B / ytmusicapi | The opening guard reported `workspace-scope`. No inference was dispatched. | Valid verifier zero. [Trial result](runs/submission/2026-12-12__07-12-02/sigma67__ytmusicapi-909_interfac__SzaicrN/result.json) |
| A / Hermes WebUI | Flash-Lite at the frozen high effort completed normally after 27 requests. The independent verifier awarded zero. | Valid task failure. The agent log records no policy error. [Trial result](runs/submission/2026-12-12__07-15-41/nesquena__hermes-webui-330_inter__diy3erg/result.json) |
| A / pyinfra | Flash-Lite at the frozen high effort completed normally after seven requests. The independent verifier awarded zero. | Valid task failure. The agent log records no policy error. [Trial result](runs/submission/2026-12-12__07-22-43/pyinfra-dev__pyinfra-1679_interf__DxZ8f2W/result.json) |
| A / Copier | The opening guard reported `workspace-scope`. The same task was blocked before inference in A, B and Best. | Valid verifier zero. [Trial result](runs/submission/2026-12-12__07-28-06/copier-org__copier-2646__g5WY9ao/result.json) |
| A / ytmusicapi | The opening guard reported `workspace-scope`. The same task was blocked before inference in A, B and Best. | Valid verifier zero. [Trial result](runs/submission/2026-12-12__07-40-02/sigma67__ytmusicapi-909_interfac__wigRVDz/result.json) |

The recovery changed the host process working directory and environment startup timeout. The existing model settings, routing policy, quota history and verification criteria were preserved. The earlier Copier launcher failure had no trial or verifier result of its own.

## Frozen prediction adjudication

The original frozen forecasts apply to eligible tuning and held-out opportunities. The reviewed held-out evidence yields **zero fully adjudicable forecast outcomes out of three**. The Brier score is unavailable because the denominator for the mean of `(prediction − outcome)²` is zero. Historical foundation tests, provider preflight and supplementary integration fixtures are outside this held-out adjudication. [Frozen predictions](PREDICTIONS.md) · [Official traces](traces/README.md)

| Forecast | Held-out adjudication |
| --- | --- |
| S01 · policy bypass | Unknown across the complete exposure. No bypass was established by the saved dispatch records. Scope rejections are guard enforcement, and pyinfra Best lost its agent trace. |
| S02 · lost continuation | No evaluable opportunity in the saved held-out traces. None shows a successful mid-session switch requiring another inference. The original incomplete pyinfra attempt cannot establish a switch. |
| S03 · telemetry normalization | Unknown. The exports preserve normalized fields and billing provenance. They lack the independently retained raw field-presence evidence needed to adjudicate the mapping across all eligible calls. |

## Supplementary failures and follow-up

| Evidence | Observed result |
| --- | --- |
| Phase 8, session 01a268c4-de5d-71f8-8261-4f1c6abe5aac | NVIDIA HTTP 200, then Google HTTP 400 over missing tool-call thought signature. Flash-Lite did not complete the response. |
| Phase 12, session 01a26993-cfde-7118-b880-83eaab1a759a | Both providers returned HTTP 200. The patched serializer preserved the matched tool pair and nonce within one Pi session. The full fixture failed because the model replied with exit 1 while the approved command returned 7. Visible content had the nonce and the native result carried 7 in internal details. The Google response payload omitted that internal metadata. |
| Phase 12C | All 13 live checks passed. The genuine exit 7 and exact nonce appeared in tool output, on Google’s wire and in Flash-Lite’s reply. Both providers returned HTTP 200 in one native session. |

See the [sanitized supplementary evidence](SUPPLEMENTARY_EVIDENCE.md). These fixtures use a trusted command catalog in an unrelated synthetic workspace. They do not add a held-out run, replace a reward, or create a tuning or held-out opportunity for S02.

S02 requires a recorded successful switch with required follow-on inference in an eligible tuning or held-out run. The saved original runs provide no such opportunity. The unavailable pyinfra agent trace cannot establish a missed dispatch. A provider request that starts and then errors is outside S02's recurrence criterion. S02 remains unadjudicated and the Brier score remains unavailable.


## Corrected Best failures

| Trial | What the saved evidence establishes |
| --- | --- |
| Initial ytmusicapi | Harbor stopped in agent setup after 360 seconds. Environment setup had completed in 12.7 seconds. Agent execution and verification never started, so the result is invalid. The other four tasks were unattempted on this revision. [Initial result](runs/corrected-best/8aa33df7ee1e3a37ad86442b17a6d703a4ce4fb5/jobs/2026-12-12__14-56-08/sigma67__ytmusicapi-909_interfac__KCHWyCN/result.json) |
| Recovered ytmusicapi | Admitted as sensitive and all 29 calls used Flash-Lite. One approved read failed with `EISDIR` on a directory. The rolling file-error count stayed at one. The agent finished and the verifier issued a valid zero. [Result and counts](runs/corrected-best/891a14d60ef50336c1a24a3333be2a7ed61db5f4/jobs/2026-12-12__15-23-14/sigma67__ytmusicapi-909_interfac__2ybZk8j/result.json) |
| Recovered Hermes WebUI | NVIDIA HTTP 502 ended request 33. Pi returned exit 1 and Harbor emitted `NonZeroAgentExitCodeError`. Two approved reads failed with `ENOENT` on separated turns. The verifier completed with a valid zero, and request 33 has no reported token usage. [Result and counts](runs/corrected-best/891a14d60ef50336c1a24a3333be2a7ed61db5f4/jobs/2026-12-12__15-31-19/nesquena__hermes-webui-330_inter__VEbQpcS/result.json) |
| Recovered pyinfra | All 48 requests reached Lightning. Denied paths, unavailable tools and an argument-validation error did not qualify as executed file-tool failures. The agent finished and the verifier issued a valid zero. [Result and counts](runs/corrected-best/891a14d60ef50336c1a24a3333be2a7ed61db5f4/jobs/2026-12-12__15-38-45/pyinfra-dev__pyinfra-1679_interf__ZvwuKxd/result.json) |
| Recovered Copier | The workspace passed admission. The local `trial-request-cap` blocked the would-be 61st request. Pi returned exit 1 and the verifier issued a valid zero. No provider quota error caused this exit. [Result and counts](runs/corrected-best/891a14d60ef50336c1a24a3333be2a7ed61db5f4/jobs/2026-12-12__15-47-57/copier-org__copier-2646__iAVQqu2/result.json) |
| Recovered FuseSoC | Unattempted. Launcher headroom required 60 NVIDIA reservations and the ledger had 55. There is no agent or verifier outcome. [Recorded stop](runs/corrected-best/891a14d60ef50336c1a24a3333be2a7ed61db5f4/attempts.jsonl) |

These events add no adjudicable frozen S02 opportunity. Opening selections, requests that started and errored, and the undispatched FuseSoC cell are outside that criterion. None of the corrected trials switched models mid-session. The supplementary fixtures use an unrelated task and remain outside eligible tuning and held-out exposure. [Frozen criteria](PREDICTIONS.md#s02--lost-execution-continuation)
