#!/usr/bin/env bash
# Gerbang kualitas lokal dan CI. Tidak butuh sesi GNOME.
#
#   bash scripts/check.sh
#
set -euo pipefail

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$SRC"
FAIL=0
ok()   { printf '  ok   %s\n' "$*"; }
bad()  { printf '  FAIL %s\n' "$*"; FAIL=1; }

echo "[1/6] sintaks JavaScript"
for f in island.js extension.js $(find src -name '*.js' 2>/dev/null | sort); do
  cp "$f" "/tmp/check-$$.mjs"
  if node --check "/tmp/check-$$.mjs"; then ok "$f"; else bad "$f"; fi
  rm -f "/tmp/check-$$.mjs"
done

echo "[2/6] schema gsettings"
if glib-compile-schemas --strict --dry-run schemas/ 2>/dev/null; then
  ok "schema valid"
else
  bad "schema tidak valid"
fi

echo "[3/6] metadata.json"
if python3 - "$SRC" <<'PY'
import json, sys, pathlib
root = pathlib.Path(sys.argv[1])
meta = json.loads((root / "metadata.json").read_text())
assert meta["uuid"] == "noir-island@arkan", meta["uuid"]
assert meta["settings-schema"] == "org.gnome.shell.extensions.noir-island"
assert (root / "schemas" / "org.gnome.shell.extensions.noir-island.gschema.xml").exists()
assert "46" in meta["shell-version"]
PY
then ok "uuid + settings-schema cocok"; else bad "metadata.json"; fi

echo "[4/6] tidak ada path rumah / identitas di berkas yang dikirim"
if grep -rn "/home/[a-z]" --include='*.js' --include='*.css' --include='*.xml' --include='*.json' . \
  | grep -v '^./docs/' | grep -v '^./dist/' ; then
  bad "path absolut ditemukan"
else
  ok "bersih"
fi

echo "[5/6] shellcheck"
if command -v shellcheck >/dev/null 2>&1; then
  if shellcheck -S warning scripts/*.sh; then ok "scripts"; else bad "scripts"; fi
else
  echo "  skip shellcheck tidak terpasang"
fi

echo "[6/6] kelas CSS yang dipakai JS"
grep -o 'noir-island[a-z0-9-]*' island.js | sort -u > /tmp/js-$$.txt
grep -o 'noir-island[a-z0-9-]*' stylesheet.css | sort -u > /tmp/css-$$.txt
MISSING="$(comm -23 /tmp/js-$$.txt /tmp/css-$$.txt | grep -v -- '--$' || true)"
if [[ -n "$MISSING" ]]; then
  printf '%s\n' "$MISSING" | sed 's/^/       /'
  bad "kelas dipakai tapi tidak ada di CSS"
else
  ok "semua kelas punya definisi"
fi
rm -f /tmp/js-$$.txt /tmp/css-$$.txt

echo ""
if (( FAIL )); then echo "GAGAL"; exit 1; fi
echo "SEMUA LOLOS"
