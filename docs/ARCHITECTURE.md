# Arsitektur noir-island

Dokumen ini adalah hasil analisis kode yang sekarang berjalan di laptop
(`~/.local/share/noir-island/builds/build-20261027-082248`) dan di repo
`ferrari-ubuntu` (`extensions/noir-island@arkan`, commit `0df574a`). Semua angka
di sini diambil dari kode, bukan dari ingatan.

- `island.js` — 8.196 baris (inti UI, state machine, integrasi mode & tenant)
- `extension.js` — 66 baris (stub pemuat dinamis via `CURRENT`)
- `stylesheet.css` — 1.828 baris (Apple HIG borderless dark glass + theme tokens)
- `schemas/…gschema.xml` — 14 kunci
- `tests/` — unit test Node (`test_notif_autohide.js`, `test_kinetic_primitives.js`) & harness GJS (`verify_presets_and_layout.js`)
- 10 mode kartu, 3 tingkat ukuran, 2 sumber interupsi

## Pembaruan Arsitektur Terbaru

- **Apple HIG Visual Contract**: permukaan *borderless dark glass*, tipografi Title Case, dot indikator dipisahkan dari kotak jam untuk mencegah overlap.
- **Kinetic 2D & Micro3D**: `Kinetic2DManager` (4 primitif animasi 2D) dan `Micro3DManager` (Wave 1 hero & Wave 2 utility preset 3D dengan sinkronisasi tab **`zero-idle-gpu`** serta Apple 3D lighting rig di `Stage`).
- **Dual-Zone Shelf (Drop Zone)**: staging shelf drag-and-drop dengan droplet agentic (WebP, VectorDB, Summary).
- **Camera Mirror & Teleprompter**: mode teleprompter di notch dan pratinjau kamera squircle cepat.
- **Pit-Wall Dual Mode & Hermes Bridge**: integrasi Control Tower + OpenF1 serta monitor jadwal/approval Hermes Agents Bento.
- **Stabilitas MPRIS & Auto-Hide**: penanganan sinyal `Seeked`, reset posisi saat ganti trek, timeout guard `posQuery`, dan gating indikator privasi mikrofon terhadap state *awake*.

## 1. Ringkasan satu paragraf

Island adalah **satu actor Clutter** yang tingginya dianimasikan antara 0 dan
salah satu dari tiga tingkat (`pill` 240×34, `peek` 340×34, `card` 580×(64–116)),
dipasang ke `Main.layoutManager` sebagai chrome dan digantung tepat di bawah
panel pada sumbu tengah jam panel. Isi actor ditentukan oleh **content**
(`idle`, `media`, `notif`, dan 9 mode kartu), sedangkan lebarnya ditentukan oleh
**level**. Keduanya independen: content menjawab "apa yang boleh tampil", level
menjawab "seberapa lebar". Hanya pointer, klik, dan timer yang menggerakkan
level.

## 2. Asal-usul dan posisi repo

| Hal | Nilai |
|---|---|
| Sebelumnya | subfolder `extensions/noir-island@arkan` di repo `ferrari-ubuntu` |
| Commit terakhir di monorepo | `0df574a fix(noir-island): perbaiki layout notifikasi terpotong saat spam notifikasi` |
| Jumlah commit yang menyentuh island | 41 |
| Remote monorepo | `public` + `private`, keduanya menunjuk SHA yang sama |
| Email commit | `ferrari-ubuntu@users.noreply.github.com` (sudah disanitasi) |

Karena island hanya bergantung pada GNOME Shell 46 dan bukan pada tema, wallpaper,
GDM, atau Plymouth, ia bisa berdiri sendiri. Yang **tidak** ikut pindah dan harus
ditangani repo baru: aset suara `radio-lights.oga` / `radio-box.oga` (dulu
dipasang ke `~/.local/share/sounds/Yaru/stereo/`), font Inter/Titillium Web, dan
path repo yang dipatok di kartu Command. Ketiganya sudah diselesaikan di sini
(lihat §14).

## 3. Peta berkas

```
extension.js        stub: memilih folder build (CURRENT) lalu import island.js
island.js           seluruh perilaku: UI, state machine, tenant data, I/O
stylesheet.css      seluruh gaya; warna hidup di sini, bukan di JS
schemas/*.xml       14 kunci gsettings (masa tampil, tidur, ambient, cuaca, command)
sounds/*.oga        2 SFX yang dulu hanya ada di monorepo
```

