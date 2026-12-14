#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

node tools/check-conventions.mjs --root .

scripts=()
for f in "$@"; do
  name=${f##*/}
  case $f in
    package.json | package-lock.json | astro.config.mjs | tsconfig.json | src/content.config.ts | tests/helpers/* | tests/run-all.sh | tests/changed.sh)
      exec bash tests/run-all.sh ;;
    .prettierrc.json | .prettierignore | eslint.config.mjs | knip.json | .git-blame-ignore-revs | tools/check-format.sh | tools/check-lint.sh | tools/check-unused.sh)
      scripts+=(tests/kit-web.smoke.sh) ;;
    tools/run-tier.sh)
      scripts+=(tests/kit-web.smoke.sh tests/release-config.smoke.sh) ;;
    tools/check-conventions.mjs | .forge/conventions-baseline.json | .forge/CONVENTIONS.md)
      scripts+=(tests/conventions.smoke.sh) ;;
    tools/check-release.mjs | .forge/release.json | tests/live-probe.sh | .github/workflows/deploy.yml | .forgejo/workflows/release.yml)
      scripts+=(tests/release-config.smoke.sh) ;;
    tests/*.smoke.sh | tests/lib.smoke.mjs)
      [ ! -e "$f" ] || scripts+=("$f") ;;
    src/* | devlog/* | roadmap/* | pages/* | public/* | assets/*)
      ! grep -qF "$name" tests/helpers/*.mjs || exec bash tests/run-all.sh
      ! grep -qF "$name" tests/lib.smoke.mjs || scripts+=(tests/lib.smoke.mjs)
      mapfile -t -O "${#scripts[@]}" scripts < <(echo tests/site.smoke.sh; grep -lF -- "${name%.*}" tests/*.smoke.sh) ;;
  esac
done

[ ${#scripts[@]} -gt 0 ] || { echo "no tests cover the changed files"; exit 0; }
mapfile -t scripts < <(printf '%s\n' "${scripts[@]}" | sort -u)
exec bash tests/run-all.sh "${scripts[@]}"
