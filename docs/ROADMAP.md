# Roadmap

Diurutkan berdasarkan risiko, bukan berdasarkan seberapa menarik fiturnya.
Nomor merujuk ke tabel temuan di `docs/ARCHITECTURE.md` §14.

## Fase 0 — sebelum repo ini dipakai sehari-hari

- [ ] **#5 Build drift.** Jalankan `make install` sekali supaya
      `~/.local/share/gnome-shell/extensions/noir-island@arkan/island.js` sama
      dengan repo, lalu hapus ketergantungan pada folder `builds/`. Tambahkan
      pemeriksaan di `install.sh`: kalau `CURRENT` ada dan menunjuk build lain,
      cetak peringatan bahwa kode yang berjalan bukan kode terpasang.
- [x] **#6 Drop Zone.** Implementasi drag-and-drop **Dual-Zone Shelf** selesai (St drop target, staging shelf, WebP/VectorDB/Summary droplets, preview ikon/ukuran, aksi buka/salin/hapus, dan notifikasi peek).
- [x] **Apple HIG Visual Contract.** Borderless dark glass, tipografi Title Case, dan pemisahan dot indikator dari kotak jam.
- [x] **Kinetic 2D & Micro3D Engine.** `Kinetic2DManager` (4 primitif), `Micro3DManager` + Apple 3D lighting rig + Wave 1 & Wave 2 presets (`zero-idle-gpu`).
- [x] **Camera Mirror & Teleprompter.** Quick squircle camera mirror dan teleprompter di area notch.
- [x] **Hermes Agents Bridge & Pit-Wall Dual Mode.** Kartu Agents Bento, approval CLI, serta integrasi Telemetry Control Tower + OpenF1.
- [x] **MPRIS Seeked & Auto-Hide Stabilization.** Penanganan sinyal `Seeked`, timeout guard `posQuery`, dan gating indikator privasi mikrofon terhadap state *awake*.
- [ ] **#7 Banner takeover.** Tambah kunci `take-over-banners` (default `true`).
      Kalau mati, island tetap menampilkan notifikasi tetapi `bannerBlocked`
      tidak pernah disentuh. Wajib untuk siapa pun yang pernah kehilangan banner
      karena extension error.
- [ ] **#13 `prefs.js`.** Form sederhana untuk 14 kunci yang sudah ada:
      slider masa tampil, sakelar ambient, entri lokasi cuaca, path repo.
      Tanpa ini extension tidak layak di extensions.gnome.org.

## Fase 1 — modularisasi

- [ ] Registry mode tunggal (§15). Ini prasyarat semua fitur baru; tanpa itu
      setiap mode ke-11 menambah 7 titik sunting.
- [ ] Pecah `island.js` menjadi `src/` sesuai §15, satu PR per kelompok
      (state → surface → modes → tenants).
- [ ] Tenant lifecycle (`start/stop/value`) menggantikan pelepas manual di
      `disable()`.
- [ ] Pindahkan `MODES` dan tabel geometri ke `src/nav.js` supaya
      `_levelFor`, `_signature`, dan `_render` diturunkan, bukan ditulis ulang.

## Fase 2 — kebenaran data dan biaya runtime

- [ ] **#11 Suhu.** Cari sensor lewat `/sys/class/hwmon/*/name == coretemp`
      (cara yang dipakai `noir-cluster`), bukan zona termal tetap. Kalau tidak
      ada sensor, tampilkan `N/A` — jangan mengarang angka.
- [ ] **#12 Telemetri jujur.** Ganti label "4-tire heatmap" menjadi "core
      thermal spread" atau baca 4 sensor core terpisah. ERS = `100 − CPU%`
      diberi label dekoratif.
- [ ] **#9 Clipboard.** Baca clipboard hanya saat kartu Clipboard terbuka,
      dengan interval lebih lambat (1–2 dtk), dan batasi riwayat berdasarkan
      waktu. Pertimbangkan opt-out.
- [ ] **#10 Radar.** Diff daftar jendela; buat ulang tombol hanya kalau
      komposisi berubah.
- [ ] Hapus `_render()` buta tiap tick: panggil hanya kalau signature berubah
      atau ada timer yang memang jatuh tempo.

## Fase 3 — portabilitas

- [ ] **#14 Font.** Tambahkan fallback di CSS:
      `font-family: Inter, Cantarell, sans-serif;` dan
      `Titillium Web, Inter, monospace` untuk angka.
- [ ] **#15 i18n.** Ekstrak string ke `po/`, tambahkan `gettext-domain`.
- [ ] **#12 GNOME 47/48.** Audit `bannerBlocked`, `dateMenu.container`,
      `MessageTray.Urgency`, `Gvc`, `GWeather 4`. Naikkan `shell-version`
      hanya setelah diuji di sesi nyata.
- [ ] Uji di resolusi lain: lebar kartu dipangkas 60% monitor, tetapi tinggi
      tetap; cek di 1366×768 dan 2560×1440.

## Fase 4 — fitur baru (setelah fondasi)

- [ ] **Real audio-reactive**: ambil peak dari Gvc/PipeWire, bukan sinus posisi
      putar. Kalau tidak tersedia, jangan sebut "audio-reactive".
- [ ] **Lyrics offline**: cache LRC ke `~/.cache/noir-island/lyrics/` supaya
      tidak ada permintaan berulang untuk trek yang sama.
- [ ] **Provider ambient baru**: baterai, VPN, recorder, timer aktif.
- [ ] **Multi-monitor**: ikuti monitor yang punya pointer, bukan selalu
      `primaryMonitor`.
- [ ] **Aksi notifikasi**: dukung `default-action` dan `action-invoked` dengan
      label dari `n.get_action_target_value()`.

## Ide yang sengaja ditolak

| Ide | Alasan |
|---|---|
| Rotasi otomatis isi ambient | konten yang muncul tanpa diminta adalah alasan orang mematikan fitur; Apple HIG Live Activities |
| `pushModal` untuk klik-di-luar | grab yang lupa dilepas membuat desktop tidak bisa diklik sampai logout |
| Mengukur lebar dari isi | judul panjang menggeser kartu 156→489 px dan mematikan ellipsis (pernah terjadi) |
| Timer per mode | menambah jalur yang bisa bocor saat `disable()`; tick 500 ms cukup |
