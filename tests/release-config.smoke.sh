#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CHECK="$ROOT/tools/check-release.mjs"

[ -f "$CHECK" ] || {
  echo "FAIL: missing $CHECK" >&2
  exit 1
}

node "$CHECK" --root "$ROOT"

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

mkdir -p "$tmp/.forge" "$tmp/.forgejo/workflows" "$tmp/.github/workflows" "$tmp/tools" "$tmp/tests"
printf 'ok\n' >"$tmp/.forgejo/workflows/release.yml"
printf 'ok\n' >"$tmp/.github/workflows/deploy.yml"
printf 'ok\n' >"$tmp/tools/run-tier.sh"
printf 'ok\n' >"$tmp/tests/live-probe.sh"

if node "$CHECK" --root "$tmp" >/dev/null 2>&1; then
  echo "FAIL: expected missing .forge/release.json to fail" >&2
  exit 1
fi

printf '{bad json\n' >"$tmp/.forge/release.json"
if node "$CHECK" --root "$tmp" >/dev/null 2>&1; then
  echo "FAIL: expected invalid JSON to fail" >&2
  exit 1
fi

cat >"$tmp/.forge/release.json" <<'EOF'
{
  "unit": "website",
  "kind": "website",
  "audience": "public",
  "refs": ["main"],
  "keep_paths": [],
  "release": {
    "steps": [
      { "id": "gate", "script": "tools/run-tier.sh", "command": "bash tools/run-tier.sh T1" },
      { "id": "mirror", "workflow": ".forgejo/workflows/release.yml" },
      { "id": "deploy", "workflow": ".github/workflows/deploy.yml" }
    ]
  },
  "verify": {
    "workflow": ".github/workflows/deploy.yml",
    "script": "tests/live-probe.sh"
  },
  "revert": {
    "strategy": "git-revert-main",
    "steps": [
      { "id": "revert", "command": "git revert <commit>" },
      { "id": "gate", "script": "tools/run-tier.sh", "command": "bash tools/run-tier.sh T1" }
    ]
  },
  "urgent": {
    "check_command": "bash tools/run-tier.sh T1",
    "script": "tools/run-tier.sh",
    "budget_minutes": 30,
    "remedy": "revert"
  },
  "production_systems": [
    { "id": "github-pages", "confirm": "operator" }
  ]
}
EOF

node "$CHECK" --root "$tmp"

sed 's/"keep_paths": \[\]/"keep_paths": ["migrations\/**"]/' "$tmp/.forge/release.json" >"$tmp/.forge/release.json.next"
mv "$tmp/.forge/release.json.next" "$tmp/.forge/release.json"
if node "$CHECK" --root "$tmp" >/dev/null 2>&1; then
  echo "FAIL: expected keep_paths without additive_check to fail" >&2
  exit 1
fi

sed 's/"keep_paths": \["migrations\/\*\*"\]/"keep_paths": []/' "$tmp/.forge/release.json" >"$tmp/.forge/release.json.next"
mv "$tmp/.forge/release.json.next" "$tmp/.forge/release.json"

sed 's/"budget_minutes": 30/"budget_minutes": 45/' "$tmp/.forge/release.json" >"$tmp/.forge/release.json.next"
mv "$tmp/.forge/release.json.next" "$tmp/.forge/release.json"
if node "$CHECK" --root "$tmp" >/dev/null 2>&1; then
  echo "FAIL: expected urgent budget over 30 minutes to fail" >&2
  exit 1
fi

sed 's/"budget_minutes": 45/"budget_minutes": 30/' "$tmp/.forge/release.json" >"$tmp/.forge/release.json.next"
mv "$tmp/.forge/release.json.next" "$tmp/.forge/release.json"

sed 's|"tests/live-probe.sh"|"tests/missing-probe.sh"|' "$tmp/.forge/release.json" >"$tmp/.forge/release.json.next"
mv "$tmp/.forge/release.json.next" "$tmp/.forge/release.json"
if node "$CHECK" --root "$tmp" >/dev/null 2>&1; then
  echo "FAIL: expected missing verify script to fail" >&2
  exit 1
fi

sed 's|"tests/missing-probe.sh"|"tests/live-probe.sh"|' "$tmp/.forge/release.json" >"$tmp/.forge/release.json.next"
mv "$tmp/.forge/release.json.next" "$tmp/.forge/release.json"

sed 's/"refs": \["main"\]/"refs": ["release\/*"]/' "$tmp/.forge/release.json" >"$tmp/.forge/release.json.next"
mv "$tmp/.forge/release.json.next" "$tmp/.forge/release.json"
if node "$CHECK" --root "$tmp" >/dev/null 2>&1; then
  echo "FAIL: expected non-main release refs to fail" >&2
  exit 1
fi

echo "release-config smoke OK"
