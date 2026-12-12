"""Initialize the shared ledger from local evidence or stop before the next trial."""

import datetime as dt
import json
import sys
import time
import uuid
from pathlib import Path


DAY_MS = 86_400_000
HOUR_MS = 3_600_000
VALIDATION_RUNS = {
    "google": ("eVzTrbBp", "JxC5LGwT", "2ZB9xzPm"),
    "nvidia": ("afD5xR1L", "0vMETbU4", "nVBldzq0", "pUdZqsfo", "2bu7JUQg"),
}
NVIDIA_PROBES = ("kimi-probe-70iJFUBb", "lightning-probe-u75CXqjn", "lightning-probe-jp1LSGKg")


def seed(path, now):
    requests = []
    for provider, runs in VALIDATION_RUNS.items():
        for run in runs:
            trace = Path(f"runs/model-validation-{run}/calls.jsonl")
            request = None
            for line in trace.read_text(encoding="utf-8").splitlines():
                row = json.loads(line)
                if row.get("type") == "validation_request" and row.get("provider") == provider:
                    at = int(dt.datetime.fromisoformat(row["timestamp"].replace("Z", "+00:00")).timestamp() * 1000)
                    if at > now:
                        raise RuntimeError("Validation evidence is newer than the evaluation clock")
                    if at > now - DAY_MS:
                        request = dict(id=uuid.uuid4().hex, provider=provider, at=at, input=0)
                        if provider == "google":
                            request["input"] = (row["bytes"] * 3 + 9) // 10 + 1024
                        requests.append(request)
                    else:
                        request = None
                elif request and provider == "google" and row.get("type") == "call_end":
                    snapshots = row.get("rawProviderUsage") or []
                    if snapshots:
                        tokens = snapshots[-1]["usage"].get("promptTokenCount")
                        if type(tokens) is int and tokens >= 0:
                            request["input"] = tokens
    for run in NVIDIA_PROBES:
        probe = json.loads(Path(f"runs/{run}/probe.json").read_text(encoding="utf-8"))
        # The saved probes omit absolute timestamps. Debit these conservatively at launch.
        if probe["synthetic"] is False and probe["requests"] == 1:
            requests.append(dict(id=uuid.uuid4().hex, provider="nvidia", at=now, input=0))
    with path.open("x", encoding="utf-8") as stream:
        json.dump(dict(version=1, requests=sorted(requests, key=lambda row: row["at"]), blocks={}), stream)


def check(path, freeze, now, jobs=(Path("runs/heldout"),), required=None):
    for trace in (trace for root in jobs for trace in root.glob("*/*/agent/pi/routing-*.jsonl")):
        for line in trace.read_text(encoding="utf-8").splitlines():
            row = json.loads(line)
            if row.get("type") == "trial_usage":
                billed = row.get("usage", {}).get("billedUsd", {}).get("known", 0)
            else:
                billed = row.get("billedUsd")
            if isinstance(billed, (int, float)) and billed > 0:
                raise SystemExit(f"Stopped before the next trial: provider-reported charge in {trace}.")
    state = json.loads(path.read_text(encoding="utf-8"))
    for provider, block in state["blocks"].items():
        if block["until"] > now and (required is None or provider in required):
            until = dt.datetime.fromtimestamp(block["until"] / 1000, tz=dt.timezone.utc).isoformat()
            raise SystemExit(f"Stopped before the next trial: {provider} provider throttle ({block['kind']}) until {until}.")
    roll = freeze["operatorAttestation"]["google"]["dailyResetUtcHour"] * HOUR_MS
    google_start = ((now - roll) // DAY_MS) * DAY_MS + roll
    limits = {"google": (google_start, freeze["operatorAttestation"]["google"]["rpd"]),
              "nvidia": (now - DAY_MS + 1, freeze["nvidia"]["rpd"])}
    for provider, (start, limit) in limits.items():
        count = sum(row["provider"] == provider and row["at"] >= start for row in state["requests"])
        label = "confirmed daily window" if provider == "google" else "local rolling ceiling"
        print(f"{provider}: {count}/{limit} tracked calls ({label})", flush=True)
        needed = 1 if required is None else required.get(provider, 0)
        if needed and limit - count < needed:
            raise SystemExit(f"Stopped before the next trial: {provider} needs {needed} daily reservations; {limit - count} available.")


if __name__ == "__main__":
    action, ledger, frozen_file = sys.argv[1:]
    path = Path(ledger)
    now = time.time_ns() // 1_000_000
    frozen = json.loads(Path(frozen_file).read_text(encoding="utf-8"))
    if action == "seed":
        if not path.exists():
            seed(path, now)
    elif action == "check":
        check(path, frozen, now)
    else:
        raise SystemExit("Expected seed or check")