`extension.js` sengaja bodoh. Di GJS 1.80 modul di-cache per URI, dan Shell 46
menolak `ReloadExtension`, jadi satu-satunya cara mengganti kode tanpa logout
adalah **mengganti path** yang di-import. Stub membaca
`~/.local/share/noir-island/CURRENT` (satu baris path). Tanpa berkas itu, island
dimuat dari folder terpasang — jadi mekanisme ini tidak bisa membuat island mati.

Kontrak antar berkas hanya satu simbol: `export class Island` dengan
`enable(context)` dan `disable()`. Stub memeriksa `typeof m.Island === 'function'`
sebelum memakai build, supaya build lama yang terlanjur dipublikasikan tidak
membuat jam panel hilang.

## 4. Model runtime: content × level

```mermaid
stateDiagram-v2
    [*] --> Stowed
    Stowed --> Pill: konten baru / pointer dekat panel
    Pill --> Peek: isi berubah (peek-ms)
    Peek --> Pill: peek habis
    Pill --> Card: klik pill / scroll mode / notifikasi
    Peek --> Card: klik
    Card --> Pill: klik di luar / collapse
    Pill --> Stowed: idle-hide-ms habis
    Card --> Stowed: idle-hide-ms habis (pointer tidak di atas)
    Stowed --> Card: notifikasi baru
```

Content diputuskan `_decideState()` dengan urutan tegas:

```
notif  >  media  >  idle(ambient)  >  stowed
```

- `notif` menang selama `_showing` ada dan DND mati. Notifikasi **critical**
  tetap tampil walau ada jendela fullscreen.
- `media` hanya untuk `Playing`, atau `Paused` bila `show-when-paused` hidup.
- `idle` masih bisa punya isi: provider ambient (mic, agenda, cuaca, jam) —
  ambient **tidak** membangunkan island, hanya mengisi pil yang sudah bangun.
- `_cardOpen` (permintaan eksplisit user) menimpa content menjadi `_cardMode`
  kecuali notifikasi sedang tampil.

Level diputuskan `_levelFor(content)`:

| Level | Lebar | Tinggi | Kapan |
|---|---|---|---|
| `pill` | 240 | 34 | ada isi, island bangun, `persistent-pill` hidup |
| `peek` | 340 | 34 | `peek-ms` setelah isi berubah (pengumuman) |
| `card` | 580 (dipangkas 60% lebar monitor) | 64–116 per mode | klik, notifikasi, atau mode |
| `null` | — | — | tidak ada yang boleh tampil → `_stow()` |

**Geometri tidak pernah diukur dari isi.** Ini keputusan sadar: dulu lebar
mengikuti natural width barisnya, sehingga judul trek panjang menggeser card
156 → 489 px dan ellipsis tidak pernah bekerja. Sekarang lebar adalah fungsi
`(level, content)` dari tabel `CARD_W` / `CARD_H`.

### Anti-kedip

- `DWELL_MS = 1200`: penurunan state (notif→media, media→idle) ditahan 1,2 dtk,
  supaya player yang flap Playing/Paused tidak membuat card buka-tutup terus.
  Kenaikan state, notifikasi, dan aksi user tidak ditahan.
- `_sig` / `_isi`: render penuh hanya terjadi kalau kunci lukisan berubah.
  Jam masuk kunci hanya di level pill/peek; badge antrean tidak masuk signature.
- `STOW_GRACE_MS = 4000`: celah antar trek tidak membuat island kedip.

## 5. Pipeline satu render

`_render()` dipanggil dari: tick 500 ms, perubahan gsettings, sinyal tray,
pointer, klik, dan callback async (cuaca, lirik, MPRIS).

```
_render()
 ├─ _syncBannerBlock()        pastikan banner shell tetap diblok/dilepas
 ├─ _pick()                   pilih player MPRIS aktif
 ├─ _decideState()            content mentah
 ├─ _debounceState()          tahan penurunan 1,2 dtk
 ├─ override _cardMode        kalau card dibuka user
 ├─ _signature()              ringkasan isi (judul, status, label ambient…)
 ├─ _levelFor()               level / null → _stow()
 ├─ _armOutside()             handler klik-di-luar hanya saat card terbuka
 ├─ kunci lukisan             isi|level|jam|badge
 ├─ sembunyikan/tampilkan row
 ├─ _fillX()                  isi aktor per mode
 └─ _animateTo()              morph geometri (260 ms) + fade (120 ms)
```

