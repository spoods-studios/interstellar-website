#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CHECK="$ROOT/tools/check-conventions.mjs"

[ -f "$CHECK" ] || {
  echo "FAIL: missing $CHECK" >&2
  exit 1
}

node "$CHECK" --root "$ROOT"

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

mkdir -p "$tmp/.forge" "$tmp/src/lib" "$tmp/src/pages"
printf '{"ratchets":{"raw_base_url":1}}\n' >"$tmp/.forge/conventions-baseline.json"
printf 'export const isVisible = (x) => x.status !== '\''draft'\'';\n' >"$tmp/src/lib/content-guards.ts"
printf 'export const base = import.meta.env.BASE_URL;\n' >"$tmp/src/lib/base.ts"
printf '// status === '\''draft'\'' and /interstellar-website and import.meta.env.BASE_URL in comments are ignored\nexport const a = import.meta.env.BASE_URL;\n' >"$tmp/src/pages/ok.astro"

node "$CHECK" --root "$tmp"

printf 'const bad = item.status === '\''draft'\'';\n' >"$tmp/src/pages/bad_draft.astro"
if node "$CHECK" --root "$tmp" >/dev/null 2>&1; then
  echo "FAIL: expected draft status check outside content-guards.ts to fail" >&2
  exit 1
fi
rm -f "$tmp/src/pages/bad_draft.astro"

printf 'const u = "/interstellar-website/roadmap";\n' >"$tmp/src/pages/bad_base.astro"
if node "$CHECK" --root "$tmp" >/dev/null 2>&1; then
  echo "FAIL: expected hardcoded /interstellar-website outside astro.config.mjs to fail" >&2
  exit 1
fi
rm -f "$tmp/src/pages/bad_base.astro"

printf 'export const b = import.meta.env.BASE_URL;\n' >"$tmp/src/pages/extra_base.astro"
if node "$CHECK" --root "$tmp" >/dev/null 2>&1; then
  echo "FAIL: expected raw_base_url over baseline to fail" >&2
  exit 1
fi
rm -f "$tmp/src/pages/extra_base.astro" "$tmp/src/pages/ok.astro"

node "$CHECK" --root "$tmp" --update-baseline
grep -q '"raw_base_url": 0' "$tmp/.forge/conventions-baseline.json"

echo "conventions smoke OK"
