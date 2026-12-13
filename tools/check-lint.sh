#!/usr/bin/env bash
set -euo pipefail

caller_pwd=$(pwd -P)
repo_root=$(cd "$(dirname "$0")/.." && pwd -P)

bin_dir="$repo_root/node_modules/.bin"
if [ ! -x "$bin_dir/eslint" ]; then
  common_git=$(git -C "$repo_root" rev-parse --git-common-dir 2>/dev/null || true)
  if [ -n "$common_git" ]; then
    common_root=$(cd "$repo_root" && cd "$common_git/.." && pwd -P)
    if [ -x "$common_root/node_modules/.bin/eslint" ]; then
      bin_dir="$common_root/node_modules/.bin"
    fi
  fi
fi

eslint="$bin_dir/eslint"
astro="$bin_dir/astro"
[ -x "$eslint" ] || { echo "eslint binary not found in $bin_dir" >&2; exit 1; }
[ -x "$astro" ] || { echo "astro binary not found in $bin_dir" >&2; exit 1; }

is_lint_file() {
  case "$1" in
    *.astro | *.ts | *.tsx | *.mjs | *.js | *.jsx) return 0 ;;
    *) return 1 ;;
  esac
}

repo_files=()
ext_files=()
run_astro_check=0

if [ $# -eq 0 ] || [ "$1" = "--all" ]; then
  run_astro_check=1
  while IFS= read -r rel; do
    [ -f "$repo_root/$rel" ] || continue
    if is_lint_file "$rel"; then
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
    is_lint_file "$abs" || continue
    case "$abs" in
      "$repo_root/.git"/*)
        ext_files+=("$abs")
        ;;
      "$repo_root"/*)
        repo_files+=("${abs#"$repo_root"/}")
        run_astro_check=1
        ;;
      *)
        ext_files+=("$abs")
        ;;
    esac
  done
fi

status=0

if [ ${#repo_files[@]} -gt 0 ]; then
  if ! (cd "$repo_root" && "$eslint" --config "$repo_root/eslint.config.mjs" "${repo_files[@]}"); then
    status=1
  fi
fi

if [ ${#ext_files[@]} -gt 0 ]; then
  for f in "${ext_files[@]}"; do
    if ! (cd "$(dirname "$f")" && "$eslint" --config "$repo_root/eslint.config.mjs" --no-ignore "$(basename "$f")"); then
      status=1
    fi
  done
fi

if [ "$run_astro_check" -eq 1 ]; then
  if ! (cd "$repo_root" && "$astro" check); then
    status=1
  fi
fi

exit "$status"
