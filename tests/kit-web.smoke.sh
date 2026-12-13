#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

echo "== kit scripts exist, are executable, and pass bash -n =="
for script in tools/check-format.sh tools/check-lint.sh tools/check-unused.sh tools/run-tier.sh; do
  [ -f "$script" ] || fail "missing $script"
  [ -x "$script" ] || fail "$script is not executable"
  bash -n "$script" || fail "$script failed bash -n"
done
echo "kit scripts OK"

echo "== run-tier rejects unknown tier =="
if OUT=$(bash tools/run-tier.sh INVALID_TIER astro.config.mjs 2>&1); then
  fail "tools/run-tier.sh INVALID_TIER unexpectedly exited 0"
fi
grep -qF "INVALID_TIER" <<< "$OUT" || fail "tools/run-tier.sh output did not mention INVALID_TIER: $OUT"
echo "unknown tier rejection OK"

echo "== check-format passes repo and rejects unformatted file =="
bash tools/check-format.sh --all || fail "tools/check-format.sh --all failed"
printf 'export const x:number=1;export function f(a:number){return a+x;}\n' > "$TMP/bad-format.ts"
if bash tools/check-format.sh "$TMP/bad-format.ts" >/dev/null 2>&1; then
  fail "tools/check-format.sh accepted badly formatted file"
fi
echo "check-format OK"

echo "== check-lint passes repo and rejects ESLint error =="
bash tools/check-lint.sh --all || fail "tools/check-lint.sh --all failed"
printf 'const unused = 1; export const y = unknownVar;\n' > "$TMP/bad-lint.ts"
if bash tools/check-lint.sh "$TMP/bad-lint.ts" >/dev/null 2>&1; then
  fail "tools/check-lint.sh accepted file with ESLint errors"
fi
echo "check-lint OK"

echo "== check-unused runs advisory knip and knip binary is installed =="
npx --no-install knip --version >/dev/null || fail "knip binary not available"
bash tools/check-unused.sh || fail "tools/check-unused.sh exited non-zero"
bash tools/run-tier.sh T3 || fail "tools/run-tier.sh T3 exited non-zero"
echo "check-unused OK"

echo "== .git-blame-ignore-revs records valid commit SHA =="
[ -f .git-blame-ignore-revs ] || fail "missing .git-blame-ignore-revs"
REVS=$(grep -E '^[0-9a-f]{40}$' .git-blame-ignore-revs || true)
[ -n "$REVS" ] || fail ".git-blame-ignore-revs contains no 40-char hex SHA"
if [ "$(git rev-parse --is-shallow-repository 2>/dev/null || echo false)" = "false" ]; then
  while IFS= read -r sha; do
    git rev-parse --verify "${sha}^{commit}" >/dev/null 2>&1 || fail ".git-blame-ignore-revs SHA not found: $sha"
  done <<< "$REVS"
fi
echo ".git-blame-ignore-revs OK"

echo "ALL CHECKS PASSED"
