# Routed Harness policy v1

The authority for official routing is the versioned [Flash-Lite and Lightning policy](policy/routing.flash-lite-lightning.v1.json) embedded in the [frozen configuration](runs/flash-lite-lightning-frozen.json). The original [routing policy](policy/routing.v1.json) is retained for historical configurations. Task text, tool output and engine recommendations cannot change the active policy. The extension applies policy before Pi’s opening request and after eligible tool turns. Pi continues to own the session and its context.

## Rules and precedence

| Rule | Behavior |
| --- | --- |
| Exact allowlist and free route | A model must be listed, marked validated, on the approved native transport, configured with authentication and explicitly listed in the operator’s free-route configuration. |
| $0 per task | The frozen Google route requires the attested billing-disabled free project. The exact NVIDIA Build route requires the operator's free-endpoint attestation. Historical OpenRouter configurations require the exact `:free` model and zero ceilings for input, output and request charges. A positive provider-reported total blocks further calls in the task. Missing billed cost stays unknown. Commercial references and Pi catalog estimates never establish what a provider billed. |
| Sensitive work | `payments` and `auth` path components are protected, case-insensitively. Sensitive and unknown scopes require tier 2 from their first call. Routine work starts at tier 1 and requires an isolated workspace free of protected paths. File-tool-only Harbor runs leave Git metadata in place for the verifier and block all agent paths into it. Shell-backed command scopes require a history-free workspace. |
| Runtime escalation | One approved test’s nonzero exit or two nonzero ordinary command exits within the last three usable command outcomes require tier 2 before the next call. A test stays latched until the same approved test ID returns zero. An unavailable exit breaks the clean streak and leaves the latch and command window intact. |
| No-switch conditions | A command in progress prevents switching. Following a model change, two completed assistant turns inhibit discretionary switches. Mandatory restrictions take precedence. When the current model is ineligible during a blocked transition, generation stops. |
| Step-down | Tier 2 remains the floor until three consecutive successful assistant turns without an approved command or test failure, no failed test latch and no remaining cooldown. Only routine tasks can return to tier 1. |
| Latency and recommendations | The 30-second response target guides preference among eligible candidates. The extension tracks the most recent response duration per model within the task. Duration and confidence are experimental heuristics. Neither establishes a service guarantee or overrides a mandatory rule. |

If no candidate fits all mandatory rules, Pi aborts the request. The recommendation interface returns a model, effort and confidence. Where a recommended model or effort is ineligible, policy picks an eligible option deterministically and validates it again before transport. The dispatch guard also checks the selected model’s native endpoint, effective effort, serialized effort, tool set and workspace. An unsuccessful model change leaves a dispatch failure latched. Pi 1.8.0 can report errors from `before_provider_request` and continue through that hook, so the guard explicitly aborts the native request.

The rule-based engine recommends tier 2/high for a failed test or the command threshold, otherwise tier 1/medium. The weighted engine adds 70 points for a latched test, 30 per failed command up to 60, and 15 for the previous response exceeding the latency target. At 50 it recommends tier 2, and at 70 it recommends high effort. Ties within a tier use the exact model key in lexical order. After two failed commands and a quick response, the engines recommend tier 2/high and tier 2/medium respectively. Both escalations require an eligible, attested tier-2 route.

The economics comparison runs after the policy resolves mandatory rules and before changing the model or effort. A more expensive discretionary change can be deferred when the current route still qualifies and both estimates use priced write assumptions. Unknown rates or volumes yield conditional estimates. Evidence is recorded in Pi session entries of type `routing-economics`. See [Phase 6 design and limits](PHASE6_DESIGN.md).

`/route` shows the latest policy decision and the available task accounting. `/route-off` pins the current pool's high tier for the next task and disables child delegation. Allowlist, security floor, tool scope, free-route and quota checks remain active. The task receipt reports model mix, known and missing usage, cache hit rate where measurable and an estimated pinned-A reference cost based on the observed token volume under a cold-input assumption.

## Model pool and trusted launch settings

