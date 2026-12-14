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
printf 'outside\n' >"$tmp/outside.sh"

expect_fail() {
  local label="$1"
  local pattern="$2"
  local out
  if out=$(node "$CHECK" --root "$tmp/repo" 2>&1); then
    echo "FAIL: expected $label to fail, got: $out" >&2
    exit 1
  fi
  if ! grep -qF -- "$pattern" <<<"$out"; then
    echo "FAIL: $label did not report '$pattern'; got: $out" >&2
    exit 1
  fi
}

mkdir -p "$tmp/repo/.forge" "$tmp/repo/.forgejo/workflows" "$tmp/repo/.github/workflows" "$tmp/repo/tools" "$tmp/repo/tests"
cp "$tmp/.forgejo/workflows/release.yml" "$tmp/repo/.forgejo/workflows/release.yml"
cp "$tmp/.github/workflows/deploy.yml" "$tmp/repo/.github/workflows/deploy.yml"
cp "$tmp/tools/run-tier.sh" "$tmp/repo/tools/run-tier.sh"
cp "$tmp/tests/live-probe.sh" "$tmp/repo/tests/live-probe.sh"
ln -s "$tmp/outside.sh" "$tmp/repo/tools/escape.sh"

expect_fail "missing release.json" "missing release file"

printf '{bad json\n' >"$tmp/repo/.forge/release.json"
expect_fail "invalid JSON" "invalid JSON"

cat >"$tmp/valid.json" <<'EOF'
{
  "unit": "website",
  "maturity": "mature",
  "kind": "website",
  "audience": "public",
  "cadence": "on_operator_go",
  "dark_only_confirm": false,
  "refs": ["main"],
  "keep_paths": [],
  "release": {
    "hold_key": "push:interstellar-website",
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

cp "$tmp/valid.json" "$tmp/repo/.forge/release.json"
node "$CHECK" --root "$tmp/repo"

mutate() {
  local expr="$1"
  node -e '
    const fs = require("node:fs");
    const data = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    new Function("data", process.argv[2])(data);
    fs.writeFileSync(process.argv[3], JSON.stringify(data, null, 2));
  ' "$tmp/valid.json" "$expr" "$tmp/repo/.forge/release.json"
}

mutate 'data.keep_paths = ["migrations/**"];'
expect_fail "keep_paths without additive_check" "keep_paths requires a non-empty additive_check"

mutate 'data.keep_paths = ["/abs/path"]; data.additive_check = "true";'
expect_fail "absolute keep_paths entry" "keep_paths[0] must be a safe repo-relative path"

mutate 'data.urgent.budget_minutes = 45;'
expect_fail "urgent budget over 30m" "urgent.budget_minutes"

mutate 'data.verify.script = "tests/missing-probe.sh";'
expect_fail "missing verify script" "does not exist: tests/missing-probe.sh"

mutate 'data.verify.script = "tools/escape.sh";'
expect_fail "symlink escaping repo root" "resolves outside repository root"

mutate 'data.refs = ["release/*"];'
expect_fail "non-main release ref" 'refs must be ["main"] only'

mutate 'data.kind = "web";'
expect_fail "invalid release kind" 'kind must be "website"'

mutate 'delete data.revert.steps[0].command;'
expect_fail "revert step without action" "revert.steps[0] must declare command, script, or workflow"

mutate 'data.production_systems[0].confirm = "none";'
expect_fail "non-operator production confirm" 'production_systems[0].confirm must be "operator"'

echo "release-config smoke OK"
