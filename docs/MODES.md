# 10 mode Manettino

Mode diganti dengan: klik ikon di dock kartu, scroll mouse di atas island, atau
scroll di atas Horizon Rail. Scroll memutar daftar secara melingkar dan
memainkan SFX klik. Tidak ada mode yang punya timer sendiri — semuanya memakai
tick 500 ms yang sama.

| # | Mode | Ikon | Isi | Aksi |
|---|---|---|---|---|
| 1 | **Media** | `audio-x-generic` | cover, judul/artis/album, strip lirik, waktu, progress | play/pause, prev/next, seek (klik rel), hover = preview waktu, scroll cover = volume ±5%, klik cover = `Raise` |
| 2 | **Telemetry** | `utilities-system-monitor` | G-force ring, 4 ban, CPU/RAM, ERS, network | tidak ada (read-only) |
| 3 | **Timer** | `preferences-system-time` | Pomodoro 25:00 atau stopwatch | MODE, RESET, play/pause |
| 4 | **Radar** | `find-location` | sampai 4 jendela di workspace aktif | klik mobil = `win.activate()` |
| 5 | **Drop** | `folder-download` | shelf berkas | DOWNLOADS (buka folder), BERSIHKAN |
| 6 | **Clipboard** | `edit-copy` | 5 teks terakhir, swatch kalau HEX | SALIN, HAPUS |
| 7 | **Command** | `utilities-terminal` | output perintah terakhir | GIT, IP, PW-RST |
| 8 | **Radio** | `audio-input-microphone` | aplikasi perekam + durasi | MUTE/UNMUTE |
| 9 | **Ignition** | `security-high` | status power unit | START ENGINE / PIT STOP |
| 10 | **Weather** | `weather-clear` | kota, kondisi, suhu, rentang, 4 slot per jam | tidak ada (read-only) |

## Catatan per mode

### Media
Satu-satunya mode yang juga muncul tanpa dibuka: pil now-playing. Tata letaknya
3 tier — header (cover + teks + kontrol), strip lirik selebar kartu, lalu dock
navigasi di tengah. Lirik dari lrclib.net; kalau tidak ada, baris menampilkan
status instrumental atau kosong. Mendukung sinyal MPRIS `Seeked`, reset posisi
saat ganti trek, dan guard timeout pada query posisi. Equalizer dan rev-light
adalah animasi dari posisi putar, bukan analisis audio.

### Telemetry
Mendukung **Pit-Wall Dual Mode** (hybrid Control Tower dan OpenF1). Pada mode
sensor lokal, empat ban membaca **satu** sensor suhu CPU dengan offset tetap
(FL −1, FR +2, RL −2, RR +1), G-Force diturunkan dari kecepatan pointer, dan ERS
dari `100 − CPU%`. Lihat `docs/ARCHITECTURE.md` §12 untuk daftar angka yang asli
dan yang dekoratif.

### Timer
Pomodoro menghitung mundur 25 menit dan menampilkan `PIT STOP REQUIRED` di nol.
Stopwatch menampilkan `mm:ss.d`. Waktu memakai `GLib.get_monotonic_time()`,
jadi tidak terpengaruh perubahan jam sistem. Timer tidak bertahan setelah
logout.

### Radar
Daftar jendela diambil dari `global.workspace_manager.get_active_workspace()`,
disaring `is_skip_taskbar()`. Nama dipotong 8 karakter dari `WM_CLASS`.
Tombol dibuat ulang setiap tick selama kartu terlihat (lihat roadmap).

### Drop
**Dual-Zone Shelf** interaktif untuk staging berkas drag-and-drop. Ketika berkas
atau URI diseret ke atas notch/island, island menampilkan glow border dan beralih
ke mode Drop. Selain aksi dasar (ikon mime, ukuran, salin URI/path, buka via
default app/Nautilus, hapus per item, `BERSIHKAN`, `DOWNLOADS`), shelf juga
mendukung droplet agentic (*WebP*, *VectorDB*, dan *Summary*). Saat berkas baru
di-drop di luar mode kartu, notifikasi peek singkat muncul mengonfirmasi berkas
berhasil ditampung.

### Clipboard
Membaca clipboard sistem setiap tick 500 ms (bahkan saat kartu tertutup),
menyimpan maksimal 5 teks unik di memori. Tidak ditulis ke disk. `HAPUS`
mengosongkan clipboard sistem juga.

### Command
Tiga perintah: `git -C <command-repo-path> status -s`, `hostname -I`, dan
`systemctl --user restart pipewire-pulse`. Semua async; hasil yang datang
setelah extension dimatikan dibuang. Isi `command-repo-path` lewat:

```bash
gsettings set org.gnome.shell.extensions.noir-island command-repo-path "$HOME/proyek"
```

### Radio
Memakai Gvc untuk mengetahui aplikasi mana yang sedang merekam, plus durasi
tampil. Tombol MUTE membisukan **source** default mixer, bukan aplikasi tertentu.

### Ignition
Sakelar kosmetik: mengubah teks dan memainkan SFX `audio-volume-change`. Tidak
menyentuh daya, CPU governor, atau profil performa.

### Weather
GWeather 4 + MET_NO. Butuh `weather-location` berisi `"lat,lon"`; kosong berarti
nol koneksi jaringan. Empat slot per jam diambil dari ramalan `Info`.

## Modul Tambahan di Luar 10 Mode Utama

- **Camera Mirror & Teleprompter**: pratinjau kamera squircle cepat dan teleprompter teks di area notch.
- **Hermes Agents Bento**: jembatan ke jadwal agen, approval CLI, dan ringkasan status agen.
- **Kinetic 2D & Micro3D**: efek transisi `Kinetic2DManager` dan preset 3D (`Micro3DManager`, Wave 1 & Wave 2, sinkronisasi `zero-idle-gpu`).
