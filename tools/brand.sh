#!/usr/bin/env bash
# Puts a folder of final logos on the site: the header mark and favicon, the still picture
# behind the dots, and the card for shared links.
set -euo pipefail

if [ $# -ne 1 ]; then
  echo "usage: tools/brand.sh <folder with pulsar.svg and pulsar-small.svg>" >&2
  exit 2
fi
from=$(realpath "$1")
cd "$(dirname "$0")/.."

cp "$from/pulsar-small.svg" public/favicon.svg
cp "$from/pulsar.svg" src/assets/brand/pulsar.svg

ground='#0b0c12'
rsvg-convert -w 620 -h 620 src/assets/brand/pulsar.svg |
  magick -size 1200x630 "xc:$ground" png:- -gravity east -geometry +10+0 -composite \
    -gravity west -fill '#f2f3f5' \
    -font src/assets/fonts/unbounded-latin-800.woff2 -pointsize 62 -interline-spacing -14 \
    -annotate +64-40 $'SETARE\nAEROSPACE' \
    -font src/assets/fonts/archivo-latin-wdth-wght.woff2 -pointsize 31 -fill '#b9bcc4' \
    -annotate +66+72 'A free, realistic spaceflight game' \
    -strip -colors 255 "PNG8:public/og-default.png"
oxipng -q -o 4 public/og-default.png
