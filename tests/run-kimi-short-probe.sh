#!/usr/bin/env bash
set -euo pipefail
exec bash "$(dirname "$0")/run-nvidia-short-probe.sh" kimi "$@"
