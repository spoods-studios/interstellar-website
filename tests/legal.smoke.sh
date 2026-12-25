#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
. tests/helpers/build.sh

LEGAL_FILE="pages/legal/eula.md"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

echo "== Build =="
build_site

SITE=$(grep -oP "site:\s*'\K[^']+" astro.config.mjs)
BASE=$(grep -oP "^const BASE = '\K[^']+" astro.config.mjs)
NORMALIZED_BASE="${BASE%/}/"
SITEMAP_FILE="dist/sitemap-0.xml"
[ -f "$SITEMAP_FILE" ] || SITEMAP_FILE="dist/sitemap.xml"

echo "== Each legal page builds with its frontmatter version and effective date, is in the sitemap, and adds no cookie =="
for DOC in eula privacy; do
  SRC="pages/legal/$DOC.md"
  PAGE="dist/legal/$DOC/index.html"
  VERSION=$(grep -oP '^version:\s*"?\K[^"\s]+' "$SRC")
  EFFECTIVE=$(grep -oP '^effective:\s*\K\d{4}-\d{2}-\d{2}' "$SRC")
  if [ ! -f "$PAGE" ]; then
    echo "LEGAL FAIL: $PAGE not built"
    exit 1
  fi
  if ! grep -qwF "$VERSION" "$PAGE" || ! grep -qF "$EFFECTIVE" "$PAGE"; then
    echo "LEGAL FAIL: $PAGE lacks version $VERSION or effective date $EFFECTIVE from $SRC"
    exit 1
  fi
  if ! grep -qF "<loc>${SITE}${NORMALIZED_BASE}legal/$DOC/</loc>" "$SITEMAP_FILE"; then
    echo "LEGAL FAIL: ${SITE}${NORMALIZED_BASE}legal/$DOC/ missing from $SITEMAP_FILE"
    exit 1
  fi
  if grep -qiE 'document\.cookie|cookieStore|http-equiv="set-cookie"' "$PAGE"; then
    echo "LEGAL FAIL: $PAGE touches a cookie"
    exit 1
  fi
  CRUMBS_HTML=$(tr '\n' ' ' < "$PAGE" | grep -oP '<nav class="breadcrumbs"[^>]*>.*?</nav>' || true)
  if grep -qF "href=\"${NORMALIZED_BASE}legal/$DOC/\"" <<<"$CRUMBS_HTML"; then
    echo "LEGAL FAIL: $PAGE breadcrumb self-links to ${NORMALIZED_BASE}legal/$DOC/"
    exit 1
  fi
done
echo "Legal pages OK"

echo "== Every page's footer links both legal pages under the base =="
FOOTER_FAIL=0
FOOTER_PAGES=0
while IFS= read -r f; do
  if grep -q 'http-equiv="refresh"' "$f"; then continue; fi
  FOOTER_PAGES=$((FOOTER_PAGES + 1))
  FOOTER_HTML=$(tr '\n' ' ' < "$f" | grep -oP '<footer\b.*?</footer>' || true)
  for DOC in eula privacy; do
    if ! grep -qF "href=\"${NORMALIZED_BASE}legal/$DOC/\"" <<<"$FOOTER_HTML"; then
      echo "LEGAL FAIL: $f footer does not link ${NORMALIZED_BASE}legal/$DOC/"
      FOOTER_FAIL=1
    fi
  done
done < <(find dist -name '*.html')
[ "$FOOTER_PAGES" -gt 0 ]
[ "$FOOTER_FAIL" -eq 0 ]
echo "Footer legal links OK across $FOOTER_PAGES pages"

echo "== A legal file missing version, then effective, fails the build naming the file =="
scratch_tree "$WORK/site"
for FIELD in version effective; do
  sed "/^${FIELD}:/d" "$LEGAL_FILE" > "$WORK/site/$LEGAL_FILE"
  if grep -q "^${FIELD}:" "$WORK/site/$LEGAL_FILE"; then
    echo "LEGAL FAIL: fixture still sets ${FIELD} in $LEGAL_FILE"
    exit 1
  fi
  if build_in "$WORK/site" > "$WORK/build.log" 2>&1; then
    echo "LEGAL FAIL: build succeeded with ${FIELD} removed from $LEGAL_FILE"
    exit 1
  fi
  if ! grep -qF "$LEGAL_FILE" "$WORK/build.log"; then
    cat "$WORK/build.log"
    echo "LEGAL FAIL: the build without ${FIELD} did not name $LEGAL_FILE"
    exit 1
  fi
done
echo "Legal schema fixture OK"
