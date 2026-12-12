"""Plan or serially execute the explicitly authorized corrected Best matrix."""

import argparse
from hashlib import sha256
import importlib.util
import json
import os
from pathlib import Path
import re
import shlex
import subprocess
import sys
import time

SOURCE = Path(__file__).resolve().parent.parent
SUBMISSION = "8a0e4dafb1c71b38c0c240e61ffd7df97dfba175"
SENSITIVE_FIRST = "swe-rebench/sigma67__ytmusicapi-909_interface"
FREE = "google/gemini-3.1-flash-lite,nvidia/nvidia/nemotron-3.5-lightning-30b-a3b"


def matrix(source):
    heldout = (source / "HELDOUT.md").read_text(encoding="utf-8")
    freeze = json.loads((source / "runs/flash-lite-lightning-frozen.json").read_text(encoding="utf-8"))
    if sha256(heldout.encode()).hexdigest() != freeze["heldoutSha256"] or freeze["trialCallLimit"] != 60:
        raise SystemExit("Frozen task list or request cap changed")
    ids = ["swe-rebench/" + value for value in re.findall(
        r"^\d+\. \[([\w-]+)\]\(https://hub\.harborframework\.com/tasks/swe-rebench/\1\)$", heldout, re.M)]
    manifest = json.loads((source / "evaluation/workspace-scopes.json").read_text(encoding="utf-8"))
    entries = manifest["tasks"]
    if manifest["version"] != 1 or len(ids) != 5 or len(set(ids)) != 5 or set(ids) != set(entries):
        raise SystemExit("Workspace manifest must identify exactly the five held-out tasks")
    ordered = []
    for task in sorted(ids, key=lambda task: task != SENSITIVE_FIRST):
        row = entries[task]
        expected = "sensitive" if task == SENSITIVE_FIRST else "routine"
        if row["scope"] != expected or not re.fullmatch(r"sha256:[a-f0-9]{64}", row["digest"]):
            raise SystemExit("Invalid frozen package digest or classification")
        ordered.append((task, row["digest"], expected))
    return freeze, ordered


def harbor_command(row, jobs, mounts):
    task, digest, scope = row
    return ["harbor", "run", "-t", f"{task}@{digest}", "-a", "evaluation.harbor_agent:RoutedPi",
            "--ak", "evaluation_mode=Best", "--ak", "corrected_best=true",
            "--ak", "experimental_file_errors=true",
            "--allow-agent-host", "generativelanguage.googleapis.com",
            *([] if scope == "sensitive" else ["--allow-agent-host", "integrate.api.nvidia.com"]),
            "--mounts", mounts, "--jobs-dir", str(jobs), "-n", "1", "-k", "1", "--max-retries", "0",
            "--environment-build-timeout-multiplier", "2",
            "--agent-setup-timeout-multiplier", "3"]


def shell(*args):
    return subprocess.check_output(args, text=True).strip()


def repository(path, *args):
    gitfile = path / ".git"
    if gitfile.is_file():
        entry = gitfile.read_text().strip()
        if not entry.startswith("gitdir: "):
            raise SystemExit("Invalid Git worktree pointer")
        pointer = entry.removeprefix("gitdir: ")
        if re.match(r"^[A-Za-z]:[/\\\\]", pointer):
            pointer = shell("wslpath", "-u", pointer)
        command = ("git", "--no-optional-locks", "--git-dir=" + str((path / pointer).resolve()), "--work-tree=" + str(path))
    else:
        command = ("git", "--no-optional-locks", "-C", str(path))
    return shell(*command, "-c", "core.autocrlf=true", "-c", "core.safecrlf=false", *args)


def append(path, row):
    with path.open("a", encoding="utf-8") as log:
        log.write(json.dumps(row) + "\n")