- The bundled historical policy uses OpenRouter Nemotron and Google Hydrogen. The official evaluation policy assigns NVIDIA Lightning to tier 1 at endpoint-default reasoning and Google Flash-Lite to tier 2 at medium or high effort. A pins Flash-Lite at high. B pins Lightning. Both evaluation routes passed full live smoke and coding validation. The operator must attest both exact free routes before freezing. [Evaluation policy](policy/routing.flash-lite-lightning.v1.json) · [Tier rationale, evidence and freeze](evaluation/FLASH_LITE_LIGHTNING.md).
- Load [extensions/routing/session.ts](extensions/routing/session.ts) explicitly as a trusted Pi 1.8.0 extension. Keep the extension, policy and command configuration outside the task workspace. Disable discovery of other extensions, skills and context files (`--no-extensions --no-skills --no-context-files`). Use an isolated Pi profile and a fresh session for a different task security scope. Verify that the routing extension loads before handing the session to a workload. Pi can start if an explicitly requested extension is missing or fails to load before registering any hooks.
- Set `ROUTED_ENGINE` to `rules` (default) or `weighted`. Set `ROUTED_SCOPE_ROOT` to the absolute path of the dedicated task workspace and use it as Pi’s working directory. Set `ROUTED_SCOPE_CLASS` to `routine` or `sensitive`. Any other value requires the sensitive floor. Give the model only task inputs already cleared for that scope.
- `ROUTED_FREE_MODELS` takes comma-separated exact `provider/id` keys and defaults to an empty set. Set it only after verifying free access. For Google, configured authentication and a native Google URL alone cannot prove free-project or billing status. Supply credentials through the trusted launcher, never through the task or workspace.
- `ROUTED_COMMANDS_FILE` is an optional operator-owned JSON map outside the workspace. Each ID has a `kind` of `test` or `command`, plus fixed `argv` starting with an absolute executable. For example, `{"unit":{"kind":"test","argv":["/usr/bin/node","--test","tests/unit.test.js"]}}`. Adjust the path to the installed system executable. The model selects an ID through `routing_check`. It cannot supply raw arguments, override the kind, or turn printed text into a trusted exit status.

## Tool boundary and limitations

The extension allows only Pi’s scoped `read`, `write`, `edit` and approved checks. It checks canonical workspace membership and rejects links, hard-linked files and special files. The ordinary Pi Bash tool is outside the active tool set, and Pi’s interactive and RPC shell hook returns a refusal. Direct shell execution by trusted SDK callers bypasses that hook and is outside the supported launch path.

Approved commands run on Linux under Landlock ABI 4 or later. They can read and execute the trusted system toolchain and operate inside the workspace. The launcher strips credentials from the child environment, denies TCP connections and prevents creating symlinks and special files. It caps execution at 30 seconds and output at 256 KiB. Keep secrets and unrelated mounts out of the workspace and readable toolchain directories. Use a dedicated container with no shared host sockets, untrusted concurrent workspace writers or additional extensions. Landlock here is a filesystem control with TCP restrictions. It does not provide complete network or process isolation, detect copied sensitive data, or classify text already present in a prompt or session.

This scope supports editing and running installed tests on an exported project. It excludes Git history, workspaces that need symlinked dependencies, and arbitrary interactive shell commands. A mixed repository containing protected source requires sensitive classification or an isolated routine export. Sensitive tasks and escalations block when the tier-2 route lacks free-route attestation or any other mandatory eligibility condition.

## Auxiliary requests in batch evaluation

Use Pi's noninteractive print or JSON mode with the routing extension explicitly loaded and discovery disabled. Interactive bug reporting and direct SDK summary calls are outside this launch path. Pi dispatches its native summaries outside the routed request hook. The routing extension cancels manual, threshold and overflow compaction and tree-summary requests at their native preflight hooks. It also stops background cache refreshes. Keep `cacheWarming` set to `off` in the trusted evaluation profile. Confirm extension activation before allowing any live calls.

An overflowing routed task may fail because it cannot compact and retry. A threshold cancellation does not promise that a later turn will fit. Pi retains its normal context and tool handling. The offline success fixture temporarily omits only the compaction cancellation hook to check the local cache reset after a native compaction. That fixture is for tests and is excluded from evaluation.

The network-disabled Harbor 0.28.0 fixture verified Pi 1.8.0 extension activation, trusted scope, a child session and the independent verifier outcome. The official batch uses the same guarded adapter. Approved command and test signals require a trusted command catalog. [Fixture evidence](runs/harbor-offline-fixture/final-pair-summary.json)

## Offline verification

From the repository in WSL, run:

```bash
bash tests/run-routing-acceptance.sh
```

The runner uses the existing image `routed-harness-pi:1.8.0`, disables networking, mounts sources read-only, and uses synthetic credentials and in-memory provider responses. The suite checks policy conflicts, fixture shell and file boundaries, numeric exit status, forged instructions in prompts and command output, opening and mid-run dispatch failures, both runtime escalation signals, a three-clean-turn recovery, task reset, and a reported positive charge stopping follow-up. [Acceptance suite](tests/routing-acceptance.mjs)
