# Pengembangan

## Kebutuhan

| Item | Versi |
|---|---|
| Ubuntu | 24.04 LTS |
| GNOME Shell | 46.x (Wayland) |
| `glib-compile-schemas` | paket `libglib2.0-bin` |
| `node` | hanya untuk `make check` |
| `canberra-gtk-play` | paket `libcanberra-gtk3-module` (opsional, untuk SFX) |

Extension ini **tidak** butuh build step. Tidak ada bundler, tidak ada npm.

## Pasang

```bash
git clone https://github.com/ArkanFzi/noir-island.git
cd noir-island
make install          # atau: bash scripts/install.sh --dry-run dulu
```

`install.sh` mem-backup folder extension lama ke
`~/.local/share/noir-island/backup/<stempel>`, menyalin berkas, lalu
mengompilasi schema. Ia tidak menyentuh dconf, tema, atau berkas sistem.

Sesudah itu logout/login. Di Wayland `Alt+F2 r` tidak bekerja.

## Siklus edit tanpa logout

`extension.js` adalah stub yang memuat `island.js` dari path di
`~/.local/share/noir-island/CURRENT`. GJS menyimpan modul per URI, jadi
mengganti isi berkas tidak cukup — path-nya yang harus berganti.

```bash
make dev        # build baru + CURRENT + disable/enable extension
```

Yang disalin: `island.js` ke build baru, plus `stylesheet.css`, `metadata.json`,
dan schema ke folder terpasang (shell membacanya dari sana setiap enable).
Build lama dipangkas, 10 terakhir disimpan.

Lihat log:

```bash
journalctl --user -b -f /usr/bin/gnome-shell | grep noir-island
```

Setiap render mencetak satu baris:

```
noir-island: media card 580x116 antre=0
noir-island: idle pill 240x34 ambient=weather:26° Light rain antre=0
```

Kalau baris ini tidak muncul sama sekali, stub gagal memuat `island.js`; cek
`journalctl` untuk `gagal memuat`.

## Mengubah setelan tanpa GUI

```bash
S=org.gnome.shell.extensions.noir-island
gsettings list-keys $S
gsettings set $S idle-hide-ms 0            # island tidak pernah tidur
gsettings set $S weather-location "-6.2,106.8"
gsettings set $S command-repo-path "$HOME/noir-island"
dconf reset -f /org/gnome/shell/extensions/noir-island/   # kembali ke default
```

## Menambah mode ke-11

Sampai modularisasi selesai, satu mode hidup di banyak tempat sekaligus.
Melewatkan satu pun = mode muncul di nav tapi tidak punya kartu, atau
sebaliknya.

1. `_stepNavMode()` — array `modes` (urutan scroll).
2. `_navBox()` — array `items` (ikon + id).
3. `CARD_W` — lebar kartu.
4. `CARD_H` — tinggi kartu.
5. `_levelFor()` — masukkan id ke kondisi "mode kartu".
6. `_signature()` — ringkasan isi untuk kunci lukisan.
7. `_render()` — visibilitas row + cabang `_fillX()`.
8. `_buildIsland()` — bangun aktornya (tambah row baru).
9. `_stow()` — daftar row yang disembunyikan.
10. `_tick()` — kalau butuh isi ulang periodik.
11. `stylesheet.css` — kelas baru.
12. `docs/MODES.md` — dokumentasi.

Checklist PR: `make check` harus lolos, dan `journalctl` harus bersih dari
`TypeError` setelah mode diputar penuh satu kali (klik semua tombol).

## Konvensi kode

- Gaya yang ada dipertahankan: 2 spasi, `const`/`let`, nama method `_camelCase`,
  komentar **menjelaskan keputusan**, bukan mengulang kode.
- Semua I/O jaringan/D-Bus/proses **wajib async**. Tidak ada
  `spawn_command_line_sync` di jalur render/tick.
- Setiap timer/proxy/sinyal yang dibuat di `enable()` harus dilepas di
  `disable()`. Kalau menambah sumber daya baru, tambahkan pelepasannya di blok
  yang sesuai.
- Jangan mengubah `bannerBlocked` tanpa membaca `docs/ARCHITECTURE.md` §9.
- Warna hanya di CSS. JS tidak menulis `#da291c`.

## Paket

```bash
make pack       # dist/noir-island@arkan.zip
gnome-extensions install dist/noir-island@arkan.zip
```

Untuk extensions.gnome.org, unggah zip yang sama. Situs mengompilasi schema
sendiri; `*.compiled` sengaja tidak ikut.

## Pengujian Otomatis

```bash
node tests/test_notif_autohide.js        # validasi auto-hide & gating privasi mikrofon
node tests/test_kinetic_primitives.js    # validasi lifecycle Kinetic2DManager
glib-compile-schemas --strict --dry-run schemas
```

*(Catatan: `tests/verify_presets_and_layout.js` mengimpor `gi://` sehingga perlu dijalankan dengan `gjs`, bukan `node`.)*

## CI

`.github/workflows/ci.yml` menjalankan `scripts/check.sh` di Ubuntu 24.04:
sintaks JS, schema ketat, metadata vs schema, larangan path rumah, shellcheck,
dan pemeriksaan kelas CSS yang dipakai JS tapi tidak didefinisikan.