Animasi memakai ramp manual 16 ms (`_rampTo`) untuk opacity/scale, dan
`Clutter.ease` untuk geometri. Alasannya di komentar kode: `ease` pada
opacity yang dibatalkan meninggalkan nilai antara, sedangkan ramp manual
memaksa nilai akhir.

## 6. Penempatan

- Sumbu X = **tengah jam panel** (`Main.panel.statusArea.dateMenu.container`),
  bukan tengah monitor. Di panel Ubuntu keduanya berbeda ~37 px pada 1920 px.
- Sumbu di-cache (`this._axis`) karena `_setClock()` menyembunyikan jam panel
  saat island naik; actor tersembunyi tidak punya alokasi yang bisa dibaca.
- Y = `monitor.y + Main.panel.height` — island menempel rata di bawah panel.
- Jam panel disembunyikan (`_setClock(false)`) hanya saat island di level
  pill/peek/card yang memuat jam, dan **selalu** dikembalikan di `disable()`.
- Dua `St.Widget` tambahan (`_railLeft`, `_railRight`) adalah Horizon Rail:
  garis rosso 2 px di kiri-kanan island, opacity-nya dipulse mengikuti
  `sin(posisi_putar)`, bukan sampel audio.

## 7. Timer dan anggaran kerja

| Timer | Interval | Kerja |
|---|---|---|
| `_tick` | 500 ms | banner sync, scan MPRIS tiap 4 tick (2 dtk), agenda/cuaca tiap 120 tick (60 dtk), kedaluwarsa peek/hold, isi ulang row yang terlihat, `_render()` |
| `_pollHover` | 120 ms | `global.get_pointer()` + dead-band masuk/keluar + G-force dari kecepatan pointer |
| ramp | 16 ms | hanya selama fade berjalan |
| lyric timer | per baris | slide lirik |

Tidak ada timer per-mode. Semua mode memakai tick yang sama; hanya row yang
`visible` yang diisi ulang.

## 8. Integrasi eksternal

| Sumber | Jalur | Dipakai untuk |
|---|---|---|
| MPRIS | D-Bus `org.mpris.MediaPlayer2.*` | player, metadata, posisi, volume, transport, `Raise` |
| GNOME Shell | `Main.messageTray` | notifikasi, `bannerBlocked`, `playSound()` |
| CalendarServer | D-Bus `org.gnome.Shell.CalendarServer` | agenda (tidak ada typelib ECal di Ubuntu 24.04) |
| GWeather 4 | `GWeather.Info`, provider MET_NO | cuaca (met.no, tanpa API key) |
| Gvc | `Gvc.MixerControl` | aplikasi yang sedang merekam (ambient mic) |
| lrclib.net | HTTPS `GET /api/get` | lirik LRC tersinkron |
| `/proc/stat`, `/proc/meminfo`, `/proc/net/dev` | baca berkas | CPU, RAM, network |
| `/sys/class/thermal/thermal_zone{3,0,2}/temp` | baca berkas | suhu ban |
| canberra | `canberra-gtk-play` | SFX klik/ignition/radio |
| git, hostname, systemctl | `Gio.Subprocess` | kartu Command |

### Kenapa CalendarServer, bukan libecal

Typelib ECal/Gcal tidak ada di mesin target (hanya `Gvc-1.0`, `Shell-14`,
`St-14`). `Since`/`Until` di server itu **state global** yang dibagi dengan menu
tanggal shell, jadi island hanya melebarkan rentang, tidak pernah menyempitkan
atau mengulang. Panggilan pertama bisa memicu aktivasi service → timeout 2 dtk.

### Kenapa GWeather, bukan API cuaca langsung

`gnome-shell` sendiri bergantung pada `gir1.2-gweather-4.0`, jadi typelibnya pasti
sudah ada di dalam proses. Dari tiga provider, hanya MET_NO yang menjawab tanpa
API key; OWM 401, METAR gagal untuk lokasi kota. Data di-cache 600 dtk
(mengikuti `weather.js` shell) sehingga tick per menit tidak menyentuh jaringan.

## 9. Notifikasi: mengambil alih banner

Ini bagian paling berisiko dan paling penting dipahami sebelum mengubah apa pun.

