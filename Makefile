# noir-island — GNOME Shell extension
#
#   make check     gerbang kualitas tanpa sesi GNOME (dipakai CI)
#   make install   pasang ke sesi user
#   make dev       build baru + muat ulang tanpa logout
#   make pack      zip siap unggah ke extensions.gnome.org
#   make uninstall lepas dari sesi user (setelan tetap)
#
UUID := noir-island@arkan
DIST := dist/$(UUID).zip

.PHONY: all check install dev pack uninstall clean

all: check

check:
	@bash scripts/check.sh

install:
	@bash scripts/install.sh

dev:
	@bash scripts/dev-reload.sh

pack:
	@bash scripts/pack.sh

uninstall:
	@bash scripts/uninstall.sh

clean:
	@rm -rf dist
	@echo "dist dibersihkan"
