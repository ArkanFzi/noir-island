#!/usr/bin/env bash
# Muat ulang island.js tanpa logout.
#
# GNOME Shell 46 menolak ReloadExtension dan GJS menyimpan modul per URI, jadi
# menulis ulang island.js di folder terpasang tidak pernah dibaca lagi. Stub
# extension.js mencari penunjuk ~/.local/share/noir-island/CURRENT dan memuat
# island.js dari folder build yang ditunjuk. Skrip ini membuat build baru,
# memindahkan penunjuk, lalu mematikan/menyalakan extension supaya stub
# membacanya ulang.
#
#   bash scripts/dev-reload.sh
#
set -euo pipefail

UUID="noir-island@arkan"
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ROOT="${XDG_DATA_HOME:-$HOME/.local/share}/noir-island"
BUILD="$ROOT/builds/build-$(date +%Y%m%d-%H%M%S)"

mkdir -p "$BUILD"
install -m 0644 "$SRC/island.js" "$BUILD/island.js"
# Modul 3D (src/) dimuat lewat import relatif dari island.js, jadi folder build
# harus punya salinannya sendiri. Kalau tidak, setiap iterasi berakhir dengan
# "module not found" dan satu-satunya jalan keluar adalah logout.
if [[ -d "$SRC/src" ]]; then
  rm -rf "$BUILD/src"
  cp -a "$SRC/src" "$BUILD/src"
fi
# Aset yang dibaca lewat this._dir selalu dari folder terpasang, bukan build.
printf '%s' "$BUILD" > "$ROOT/CURRENT"

# CSS, metadata, dan schema tidak lewat jalur CURRENT: shell membacanya dari
# folder extension setiap enable. Jadi ketiganya disalin ke folder terpasang
# (kalau ada) supaya perubahan gaya ikut terpakai.
DEST="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$UUID"
if [[ -d "$DEST" ]]; then
  install -m 0644 "$SRC/stylesheet.css" "$DEST/stylesheet.css"
  install -m 0644 "$SRC/metadata.json" "$DEST/metadata.json"
  install -m 0644 "$SRC/schemas/org.gnome.shell.extensions.noir-island.gschema.xml" "$DEST/schemas/"
  glib-compile-schemas "$DEST/schemas"
  echo "css+schema disalin ke $DEST"
else
  echo "belum terpasang di $DEST — jalankan scripts/install.sh dulu"
fi

echo "build  : $BUILD"
echo "CURRENT: $(cat "$ROOT/CURRENT")"

if command -v gnome-extensions >/dev/null 2>&1; then
  gnome-extensions disable "$UUID" >/dev/null 2>&1 || true
  gnome-extensions enable "$UUID" >/dev/null 2>&1 || true
  echo "extension dimatikan/dinyalakan ulang"
else
  echo "gnome-extensions tidak ada — matikan/nyalakan manual dari Extensions app"
fi

# Simpan hanya 10 build terakhir; tiap build ~180 KB.
mapfile -t OLD < <(find "$ROOT/builds" -maxdepth 1 -mindepth 1 -type d -printf '%T@ %p\n' \
  | sort -n | head -n -10 | cut -d' ' -f2-)
for d in "${OLD[@]:-}"; do
  [[ -n "$d" ]] && rm -rf "$d"
done

echo ""
echo "lihat log: journalctl --user -b -f /usr/bin/gnome-shell | grep noir-island"
