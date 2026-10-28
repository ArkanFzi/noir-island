#!/usr/bin/env bash
# Bungkus extension menjadi zip yang bisa dipasang dengan
#   gnome-extensions install dist/noir-island@arkan.zip
# atau diunggah ke extensions.gnome.org (situs mengompilasi schema sendiri).
set -euo pipefail

UUID="noir-island@arkan"
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="$SRC/dist"
ZIP="$OUT/$UUID.zip"

mkdir -p "$OUT"
rm -f "$ZIP"

cd "$SRC"
zip -q -r "$ZIP" \
  metadata.json extension.js island.js stylesheet.css \
  schemas/*.gschema.xml sounds/*.oga src \
  -x '*.compiled'

echo "zip: $ZIP ($(du -h "$ZIP" | cut -f1))"
unzip -l "$ZIP"
