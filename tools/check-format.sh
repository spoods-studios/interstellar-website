#!/usr/bin/env bash
set -euo pipefail

caller_pwd=$(pwd -P)
repo_root=$(cd "$(dirname "$0")/.." && pwd -P)

bin_dir="$repo_root/node_modules/.bin"
if [ ! -x "$bin_dir/prettier" ]; then
  common_git=$(git -C "$repo_root" rev-parse --git-common-dir 2>/dev/null || true)
  if [ -n "$common_git" ]; then
    common_root=$(cd "$repo_root" && cd "$common_git/.." && pwd -P)
    if [ -x "$common_root/node_modules/.bin/prettier" ]; then
      bin_dir="$common_root/node_modules/.bin"
    fi
  fi
fi

prettier="$bin_dir/prettier"
[ -x "$prettier" ] || { echo "prettier binary not found in $bin_dir" >&2; exit 1; }

is_web_file() {
  case "$1" in
    *.astro | *.ts | *.tsx | *.mjs | *.js | *.jsx | *.css | *.json) return 0 ;;
    *) return 1 ;;
  esac
}

repo_files=()
ext_files=()

if [ $# -eq 0 ] || [ "$1" = "--all" ]; then
  while IFS= read -r rel; do
    [ -f "$repo_root/$rel" ] || continue
    if is_web_file "$rel"; then
      repo_files+=("$rel")
    fi
  done < <(git -C "$repo_root" ls-files)
  wait "$!"
else
  for arg in "$@"; do
    case "$arg" in
      /*) abs="$arg" ;;
      *) abs="$caller_pwd/$arg" ;;
    esac
    abs=$(realpath -m "$abs")
    [ -f "$abs" ] || continue
    is_web_file "$abs" || continue
    case "$abs" in
      "$repo_root/.git"/*) ext_files+=("$abs") ;;
      "$repo_root"/*) repo_files+=("${abs#"$repo_root"/}") ;;
      *) ext_files+=("$abs") ;;
    esac
  done
fi

status=0

if [ ${#repo_files[@]} -gt 0 ]; then
  if ! (cd "$repo_root" && "$prettier" --config "$repo_root/.prettierrc.json" --ignore-path "$repo_root/.prettierignore" --check "${repo_files[@]}"); then
    status=1
  fi
fi

if [ ${#ext_files[@]} -gt 0 ]; then
  for f in "${ext_files[@]}"; do
    if ! (cd "$repo_root" && "$prettier" --config "$repo_root/.prettierrc.json" --stdin-filepath "$(basename "$f")" < "$f" | cmp -s "$f" -); then
      echo "$f" >&2
      status=1
    fi
  done
fi

exit "$status"
