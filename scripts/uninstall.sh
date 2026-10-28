#!/usr/bin/env bash
# Lepas noir-island dari sesi user. Schema dconf TIDAK dihapus, jadi setelan
# yang sudah diputar tetap ada kalau nanti dipasang lagi.
set -euo pipefail

UUID="noir-island@arkan"
DEST="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$UUID"

if command -v gnome-extensions >/dev/null 2>&1; then
  gnome-extensions disable "$UUID" 2>/dev/null || true
fi

if [[ -d "$DEST" ]]; then
  rm -rf "$DEST"
  echo "dihapus: $DEST"
else
  echo "tidak terpasang: $DEST"
fi

echo "setelan gsettings dibiarkan. Hapus manual kalau mau bersih total:"
echo "  dconf reset -f /org/gnome/shell/extensions/noir-island/"
