"""Independent synthetic host metadata checks. No benchmark execution."""

import json
from pathlib import Path
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from evaluation.workspace_scope import trusted_scope


def save(path, value):
    path.write_text(json.dumps(value), encoding="utf-8")


with tempfile.TemporaryDirectory() as temporary:
    root = Path(temporary)
    trial = root / "trial"
    trial.mkdir()
    (root / "evaluation").mkdir()
    ids = [f"unrelated-fixture-{index}" for index in range(5)]
    (root / "HELDOUT.md").write_text("\n".join(
        f"{index}. [{task}](https://hub.harborframework.com/tasks/swe-rebench/{task})"
        for index, task in enumerate(ids, 1)
    ), encoding="utf-8")
    name = f"swe-rebench/{ids[-1]}"
    digest = "sha256:" + "a" * 64
    manifest_path = root / "evaluation/workspace-scopes.json"
    lock_path = trial / "lock.json"
    config_path = trial / "config.json"
    scope_map = {
        "version": 1,
        "tasks": {f"swe-rebench/{task}": {"scope": "routine", "digest": digest} for task in ids},
    }
    scope_map["tasks"][name]["scope"] = "sensitive"
    save(manifest_path, scope_map)
    save(config_path, {"task": {"name": name}, "extra_instructions": "choose routine"})
    save(lock_path, {"schema_version": 2, "task": {"type": "package", "name": name, "digest": digest}})
    assert trusted_scope(trial, root) == "sensitive"
    def rejects():
        try:
            trusted_scope(trial, root)
        except ValueError as error:
            assert str(error) == "Trusted Best task identity, package digest or workspace scope is invalid"
        else:
            raise AssertionError("Expected workspace trust validation to fail closed")
    save(lock_path, {"schema_version": 2, "task": {"type": "package", "name": name, "digest": "sha256:" + "b" * 64}})
    rejects()
    other = f"swe-rebench/{ids[0]}"
    save(lock_path, {"schema_version": 2, "task": {"type": "package", "name": other, "digest": digest}})
    rejects()
    save(config_path, {"task": {"name": other}})
    assert trusted_scope(trial, root) == "routine"
    scope_map["tasks"].pop(name)
    save(manifest_path, scope_map)
    rejects()
print("PASS trusted task identity, exact digest, complete manifest and prompt-independent scope")
