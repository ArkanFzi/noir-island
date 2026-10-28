# Noir Island

Dynamic island untuk GNOME Shell 46 — pil now-playing, kartu notifikasi, dan
sepuluh mode F1 di tengah atas layar. Dibangun untuk Ubuntu 24.04 (Wayland)
dan tidak bergantung pada tema, dock, atau extension lain.

![Dynamic Island media card dengan lirik tersinkron dan rev-light](docs/gambar/island-media.png)

![Dynamic Island telemetry dengan 4-tire heatmap, G-Force, dan Manettino](docs/gambar/island-telemetry.png)

## Isi

- **Pil now-playing** dari MPRIS: judul, equalizer, badge antrean, jam + nomor
  workspace. Trek yang dijeda tetap bisa di-Play karena island adalah remote.
- **Kartu notifikasi** yang menggantikan banner shell: ikon sumber, judul, isi,
  tombol aksi kiriman aplikasi (`Show in Files`), Tutup/Buka, dan masa tampil
  yang diperpanjang selama pointer di atas kartu.
- **Lirik tersinkron** dari [lrclib.net](https://lrclib.net) di strip selebar
  kartu, di-cache per trek selama sesi.
- **10 mode Manettino**, diganti dengan klik atau scroll: Media, Telemetry,
  Timer, Radar, Drop, Clipboard, Command, Radio, Ignition, Weather.
- **Horizon Rail**: garis rosso 2 px di kiri-kanan island yang berdenyut
  mengikuti posisi putar.
- **Tidur otomatis**, tidak naik saat fullscreen, dan menghormati DND.

## Kebutuhan

| Item | Versi |
|---|---|
| Ubuntu | 24.04 LTS |
| GNOME Shell | 46.x |
| Sesi | Wayland (X11 belum diuji) |
| Paket | `libglib2.0-bin`, `libcanberra-gtk3-module` (SFX, opsional) |

Tidak butuh Python, Node, npm, atau build step untuk memakai extension ini.

## Pasang

```bash
git clone https://github.com/ArkanFzi/noir-island.git
cd noir-island
make install
```

Lalu **logout dan login** (Wayland tidak bisa `Alt+F2 r`). Verifikasi:

```bash
gnome-extensions list --enabled | grep noir-island
journalctl --user -b /usr/bin/gnome-shell | grep noir-island | tail
```

Copot: `make uninstall` (setelan dconf dibiarkan).

## Setelan

Belum ada jendela preferensi; semua lewat `gsettings`:

```bash
S=org.gnome.shell.extensions.noir-island
gsettings set $S weather-location "-6.2,106.8"     # aktifkan cuaca (met.no)
gsettings set $S command-repo-path "$HOME/noir-island"
gsettings set $S idle-hide-ms 0                    # jangan pernah tidur
gsettings set $S ambient-clock true                # tanggal di slot ambient
```

| Kunci | Default | Arti |
|---|---|---|
| `persistent-pill` | `true` | pil menempel selama ada isi |
| `show-when-paused` | `true` | trek jeda dianggap isi |
| `hold-normal-ms` | `15000` | masa tampil notifikasi normal |
| `hold-high-ms` | `20000` | notifikasi urgensi tinggi |
| `hold-critical-ms` | `45000` | notifikasi kritis (ada batas, agar tidak sandera) |
| `hold-hover-extra-ms` | `30000` | bonus selama pointer di kartu |
| `peek-ms` | `3000` | lamanya pengumuman peek |
| `idle-hide-ms` | `6000` | tidur setelah dibiarkan; `0` = tidak pernah |
| `ambient-clock` | `false` | jam/tanggal di slot ambient |
| `ambient-mic` | `true` | aplikasi perekam mengisi pil |
| `ambient-agenda` | `true` | agenda berikutnya mengisi pil |
| `ambient-weather` | `true` | cuaca mengisi pil |
| `weather-location` | `''` | `"lat,lon"`; kosong = nol koneksi |
| `command-repo-path` | `''` | repo untuk tombol GIT di kartu Command |

## Cara pakai singkat

| Aksi | Hasil |
|---|---|
| Klik pil | buka kartu |
| Klik di luar kartu | tutup |
| Scroll di island / rail / dock | ganti mode |
| Scroll di cover | volume ±5 % |
| Klik cover | naikkan aplikasi pemutar (`Raise`) |
| Klik rel progres | seek; hover = preview waktu |
| Arahkan pointer ke panel | bangunkan island dari tidur |

Detail tiap mode: [`docs/MODES.md`](docs/MODES.md).

## Yang perlu diketahui sebelum memakai

Repo ini adalah hasil pemisahan dari
[`ferrari-ubuntu`](https://github.com/ArkanFzi/ferrari-ubuntu) dan masih
membawa beberapa utang teknis yang didokumentasikan, bukan disembunyikan:

- **Banner shell diambil alih.** Selama extension aktif dan DND mati, island
  menjadi wajah semua notifikasi; banner bawaan tidak muncul. Ini disengaja,
  tetapi belum ada sakelar opt-out (roadmap fase 0).
- **Sebagian telemetri dekoratif.** CPU/RAM/network asli; suhu "4 ban" adalah
  satu sensor dengan offset, ERS = `100 − CPU%`, dan G-Force diturunkan dari
  gerakan pointer. Equalizer/rev-light adalah animasi posisi putar, bukan
  analisis audio.
- **Mode Drop belum berfungsi.** Kartunya ada, drag-and-drop-nya belum.
- **GNOME 46 saja.** `metadata.json` sengaja tidak mengklaim 47/48 sebelum
  API internal yang dipakai (`bannerBlocked`, `dateMenu.container`) diaudit.

Daftar lengkap temuan beserta tingkat risikonya:
[`docs/ARCHITECTURE.md` §14](docs/ARCHITECTURE.md#14-temuan-analisis).

## Pengembangan

```bash
make check      # sintaks, schema, metadata, path, shellcheck, kelas CSS
make dev        # build baru + reload tanpa logout
make pack       # dist/noir-island@arkan.zip
```

Arsitektur, peta state, dan rencana modularisasi ada di
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md); alur kerja di
[`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md); rencana ke depan di
[`docs/ROADMAP.md`](docs/ROADMAP.md).

## Lisensi

Kode dan aset di repo ini MIT — lihat [`LICENSE`](LICENSE). Font Inter dan
Titillium Web yang dipakai stylesheet berlisensi SIL OFL dan **tidak**
didistribusikan di sini. Ferrari, Scuderia, dan Rosso Corsa adalah merek dagang
pihak lain; proyek ini tidak berafiliasi. Rincian di [`NOTICE`](NOTICE).
