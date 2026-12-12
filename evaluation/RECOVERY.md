# Held-out recovery

Deadline is December 12, 2026 at 23:00 EAT. This recovery leaves the frozen pair, policy, request ceilings, official tasks and verifier unchanged. It applies a 2× environment-start timeout to every resumed arm and starts the host-side Harbor process from a WSL-native directory. The repository, job directory, config and shared quota mount keep their existing absolute `/mnt/c` paths.

## Incident record

| Slot | Evidence and disposition |
| --- | --- |
| 1 · Best / Hermes WebUI | Harbor aborted environment startup after 1,800 seconds. BuildKit continued for 36m51s and marked the build `Error` after 5 of 6 steps. The base download and `uv` layer completed, but the image was not exported. The trial has no valid verifier result. Keep this infrastructure failure as recorded. [Original job](../runs/submission/2026-12-11__23-47-08/job-excerpt.log) |
| 2 · Best / pyinfra | The environment built. A later Compose build exported the image in 1.7 seconds with cached steps. The Pi subprocess exited 1 after about 6m26s. Host-side log and artifact transfers then hit `FileNotFoundError` in `os.getcwd()`. Harbor recorded no verifier result and `reward_valid=false`. Keep this attempt and its quota reservations. [Original job](../runs/submission/2026-12-12__00-18-00/job-excerpt.log) |
| 3 · Best / Copier | The launcher recorded the line before Harbor initialization. No Copier trial directory, cached Copier environment or corresponding agent usage was present at inspection. Resume here as the first unstarted trial. |

The `/mnt/c` DrvFS mount and repository are reachable now. HEAD is `aa462470c9d2a2407068e5f696a22f07cb030370`. The frozen configuration, task list, predictions and interim files match that commit. The recorded adapter source and quota bind paths already used `/mnt/c`. The failure establishes that the old host processes lost a usable current directory. The surviving logs do not identify what invalidated it. Harbor's only explicit host mount was `runs/.heldout-quota` at `/tmp/routed-eval-quota`, and automatic artifact mounting was not enabled. The agent worktree was outside that bind and Git shows no tracked changes from the trials. Running the supervisor on WSL storage prevents it from depending on a DrvFS directory for `getcwd()`.

The ledger shows 13 Google and 95 NVIDIA reservations. The 60 new NVIDIA reservations are inside pyinfra's agent interval. The final reservation was at 00:41:10.042 EAT, about 2.54 seconds before exit. This matches the frozen total-request ceiling. Exhaustion on the next call is the leading explanation for exit 1. The Pi output was not collected, the stopped trial left no local container or volume to recover, and the ledger contains reservations rather than HTTP responses. The exact exit branch and number of provider-completed requests remain unknown. The ledger has no recorded provider throttle block. Its incident SHA-256 is `264947D1C4060A7A0E9C63A30345C4DD02C3B131C782CE04C5713BC41CDFD8FB`. Preserve its current file, including the 60 reservations.

## Commands used during recovery

This section records the original local WSL recovery commands. The local recovery helper and its quota-check path adjustment are retained alongside the original evidence. The final submission uses the frozen launch sources. `prebuild` used Harbor's `task download --cache` for missing packages and Docker's build or pull operation for each environment. It launched no agents or verifiers. The Harbor 0.28.0 option `--environment-build-timeout-multiplier 2` doubled the task's environment window while preserving agent and verifier timeouts.

```bash
cd /mnt/c/path/to/routed-harness
source "$HOME/.venvs/harbor/bin/activate"
bash evaluation/recover-heldout.sh prebuild
```

After prebuild succeeds, reuse the original trusted scope and both free API keys. The resume command starts at Copier, skips Hermes and pyinfra, and blocks if a Copier trial already exists. It records future attempts separately and reuses the existing quota ledger without reseeding it.

```bash
cd /mnt/c/path/to/routed-harness
source "$HOME/.venvs/harbor/bin/activate"
[[ -n ${GEMINI_API_KEY:-} ]] || { read -rsp 'Google free API key: ' GEMINI_API_KEY; printf '\n'; }
[[ -n ${NVIDIA_API_KEY:-} ]] || { read -rsp 'NVIDIA Build free API key: ' NVIDIA_API_KEY; printf '\n'; }
read -rp 'Original trusted workspace scope (routine or sensitive): ' ROUTED_EVAL_SCOPE_CLASS
export GEMINI_API_KEY NVIDIA_API_KEY ROUTED_EVAL_SCOPE_CLASS
ROUTED_EVAL_ARMED=yes bash evaluation/recover-heldout.sh resume
```

Keep the two invalid verifier outcomes separate from scored results. Report the initial Copier event as a pre-initialization launcher failure. Link the resume verifier outputs normally and record any matrix cells missing at the deadline. A new Hermes or pyinfra attempt requires a separate decision and is excluded from this procedure.
