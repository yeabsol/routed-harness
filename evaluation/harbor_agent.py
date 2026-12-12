"""Headless Routed Harness adapter for Harbor 0.28.0."""

import json
import os
import shlex
from importlib.metadata import version
from pathlib import Path
from typing import Literal

from harbor.agents.installed.pi import Pi, PiOptions

from evaluation.workspace_scope import trusted_scope


SOURCE = Path(__file__).resolve().parent.parent
CONTROL = "/tmp/routed-harness-control"
QUOTA = "/tmp/routed-eval-quota"


class RoutedPiOptions(PiOptions):
    evaluation_mode: Literal["A", "B", "Best"] = "Best"
    fixture: bool = False
    corrected_best: bool = False
    experimental_file_errors: bool = False


class RoutedPi(Pi):
    options_model = RoutedPiOptions
    options: RoutedPiOptions

    def __init__(self, *args, **kwargs):
        kwargs["version"] = kwargs.get("version") or "1.8.0"
        super().__init__(*args, **kwargs)
        if version("harbor") != "0.28.0" or self._version != "1.8.0":
            raise ValueError("Use Harbor 0.28.0 and Pi 1.8.0")
        self.evaluation_mode = self.options.evaluation_mode
        self.fixture = self.options.fixture
        self.corrected_best = self.options.corrected_best
        self.experimental_file_errors = self.options.experimental_file_errors
        if self.experimental_file_errors and (not self.corrected_best or
                os.environ.get("ROUTED_EXPERIMENTAL_FILE_ERRORS_APPROVED") != "yes"):
            raise ValueError("Experimental corrected Best file errors require separate authorization")
        if self.corrected_best and (self.fixture or self.evaluation_mode != "Best"):
            raise ValueError("The corrected protocol is only available for Best")

    async def install(self, environment):
        if not self.fixture:
            await super().install(environment)

    async def run(self, instruction, environment, context):
        if not self.fixture and os.environ.get("ROUTED_EVAL_ARMED") != "yes":
            raise RuntimeError("Evaluation is not armed")
        if self.corrected_best:
            if os.environ.get("ROUTED_EVAL_COMMANDS_FILE"):
                raise ValueError("Corrected Best requires file tools without a command catalog")
            scope = trusted_scope(self.logs_dir.parent, SOURCE)
        else:
            scope = "routine" if self.fixture else os.environ.get("ROUTED_EVAL_SCOPE_CLASS")
        if scope not in {"routine", "sensitive"}:
            raise ValueError("Trusted workspace classification is required")
        await self.exec_as_agent(environment, command=f"umask 077 && mkdir -p {CONTROL}")
        for folder in ("extensions", "policy", "evaluation"):
            await environment.upload_dir(SOURCE / folder, f"{CONTROL}/{folder}")
        prompt_path = f"{CONTROL}/instruction.md"
        await self._upload_config_text(environment, content=instruction, remote_path=prompt_path, filename="instruction.md")
        env = {"ROUTED_EVAL_ARMED": "yes", "ROUTED_SCOPE_CLASS": scope,
               "ROUTED_ENGINE": os.environ.get("ROUTED_ENGINE", "rules"),
               "ROUTED_CORRECTED_BEST": "yes" if self.corrected_best else "no",
               "ROUTED_OPAQUE_SYMLINKS": "yes" if self.corrected_best else "no",
               "ROUTED_EXPERIMENTAL_FILE_ERRORS_APPROVED": "yes" if self.experimental_file_errors else "no"}
        mock = ""
        if self.fixture:
            remote = f"{CONTROL}/mock-provider.mjs"
            await environment.upload_file(SOURCE / "tests/harbor-fixture/mock-provider.mjs", remote)
            mock = f"--import {remote}"
            env.update({"PI_OFFLINE": "1", "ROUTED_EVAL_FIXTURE": "yes", "GEMINI_API_KEY": "offline-placeholder-not-a-key",
                        "NVIDIA_API_KEY": "offline-placeholder-not-a-key",
                        "ROUTED_FREE_MODELS": "google/gemini-3.1-flash-lite,nvidia/nvidia/nemotron-3.5-lightning-30b-a3b"})
        else:
            freeze = os.environ.get("ROUTED_EVAL_FROZEN_FILE")
            if not freeze:
                raise RuntimeError("Live benchmark requires the frozen, verified pair")
            for filename, source in (("HELDOUT.md", SOURCE / "HELDOUT.md"), ("frozen.json", Path(freeze))):
                target = f"{CONTROL}/{filename}"
                await self._upload_config_text(environment, content=source.read_text(encoding="utf-8"),
                                               remote_path=target, filename=filename)
            env["ROUTED_EVAL_FROZEN_FILE"] = f"{CONTROL}/frozen.json"
            env["ROUTED_QUOTA_DIR"] = QUOTA
            for name in ("GEMINI_API_KEY", "NVIDIA_API_KEY", "ROUTED_FREE_MODELS", "ROUTED_TRIAL_CALL_LIMIT"):
                if os.environ.get(name):
                    env[name] = os.environ[name]
        if self.evaluation_mode == "Best":
            artifact_config = os.environ.get("ROUTED_EVAL_ARTIFACTS_FILE")
            approved = ["reference.txt"] if self.fixture else (
                json.loads(Path(artifact_config).read_text(encoding="utf-8")) if artifact_config else [])
            target = f"{CONTROL}/artifacts.json"
            await self._upload_config_text(environment, content=json.dumps(approved), remote_path=target,
                                           filename="artifacts.json")
            env["ROUTED_SUBTASK_ARTIFACTS_FILE"] = target
        command_config = os.environ.get("ROUTED_EVAL_COMMANDS_FILE")
        if command_config and not self.fixture:
            target = f"{CONTROL}/commands.json"
            await self._upload_config_text(environment, content=Path(command_config).read_text(encoding="utf-8"),
                                           remote_path=target, filename="commands.json")
            env["ROUTED_COMMANDS_FILE"] = target
        logs = self.environment_logs_dir
        prefix = '' if self.fixture else '. "$HOME/.nvm/nvm.sh" && '
        patch = f'node {CONTROL}/evaluation/patch-google-adapter.mjs "$ROUTED_PI_PACKAGE" && ' if self.corrected_best else ""
        command = (f'{prefix}export ROUTED_PI_PACKAGE="$(npm root -g)/@earendil-works/pi-coding-agent" && '
                   f"{{ {patch}node {mock} {CONTROL}/evaluation/pi-trial.mjs {self.evaluation_mode} {prompt_path} "
                   f"{shlex.quote(str(logs / self._SESSIONS_DIRECTORY))} "
                   f"; }} > {shlex.quote(str(logs / self._OUTPUT_FILENAME))}")
        result = await self.exec_as_agent(environment, command=command, env=env)
        if result.return_code != 0:
            raise RuntimeError("Routed Pi stopped before completion. See agent evidence.")