Saat aktif, island menyetel `Main.messageTray.bannerBlocked = true` selama DND
mati dan tidak fullscreen. Artinya **shell berhenti menampilkan banner untuk
semua notifikasi**; island yang menjadi wajahnya. Konsekuensi:

- `playSound()` dipanggil manual oleh island, karena satu-satunya pemanggil di
  shell 46 adalah jalur banner yang baru saja diblokir.
- `panel.js` menulis flag yang sama secara buta saat menu dibuka/ditutup, jadi
  `_syncBannerBlock()` dipanggil **setiap tick** untuk merebutnya kembali —
  kecuali ada `menuManager.activeMenu`.
- `disable()` melepas blok **sebelum** hal lain yang bisa melempar, dan
  `_setClock(true)` dipanggil eksplisit. Kalau tidak, sesi bisa tertinggal tanpa
  banner dan tanpa jam sampai logout.

Antrean: `_pending` (maks 8) tersortir urgensi turun, FIFO untuk urgensi sama.
Notifikasi yang lebih urgent menyingkirkan yang tampil; yang lama masuk kembali
ke antrean. Masa tampil: normal 15 dtk, high 20 dtk, critical 45 dtk, plus
bonus 30 dtk selama pointer di atas kartu (dengan plafon agar tidak tersandera).
Badge `+N` dihitung dari **jejak** 20 notifikasi terakhir (TTL 5 menit), bukan
dari antrean, supaya pesan saat DND tetap terhitung.

## 10. Media, lirik, dan teater F1

- `_scan()` setiap 2 dtk membaca daftar nama D-Bus, menyaring
  `org.mpris.MediaPlayer2.*`, lalu `GetAll` per player (timeout 400 ms).
  Player tanpa metadata dicoba ulang maksimal 10 kali.
- `_pick()` memilih player: Playing dulu, lalu Paused, lalu yang terakhir aktif.
- Posisi diprediksi (`pos + rate × Δt`) dan disampel ulang tiap beberapa tick,
  supaya progress bar tidak melompat.
- Lirik diambil dari lrclib.net dengan `track_name` + `artist_name` + `duration`,
  di-parse LRC (`[mm:ss.xx]`), di-cache per `judul|artis` di memori.
- Equalizer dan rev-light **bukan** analisis audio. Tingginya fungsi sinus dari
  posisi putar (`cur`), diskalakan volume MPRIS. Rev-light menyala mengikuti
  persentase yang sama. Ini teater yang disengaja, bukan pengukuran.

## 11. Ambient provider

Urutan prioritas di `_providers()`, hanya satu yang menang, tanpa rotasi:

1. `mic` — aplikasi yang sedang merekam (Gvc). Satu-satunya yang **membangunkan**
   island, karena "ada yang merekam" adalah keadaan, bukan konten pilihan.
2. `agenda` — acara berikutnya dari CalendarServer.
3. `weather` — suhu + kondisi, tanpa nama kota (nama kota sudah diketahui user).
4. `clock` — tanggal; **mati secara default** karena menduplikasi jam panel.

Sakelar per provider ada di gsettings (`ambient-mic`, `ambient-agenda`,
`ambient-weather`, `ambient-clock`).

## 12. Telemetri: mana yang asli, mana yang teater

| Angka | Sumber | Asli? |
|---|---|---|
| CPU % | `/proc/stat` delta | ya |
| RAM | `/proc/meminfo` (`MemAvailable`) | ya |
| Network ↓/↑ | `/proc/net/dev` delta | ya |
| Suhu ban | `/sys/class/thermal/thermal_zone{3,0,2}` | ya, satu sensor |
| Suhu 4 ban (FL/FR/RL/RR) | `baseTemp ±1/±2 °C` | **tidak** — dekorasi |
| Fallback suhu | `42 + cpu% × 0.45` | **tidak** — sensor tidak ada |
| G-Force | kecepatan pointer (poll 120 ms) | turunan, bukan akselerometer |
| ERS % | `100 − cpu%` | **tidak** |
| Turbo flame | `cpu% > 60` | ambang tetap |

Artinya "4-Tire Pirelli Heatmap" adalah visualisasi satu sensor dengan variasi
buatan, dan "audio-reactive" adalah gelombang sinus dari posisi lagu. Kalau repo
ini dipublikasikan, README harus menyebut ini supaya tidak menyesatkan.

