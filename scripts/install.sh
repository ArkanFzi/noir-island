#!/usr/bin/env bash
# Pasang noir-island ke sesi GNOME Shell milik user (tanpa sudo).
#
#   bash scripts/install.sh            # pasang / perbarui
#   bash scripts/install.sh --dry-run  # cetak rencana, tidak menulis apa pun
#
# Yang dilakukan: backup folder extension lama, salin berkas, kompilasi schema.
# Tidak menyentuh dconf, tema, atau berkas sistem lain.
set -euo pipefail

UUID="noir-island@arkan"
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEST="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$UUID"
BACKUP_ROOT="${XDG_DATA_HOME:-$HOME/.local/share}/noir-island/backup"
DRY=0
[[ "${1:-}" == "--dry-run" ]] && DRY=1

say() { printf '%s\n' "$*"; }
run() {
  if (( DRY )); then say "  [dry] $*"; else "$@"; fi
}

say "sumber : $SRC"
say "tujuan : $DEST"

if [[ ! -f "$SRC/metadata.json" ]]; then
  say "metadata.json tidak ada — jalankan dari dalam repo" >&2
  exit 1
fi

if (( ! DRY )); then
  mkdir -p "$DEST/schemas" "$DEST/sounds"
  if [[ -d "$DEST" && -n "$(ls -A "$DEST" 2>/dev/null)" ]]; then
    STAMP="$(date +%Y%m%d-%H%M%S)"
    mkdir -p "$BACKUP_ROOT/$STAMP"
    cp -a "$DEST/." "$BACKUP_ROOT/$STAMP/"
    say "backup : $BACKUP_ROOT/$STAMP"
  fi
fi

for f in extension.js island.js metadata.json stylesheet.css; do
  run install -m 0644 "$SRC/$f" "$DEST/$f"
done
if [[ -d "$SRC/src" ]]; then
  if (( DRY )); then
    say "  [dry] cp -a $SRC/src $DEST/src"
  else
    rm -rf "$DEST/src"
    cp -a "$SRC/src" "$DEST/src"
  fi
fi
run install -m 0644 "$SRC/schemas/org.gnome.shell.extensions.noir-island.gschema.xml" \
  "$DEST/schemas/"
run install -m 0644 "$SRC"/sounds/*.oga "$DEST/sounds/"

if (( DRY )); then
  say "  [dry] glib-compile-schemas $DEST/schemas"
else
  glib-compile-schemas "$DEST/schemas"
fi

say ""
say "selesai. Wayland tidak bisa Alt+F2 r — pilih salah satu:"
say "  1. logout lalu login (paling pasti)"
say "  2. gnome-extensions disable $UUID && gnome-extensions enable $UUID"
say ""
say "setelah aktif, cek log:  journalctl --user -b -f /usr/bin/gnome-shell | grep noir-island"
