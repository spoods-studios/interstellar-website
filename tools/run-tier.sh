#!/usr/bin/env bash
set -euo pipefail

repo_root=$(cd "$(dirname "$0")/.." && pwd)

tier="${1:-}"
if [ -z "$tier" ]; then
  echo "unknown tier: " >&2
  exit 1
fi
shift

case "$tier" in
  T0)
    exec bash "$repo_root/tests/changed.sh" "$@"
    ;;
  T1)
    node "$repo_root/tools/check-conventions.mjs" --root "$repo_root"
    if [ $# -gt 0 ]; then
      bash "$repo_root/tools/check-format.sh" "$@"
      bash "$repo_root/tools/check-lint.sh" "$@"
    else
      bash "$repo_root/tools/check-format.sh" --all
      bash "$repo_root/tools/check-lint.sh" --all
    fi
    cd "$repo_root"
    exec npm test
    ;;
  T2)
    bash "$repo_root/tools/check-format.sh" --all
    bash "$repo_root/tools/check-lint.sh" --all
    cd "$repo_root"
    exec npm test
    ;;
  T3)
    exec bash "$repo_root/tools/check-unused.sh"
    ;;
  *)
    echo "unknown tier: $tier" >&2
    exit 1
    ;;
esac
