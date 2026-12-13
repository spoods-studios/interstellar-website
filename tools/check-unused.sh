#!/usr/bin/env bash
set -euo pipefail

repo_root=$(cd "$(dirname "$0")/.." && pwd -P)

bin_dir="$repo_root/node_modules/.bin"
if [ ! -x "$bin_dir/knip" ]; then
  common_git=$(git -C "$repo_root" rev-parse --git-common-dir 2>/dev/null || true)
  if [ -n "$common_git" ]; then
    common_root=$(cd "$repo_root" && cd "$common_git/.." && pwd -P)
    if [ -x "$common_root/node_modules/.bin/knip" ]; then
      bin_dir="$common_root/node_modules/.bin"
    fi
  fi
fi

knip="$bin_dir/knip"
[ -x "$knip" ] || { echo "knip binary not found in $bin_dir" >&2; exit 1; }

strict=0
if [ "${1:-}" = "--strict" ]; then
  strict=1
fi

set +e
(cd "$repo_root" && "$knip")
rc=$?
set -e

if [ "$strict" -eq 1 ]; then
  exit "$rc"
fi
if [ "$rc" -eq 0 ] || [ "$rc" -eq 1 ]; then
  exit 0
fi
exit "$rc"