## 13. Pengaturan (14 kunci)

| Kunci | Default | Efek |
|---|---|---|
| `persistent-pill` | true | pil menempel selama ada isi |
| `show-when-paused` | true | trek jeda dianggap isi |
| `hold-normal-ms` | 15000 | masa tampil notifikasi normal |
| `hold-high-ms` | 20000 | notifikasi high |
| `hold-critical-ms` | 45000 | notifikasi critical |
| `hold-hover-extra-ms` | 30000 | bonus selama pointer di kartu |
| `peek-ms` | 3000 | lamanya pengumuman peek |
| `idle-hide-ms` | 6000 | tidur setelah dibiarkan (0 = tidak pernah) |
| `ambient-clock` | false | jam/tanggal di slot ambient |
| `ambient-mic` | true | mic mengisi pil |
| `ambient-agenda` | true | agenda mengisi pil |
| `ambient-weather` | true | cuaca mengisi pil |
| `weather-location` | `''` | `"lat,lon"`; kosong = nol koneksi |
| `command-repo-path` | `''` | repo untuk tombol GIT (baru) |

Belum ada `prefs.js`; semuanya lewat `gsettings`/`dconf`.

## 14. Temuan analisis

Severity: **T**inggi (bisa merusak sesi / fitur tidak berfungsi), **S**edang
(utang yang menghambat pengembangan), **R**endah (kosmetik/kebersihan).

### Sudah diperbaiki di repo ini

| # | Temuan | Perbaikan |
|---|---|---|
| 1 | `_execCmd()` mematok `~/ferrari-ubuntu` di dalam kode → kartu GIT salah di mesin lain | kunci `command-repo-path`; kosong = petunjuk, bukan hasil palsu |
| 2 | `git status` dan `hostname -I` dijalankan **sinkron** di loop shell → compositor beku selama proses hidup | `Gio.Subprocess` async + buang hasil setelah `disable()` |
| 3 | User-Agent lirik menunjuk `github.com/ferrari-ubuntu/noir-island` (tidak ada) | URL repo yang benar |
| 4 | SFX bergantung pada `radio-lights`/`radio-box` yang hanya dipasang skrip monorepo | dua `.oga` dikirim di `sounds/`, `_playSfx()` memakai `-f` bila ada, fallback nama event |

### Belum diperbaiki (masuk roadmap)

| # | Sev | Temuan | Bukti |
|---|---|---|---|
| 5 | T | **Build terpasang ≠ build yang berjalan.** `~/.local/share/gnome-shell/extensions/noir-island@arkan/island.js` masih 65 KB (23 Okt) tanpa Gvc/GWeather/lirik; yang dieksekusi adalah `builds/build-20261027-082248` (180 KB) lewat `CURRENT`. Hapus folder `builds/` → island diam-diam turun versi. | `diff -r` |
| 6 | T | **Kartu Drop Zone tidak punya implementasi drag-and-drop.** `_droppedFiles` hanya diinisialisasi dan dikosongkan; tidak ada handler `drag-*` yang mengisinya. Kartu hanya menampilkan teks kosong dan tombol Downloads. | `grep _droppedFiles` |
| 7 | T | **Banner shell diambil alih total** tanpa sakelar opt-out. Kalau island gagal render, user kehilangan wajah notifikasi. | `_syncBannerBlock()` |
| 8 | S | **Satu mode terdaftar di 7 tempat**: array `modes` di `_stepNavMode`, `items` di `_navBox`, `CARD_W`, `CARD_H`, kondisi `_levelFor`, rantai `if` di `_signature`, rantai `if` di `_render`. Menambah mode = 7 suntingan yang mudah desync. | kode |
| 9 | S | Clipboard dibaca **setiap tick 500 ms, bahkan saat kartu tertutup**; riwayat disimpan di memori tanpa batas waktu. | `_syncClip()` dipanggil di `_tick()` |
| 10 | S | `_fillRadar()` memanggil `destroy_all_children()` lalu membuat ulang sampai 4 tombol **dua kali per detik** selama kartu terlihat. | `_fillRadar()` |
| 11 | S | Zona termal dipatok (`thermal_zone3/0/2`); di laptop lain bisa tidak ada → suhu jatuh ke angka sintetis tanpa peringatan. | `_getCpuTemp()` |
| 12 | S | API internal Shell (`messageTray.bannerBlocked`, `panel.statusArea.dateMenu`, `Main.panel.height`) dipakai langsung; `shell-version` hanya `46`. GNOME 47+ perlu audit. | `metadata.json` |
| 13 | S | Tidak ada `prefs.js`: 14 kunci hanya bisa diubah lewat terminal. | — |
| 14 | R | `font-family: Inter` / `Titillium Web` tanpa daftar fallback; di mesin tanpa font itu seluruh tipografi jatuh ke font shell. | `stylesheet.css` |
| 15 | R | String UI hardcoded Indonesia (`Tutup`, `Buka`, `BERSIHKAN`) tanpa gettext. | — |
| 16 | R | Emoji `🏎` di label radar bergantung font emoji. | `_fillRadar()` |
| 17 | R | Tombol `HAPUS` di kartu Clipboard mengosongkan clipboard sistem, bukan hanya riwayat. | `_clipClearBtn` |
| 18 | R | `systemctl --user restart pipewire-pulse` bisa dipicu satu klik di kartu Command, tanpa konfirmasi. | `_execCmd('audio')` |

