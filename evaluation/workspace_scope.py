"""Resolve corrected Best scope from host-owned Harbor trial metadata."""

import json
import re
from pathlib import Path


def trusted_scope(trial_dir: Path, source: Path) -> str:
    try:
        manifest = json.loads((source / "evaluation/workspace-scopes.json").read_text(encoding="utf-8"))
        config = json.loads((trial_dir / "config.json").read_text(encoding="utf-8"))
        lock = json.loads((trial_dir / "lock.json").read_text(encoding="utf-8"))
        ids = re.findall(
            r"^\d+\. \[([\w-]+)\]\(https://hub\.harborframework\.com/tasks/swe-rebench/\1\)$",
            (source / "HELDOUT.md").read_text(encoding="utf-8"),
            re.MULTILINE,
        )
        entries = manifest["tasks"]
        if manifest["version"] != 1 or len(ids) != 5 or set(entries) != {f"swe-rebench/{task}" for task in ids}:
            raise ValueError
        for entry in entries.values():
            if entry["scope"] not in {"routine", "sensitive"} or not re.fullmatch(r"sha256:[a-f0-9]{64}", entry["digest"]):
                raise ValueError
        task = lock["task"]
        selected = entries[config["task"]["name"]]
        if lock["schema_version"] != 2 or task["type"] != "package" or task["name"] != config["task"]["name"]:
            raise ValueError
        if task["digest"] != selected["digest"]:
            raise ValueError
        return selected["scope"]
    except (KeyError, OSError, TypeError, ValueError):
        raise ValueError("Trusted Best task identity, package digest or workspace scope is invalid") from None
