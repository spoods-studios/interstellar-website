#!/usr/bin/env bash
# Smoke-test harness for the shared PostLayout and TOC (D-13/D-42), exercised
# through the roadmap detail pages, the layout's remaining users.
set -euo pipefail

cd "$(dirname "$0")/.."
. tests/helpers/build.sh

echo "== Build =="
build_site

BASE=$(grep -oP "^const BASE = '\K[^']+" astro.config.mjs)
NORMALIZED_BASE="${BASE%/}/"
PAGE=dist/roadmap/m0.3/index.html
test -f "$PAGE"

echo "== PostLayout renders the back link to the roadmap =="
grep -qP "<a [^>]*href=\"${NORMALIZED_BASE}roadmap/\"[^>]*>Back to roadmap</a>" "$PAGE"

echo "== Milestone page renders its H1 before the Contents TOC =="
node -e '
const fs = require("fs");
const html = fs.readFileSync(process.argv[1], "utf8");
const h1 = html.indexOf("<h1");
const toc = html.indexOf("<details class=\"toc\"");
if (h1 === -1 || toc === -1 || h1 > toc) {
  console.error(`FAIL: expected <h1> before <details class="toc"> in ${process.argv[1]} (h1=${h1}, toc=${toc})`);
  process.exit(1);
}
' dist/roadmap/m1.2/index.html

echo "ALL CHECKS PASSED"