## 15. Rencana modularisasi

`island.js` 4.734 baris masih bisa dirawat karena setiap keputusan punya komentar
"kenapa", tetapi menambah mode ke-11 sudah tidak nyaman. Target pemecahan
(bertahap, satu PR per langkah, selalu bisa di-reload):

```
src/
  island.js            orkestrator: enable/disable, tick, render
  state.js             _decideState/_debounceState/_levelFor/_signature
  surface.js           build aktor, geometri, morph, ramp
  nav.js               registry mode (SATU daftar) + nav box
  modes/
    media.js  notif.js  telemetry.js  timer.js
    radar.js  drop.js   clipboard.js cmd.js
    radio.js  ignition.js weather.js
  tenants/
    mpris.js  tray.js  agenda.js  weather.js  mic.js  lyrics.js
  telemetry.js         /proc + /sys sampling
  sfx.js
```

Kontrak yang harus dijaga:

1. **Registry mode tunggal.** Setiap mode = objek
   `{id, icon, width, height, build(ctx), fill(ctx), tick?(ctx)}`. `nav.js`
   menurunkan daftar nav, `CARD_W`, `CARD_H`, `_levelFor`, `_signature`, dan
   `_render` dari registry itu. Ini menghapus temuan #8.
2. **Tenant punya siklus hidup sendiri**: `start(ctx)`, `stop()`, `value()`.
   `disable()` cukup memanggil `stop()` semua tenant — menghilangkan risiko
   timer/proxy bocor yang sekarang dijaga manual satu per satu.
3. **Tidak ada I/O sinkron** di jalur render/tick.
4. **Render tidak pernah mengukur isi** untuk menentukan ukuran.

Pemecahan file **tidak** mengubah mekanisme hot reload: stub tetap meng-import
`island.js`, dan `island.js` meng-import modul relatif dari folder build yang
sama. `scripts/dev-reload.sh` harus ikut menyalin `src/`.

## 16. Kompatibilitas GNOME 47/48

Yang perlu diperiksa ulang saat menaikkan `shell-version`:

- `Main.messageTray.bannerBlocked` — setter internal, bisa berubah/pindah ke
  `Main.messageTray._bannerBlocked` atau API baru.
- `Main.panel.statusArea.dateMenu.container` — sumbu penempatan.
- `MessageTray.Urgency` dan `notification.playSound()`.
- `Gvc`, `GWeather 4`, `Soup 3` — masih tersedia di 47; cek 48.
- `St.BoxLayout` + `Clutter.BinLayout` — stabil.
- `addChrome(..., {affectsInputRegion: false})` — cek perilaku input region.

## 17. Metrik

| Metrik | Nilai |
|---|---|
| Baris inti | 4.734 |
| Timer aktif saat diam | 2 (tick 500 ms, hover 120 ms) |
| Panggilan D-Bus per 2 dtk | 1 daftar nama + 1 `GetAll` per player |
| Baca `/proc` per 500 ms | 3 berkas (hanya saat kartu telemetri terlihat) |
| Baseline RAM | ~2 MB tambahan di proses gnome-shell (perkiraan dari ukuran aktor) |
| Waktu morph | 260 ms; fade 120 ms; stow 220 ms |
