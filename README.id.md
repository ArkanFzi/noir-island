# Noir Island

> Versi bahasa Inggris (utama): [`README.md`](README.md)

![Visibility](https://img.shields.io/badge/Visibility-Public-success?style=flat-square)
![Platform](https://img.shields.io/badge/GNOME%20Shell-46-blue?style=flat-square)
![Session](https://img.shields.io/badge/Wayland-Ubuntu%2024.04-orange?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)

Dynamic Island untuk **GNOME Shell 46 (Ubuntu 24.04 / Wayland)** — pil *now-playing*, kartu notifikasi, estetika **dark glass terinspirasi kokpit motorsport**, animasi **Kinetic 2D & Micro3D**, dan 10 mode interaktif di tengah atas layar. Berdiri sendiri tanpa ketergantungan pada tema, dock, atau extension lain.

## Tampilan Terbaru

### Collapsed Pill (Now-Playing)
![Noir Island collapsed pill live](docs/gambar/island-pill.png)

### Media Card (Synced Lyrics & Dock)
![Noir Island media card live dengan lirik tersinkron dan Spotify pill](docs/gambar/island-media.png)

<details>
<summary>Arsip Screenshot Versi Sebelumnya</summary>

| Telemetry & 4-Zone Heatmap | Telemetry 3D | Intro Screen | Transisi Wipe |
|---|---|---|---|
| ![Telemetry legacy](docs/gambar/island-telemetry.png) | ![Telemetry 3D legacy](docs/gambar/island-telemetry-3d.png) | ![Intro legacy](docs/gambar/island-intro-f1.png) | ![Transisi Wipe legacy](docs/gambar/island-transisi-wipe.png) |

</details>

## Fitur Utama

- **Borderless Dark Glass**: estetika *borderless dark glass* bernuansa kokpit balap modern, tipografi Title Case, dot indikator terpisah dari kotak jam agar bebas overlap.
- **Pil Now-Playing (MPRIS)**: judul, equalizer, badge antrean, dukungan sinyal **`Seeked`**, reset posisi saat ganti trek, dan guard timeout `posQuery`.
- **Kartu Notifikasi & Auto-Hide**: menggantikan banner shell dengan ikon sumber, judul, isi, tombol aksi aplikasi, hover extend, serta gating indikator privasi mikrofon terhadap state *awake* agar auto-hide/unhide pulih bersih.
- **Lirik Tersinkron**: dari [lrclib.net](https://lrclib.net) di strip selebar kartu, di-cache per trek selama sesi.
- **Kinetic 2D & Micro3D Engine**:
  - 4 primitif inti `Kinetic2DManager` untuk micro-interaksi 2D halus.
  - `Micro3DManager` + lighting rig 3D + Wave 1 (hero) & Wave 2 (utility) preset 3D dengan sinkronisasi tab **`zero-idle-gpu`**.
- **Notch Teleprompter & Camera Mirror**: mode teleprompter di area notch + pratinjau kamera squircle cepat.
- **Dual-Zone Shelf (Drop Zone)**: drag-and-drop staging shelf dengan dukungan WebP, VectorDB, dan *summary agentic droplets*.
- **Pit-Wall Dual Mode (Telemetry)**: mendukung mode hybrid Control Tower dan live motorsport telemetry feed.
- **Hermes Agents Bridge**: monitor jadwal, approval CLI, dan kartu **Agents Bento**.
- **10 Interactive Modes**: Media, Telemetry, Timer, Radar, Drop, Clipboard, Command, Radio, Ignition, Weather.
- **Crimson Horizon Rail**: garis aksen merah 2 px di kiri-kanan island yang berdenyut mengikuti posisi putar.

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
| `hold-critical-ms` | `45000` | notifikasi kritis |
| `hold-hover-extra-ms` | `30000` | bonus selama pointer di kartu |
| `peek-ms` | `3000` | lamanya pengumuman peek |
| `idle-hide-ms` | `6000` | tidur setelah dibiarkan; `0` = tidak pernah |
| `ambient-clock` | `false` | jam/tanggal di slot ambient |
| `ambient-mic` | `true` | aplikasi perekam mengisi pil |
| `ambient-agenda` | `true` | agenda berikutnya mengisi pil |
| `ambient-weather` | `true` | cuaca mengisi pil |
| `weather-location` | `''` | `"lat,lon"`; kosong = nol koneksi |
| `command-repo-path` | `''` | repo untuk tombol GIT di kartu Command |

## Cara Pakai Singkat

| Aksi | Hasil |
|---|---|
| Klik pil | buka kartu |
| Klik di luar kartu | tutup |
| Scroll di island / rail / dock | ganti mode |
| Scroll di cover | volume ±5% |
| Klik cover | naikkan aplikasi pemutar (`Raise`) |
| Klik rel progres | seek; hover = preview waktu |
| Arahkan pointer ke panel | bangunkan island dari tidur |

Detail tiap mode: [`docs/MODES.md`](docs/MODES.md).

## Pengembangan & Pengujian

```bash
make check                                  # sintaks, schema, metadata, path, shellcheck, kelas CSS
make dev                                    # build baru + reload tanpa logout
make pack                                   # dist/noir-island@arkan.zip
node tests/test_notif_autohide.js           # uji logika auto-hide notifikasi
node tests/test_kinetic_primitives.js       # uji lifecycle Kinetic2DManager
```

- Arsitektur: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- Pengembangan: [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md)
- Roadmap: [`docs/ROADMAP.md`](docs/ROADMAP.md)

## Companion Repositories

- [`ArkanFzi/ferrari-ubuntu`](https://github.com/ArkanFzi/ferrari-ubuntu) — Ubuntu 24.04 / GNOME 46 base theme, extensions, GDM/Plymouth, dan installer.
- [`ArkanFzi/noir-vitrine`](https://github.com/ArkanFzi/noir-vitrine) — Room 1–3 desktop 3D showcase.

## Lisensi

Kode dan aset buatan sendiri di repo ini berlisensi MIT — lihat [`LICENSE`](LICENSE). Font Inter dan Titillium Web berlisensi SIL OFL dan tidak didistribusikan di sini. Rincian dan disclaimer merek dagang ada di [`NOTICE`](NOTICE).
