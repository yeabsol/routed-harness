"""Network-free checks of corrected Best matrix and quota gates."""

import importlib.util
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time

source = Path(__file__).resolve().parents[1]

def module(file):
    spec = importlib.util.spec_from_file_location(file, source / "evaluation" / (file + ".py"))
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result

runner = module("launch-corrected-best")
quota = module("serial-quota")
freeze, rows = runner.matrix(source)
assert len(rows) == 5 and rows[0][0] == runner.SENSITIVE_FIRST
assert [row[2] for row in rows] == ["sensitive", "routine", "routine", "routine", "routine"]
assert len({row[0] for row in rows}) == 5
for row in rows:
    cmd = runner.harbor_command(row, Path("/SEPARATE/jobs"), "test mount")
    assert cmd[cmd.index("-t") + 1] == row[0] + "@" + row[1]
    assert cmd.count("evaluation_mode=Best") == 1
    assert "evaluation_mode=A" not in cmd and "evaluation_mode=B" not in cmd
    assert "corrected_best=true" in cmd and "experimental_file_errors=true" in cmd
    assert cmd[cmd.index("--jobs-dir") + 1] == "/SEPARATE/jobs"
    assert cmd[cmd.index("--environment-build-timeout-multiplier") + 1] == "2"
    assert cmd[cmd.index("--agent-setup-timeout-multiplier") + 1] == "3"
    assert cmd[cmd.index("--max-retries") + 1] == "0"
    assert ("integrate.api.nvidia.com" in cmd) == (row[2] == "routine")
script = source / "evaluation/launch-corrected-best.py"
dry = subprocess.run(["python3", "-I", "-B", str(script), "--dry-run"],
                     capture_output=True, text=True, check=True)
assert len(dry.stdout.splitlines()) == 5
blocked = subprocess.run(["python3", "-I", "-B", str(script), "--execute"],
                         env={"PATH": os.environ["PATH"]}, capture_output=True, text=True)
assert blocked.returncode and "authorizations are required" in blocked.stderr
with tempfile.TemporaryDirectory() as temp:
    base = Path(temp)
    ledger = base / "quota.json"
    now = int(time.time() * 1000)
    ledger.write_text(json.dumps({"requests": [{"provider": "nvidia", "at": now} for _ in range(500)],
                                  "blocks": {"nvidia": {"until": now + 1000, "kind": "daily"}}}))
    quota.check(ledger, freeze, now, (base,), {"google": 60})
    try:
        quota.check(ledger, freeze, now, (base,), {"google": 60, "nvidia": 60})
    except SystemExit as failure:
        assert "nvidia provider throttle" in str(failure)
    else:
        raise AssertionError("Required throttle did not stop routine trial")
    trace = base / "job/trial/agent/pi/routing-synthetic.jsonl"
    trace.parent.mkdir(parents=True)
    trace.write_text(json.dumps({"type": "usage", "billedUsd": 1}))
    try:
        quota.check(ledger, freeze, now, (base,), {"google": 60})
    except SystemExit as failure:
        assert "provider-reported charge" in str(failure)
    else:
        raise AssertionError("Charge must stop even when its provider is not needed")
print("PASS network-free corrected matrix: exact order, pinned digests, separated jobs and authorization/quota gates")