def run_corrected(freeze, ordered):
    import fcntl

    required_env = ("ROUTED_CORRECTED_REVISION", "ROUTED_ORIGINAL_CHECKOUT", "GEMINI_API_KEY", "NVIDIA_API_KEY")
    if os.environ.get("ROUTED_PHASE13_AUTHORIZED") != "yes" or os.environ.get("ROUTED_EXPERIMENTAL_FILE_ERRORS_APPROVED") != "yes":
        raise SystemExit("Separate Phase 13 and experimental signal authorizations are required")
    if any(not os.environ.get(name) for name in required_env) or os.environ.get("ROUTED_EVAL_COMMANDS_FILE"):
        raise SystemExit("Pinned revision, original checkout and existing free credentials are required without command catalogs")
    revision = os.environ["ROUTED_CORRECTED_REVISION"]
    if not re.fullmatch(r"[a-f0-9]{40}", revision) or repository(SOURCE, "rev-parse", "HEAD") != revision or repository(SOURCE, "status", "--porcelain"):
        raise SystemExit("Corrected revision does not match a clean verified checkout")
    if repository(SOURCE, "branch", "--show-current") != "codex/phase11-corrections":
        raise SystemExit("Corrected Best requires the correction branch")
    original = Path(os.environ["ROUTED_ORIGINAL_CHECKOUT"]).resolve(strict=True)
    if original == SOURCE or any(repository(original, "rev-parse", ref) != SUBMISSION for ref in ("HEAD", "main", "origin/main")):
        raise SystemExit("Original submission checkpoint is not intact")
    protected = ("HELDOUT.md", "PREDICTIONS.md", "RESULTS.md", "MEMO.md", "runs", "traces", "interim",
                 "policy/routing.flash-lite-lightning.v1.json")
    if (repository(SOURCE, "diff", "--name-only", SUBMISSION, "HEAD", "--", *protected)
            or repository(original, "diff", "--name-only", SUBMISSION, "--", *protected)):
        raise SystemExit("Protected submission files differ from the original checkpoint")
    if shell("harbor", "--version") != "0.28.0":
        raise SystemExit("Expected Harbor 0.28.0")
    os.umask(0o077)
    supervisor = Path.home().resolve() / ".cache/routed-corrected-best"
    supervisor.mkdir(parents=True, exist_ok=True)
    if shell("findmnt", "-n", "-o", "FSTYPE", "-T", str(supervisor)) not in {"ext4", "xfs", "btrfs"}:
        raise SystemExit("Corrected supervisor must use WSL-native storage")
    quota = original / "runs/.heldout-quota"
    ledger = quota / "quota.json"
    if not ledger.is_file() or not (quota / "launcher.lock").is_file():
        raise SystemExit("The original shared ledger and lock must exist")
    spec = importlib.util.spec_from_file_location("serial_quota", SOURCE / "evaluation/serial-quota.py")
    quota_module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(quota_module)
    with (quota / "launcher.lock").open("r+") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if (quota / "lock").exists():
            raise SystemExit("Shared quota ledger has an active or abandoned transaction")
        evidence = supervisor / revision
        evidence.mkdir()  # An attempted revision is never reopened or overwritten.
        jobs = evidence / "jobs"
        jobs.mkdir()
        progress = evidence / "attempts.jsonl"
        mounts = json.dumps([{"type": "bind", "source": str(quota), "target": "/tmp/routed-eval-quota"}])
        env = {**os.environ, "PYTHONPATH": str(SOURCE), "PYTHONDONTWRITEBYTECODE": "1", "ROUTED_EVAL_ARMED": "yes",
               "ROUTED_EVAL_FROZEN_FILE": str(SOURCE / "runs/flash-lite-lightning-frozen.json"),
               "ROUTED_FREE_MODELS": FREE, "ROUTED_TRIAL_CALL_LIMIT": "60"}
        env.pop("ROUTED_EVAL_ARTIFACTS_FILE", None)  # Match the original evaluation’s empty approved artifact list.
        for index, row in enumerate(ordered):
            task, digest, scope = row
            required = {"google": 60} if scope == "sensitive" else {"google": 60, "nvidia": 60}
            started = False
            try:
                if repository(SOURCE, "rev-parse", "HEAD") != revision or repository(SOURCE, "status", "--porcelain"):
                    raise SystemExit("Pinned corrected checkout changed")
                quota_module.check(ledger, freeze, int(time.time() * 1000),
                                   (original / "runs/heldout", jobs), required)
                before = set(jobs.iterdir())
                append(progress, {"task": task, "scope": scope, "digest": digest, "status": "started"})
                started = True
                subprocess.run(harbor_command(row, jobs, mounts), cwd=supervisor, env=env, check=True)
                new = set(jobs.iterdir()) - before
                results = [path for job in new for path in job.glob("*/result.json")]
                if len(results) != 1:
                    raise SystemExit("Expected exactly one new trial result")
                result_path = results[0]
                result = json.loads(result_path.read_text())
                if result.get("task_name") != task or result.get("reward_valid") is not True:
                    raise SystemExit("Corrected trial has a missing or invalid verifier outcome")
                traces = list((result_path.parent / "agent/pi").glob("routing-*.jsonl"))
                if len(traces) != 1:
                    raise SystemExit("Corrected trial has missing routing evidence")
                routing = [json.loads(line) for line in traces[0].read_text().splitlines() if line.strip()]
                stops = {"workspace-scope", "dispatch-policy", "trial-preflight", "zero-spend",
                         "local-input-ceiling", "local-daily-ceiling", "local-minute-ceiling",
                         "provider-daily-quota", "provider-minute-quota", "provider-quota-unknown"}
                if any(event.get("type") == "quota_throttle" or
                       (event.get("type") == "policy_block" and event.get("rule") in stops) or
                       (type(event.get("billedUsd")) in (float, int) and event["billedUsd"] > 0)
                       for event in routing):
                    raise SystemExit("Corrected trial stopped on a quota, billing or setup guard; evidence preserved")
                append(progress, {"task": task, "status": "recorded", "result": str(result_path)})
            except (OSError, ValueError, subprocess.CalledProcessError, SystemExit, KeyboardInterrupt) as failure:
                append(progress, {"task": task, "status": "stopped" if started else "not-run", "reason": str(failure) or type(failure).__name__})
                for pending, _, _ in ordered[index+1:]:
                    append(progress, {"task": pending, "status": "not-run", "reason": "previous stop"})
                raise SystemExit(f"Corrected Best stopped. See {progress}") from failure


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    execution = parser.add_mutually_exclusive_group(required=True)
    execution.add_argument("--dry-run", action="store_true")
    execution.add_argument("--execute", action="store_true")
    args = parser.parse_args()
    freeze, tasks = matrix(SOURCE)
    if args.dry_run:
        for row in tasks:
            print(shlex.join(harbor_command(row, Path("/WSL-EVIDENCE/jobs"),
                                           "<original-shared-quota-bind>")))
    else:
        run_corrected(freeze, tasks)
