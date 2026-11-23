// noir-island@arkan — isi island: satu permukaan, tiga keadaan, satu antrean
// prioritas NOTIF > MEDIA > IDLE. File ini dimuat oleh extension.js (stub), dari
// path yang bisa diganti tanpa logout; lihat catatan di stub.
//
// Repo: https://github.com/ArkanFzi/noir-island
// Arsitektur, peta state, dan daftar utang teknis: docs/ARCHITECTURE.md

import Clutter from 'gi://Clutter';
import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gvc from 'gi://Gvc';
import GWeather from 'gi://GWeather';
import Meta from 'gi://Meta';
import Pango from 'gi://Pango';
import Soup from 'gi://Soup?version=3.0';
import St from 'gi://St';

import * as DND from 'resource:///org/gnome/shell/ui/dnd.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Urgency} from 'resource:///org/gnome/shell/ui/messageTray.js';

import { IpcServer } from './src/core/IpcServer.js';
import { LiveActivityEngine } from './src/core/LiveActivityEngine.js';
import { GhostMode } from './src/core/GhostMode.js';
import { SIZES, COLORS } from './src/core/Tokens.js';
import { HermesBridge } from './src/agents/HermesBridge.js';
import { ScheduleMonitor } from './src/agents/ScheduleMonitor.js';
import { PitWallManager } from './src/telemetry/PitWallManager.js';
import { DropletManager } from './src/droplets/DropletManager.js';
import { Teleprompter } from './src/camera/Teleprompter.js';
import { CameraMirror } from './src/camera/CameraMirror.js';
import { Micro3DManager } from './src/fx/Micro3DManager.js';
import { preset as orbPreset } from './src/fx/presets/orb.js';
import { preset as vinylPreset } from './src/fx/presets/vinyl.js';
import { preset as neuralPreset } from './src/fx/presets/neuralcore.js';
import { preset as portalPreset } from './src/fx/presets/portal.js';
import { preset as serverNodePreset } from './src/fx/presets/servernode.js';
import { preset as chronoPreset } from './src/fx/presets/chronometer.js';
import { preset as micPreset } from './src/fx/presets/miccapsule.js';
import { preset as cardPreset } from './src/fx/presets/cardstack.js';
import { preset as astPreset } from './src/fx/presets/astcube.js';
import { preset as irisPreset } from './src/fx/presets/iris.js';

const DBUS_IFACE = 'org.freedesktop.DBus';
const DBUS_PATH = '/org/freedesktop/DBus';
const PROPS_IFACE = 'org.freedesktop.DBus.Properties';
const MPRIS_PREFIX = 'org.mpris.MediaPlayer2.';
const MPRIS_ROOT = 'org.mpris.MediaPlayer2';
const MPRIS_PATH = '/org/mpris/MediaPlayer2';
const PLAYER_IFACE = 'org.mpris.MediaPlayer2.Player';
// Satu-satunya jalan masuk agenda di Ubuntu 24.04: tidak ada typelib ECal/Gcal
// di mesin ini (girepository-1.0 hanya berisi Gvc-1.0, Shell-14, St-14), jadi
// libecal tidak bisa dipakai dari extension. Server ini pula yang mengurusi
// menu tanggal shell — island ikut di bawah payung yang sama.
const CAL_NAME = 'org.gnome.Shell.CalendarServer';
const CAL_PATH = '/org/gnome/Shell/CalendarServer';
const CAL_IFACE = 'org.gnome.Shell.CalendarServer';
// Since/Until adalah state GLOBAL server yang dibagi dengan menu tanggal
// (terukur: klien kedua yang memasang rentang sempit mengubah properti yang
// dibaca klien pertama). Island karenanya hanya melebar, tidak pernah
// menyempitkan, dan tidak pernah mengulang.
const CAL_BEHIND_S = 3600;
const CAL_AHEAD_S = 35 * 86400;
// Panggilan pertama bisa memicu aktivasi service (fork + buka kalender), jadi
// timeout MPRIS 400 dtk terlalu ketat: gagal di sini cuma berarti dicoba lagi
// lewat celah menit berikutnya.
const CAL_ASK_TIMEOUT_MS = 2000;

// Cuaca lewat GWeather 4 — pustaka yang sama yang dipakai menu tanggal shell
// (gnome-shell Depends: gir1.2-gweather-4.0), jadi typelibnya pasti ada di
// dalam proses. Mana yang benar-benar menjawab di mesin ini terukur, bukan
// ditebak: MET_NO = data (Jakarta, 1.06 dtk, 26.1 C), OWM = "401 Unauthorized"
// (butuh API key), METAR untuk lokasi kota = "Retrieval failed". Karena itu
// hanya MET_NO yang diaktifkan; dua provider mati itu hanya menambah 600-900 dtk
// per siklus tanpa pernah ikut berkontribusi.
const WEATHER_PROVIDERS = GWeather.Provider.MET_NO;
// Ambang umur DATA, bukan umur panggilan (10 menit, mengikuti weather.js shell).
// Respons met.no membawa `expires` ±31 menit, jadi di bawah ambang ini update()
// dijawab cache dalam proses: terukur 4-250 ms dan NOL koneksi TLS untuk tiga
// panggilan beruntun.
const WEATHER_STALE_S = 600;
const WEATHER_TICKS = 120;

// Island menggantung rata di bawah panel: tanpa celah, sudut atas kotak, jadi
// ia dibaca sebagai bagian dari bezel, bukan sebagai toast. Padding horizontal
// hidup di CSS (.noir-island-pad), kecuali PROG_INSET yang dipakai lagi di JS.
//
// Lebar DIPATOK per state, bukan diukur dari isinya. Dulu _widthFor() memakai
// natural width barisnya: judul trek yang panjang menggeser card 156 -> 489 px
// (terbukti di run baseline rig), ellipsis tidak pernah bekerja karena actor
// selalu selebar teksnya, dan tombol transport terdorong keluar.
const PILL_W = 220;
const PEEK_W = 340;
const HUD_W = 200;
const HUD_H = 28;
// Tinggi pill dan peek: satu baris. Card punya tingginya sendiri (CARD_H).
const PILL_H = 32;
// 580 px lama + 40 px slot sayap DRS di kolom instrumen. Kolom teks tidak
// menyusut: kartu yang tumbuh, bukan isinya yang dipepetkan.
const MEDIA_W = 620;
const MEDIA_H = 104;
// Isi kartu dash: 76 px benar-benar diminta baris judul+angka besar+dua baris
// label→angka (28+6+18+6+18, terukur dari alokasi shell), ditambah 8 px napas
// di atas dan di bawah. Tanpa napas itu teks menempel ke tepi panel dan kartu
// terbaca sebagai daftar, bukan sebagai instrumen.
const DASH_H = 92;
// Dock footer adalah actor visible di dalam card, jadi ClutterBoxLayout
// mengambil tempatnya dari tinggi card: isi kartu cuma dapat CARD_H - DOCK_H.
// Angka ini harus sama dengan height .noir-island-nav-btn, kalau tidak zona
// hover dan tepi bawah card saling mendahului.
const DOCK_H = 24;
// Napas antara dock dan tepi bawah card. Sudut bawah melengkung 22 px, dan
// dock yang menempel ke sana membuat sembilan menu terlihat terjepit
// (terukur: isiKeDock=0 dockKeBawah=0 sebelum angka ini ada).
const DOCK_PAD_B = 8;
// Notifikasi tidak memakai kolom instrumen, jadi lebarnya tetap 580 px dan
// tidak ikut melebar bersama kartu lain.
const NOTIF_W = 580;
const NOTIF_H = 72;
// Band tempat rel progres hidup: 12 px untuk pointer, 3 px untuk mata. Bar
// dipajang di dasar band supaya siluet card tidak berubah dari sebelumnya.
const PROGRESS_H = 12;
const PROG_BAR_H = 3;
// Sudut bawah card melengkung 22 px; pada tinggi 3 px lengkungan itu sudah
// masuk 11 px dari tepi, jadi rel progres berhenti di situ supaya tidak
// mencuat keluar siluet (St tidak punya clip-path/mask).
const PROG_INSET = 11;
const COVER_PX = 40;
// Panjang ujung wipe di luar tepi kartu. Angka ini warisan lebar mobil
// transisi yang sudah dihapus; bentuk gerakannya yang dipertahankan — tepi
// reveal mulai dan berakhir satu satuan penuh di luar kotak, jadi kartu tidak
// pernah tampak "muncul dari garis".
const WIPE_LEAD = 140;
// Durasi wipe. 420 ms: gerakannya terbaca, tapi user belum sempat menunggu.
const WIPE_MS = 420;

// Cavallino di slot jam pill. Tingginya sama dengan tinggi pill; lebarnya
// mengikuti proporsi kontur kuda (0,72 x 2,0) plus ruang fillet.
const LOGO_W = 26;
const LOGO_H = 32;

// Slot ban 3D di kartu telemetri. 40 px adalah batasnya: lebih besar dari itu
// barisnya memakan ruang teks CPU/RAM yang sudah sempit.
const TYRE_PX = 40;
const FX_PX = 40;
const REV_W = 150;
const REV_H = 12;
// Suhu paket CPU yang dianggap mulai throttle. Di bawah ini strip tetap
// berwarna zona tapi tidak berkedip.
const REV_HOT_C = 90;

// Apple Spring animation duration (280ms-350ms)
const ANIM_MS = 300;
const FADE_MS = 120;
// Anak tangga ramp manual (lihat _rampTo): 16 ms ~ 60 fps, cukup halus untuk
// fade 120 ms. Pembulatan jadi urusan penulisnya, karena scale_y float.
const RAMP_MS = 16;
const TULIS_OPACITY = (a, v) => a.set_opacity(Math.round(v));
const TULIS_SCALE_Y = (a, v) => a.set_scale(1, v);
const TULIS_TRANSLATION_Y = (a, v) => a.set_translation(0, v, 0);
// State baru harus bertahan sejenak sebelum diterima. Angka di bawah ambang
// kedip mata tapi di atas flapping player yang paling umum.
const DWELL_MS = 1200;
// Pengumuman isi (trek baru) melebar sebentar lalu mundur sendiri. Lamanya, dan
// seluruh masa tampil notifikasi, bukan lagi konstanta: dia hidup di schema
// (org.gnome.shell.extensions.noir-island) supaya bisa diputar dengan gsettings
// tanpa logout. Yang di sini hanya nama kunci dan field tujuannya.
const OPT = {
  'persistent-pill': 'persistentPill',
  'show-when-paused': 'showPaused',
  'hold-normal-ms': 'holdNormal',
  'hold-high-ms': 'holdHigh',
  'hold-critical-ms': 'holdCritical',
  'hold-hover-extra-ms': 'holdHoverExtra',
  'peek-ms': 'peekMs',
  'idle-hide-ms': 'idleHide',
  'ambient-clock': 'ambientClock',
  'ambient-mic': 'ambientMic',
  'ambient-agenda': 'ambientAgenda',
  'ambient-weather': 'ambientWeather',
  'command-repo-path': 'commandRepoPath',
  'fx-mode': 'fxMode',
  'fx-fps': 'fxFps',
  'fx-probe': 'fxProbe',
};
// Hover dibaca lewat polling global.get_pointer(), bukan captured-event MOTION
// (di X11 tidak terkirim ke stage saat klien memegang pointer grab, jadi mati
// persis di atas video fullscreen) dan bukan track-input (Wayland). 8 query per
// detik saat island tertidur adalah harga tombol yang bisa diklik.
const HOVER_POLL_MS = 120;
// Dead band antara masuk dan keluar: tanpa itu pill yang persis seukuran
// region masuk akan nyala-mati tiap frame saat pointer berdiri di ambangnya.
// Keluar harus dihitung dari card tertinggi yang benar-benar tergambar: 124 px
// di bawah panel (media dan dash kini sama), dihitung dari tepi bawah panel,
// bukan dari tepi bawah card. Selama pointer masih di atas footer, card jangan
// dianggap ditinggalkan — di situlah tombol transport dan dock berada.
const HOVER_IN_Y = 100;
const HOVER_OUT_Y = 148;
const HOVER_IN_X = 250;
const HOVER_OUT_X = 300;
// Dua poll (240 ms) untuk bangun, tiga (360 ms) untuk tidur: masuk harus terasa
// instan, keluar harus yakin.
const HOVER_IN_POLLS = 2;
const HOVER_OUT_POLLS = 3;
// Tarik-mundur ke bezel lebih cepat dari morph antar state: keluar harus terasa
// sebagai keputusan, bukan sebagai transisi yang sedang berlangsung.
const STOW_MS = 220;
const STOW_GRACE_MS = 4000;
const RAIL_MS = 200;
const TICK_MS = 500;
const DBUS_TIMEOUT_MS = 400;
const QUEUE_MAX = 8;
// Jejak notifikasi. Yang disimpan angka dan string biasa, tanpa referensi objek
// shell, jadi aktor yang sudah destroy tidak pernah ikut tertahan. TTL dipakai
// karena satu hal tidak bisa dibedakan dari sini: belum pernah tampil, atau
// matinya karena kedaluwarsa di tray.
const LOG_MAX = 20;
const LOG_TTL_MS = 5 * 60 * 1000;
// Pemain yang lahir tanpa metadata ditanya ulang tiap scan (2 dtk), tapi cuma
// sampai ambang ini: nama MPRIS yang memang bukan player jangan dipoll seumur
// hidup.
const BLIND_RETRY_MAX = 10;
const BODY_MAX = 160;
// Aksi bawaan notifikasi ikut dijadikan tombol (screenshot mengirim
// "Show in Files"), dibatasi dua supaya baris tombol tidak menggeser kolom
// teks, dan labelnya dipotong pada 18 karakter.
const ACT_MAX = 2;
const ACT_LABEL_MAX = 16;
const SCAN_TICKS = 4;
// Agenda dihitung ulang per menit, bukan per tick. Angka HH:MM di label tidak
// berganti sampai jam melewatinya, jadi satu menit cukup untuk memindahkan
// pil ke acara berikutnya tanpa membawa Map kalender tiap 500 dtk.
const AGENDA_TICKS = 120;
// Di bawah angka ini card tidak bisa memuat apa pun yang terbaca.
const MIN_W = 200;
// Seluruh isi card selain kolom judul pada state media: padding kiri-kanan
// (2x14), thumb (44), dua gap baris (2x10) dan kelompok kontrol lengkap
// (waktu + hairline + tiga tombol). Diukur di rig: card 420 px menyisakan
// 169 px untuk kolom teks.
const MEDIA_CHROME_W = 310;

// Geometri adalah fungsi dari (level, content), tidak pernah dari isinya. Pill
// dan peek cuma beda lebar; card mengambil angka per konten.
const CARD_W = {
  media: MEDIA_W,
  notif: NOTIF_W,
  weather: MEDIA_W,
  telemetry: MEDIA_W,
  agent: MEDIA_W,
  timer: MEDIA_W,
  drop: MEDIA_W,
  clip: MEDIA_W,
  cmd: MEDIA_W,
  radio: MEDIA_W,
  radar: MEDIA_W,
  ignition: MEDIA_W,
};

// Band progres hanya ada di kartu media: _progress disembunyikan di menu lain
// dan ClutterBoxLayout tidak mengalokasikan actor yang tidak visible, jadi
// sembilan kartu dash tidak lagi membayar 12 px kosong di bawah isinya. Dock
// footer tetap dihitung karena dia visible di semua card, dan DOCK_PAD_B ikut
// di ketiga keluarga: kartu media dan kartu dash jatuh di 124 px yang sama,
// jadi berpindah menu tidak pernah mengubah tinggi card.
const CARD_H = {
  media: 257,
  notif: NOTIF_H,
  weather: 196,
  telemetry: 236,
  agent: 236,
  timer: 216,
  drop: 236,
  clip: 216,
  cmd: 216,
  radio: 216,
  radar: 216,
  ignition: 216,
  bento: 216,
};

const LEVEL_W = {
  pill: PILL_W,
  peek: PEEK_W,
  hud: HUD_W,
};

// Urutan dock = urutan scroll. Dipakai bersama oleh footer dan _stepNavMode,
// supaya dua daftar yang bisa berbeda tidak pernah ada.
const NAV_ITEMS = [
  { id: 'media', icon: 'audio-x-generic-symbolic', label: 'Media' },
  { id: 'telemetry', icon: 'utilities-system-monitor-symbolic', label: 'Telem' },
  { id: 'agent', icon: 'user-available-symbolic', label: 'Agents' },
  { id: 'timer', icon: 'preferences-system-time-symbolic', label: 'Timer' },
  { id: 'drop', icon: 'folder-download-symbolic', label: 'Drop' },
  { id: 'clip', icon: 'edit-copy-symbolic', label: 'Clip' },
  { id: 'weather', icon: 'weather-clear-symbolic', label: 'Cuaca' },
  { id: 'radio', icon: 'audio-input-microphone-symbolic', label: 'Radio' },
  { id: 'radar', icon: 'find-location-symbolic', label: 'Radar' },
  { id: 'cmd', icon: 'utilities-terminal-symbolic', label: 'Cmd' },
  { id: 'ignition', icon: 'security-high-symbolic', label: 'Power' },
];

function monoMs() {
  return GLib.get_monotonic_time() / 1000;
}

function mmss(sec) {
  const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export class Island {
  enable(context) {
    // Sakel mati. Hanya disable() yang menaikkannya, dan begitu naik, tidak ada
    // jalur lagi — termasuk re-entri dari shell — yang boleh menulis bannerBlocked.
    this._dead = false;
    // Efek 3D: null berarti tidak ada yang perlu digambar maupun dibongkar.
    this._fx = null;
    this._rev = null;
    this._revPending = false;
    this._tyre = null;
    this._tyrePending = false;
    this._tyreLoad = 0;
    this._tyreSpin = 0;
    this._tacho = null;
    this._tachoPending = false;
    this._tachoOwnsTile = false;
    this._drs = null;
    this._drsPending = false;
    this._gantry = null;
    this._gantryPending = false;
    this._gantryOwnsTile = false;
    this._trans = null;
    this._wipeTimer = 0;
    this._navDir = 0;
    this._lastCardContent = null;
    this._lastCardRow = null;
    this._dockMode = null;
    this._fxPending = false;
    this._fxProbe = false;
    this._fxPulseUntil = 0;
    // Nomor generasi: import dinamis selesai beberapa milidetik kemudian, dan
    // tanpa penanda ini fx yang sudah dimatikan bisa hidup lagi saat promise-nya
    // mendarat — persis kebalikan dari gunanya kill-switch.
    this._fxGen = 0;
    this._pomoDone = false;
    this._players = new Map();
    this._pending = [];
    this._log = [];
    this._showing = null;
    this._watched = new Map();
    this._hooked = new Map();
    this._pairs = [];
    this._state = null;
    this._coverKey = null;
    this._progW = PILL_W - 2 * PROG_INSET;
    // Awal mula: tersimpan di dalam panel. Island tidak pernah "hidup" tanpa
    // isi; yang pertama membangunkannya adalah trek, notifikasi, atau pointer
    // yang datang dekat panel.
    this._stowed = true;
    this._stowAt = 0;
    // Signature isi terakhir yang benar-benar digambar; null paksa render penuh.
    this._sig = null;
    this._isi = null;
    this._wantState = null;
    this._wantAt = 0;
    this._forced = false;
    this._dwellId = 0;
    this._geo = '';
    this._mon = null;
    this._targetW = PILL_W;
    this._targetH = PILL_H;
    this._isMorphing = false;
    this._axis = null;
    this._ambientId = '-';
    this._ambientNilai = '';
    this._providerList = null;
    this._micOn = false;
    this._micLabel = '';
    this._mixer = null;
    // Peta agenda ikut dibuang saat disable(): id event bertahan lintasan
    // enable, dan label yang sudah basi tidak boleh ikut naik.
    this._agenda = new Map();
    this._agendaLabel = '';
    this._agendaProxy = null;
    this._agendaAsked = false;
    this._agendaEvery = 0;
    // Info cuaca ikut dilepas saat disable(): dia satu-satunya tenant yang
    // memegang koneksi keluar, dan labelnya tidak boleh naik ke sesi berikutnya.
    this._weatherInfo = null;
    this._weatherLabel = '';
    this._weatherCityName = null;
    this._weatherEvery = 0;
    this._soupSession = new Soup.Session();
    this._lyricsCache = new Map();
    this._currentLyrics = null;
    this._lyricsKey = null;
    this._lyricsFetching = null;
    this._lyricTimerId = 0;
    this._lyricSlidingText = null;
    this._bloomTimerId = 0;
    this._shownKey = null;
    this._shownNotif = null;
    this._fullscreen = false;
    this._tickId = null;
    this._scanEvery = 0;
    // Level adalah sumbu kedua: content menjawab "apa yang boleh tampil", level
    // menjawab "seberapa lebar". Keduanya independen, dan hanya pointer/klik/
    // timer yang menggerakkan level.
    this._level = null;
    this._shape = '';
    this._hoverOn = false;
    this._hoverIn = 0;
    this._hoverOut = 0;
    this._hoverId = 0;
    this._peekUntil = 0;
    // Batas "masih ada yang terjadi": selama jam ini hidup, pill media boleh
    // menempel; setelahnya island tidur walau trek masih berputar.
    this._wakeUntil = 0;
    this._cardOpen = false;
    this._cardMode = null;
    this._cpuUsage = 0;
    // Sensor: nilai mentah dari kernel, bukan tebakan. null berarti tidak ada
    // sensor, dan itu harus terlihat di layar (lihat _fillTelemetry).
    this._cpuTemp = null;
    this._cpuTempSrc = null;
    this._gpuTemp = null;
    this._gpuLoad = null;
    this._gpuState = 'unknown';   // unknown | ok | missing
    this._gpuAt = 0;
    this._gpuBusy = false;
    this._prevCores = null;
    this._cores = [];
    this._lastCpuIdle = 0;
    this._lastCpuTotal = 0;
    this._memUsedText = '';
    this._memTotalText = '';
    this._memPct = 0;
    this._lastNetRx = 0;
    this._lastNetTx = 0;
    this._lastNetSample = 0;
    this._netRxText = '';
    this._netTxText = '';
    this._timerRunning = false;
    this._timerStart = 0;
    this._timerAccum = 0;
    this._timerMode = 'pomodoro';
    this._droppedFiles = [];
    this._lastDropTime = 0;
    this._dragMonitor = null;
    this._xdndEndId = 0;
    this._clipStack = [];
    this._lastClipText = '';
    this._cmdOutput = 'READY · PIT WALL V6';
    this._radioDuration = 0;
    this._radioStartTime = 0;
    this._gForceX = 0;
    this._gForceY = 0;
    this._lastPointerX = 0;
    this._lastPointerY = 0;
    this._lastPointerTime = 0;
    this._turboActive = false;
    this._igniteState = 'READY';
    this._outsideId = 0;
    this._active = null;
    this._lastLevel = 'pill';
    this._clockHiddenByUs = false;
    this._hudRow = null;
    this._hudIcon = null;
    this._hudSlider = null;
    this._hudFill = null;
    this._hudLabel = null;
    this._hudActive = false;
    this._hudTimerId = 0;
    this._hudPrevStowed = false;
    this._hudPrevLevel = 'pill';
    this._hudPrevContent = null;
    this._defSink = null;
    this._sinkSignals = [];
    this._lastSinkVol = -1;
    this._lastSinkMuted = null;
    this._volDebounceId = 0;
    this._powerProxy = null;
    this._powerProxyId = 0;
    this._lastBrightness = -1;
    this._brightDebounceId = 0;

    // Folder extension dipakai untuk mencari aset yang ikut dikirim repo ini
    // (sounds/). Stub memanggil enable(context) dengan objek Extension, yang
    // punya dir; build hasil hot-reload tetap memakai folder terpasang.
    this._dir = context?.dir?.get_path?.() ?? null;

    this._settings = context.getSettings();
    this._opt = {};
    for (const key of Object.keys(OPT))
      this._on(this._settings, `changed::${key}`, () => this._syncOpts());
    // Lokasi cuaca bukan opsi render, tapi tombol mulai ulang tenant: string
    // "lat,lon" yang berubah berarti Info lama harus dibuang dan yang baru
    // dibangun, bukan sekadar dibaca ulang di lukisan berikutnya.
    this._on(this._settings, 'changed::weather-location',
      () => this._startWeather());
    this._syncOpts();

    this._notifSettings = new Gio.Settings({
      schema_id: 'org.gnome.desktop.notifications',
    });
    // Sumber kebenaran "animasi boleh jalan". Dipakai efek 3D; dibaca sekali
    // per enable supaya jalur hover tidak membuat objek Settings baru.
    this._uiSettings = new Gio.Settings({
      schema_id: 'org.gnome.desktop.interface',
    });

    this._buildIsland();
    this._buildFx();
    this._buildNotchWings();
    Main.layoutManager.addChrome(this._island, {affectsInputRegion: false, trackFullscreen: true});
    this._active = false;
    this._island.visible = false;

    const onRailScroll = (actor, event) => {
      const dir = event.get_scroll_direction();
      let step = 0;
      if (dir === Clutter.ScrollDirection.UP || dir === Clutter.ScrollDirection.LEFT)
        step = -1;
      else if (dir === Clutter.ScrollDirection.DOWN || dir === Clutter.ScrollDirection.RIGHT)
        step = 1;
      else if (dir === Clutter.ScrollDirection.SMOOTH) {
        const [, dy] = event.get_scroll_delta();
        if (dy < -0.1) step = -1;
        else if (dy > 0.1) step = 1;
      }
      if (step !== 0) {
        this._stepNavMode(step);
        return Clutter.EVENT_STOP;
      }
      return Clutter.EVENT_PROPAGATE;
    };

    this._railLeft = new St.Widget({
      style_class: 'noir-island-horizon-rail',
      reactive: true,
    });
    this._railLeft.connect('scroll-event', onRailScroll);

    this._railRight = new St.Widget({
      style_class: 'noir-island-horizon-rail',
      reactive: true,
    });
    this._railRight.connect('scroll-event', onRailScroll);
    Main.layoutManager.addChrome(this._railLeft, {affectsInputRegion: false, trackFullscreen: true});
    Main.layoutManager.addChrome(this._railRight, {affectsInputRegion: false, trackFullscreen: true});

    this._place();

    this._on(global.display, 'in-fullscreen-changed', () => {
      this._fullscreen = !!Main.layoutManager.primaryMonitor?.inFullscreen;
      // Efek 3D dan rail dimatikan saat ada window fullscreen. Tanpa log ini,
      // "takometer tidak muncul" terlihat seperti shader gagal, padahal cuma
      // gerbang fullscreen.
      log(`noir-island: fullscreen ${this._fullscreen ? 'on' : 'off'}`);
      if (this._fullscreen) {
        if (this._dwellId) {
          GLib.source_remove(this._dwellId);
          this._dwellId = 0;
        }
        this._wantState = null;
        this._stow();
        if (this._island)
          this._island.visible = false;
      }
      if (this._railLeft && this._railRight)
        this._syncHorizonRail(this._stowed || !this._island?.visible ? 0 : (this._island.width || PILL_W), this._island?.x || 0);
      this._render();
    });
    this._on(Main.layoutManager, 'monitors-changed', () => this._relayout());
    this._on(Main.panel, 'notify::height', () => this._relayout());
    this._on(this._notifSettings, 'changed::show-banners', () => {
      // Dicetak di sini supaya rig bisa membedakan "DND tidak dicatat" dari
      // "perubahannya tidak pernah sampai ke shell" — keduanya terbaca sama di
      // layar, dan yang kedua bukan bug island.
      log(`noir-island: dnd ${this._dndOff() ? 'on' : 'off'}`);
      if (this._dndOff())
        this._showing = null;
      this._render();
    });

    this._startTray();
    this._startMpris();
    this._startMic();
    this._startVolume();
    this._startBrightness();
    this._startDnd();
    this._startAgenda();
    this._startWeather();
    this._ghostMode = new GhostMode(this._island);
    this._liveActivityEngine = new LiveActivityEngine(activity => this._onLiveActivityChanged(activity));
    this._ipcServer = new IpcServer(payload => this._onIpcPayload(payload));
    this._hermesBridge = new HermesBridge(() => this._render());
    this._hermesBridge.start();
    this._scheduleMonitor = new ScheduleMonitor(() => this._render());
    this._scheduleMonitor.start();
    this._pitWallManager = new PitWallManager(() => this._render());
    this._pitWallManager.start();
    this._dropletManager = new DropletManager(() => this._fillDrop());
    this._teleprompter = new Teleprompter(() => this._renderPrompter());
    this._cameraMirror = new CameraMirror(() => this._renderCamera());
    this._micro3d = new Micro3DManager(() => this._opt);
    this._initMicro3D();
    this._fullscreen = !!Main.layoutManager.primaryMonitor?.inFullscreen;
    log(`noir-island: fullscreen ${this._fullscreen ? 'on' : 'off'}`);
    this._tickId = GLib.timeout_add(GLib.PRIORITY_LOW, TICK_MS, () => {
      this._tick();
      return GLib.SOURCE_CONTINUE;
    });
    this._hoverId = GLib.timeout_add(GLib.PRIORITY_LOW, HOVER_POLL_MS, () => {
      this._pollHover();
      return GLib.SOURCE_CONTINUE;
    });
    this._render();
    log('noir-island: aktif');
  }

  disable() {
    // Sakel mati lebih dulu dari apa pun. Melepas blok di bawah bisa masuk
    // kembali ke shell: setter bannerBlocked memicu _updateState, yang langsung
    // menampilkan notif antrean, yang menaikkan Source.count, yang memanggil
    // handler kita, yang menggambar ulang — dan blokir lagi. Terbukti di rig:
    // 27 dtk sesudah release flag sudah true kembali dan tidak ada pemiliknya
    // lagi sampai logout.
    this._dead = true;
    // Statement berikutnya, sebelum apa pun yang bisa melempar: satu-satunya
    // jaminan jam panel kembali kalau island sedang memakannya. _setActive tidak
    // lagi menyentuh jam (level yang memutuskannya), jadi dia diminta eksplisit.
    this._setActive(false);
    this._setClock(true);
    // Sama untuk banner: jangan pernah meninggalkan shell dalam keadaan diblok.
    this._blockBanner(false);
    this._armOutside(false);
    if (this._tickId)
      GLib.source_remove(this._tickId);
    this._tickId = null;
    if (this._hoverId)
      GLib.source_remove(this._hoverId);
    this._hoverId = 0;
    if (this._dwellId)
      GLib.source_remove(this._dwellId);
    this._dwellId = 0;
    if (this._rampId)
      GLib.source_remove(this._rampId);
    this._rampId = 0;
    this._ramps?.clear();
    if (this._hudTimerId)
      GLib.source_remove(this._hudTimerId);
    this._hudTimerId = 0;
    if (this._volDebounceId)
      GLib.source_remove(this._volDebounceId);
    this._volDebounceId = 0;
    if (this._brightDebounceId)
      GLib.source_remove(this._brightDebounceId);
    this._brightDebounceId = 0;
    if (this._powerProxy) {
      if (this._powerProxyId) {
        try { this._powerProxy.disconnect(this._powerProxyId); } catch (_) {}
        this._powerProxyId = 0;
      }
      this._powerProxy.run_dispose();
      this._powerProxy = null;
    }
    if (this._defSink && this._sinkSignals) {
      for (const id of this._sinkSignals) {
        try { this._defSink.disconnect(id); } catch (_) {}
      }
      this._sinkSignals = [];
    }
    this._defSink = null;
    this._hudActive = false;
    if (this._dragMonitor) {
      try { DND.removeDragMonitor(this._dragMonitor); } catch (_) {}
      this._dragMonitor = null;
    }
    if (this._xdndEndId && Main.xdndHandler) {
      try { Main.xdndHandler.disconnect(this._xdndEndId); } catch (_) {}
      this._xdndEndId = 0;
    }

    for (const [obj, id] of this._pairs)
      obj.disconnect(id);
    this._pairs = [];

    for (const {src, ids} of this._watched.values())
      ids.forEach(id => src.disconnect(id));
    this._watched.clear();

    // Handler di atas menempel pada notifikasi milik shell, jadi ikut dilepas
    // supaya tidak memanggil _render() setelah extension mati. Yang diiterasi
    // adalah pasangan [notifikasi, daftar-id] milik Map itu sendiri —
    // .values() hanya mengeluarkan daftar id, dan menghancurkan sisa disable()
    // di bawahnya.
    for (const [n, ids] of this._hooked)
      ids.forEach(id => n.disconnect(id));
    this._hooked.clear();

    this._pending = [];
    this._log = [];
    this._showing = null;

    for (const e of this._players.values())
      e.proxy.run_dispose();
    this._players.clear();

    // Stream Gvc adalah objek milik mixer; melepas koneksi ke server suara harus
    // terjadi sebelum referensinya dibuang, kalau tidak stream terakhir tertahan
    // dan _micOn masih bisa dibaca hidup sesudah island mati.
    if (this._mixer) {
      this._mixer.close();
      this._mixer = null;
    }
    this._micOn = false;

    // Proxy agenda dilepas lewat jalur yang sama dengan player MPRIS: sinyal
    // terpasang lewat _on() (sudah diputus di atas), objeknya lewat
    // run_dispose(). Datanya ikut dikosongkan supaya enable() berikutnya mulai
    // dari nol, bukan dari acara yang sudah lewat.
    if (this._agendaProxy) {
      this._agendaProxy.run_dispose();
      this._agendaProxy = null;
    }
    this._agenda.clear();
    this._agendaLabel = '';
    this._agendaAsked = false;

    // Info cuaca dihentikan sebelum dilepas: abort() memutuskan permintaan yang
    // masih di udara, run_dispose() menutup Soup.Session milik objek itu. Tanpa
    // abort() island bisa meninggalkan satu request met.no yang baru selesai
    // sesudah disable dan memanggil _syncWeather() di atas objek yang sudah
    // tidak dipakai lagi.
    if (this._weatherInfo) {
      this._weatherInfo.abort();
      this._weatherInfo.run_dispose();
      this._weatherInfo = null;
    }
    this._weatherLabel = '';
    this._weatherCityName = null;

    if (this._soupSession) {
      this._soupSession.abort();
      this._soupSession = null;
    }
    this._lyricsCache.clear();
    this._currentLyrics = null;
    this._lyricsKey = null;
    this._lyricsFetching = null;
    if (this._lyricTimerId) {
      GLib.source_remove(this._lyricTimerId);
      this._lyricTimerId = 0;
    }
    this._lyricSlidingText = null;
    if (this._bloomTimerId) {
      GLib.source_remove(this._bloomTimerId);
      this._bloomTimerId = 0;
    }

    if (this._railLeft) {
      Main.layoutManager.removeChrome(this._railLeft);
      this._railLeft.destroy();
      this._railLeft = null;
    }
    if (this._railRight) {
      Main.layoutManager.removeChrome(this._railRight);
      this._railRight.destroy();
      this._railRight = null;
    }
    if (this._notchContour) {
      Main.layoutManager.removeChrome(this._notchContour);
      this._notchContour.destroy();
      this._notchContour = null;
    }
    if (this._ipcServer) {
      this._ipcServer.destroy();
      this._ipcServer = null;
    }
    if (this._liveActivityEngine) {
      this._liveActivityEngine.destroy();
      this._liveActivityEngine = null;
    }
    if (this._ghostMode) {
      this._ghostMode.destroy();
      this._ghostMode = null;
    }
    if (this._hermesBridge) {
      this._hermesBridge.destroy();
      this._hermesBridge = null;
    }
    if (this._scheduleMonitor) {
      this._scheduleMonitor.destroy();
      this._scheduleMonitor = null;
    }
    if (this._pitWallManager) {
      this._pitWallManager.destroy();
      this._pitWallManager = null;
    }
    if (this._dropletManager) {
      this._dropletManager.destroy();
      this._dropletManager = null;
    }
    if (this._teleprompter) {
      this._teleprompter.destroy();
      this._teleprompter = null;
    }
    if (this._cameraMirror) {
      this._cameraMirror.destroy();
      this._cameraMirror = null;
    }
    if (this._micro3d) {
      this._micro3d.destroy();
      this._micro3d = null;
    }
    // Efek 3D dibongkar SEBELUM island. Island adalah induk dari widget ban,
    // strip, dan Cavallino, jadi kalau island di-destroy lebih dulu, stage 3D
    // memanggil remove_effect/destroy pada widget yang sudah dilepas C dan
    // shell mencetak "has been already disposed" setiap extension dimatikan.
    this._destroyFx();
    if (this._island) {
      Main.layoutManager.removeChrome(this._island);
      this._island.destroy();
      this._island = null;
    }
    this._hudRow = null;
    this._hudIcon = null;
    this._hudSlider = null;
    this._hudFill = null;
    this._hudLabel = null;
    this._tachoSlot = null;
    this._gantrySlot = null;
    this._state = null;
    this._level = null;
    this._shape = '';
    this._hoverOn = false;
    this._cardOpen = false;
    this._peekUntil = 0;
  }

  _on(obj, signal, handler) {
    this._pairs.push([obj, obj.connect(signal, handler)]);
  }

  // Nilai disalin sekali per perubahan, bukan dibaca per pemakaian: delapan
  // getter GVariant di setiap jalur render adalah cara termudah membuat island
  // terbaca lambat. get_value().unpack() ikut jenis kuncinya, jadi boolean dan
  // integer tidak perlu dua jalur.
  _syncOpts() {
    for (const [key, field] of Object.entries(OPT))
      this._opt[field] = this._settings.get_value(key).unpack();
    // fx-mode harus berlaku tanpa logout: kalau tidak, satu-satunya cara
    // mematikan efek yang bermasalah adalah me-restart shell — persis situasi
    // yang paling tidak diinginkan saat ada yang salah.
    if (this._opt.fxMode === 'off' && this._opt.fxProbe !== true)
      this._destroyFx();
    else if (!this._fx && !this._fxPending && this._island)
      this._buildFx();
    // Slot ban hanya punya arti kalau roda 3D-nya boleh dibangun. Di mode off
    // bingkai kosong 40x40 di tengah kartu terbaca sebagai gambar yang gagal
    // dimuat, jadi slotnya disembunyikan dan label suhu berdiri sendiri.
    if (this._tyreSlot)
      this._tyreSlot.visible = this._opt.fxMode !== 'off';
    if (this._revSlot)
      this._revSlot.visible = this._opt.fxMode === 'full';
    // Cavallino di slot jam termasuk objek pill, jadi full juga: subtle hanya
    // mengizinkan efek di dalam kartu.
    this._syncLogo();
    // Hold yang baru saja dipangkas boleh menjatuhkan kartu lebih awal; itu
    // pekerjaan _tick(), yang sudah berlari setiap 500 dtk.
    this._render();
  }

  // ---------------------------------------------------------------- permukaan

  _buildIsland() {
    const island = new St.BoxLayout({
      style_class: 'noir-island',
      vertical: true,
      reactive: true,
    });
    island.set_size(PILL_W, PILL_H);
    island.set_clip_to_allocation(true);
    island._delegate = this;
    try {
      island.connect('drag-enter', () => {
        if (this._stowed || !this._cardOpen || this._cardMode !== 'drop') {
          this._wake();
          this._cardOpen = true;
          this._cardMode = 'drop';
          this._render();
        }
        this._dropShelf?.add_style_class_name('noir-island-drop-shelf--hover');
      });
      island.connect('drag-leave', () => {
        this._dropShelf?.remove_style_class_name('noir-island-drop-shelf--hover');
      });
    } catch (_) {}
    this._island = island;
    // Poros 3D di tengah: tanpa ini rotasi berputar di sudut kiri-atas dan
    // island tampak melompat, bukan miring. pivot_point_z hanya berpengaruh
    // saat sudut tidak nol, jadi aman dipasang permanen.
    island.set_pivot_point(0.5, 0.0);
    island.set_pivot_point_z(120);
    island.connect('scroll-event', (actor, event) => {
      const dir = event.get_scroll_direction();
      let step = 0;
      if (dir === Clutter.ScrollDirection.UP || dir === Clutter.ScrollDirection.LEFT)
        step = -1;
      else if (dir === Clutter.ScrollDirection.DOWN || dir === Clutter.ScrollDirection.RIGHT)
        step = 1;
      else if (dir === Clutter.ScrollDirection.SMOOTH) {
        const [, dy] = event.get_scroll_delta();
        if (dy < -0.1) step = -1;
        else if (dy > 0.1) step = 1;
      }
      if (step !== 0) {
        this._stepNavMode(step);
        return Clutter.EVENT_STOP;
      }
      return Clutter.EVENT_PROPAGATE;
    });

    // Pill: keadaan diam, dan keadaan jeda (track terakhir masih terbaca di bus).
    // y_expand membuat baris mengambil seluruh tinggi card. Tanpa itu BoxLayout
    // vertikal meletakkan barisnya di tepi atas dan menyisakan 20 px hitam di
    // bawah konten (baseline rig: card 67 px, isi 44 px).
    // Pill dibungkus satu St.Button: klik di mana pun pada pill membuka card,
    // tanpa plumbing event sendiri — idioma yang sama dengan lima tombol lain.
    // noir-island-pillbtn hanya menetralkan gaya `button` global tema; isinya
    // tetap BoxLayout biasa supaya geometri pill tidak berubah sedikit pun.
    this._pillRow = new St.Button({
      style_class: 'noir-island-pillbtn',
      x_expand: true,
      y_expand: true,
      can_focus: false,
    });
    this._pillRow.connect('clicked', () => this._expand());
    const pill = new St.BoxLayout({style_class: 'noir-island-pad'});
    this._pillRow.set_child(pill);
    this._dot = new St.Widget({
      style_class: 'noir-island-dot',
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._pillKicker = new St.Label({
      // Bukan .noir-island-kicker: yang itu label sekunder 9 px/0.40 milik kicker
      // kartu. Di pill slot ini diisi jam, yang mulai peek/card menggantikan jam
      // panel ~15 px putih penuh — dipakai gaya sekunder membuat tengah panel
      // terbaca kosong.
      style_class: 'noir-island-pilltime',
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._noEllipsis(this._pillKicker);
    this._pillKicker.x_align = Clutter.ActorAlign.START;
    // Jam dan Cavallino menempati kotak yang sama: di pill logo menggantikan
    // angka (jamnya sudah ada di panel), bukan menambah kolom. BinLayout
    // memakai anak yang paling lebar, jadi lebar kotak tidak berubah saat
    // keduanya bergantian.
    this._pillLogoBox = new St.Widget({
      style_class: 'noir-island-pilllogo',
      layout_manager: new Clutter.BinLayout(),
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._pillLogoBox.add_child(this._pillKicker);
    // Rumah sementara Cavallino ketika tidak ada slot yang memanggilnya
    // (peek/card). Widgetnya tidak boleh ditinggal di _pillLogoBox: di sana dia
    // jadi anak kedua BinLayout yang sama dengan jam, dan keduanya tergambar di
    // atas satu sama lain. Actor yang tidak menempel ke stage tidak di-paint dan
    // tidak menerima frame, jadi uTime hanya membeku — tidak direset seperti
    // stop()/play().
    this._fxPark = new St.Widget({visible: false, reactive: false});
    this._pillText = this._label('noir-island-line');
    this._pillBadge = new St.Label({
      style_class: 'noir-island-badge',
      y_align: Clutter.ActorAlign.CENTER,
      visible: false,
    });
    this._pillEq = new St.BoxLayout({
      style_class: 'noir-island-eq',
      y_align: Clutter.ActorAlign.CENTER,
      visible: false,
    });
    this._eqBars = [];
    for (let b = 0; b < 4; b++) {
      const bar = new St.Widget({
        style_class: 'noir-island-eq-bar',
        y_align: Clutter.ActorAlign.CENTER,
      });
      bar.set_height(4);
      this._eqBars.push(bar);
      this._pillEq.add_child(bar);
    }
    pill.add_child(this._dot);
    pill.add_child(this._pillLogoBox);
    pill.add_child(this._hairline());
    pill.add_child(this._pillText);
    pill.add_child(this._pillEq);
    pill.add_child(this._pillBadge);

    // Semua baris (pill dan kartu) hidup di dalam satu BinLayout. Sebelumnya
    // mereka anak langsung BoxLayout vertikal, jadi menampilkan dua kartu sekaligus
    // (yang dibutuhkan transisi wipe) akan menumpuknya ke bawah dan terpotong.
    this._cardBox = new St.Widget({
      layout_manager: new Clutter.BinLayout(),
      x_expand: true,
      y_expand: true,
      visible: true,
    });
    this._cardBox.add_child(this._pillRow);
    island.add_child(this._cardBox);

    // Modern Bento Grid with sleek mini capsule pill tabs
    this._dock = null;
    this._pillTabs = this._buildPillTabs();
    island.add_child(this._pillTabs);

    // --------------------------------------------------- Bento Media Card
    this._mediaRow = new St.BoxLayout({
      style_class: 'noir-island-bento noir-island-bento-grid noir-island-media-card',
      vertical: true,
      x_expand: true,
      y_expand: true,
      visible: false,
    });
    this._mediaRow.set_clip_to_allocation(true);

    // Left tile: Square squircle album artwork (56x56) with rounded corners (14px)
    this._coverTile = new St.Widget({
      layout_manager: new Clutter.BinLayout(),
      style_class: 'noir-island-apple-surface noir-island-cover-tile',
      x_align: Clutter.ActorAlign.CENTER,
      y_align: Clutter.ActorAlign.CENTER,
    });

    this._vinylSlot = new St.Bin({
      style_class: 'noir-island-vinyl-slot',
      x_align: Clutter.ActorAlign.CENTER,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._coverTile.add_child(this._vinylSlot);

    this._cover = new St.Bin({
      style_class: 'noir-island-cover noir-island-cover--bento',
      x_align: Clutter.ActorAlign.CENTER,
      y_align: Clutter.ActorAlign.CENTER,
      reactive: true,
      track_hover: true,
    });
    this._cover.connect('scroll-event', (actor, event) => {
      const dir = event.get_scroll_direction();
      const player = this._pick();
      if (!player) return Clutter.EVENT_PROPAGATE;
      if (dir === Clutter.ScrollDirection.UP) {
        this._changeVolume(player, 0.05);
        return Clutter.EVENT_STOP;
      } else if (dir === Clutter.ScrollDirection.DOWN) {
        this._changeVolume(player, -0.05);
        return Clutter.EVENT_STOP;
      }
      return Clutter.EVENT_PROPAGATE;
    });
    this._cover.connect('button-press-event', () => {
      const player = this._pick();
      if (player) {
        this._raisePlayer(player);
        return Clutter.EVENT_STOP;
      }
      return Clutter.EVENT_PROPAGATE;
    });

    this._coverIcon = new St.Icon({
      icon_name: 'audio-x-generic-symbolic',
      icon_size: 24,
      x_align: Clutter.ActorAlign.CENTER,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._cover.set_child(this._coverIcon);
    this._coverTile.add_child(this._cover);

    // Metadata column: Micro-badge LIVE dot, title, and artist stack
    const metaCol = new St.BoxLayout({
      vertical: true,
      x_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
      style_class: 'noir-island-media-meta',
    });

    const badgeRow = new St.BoxLayout({
      style_class: 'noir-island-ios-badge-row',
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._mHeaderBadge = new St.Label({
      style_class: 'noir-island-apple-pill noir-island-ios-badge--live',
      text: '🔴 LIVE',
    });
    badgeRow.add_child(this._mHeaderBadge);
    metaCol.add_child(badgeRow);

    const titleStack = new St.BoxLayout({
      vertical: true,
      x_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._mTitle = this._label('noir-island-title');
    this._mArtist = this._label('noir-island-line');
    this._mAlbum = this._label('noir-island-faint');
    this._mAlbum.visible = false;
    titleStack.add_child(this._mTitle);
    titleStack.add_child(this._mArtist);
    titleStack.add_child(this._mAlbum);

    this._mediaCollapse = new St.Button({
      style_class: 'noir-island-pillbtn',
      x_expand: true,
      x_align: Clutter.ActorAlign.FILL,
      y_align: Clutter.ActorAlign.CENTER,
      can_focus: false,
    });
    this._mediaCollapse.set_child(titleStack);
    this._mediaCollapse.connect('clicked', () => this._collapse());
    metaCol.add_child(this._mediaCollapse);

    const leftBox = new St.BoxLayout({
      style_class: 'noir-island-media-left',
      x_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
    });
    leftBox.add_child(this._coverTile);
    leftBox.add_child(metaCol);

    // Right stack: Animated waveform visualizer directly above sleek audio output device pill
    const rightStack = new St.BoxLayout({
      vertical: true,
      y_align: Clutter.ActorAlign.CENTER,
      x_align: Clutter.ActorAlign.END,
      style_class: 'noir-island-media-right-stack',
    });

    this._waveScrubber = new St.BoxLayout({
      style_class: 'noir-island-wave-scrubber noir-island-wave',
      y_align: Clutter.ActorAlign.CENTER,
      x_align: Clutter.ActorAlign.END,
      reactive: true,
      track_hover: true,
    });

    const WAVE_PATTERN = [4, 8, 12, 16, 10, 6, 14, 12, 8, 10, 16, 14, 8, 6, 12, 16, 10, 14, 8, 6, 10, 14, 12, 8];
    this._waveBars = [];
    for (let i = 0; i < WAVE_PATTERN.length; i++) {
      const bar = new St.Widget({
        style_class: 'noir-island-wave-bar',
        y_align: Clutter.ActorAlign.CENTER,
      });
      bar.set_height(WAVE_PATTERN[i]);
      this._waveBars.push(bar);
      this._waveScrubber.add_child(bar);
    }
    this._waveScrubber.connect('button-press-event', (a, e) => this._seekAt(e, this._waveScrubber));

    this._devicePill = new St.Label({
      style_class: 'noir-island-apple-pill',
      text: 'Speaker',
      x_align: Clutter.ActorAlign.END,
    });

    rightStack.add_child(this._waveScrubber);
    rightStack.add_child(this._devicePill);

    // Tier 1: Top Bento Row (Left Cover + Title/Artist & Right Waveform + Device Pill)
    const topRow = new St.BoxLayout({
      style_class: 'noir-island-media-top',
      x_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
    });
    topRow.add_child(leftBox);
    topRow.add_child(rightStack);

    // Tier 2: Middle Row (Elapsed Time + Full-Width 4px Scrubber Bar + Total Duration)
    const middleRow = new St.BoxLayout({
      style_class: 'noir-island-scrubber-row',
      x_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
    });

    this._timeElapsed = new St.Label({
      style_class: 'noir-island-scrubber-time noir-island-tabular',
      text: '0:00',
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._noEllipsis(this._timeElapsed);

    this._timeTotal = new St.Label({
      style_class: 'noir-island-scrubber-time noir-island-tabular',
      text: '0:00',
      y_align: Clutter.ActorAlign.CENTER,
      x_align: Clutter.ActorAlign.END,
    });
    this._noEllipsis(this._timeTotal);

    this._time = new St.Label({ visible: false }); // Dormant reference for compatibility

    this._scrubberTrack = new St.Widget({
      style_class: 'noir-island-scrubber-track',
      x_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
      reactive: true,
      track_hover: true,
    });
    this._scrubberFill = new St.Widget({
      style_class: 'noir-island-scrubber-fill',
    });
    this._scrubberFill.set_position(0, 0);
    this._scrubberFill.set_size(0, 4);
    this._scrubberTrack.add_child(this._scrubberFill);

    this._scrubberTrack.connect('button-press-event', (a, e) => {
      this._seekAt(e, this._scrubberTrack);
      return Clutter.EVENT_STOP;
    });

    middleRow.add_child(this._timeElapsed);
    middleRow.add_child(this._scrubberTrack);
    middleRow.add_child(this._timeTotal);

    // Tier 3: Control Row (Centered Minimalist Playback Controls + Far-Right More Button)
    const ctrlsRow = new St.BoxLayout({
      style_class: 'noir-island-media-ctrls-row',
      x_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
    });

    const leftSpacer = new St.Widget({ x_expand: true });
    const rightSpacerBox = new St.BoxLayout({
      x_expand: true,
      x_align: Clutter.ActorAlign.END,
      y_align: Clutter.ActorAlign.CENTER,
    });

    const centeredControls = new St.BoxLayout({
      style_class: 'noir-island-media-ctrls-centered',
      y_align: Clutter.ActorAlign.CENTER,
      x_align: Clutter.ActorAlign.CENTER,
    });

    this._btnPrev = this._iconButton('media-skip-backward-symbolic',
      () => this._transport('Previous'), 'noir-island-ios-nav-btn');
    this._btnPlay = this._iconButton('media-playback-pause-symbolic',
      () => this._transport('PlayPause'), 'noir-island-ios-circle-btn');
    this._btnNext = this._iconButton('media-skip-forward-symbolic',
      () => this._transport('Next'), 'noir-island-ios-nav-btn');
    this._btnMore = this._iconButton('open-menu-symbolic',
      () => {}, 'noir-island-ios-nav-btn');

    centeredControls.add_child(this._btnPrev);
    centeredControls.add_child(this._btnPlay);
    centeredControls.add_child(this._btnNext);
    rightSpacerBox.add_child(this._btnMore);

    ctrlsRow.add_child(leftSpacer);
    ctrlsRow.add_child(centeredControls);
    ctrlsRow.add_child(rightSpacerBox);

    // Tier 4: Dedicated Full-Width Bottom Strip (Synced Lyrics or Ambient Status)
    this._lyricRow = new St.BoxLayout({
      style_class: 'noir-island-lyric-strip noir-island-media-bottom',
      x_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
      reactive: true,
    });
    this._lyricRow.connect('button-press-event', () => {
      this._collapse();
      return Clutter.EVENT_STOP;
    });
    this._mLyric = new St.Label({
      style_class: 'noir-island-lyric-active',
      x_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._mLyric.clutter_text.line_wrap = false;
    this._mLyric.clutter_text.ellipsize = Pango.EllipsizeMode.END;
    this._mLyric.visible = true;
    this._lyricRow.add_child(this._mLyric);

    this._lyricEq = new St.BoxLayout({
      style_class: 'noir-island-lyric-eq',
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._lyricEqBars = [];
    for (let i = 0; i < 3; i++) {
      const bar = new St.Widget({
        style_class: 'noir-island-lyric-eq-bar',
        y_align: Clutter.ActorAlign.CENTER,
      });
      this._lyricEqBars.push(bar);
      this._lyricEq.add_child(bar);
    }
    this._lyricRow.add_child(this._lyricEq);

    this._mediaRow.add_child(topRow);
    this._mediaRow.add_child(middleRow);
    this._mediaRow.add_child(ctrlsRow);
    this._mediaRow.add_child(this._lyricRow);
    this._cardBox.add_child(this._mediaRow);

    // Retain dormant references for legacy/F1 helpers to avoid null errors
    this._revBox = null;
    this._revLeds = [];
    this._drsBadge = null;
    this._ersBadge = null;
    this._progress = new St.Widget({
      style_class: 'noir-island-prog',
      visible: false,
    });
    this._progressFill = new St.Widget({
      style_class: 'noir-island-progfill',
      visible: false,
    });
    this._progress.add_child(this._progressFill);

    // Notifikasi: rail rosso, ikon sumber dalam tile, tiga baris teks, tombol.
    // Baris ini sengaja tidak memakai noir-island-pad supaya rail dan tile
    // menyentuh tepi card; gantinya tile dan tombol membawa margin sendiri.
    this._notifRow = new St.BoxLayout({
      style_class: 'noir-island-row noir-island-notif-row',
      x_expand: true,
      y_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
      visible: false,
    });
    this._rail = new St.Widget({style_class: 'noir-island-rail'});
    this._iconBin = new St.Bin({
      style_class: 'noir-island-tile',
      x_align: Clutter.ActorAlign.FILL,
      y_align: Clutter.ActorAlign.CENTER,
    });
    const ncol = new St.BoxLayout({
      style_class: 'noir-island-notif-col',
      vertical: true,
      x_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._nKicker = new St.Label({style_class: 'noir-island-kicker'});
    this._noEllipsis(this._nKicker);
    this._nTitle = this._label('noir-island-title');
    this._nBody = this._label('noir-island-line');
    ncol.add_child(this._nKicker);
    ncol.add_child(this._nTitle);
    ncol.add_child(this._nBody);

    this._badge = new St.Label({
      style_class: 'noir-island-badge',
      y_align: Clutter.ActorAlign.CENTER,
      visible: false,
    });
    this._btnClose = this._textButton('Tutup', () => this._dismiss(),
      'noir-island-btn--stop');
    this._btnOpen = this._textButton('Buka', () => this._openTarget(),
      'noir-island-btn--go');
    // Tombol kiriman notifikasi sendiri ("Show in Files" pada screenshot),
    // disisip di antara Tutup dan Buka supaya kolom aksi tetap satu baris.
    this._actBox = new St.BoxLayout({
      style_class: 'noir-island-acts',
      y_align: Clutter.ActorAlign.CENTER,
      visible: false,
    });
    const btns = new St.BoxLayout({
      style_class: 'noir-island-actions',
      y_align: Clutter.ActorAlign.CENTER,
      x_align: Clutter.ActorAlign.END,
    });
    btns.add_child(this._badge);
    btns.add_child(this._btnClose);
    btns.add_child(this._actBox);
    btns.add_child(this._btnOpen);

    this._notifFxSlot = new St.Bin({
      style_class: 'noir-island-fx-slot',
      y_align: Clutter.ActorAlign.CENTER,
      visible: false,
    });

    this._notifRow.add_child(this._rail);
    this._notifRow.add_child(this._iconBin);
    this._notifRow.add_child(ncol);
    this._notifRow.add_child(this._notifFxSlot);
    this._notifRow.add_child(btns);
    this._cardBox.add_child(this._notifRow);

    // Weather Card (Maranello GT): icon tile, city + cond, temp + range, hairline, 4 hourly slots
    this._weatherRow = new St.BoxLayout({
      style_class: 'noir-island-dash',
      x_expand: true,
      y_expand: true,
      visible: false,
    });
    this._weatherTile = new St.Bin({
      style_class: 'noir-island-weather-tile',
      x_align: Clutter.ActorAlign.FILL,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._wIcon = new St.Icon({
      icon_name: 'weather-clear-symbolic',
      icon_size: 24,
      x_align: Clutter.ActorAlign.CENTER,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._weatherTile.set_child(this._wIcon);

    const wcol = this._statCol();
    const wHead = this._titleRow();
    this._wCity = wHead.title;
    this._wTemp = wHead.hero;
    const wCondStat = this._stat('CUACA');
    this._wCond = wCondStat.value;
    const wRangeStat = this._stat('RENTANG');
    this._wRange = wRangeStat.value;
    // Baris rentang ikut disembunyikan, bukan hanya angkanya: satu label
    // "RENTANG" tanpa angka terlihat seperti kartu yang belum selesai.
    this._wRangeRow = wRangeStat.row;
    this._wCondRow = wCondStat.row;
    // Provider tanpa lokasi membuat _fillWeather() keluar lebih awal, jadi
    // keadaan awal kartu harus sudah terbaca lengkap: judul + satu angka, bukan
    // tiga label menggantung tanpa nilai (dibuktikan screenshot kartu cuaca).
    this._wCity.set_text('Cuaca');
    this._wTemp.set_text('--°');
    this._wCondRow.visible = false;
    this._wRangeRow.visible = false;
    wcol.add_child(wHead.row);
    wcol.add_child(wCondStat.row);
    wcol.add_child(wRangeStat.row);

    this._weatherCollapse = new St.Button({
      style_class: 'noir-island-pillbtn',
      x_expand: true,
      x_align: Clutter.ActorAlign.FILL,
      y_align: Clutter.ActorAlign.CENTER,
      can_focus: false,
    });
    this._weatherCollapse.set_child(this._infoBox(this._weatherTile, wcol));
    this._weatherCollapse.connect('clicked', () => this._collapse());

    this._wHourlyBox = new St.BoxLayout({
      style_class: 'noir-island-hourly noir-island-zone',
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._wSlots = [];
    for (let s = 0; s < 4; s++) {
      const sbox = new St.BoxLayout({
        vertical: true,
        x_expand: true,
        style_class: 'noir-island-hslot',
        y_align: Clutter.ActorAlign.CENTER,
        visible: false,
      });
      const sjam = new St.Label({
        style_class: 'noir-island-hslot-jam',
        x_align: Clutter.ActorAlign.CENTER,
      });
      const sicon = new St.Icon({
        icon_name: 'weather-clear-symbolic',
        icon_size: 16,
        x_align: Clutter.ActorAlign.CENTER,
        style_class: 'noir-island-hslot-icon',
      });
      const stemp = new St.Label({
        style_class: 'noir-island-hslot-temp',
        x_align: Clutter.ActorAlign.CENTER,
      });
      sbox.add_child(sjam);
      sbox.add_child(sicon);
      sbox.add_child(stemp);
      this._wHourlyBox.add_child(sbox);
      this._wSlots.push({box: sbox, jam: sjam, icon: sicon, temp: stemp});
    }

    this._weatherRow.add_child(this._weatherCollapse);
    this._weatherRow.add_child(this._hairline('card'));
    this._weatherRow.add_child(this._wHourlyBox);

    this._cardBox.add_child(this._weatherRow);

    // --------------------------------------------------- Bento Telemetry Card
    this._telemetryRow = new St.BoxLayout({
      style_class: 'noir-island-bento noir-island-bento-grid noir-island-dash',
      vertical: true,
      x_expand: true,
      y_expand: true,
      visible: false,
    });

    // 3 Clean Bento Pill Tiles: CPU, RAM, Network
    const cpuPill = new St.BoxLayout({
      style_class: 'noir-island-apple-surface noir-island-telem-pill',
      x_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._cpuGauge = this._createGaugeRing(36, 3, [0.95, 0.95, 0.95, 0.95]);
    const cpuMeta = new St.BoxLayout({
      vertical: true,
      x_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
    });
    const cpuLabel = new St.Label({
      style_class: 'noir-island-sub-label',
      text: 'CPU',
    });
    this._telemHero = this._noEllipsis(new St.Label({
      style_class: 'noir-island-hero-val noir-island-tabular',
      text: '0%',
    }));
    this._telemCpuTitle = this._label('noir-island-telem-sub');
    this._telemCpuTitle.set_text('System');
    cpuMeta.add_child(cpuLabel);
    cpuMeta.add_child(this._telemHero);
    cpuMeta.add_child(this._telemCpuTitle);
    cpuPill.add_child(this._cpuGauge);
    cpuPill.add_child(cpuMeta);

    const ramPill = new St.BoxLayout({
      style_class: 'noir-island-apple-surface noir-island-telem-pill',
      x_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._ramGauge = this._createGaugeRing(36, 3, [0.4, 0.7, 1.0, 0.95]);
    const ramMeta = new St.BoxLayout({
      vertical: true,
      x_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
    });
    const ramLabel = new St.Label({
      style_class: 'noir-island-sub-label',
      text: 'RAM',
    });
    this._telemRamHero = this._noEllipsis(new St.Label({
      style_class: 'noir-island-hero-val noir-island-tabular',
      text: '0%',
    }));
    this._telemRamText = this._label('noir-island-telem-sub');
    this._telemRamText.set_text('0 / 0 GB');
    ramMeta.add_child(ramLabel);
    ramMeta.add_child(this._telemRamHero);
    ramMeta.add_child(this._telemRamText);
    ramPill.add_child(this._ramGauge);
    ramPill.add_child(ramMeta);

    const netPill = new St.BoxLayout({
      style_class: 'noir-island-apple-surface noir-island-telem-pill',
      x_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._netGauge = this._createGaugeRing(36, 3, [0.3, 0.85, 0.5, 0.95]);
    const netMeta = new St.BoxLayout({
      vertical: true,
      x_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
    });
    const netLabel = new St.Label({
      style_class: 'noir-island-sub-label',
      text: 'NETWORK',
    });
    this._telemTurboText = this._noEllipsis(new St.Label({
      style_class: 'noir-island-hero-val noir-island-tabular',
      text: '0K/s',
    }));
    this._telemNetSub = this._label('noir-island-telem-sub');
    this._telemNetSub.set_text('Rate');
    netMeta.add_child(netLabel);
    netMeta.add_child(this._telemTurboText);
    netMeta.add_child(this._telemNetSub);
    netPill.add_child(this._netGauge);
    netPill.add_child(netMeta);

    const telemGrid = new St.BoxLayout({
      style_class: 'noir-island-telem-grid',
      x_expand: true,
      y_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
    });
    telemGrid.add_child(cpuPill);
    telemGrid.add_child(ramPill);
    telemGrid.add_child(netPill);

    this._telemCollapse = new St.Button({
      style_class: 'noir-island-pillbtn',
      x_expand: true,
      x_align: Clutter.ActorAlign.FILL,
      y_align: Clutter.ActorAlign.FILL,
      can_focus: false,
    });
    this._telemCollapse.set_child(telemGrid);
    this._telemCollapse.connect('clicked', () => this._collapse());
    this._telemetryRow.add_child(this._telemCollapse);

    // Pit-Wall Dual-Mode Container (Tower / OpenF1)
    const pitWallBox = new St.BoxLayout({
      style_class: 'noir-island-pitwall-box',
      vertical: true,
      x_expand: true,
    });

    const pwHeader = new St.BoxLayout({
      style_class: 'noir-island-pitwall-header',
      x_expand: true,
    });
    const pwModeLabel = new St.Label({
      style_class: 'noir-island-sub-label',
      text: 'PIT-WALL TELEMETRY',
      y_align: Clutter.ActorAlign.CENTER,
      x_expand: true,
    });
    this._pwToggleBtn = new St.Button({
      style_class: 'noir-island-apple-pill noir-island-pitwall-btn',
      can_focus: false,
      track_hover: true,
    });
    this._pwToggleLabel = new St.Label({
      style_class: 'noir-island-btnlabel noir-island-tabular',
      text: 'Tower Mode',
    });
    this._pwToggleBtn.set_child(this._pwToggleLabel);
    this._pwToggleBtn.connect('clicked', () => {
      if (this._pitWallManager) {
        this._pitWallManager.toggleMode();
        this._render();
      }
    });
    pwHeader.add_child(pwModeLabel);
    pwHeader.add_child(this._pwToggleBtn);
    pitWallBox.add_child(pwHeader);

    // 1. Tower Panel (Laptop + GCP Cloud)
    this._pwTowerPanel = new St.BoxLayout({
      style_class: 'noir-island-apple-surface noir-island-pitwall-panel',
      x_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._serverNodeSlot = new St.Bin({
      style_class: 'noir-island-server-slot',
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._pwTowerPanel.add_child(this._serverNodeSlot);
    this._pwHostSlo = new St.Label({
      style_class: 'noir-island-slo-badge noir-island-tabular',
      text: 'LAPTOP 10/10',
    });
    this._pwCloudSlo = new St.Label({
      style_class: 'noir-island-slo-badge noir-island-tabular',
      text: 'VM 11/11',
    });
    this._pwVpcPing = new St.Label({
      style_class: 'noir-island-ping-badge noir-island-tabular',
      text: '24ms VPC',
      x_expand: true,
      x_align: Clutter.ActorAlign.END,
    });
    this._pwTowerPanel.add_child(this._pwHostSlo);
    this._pwTowerPanel.add_child(this._pwCloudSlo);
    this._pwTowerPanel.add_child(this._pwVpcPing);
    pitWallBox.add_child(this._pwTowerPanel);

    // 2. OpenF1 Panel (Race Telemetry)
    this._pwF1Panel = new St.BoxLayout({
      style_class: 'noir-island-apple-surface noir-island-pitwall-panel',
      x_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
      visible: false,
    });
    this._pwDriverBadge = new St.Label({
      style_class: 'noir-island-f1-driver noir-island-tabular',
      text: 'LEC #16',
    });
    this._pwGapLabel = new St.Label({
      style_class: 'noir-island-f1-gap noir-island-tabular',
      text: '+0.241s',
    });
    this._pwLapLabel = new St.Label({
      style_class: 'noir-island-f1-lap noir-island-tabular',
      text: 'L42/57',
    });
    this._pwFlagBadge = new St.Label({
      style_class: 'noir-island-f1-flag noir-island-f1-flag--green',
      text: 'GREEN',
    });
    this._pwTireBadge = new St.Label({
      style_class: 'noir-island-f1-tire noir-island-f1-tire--soft',
      text: 'SOFT',
      x_expand: true,
      x_align: Clutter.ActorAlign.END,
    });
    this._pwF1Panel.add_child(this._pwDriverBadge);
    this._pwF1Panel.add_child(this._pwGapLabel);
    this._pwF1Panel.add_child(this._pwLapLabel);
    this._pwF1Panel.add_child(this._pwFlagBadge);
    this._pwF1Panel.add_child(this._pwTireBadge);
    pitWallBox.add_child(this._pwF1Panel);

    this._telemetryRow.add_child(pitWallBox);

    this._cardBox.add_child(this._telemetryRow);

    // --------------------------------------------------- Bento Agents Command Center Card
    this._agentsRow = new St.BoxLayout({
      style_class: 'noir-island-bento noir-island-bento-grid noir-island-dash noir-island-agents-card',
      vertical: true,
      x_expand: true,
      y_expand: true,
      visible: false,
    });

    this._neuralSlot = new St.Bin({
      style_class: 'noir-island-neural-slot',
      x_align: Clutter.ActorAlign.CENTER,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._agentsRow.add_child(this._neuralSlot);

    const personaGrid = new St.BoxLayout({
      style_class: 'noir-island-agents-grid',
      x_expand: true,
    });

    this._personaWidgets = {};
    const personaConfigs = [
      { id: 'jarvis', name: 'Jarvis', role: 'Lead System Agent' },
      { id: 'friday', name: 'Friday', role: 'Ops & Telegram' },
      { id: 'rahela', name: 'Rahela', role: 'Voice Assistant' },
    ];

    for (const p of personaConfigs) {
      const pill = new St.BoxLayout({
        style_class: 'noir-island-apple-surface noir-island-persona-pill',
        x_expand: true,
        vertical: true,
      });

      const header = new St.BoxLayout({
        style_class: 'noir-island-persona-header',
        x_expand: true,
      });
      const name = new St.Label({
        style_class: 'noir-island-persona-name',
        text: p.name,
      });
      const dot = new St.Widget({
        style_class: 'noir-island-persona-dot',
        y_align: Clutter.ActorAlign.CENTER,
      });
      header.add_child(name);
      header.add_child(dot);

      const role = new St.Label({
        style_class: 'noir-island-persona-role',
        text: p.role,
      });

      const status = new St.Label({
        style_class: 'noir-island-persona-status',
        text: 'Checking...',
      });

      pill.add_child(header);
      pill.add_child(role);
      pill.add_child(status);

      personaGrid.add_child(pill);
      this._personaWidgets[p.id] = { pill, dot, status };
    }
    this._agentsRow.add_child(personaGrid);

    const scheduleBar = new St.BoxLayout({
      style_class: 'noir-island-apple-surface noir-island-schedule-bar',
      x_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
    });

    const schedIcon = new St.Icon({
      icon_name: 'preferences-system-time-symbolic',
      icon_size: 14,
      style_class: 'noir-island-schedule-icon',
    });
    this._schedLabel = new St.Label({
      style_class: 'noir-island-schedule-text noir-island-tabular',
      text: 'Loading schedule...',
      x_expand: true,
    });

    const mcpBadge = new St.Label({
      style_class: 'noir-island-mcp-badge noir-island-tabular',
      text: 'MCP: 6 Active',
      y_align: Clutter.ActorAlign.CENTER,
    });

    scheduleBar.add_child(schedIcon);
    scheduleBar.add_child(this._schedLabel);
    scheduleBar.add_child(mcpBadge);
    this._agentsRow.add_child(scheduleBar);

    this._cardBox.add_child(this._agentsRow);

    // Retain dormant references for legacy/F1 helpers to avoid null errors
    this._telemTile = new St.Widget({ visible: false });
    this._gForceRing = new St.Widget({ visible: false });
    this._gForceDot = new St.Widget({ visible: false });
    this._telemTyresBox = new St.BoxLayout({ visible: false });
    this._tyreSlot = new St.Widget({ visible: false });
    this._tyreTempLabel = new St.Label({ visible: false });
    this._revSlot = new St.Widget({ visible: false });
    this._drsSlot = new St.Widget({ visible: false });

    // --------------------------------------------------- Lap Timer Card (Chrono)
    this._timerRow = new St.BoxLayout({
      style_class: 'noir-island-dash',
      x_expand: true,
      y_expand: true,
      visible: false,
    });
    this._timerCollapse = new St.Button({
      style_class: 'noir-island-pillbtn',
      x_expand: true,
      x_align: Clutter.ActorAlign.FILL,
      y_align: Clutter.ActorAlign.CENTER,
      can_focus: false,
    });
    this._timerCollapse.connect('clicked', () => this._collapse());

    this._timerTile = new St.Bin({
      style_class: 'noir-island-timer-tile',
      x_align: Clutter.ActorAlign.FILL,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._tachoSlot = this._timerTile;
    this._timerIcon = new St.Icon({
      icon_name: 'preferences-system-time-symbolic',
      icon_size: 20,
      x_align: Clutter.ActorAlign.CENTER,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._timerTile.set_child(this._timerIcon);

    const timerCol1 = this._statCol();
    const timerHead = this._titleRow();
    this._timerModeLabel = timerHead.title;
    this._timerTimeLabel = timerHead.hero;
    this._timerTimeLabel.add_style_class_name('noir-island-hero-time noir-island-tabular');
    const timerStat = this._stat('STATUS');
    this._timerStateText = timerStat.value;
    timerCol1.add_child(timerHead.row);
    timerCol1.add_child(timerStat.row);

    this._timerProgTrack = new St.Widget({
      layout_manager: new Clutter.BinLayout(),
      style_class: 'noir-island-timer-bar',
      x_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._timerProgFill = new St.Widget({
      style_class: 'noir-island-timer-fill',
      x_align: Clutter.ActorAlign.START,
      y_align: Clutter.ActorAlign.FILL,
    });
    this._timerProgFill.set_size(0, 3);
    this._timerProgTrack.add_child(this._timerProgFill);
    timerCol1.add_child(this._timerProgTrack);

    this._timerFxSlot = new St.Bin({
      style_class: 'noir-island-fx-slot',
      y_align: Clutter.ActorAlign.CENTER,
      visible: false,
    });
    this._timerCollapse.set_child(this._infoBox(this._timerTile, timerCol1, this._timerFxSlot));

    const timerCol2 = new St.BoxLayout({
      style_class: 'noir-island-ctl noir-island-zone',
      y_align: Clutter.ActorAlign.CENTER,
      x_align: Clutter.ActorAlign.END,
    });
    this._timerModeBtn = new St.Button({
      style_class: 'noir-island-apple-pill',
      can_focus: true,
    });
    this._timerModeBtn.set_child(new St.Label({text: 'Mode'}));
    this._timerModeBtn.connect('clicked', () => {
      this._timerMode = this._timerMode === 'pomodoro' ? 'stopwatch' : 'pomodoro';
      this._timerRunning = false;
      this._timerStart = 0;
      this._timerAccum = 0;
      this._fillTimer();
    });

    this._timerResetBtn = new St.Button({
      style_class: 'noir-island-apple-pill',
      can_focus: true,
    });
    this._timerResetBtn.set_child(new St.Label({text: 'Reset'}));
    this._timerResetBtn.connect('clicked', () => {
      this._timerRunning = false;
      this._timerStart = 0;
      this._timerAccum = 0;
      this._fillTimer();
    });

    this._timerPlayBtn = new St.Button({
      style_class: 'noir-island-ios-circle-btn',
      can_focus: true,
    });
    this._timerPlayBtn.set_child(new St.Icon({
      icon_name: 'media-playback-start-symbolic',
      icon_size: 16,
    }));
    this._timerPlayBtn.connect('clicked', () => {
      if (this._timerRunning) {
        this._timerAccum += monoMs() - this._timerStart;
        this._timerRunning = false;
      } else {
        this._timerStart = monoMs();
        this._timerRunning = true;
      }
      this._fillTimer();
    });

    timerCol2.add_child(this._timerModeBtn);
    timerCol2.add_child(this._timerResetBtn);
    timerCol2.add_child(this._timerPlayBtn);

    this._timerRow.add_child(this._timerCollapse);
    this._timerRow.add_child(this._hairline('card'));
    this._timerRow.add_child(timerCol2);

    this._cardBox.add_child(this._timerRow);

    // --------------------------------------------------- Rosso Notch Drop Shelf
    this._dropRow = new St.BoxLayout({
      style_class: 'noir-island-dash',
      vertical: true,
      x_expand: true,
      y_expand: true,
      visible: false,
    });

    this._dropShelf = new St.BoxLayout({
      style_class: 'noir-island-drop-shelf',
      vertical: true,
      x_expand: true,
      y_expand: true,
      reactive: true,
    });
    this._dropShelf._delegate = this;

    this._dropCollapse = new St.Button({
      style_class: 'noir-island-pillbtn',
      x_expand: true,
      y_expand: true,
      x_align: Clutter.ActorAlign.FILL,
      y_align: Clutter.ActorAlign.CENTER,
      can_focus: false,
    });
    this._dropCollapse.connect('clicked', () => this._collapse());

    this._dropEmptyBox = new St.BoxLayout({
      style_class: 'noir-island-drop-empty',
      x_align: Clutter.ActorAlign.CENTER,
      y_align: Clutter.ActorAlign.CENTER,
      x_expand: true,
      y_expand: true,
    });

    this._dropTile = new St.Bin({
      style_class: 'noir-island-drop-tile',
      x_align: Clutter.ActorAlign.CENTER,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._portalSlot = new St.Bin({
      style_class: 'noir-island-portal-slot',
      x_align: Clutter.ActorAlign.CENTER,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._dropTile.set_child(this._portalSlot);

    const emptyTextCol = new St.BoxLayout({
      vertical: true,
      x_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._dropTitle = new St.Label({
      style_class: 'noir-island-drop-empty-title',
      text: 'Rosso Notch Drop',
      x_expand: true,
    });
    this._noEllipsis(this._dropTitle);
    this._dropSub = new St.Label({
      style_class: 'noir-island-drop-empty-sub',
      text: 'Menunggu berkas',
      x_expand: true,
    });
    this._noEllipsis(this._dropSub);
    emptyTextCol.add_child(this._dropTitle);
    emptyTextCol.add_child(this._dropSub);

    this._dropEmptyBox.add_child(this._dropTile);
    this._dropEmptyBox.add_child(emptyTextCol);
    this._dropCollapse.set_child(this._dropEmptyBox);
    this._dropShelf.add_child(this._dropCollapse);

    this._dropItemsBox = new St.BoxLayout({
      vertical: true,
      x_expand: true,
      y_expand: true,
      visible: false,
    });
    this._dropShelf.add_child(this._dropItemsBox);

    const dropCtlRow = new St.BoxLayout({
      style_class: 'noir-island-drop-ctl',
      x_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
    });

    this._dropHero = new St.Label({
      style_class: 'noir-island-drop-status',
      text: '0 berkas',
      x_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
    });

    const dropBtns = new St.BoxLayout({
      style_class: 'noir-island-drop-actions',
      x_align: Clutter.ActorAlign.END,
      y_align: Clutter.ActorAlign.CENTER,
    });

    this._dropOpenBtn = new St.Button({
      style_class: 'noir-island-apple-pill',
      can_focus: true,
    });
    this._dropOpenBtn.set_child(new St.Label({text: 'Buka di Files'}));
    this._dropOpenBtn.connect('clicked', () => this._openDropped());

    this._dropCopyBtn = new St.Button({
      style_class: 'noir-island-apple-pill',
      can_focus: true,
    });
    this._dropCopyBtn.set_child(new St.Label({text: 'Salin Path'}));
    this._dropCopyBtn.connect('clicked', () => this._copyDroppedPath());

    this._dropClearBtn = new St.Button({
      style_class: 'noir-island-apple-pill',
      can_focus: true,
    });
    this._dropClearBtn.set_child(new St.Label({text: 'Bersihkan'}));
    this._dropClearBtn.connect('clicked', () => {
      this._droppedFiles = [];
      this._fillDrop();
    });

    const runDroplet = (action) => {
      if (!this._droppedFiles || this._droppedFiles.length === 0) {
        if (this._dropletStatusLabel)
          this._dropletStatusLabel.set_text('Tarik berkas dahulu');
        return;
      }
      const file = this._droppedFiles[0];
      let p = file.path;
      if (!p && file.uri && file.uri.startsWith('file://')) {
        try {
          const [filename] = GLib.filename_from_uri(file.uri);
          p = filename;
        } catch (_) {}
      }
      if (this._dropletManager && p) {
        this._dropletManager.run(action, p, () => {
          this._fillDrop();
        });
      }
    };

    const dropDual = new St.BoxLayout({
      style_class: 'noir-island-drop-dual',
      x_expand: true,
      y_expand: true,
    });
    dropDual.add_child(this._dropShelf);

    const dropletPads = new St.BoxLayout({
      style_class: 'noir-island-droplet-pads',
      vertical: true,
      y_align: Clutter.ActorAlign.CENTER,
    });

    const createDropletPad = (iconName, labelText, action) => {
      const btn = new St.Button({
        style_class: 'noir-island-droplet-pad',
        can_focus: true,
        track_hover: true,
      });
      const row = new St.BoxLayout({
        style_class: 'noir-island-droplet-pad-row',
        y_align: Clutter.ActorAlign.CENTER,
      });
      const icon = new St.Icon({
        icon_name: iconName,
        icon_size: 14,
        style_class: 'noir-island-droplet-icon',
      });
      const label = new St.Label({
        style_class: 'noir-island-droplet-label',
        text: labelText,
      });
      row.add_child(icon);
      row.add_child(label);
      btn.set_child(row);
      btn.connect('clicked', () => runDroplet(action));
      return btn;
    };

    dropletPads.add_child(createDropletPad('image-x-generic-symbolic', 'WebP Opt', 'webp'));
    dropletPads.add_child(createDropletPad('drive-harddisk-symbolic', 'VectorDB', 'chroma'));
    dropletPads.add_child(createDropletPad('accessories-text-editor-symbolic', 'Summary', 'summary'));

    dropDual.add_child(dropletPads);

    this._dropletStatusLabel = new St.Label({
      style_class: 'noir-island-droplet-status noir-island-tabular',
      text: 'Siap',
      y_align: Clutter.ActorAlign.CENTER,
    });

    dropBtns.add_child(this._dropOpenBtn);
    dropBtns.add_child(this._dropCopyBtn);
    dropBtns.add_child(this._dropClearBtn);

    dropCtlRow.add_child(this._dropHero);
    dropCtlRow.add_child(this._dropletStatusLabel);
    dropCtlRow.add_child(dropBtns);

    this._dropRow.add_child(dropDual);
    this._dropRow.add_child(dropCtlRow);

    this._cardBox.add_child(this._dropRow);

    // --------------------------------------------------- Carbon Clipboard Stack
    this._clipRow = new St.BoxLayout({
      style_class: 'noir-island-dash',
      x_expand: true,
      y_expand: true,
      visible: false,
    });
    this._clipCollapse = new St.Button({
      style_class: 'noir-island-pillbtn',
      x_expand: true,
      x_align: Clutter.ActorAlign.FILL,
      y_align: Clutter.ActorAlign.CENTER,
      can_focus: false,
    });
    this._clipCollapse.connect('clicked', () => this._collapse());

    this._clipTile = new St.Bin({
      style_class: 'noir-island-clip-tile',
      x_align: Clutter.ActorAlign.FILL,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._clipIcon = new St.Icon({
      icon_name: 'edit-copy-symbolic',
      icon_size: 20,
      x_align: Clutter.ActorAlign.CENTER,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._clipTile.set_child(this._clipIcon);

    const clipCol1 = this._statCol();
    const clipHead = this._titleRow();
    this._clipTitle = clipHead.title;
    this._clipHero = clipHead.hero;
    this._clipSwatch = new St.Widget({
      style_class: 'noir-island-clip-swatch',
      visible: false,
      y_align: Clutter.ActorAlign.CENTER,
    });
    // Kotak warna disisipkan di depan judul, bukan di kolom sendiri: swatch
    // hanya alat baca judul, dan lebarnya tidak boleh menggeser angka.
    clipHead.row.insert_child_at_index(this._clipSwatch, 0);
    const clipStat = this._stat('ISI');
    this._clipSub = clipStat.value;
    clipCol1.add_child(clipHead.row);
    clipCol1.add_child(clipStat.row);

    this._clipCollapse.set_child(this._infoBox(this._clipTile, clipCol1));

    const clipCol2 = new St.BoxLayout({
      style_class: 'noir-island-ctl noir-island-zone',
      y_align: Clutter.ActorAlign.CENTER,
      x_align: Clutter.ActorAlign.END,
    });
    this._clipCopyBtn = new St.Button({
      style_class: 'noir-island-apple-pill',
      can_focus: true,
    });
    this._clipCopyBtn.set_child(new St.Label({text: 'Salin'}));
    this._clipCopyBtn.connect('clicked', () => {
      if (this._clipStack.length > 0) {
        St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, this._clipStack[0]);
        this._clipTitle.set_text('Disalin ke papan klip!');
      }
    });

    this._clipClearBtn = new St.Button({
      style_class: 'noir-island-apple-pill',
      can_focus: true,
    });
    this._clipClearBtn.set_child(new St.Label({text: 'Hapus'}));
    this._clipClearBtn.connect('clicked', () => {
      this._clipStack = [];
      this._lastClipText = '';
      St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, '');
      this._fillClip();
    });

    clipCol2.add_child(this._clipCopyBtn);
    clipCol2.add_child(this._clipClearBtn);

    this._clipRow.add_child(this._clipCollapse);
    this._clipRow.add_child(this._hairline('card'));
    this._clipRow.add_child(clipCol2);

    this._cardBox.add_child(this._clipRow);

    // --------------------------------------------------- Pit Command Bar
    this._cmdRow = new St.BoxLayout({
      style_class: 'noir-island-dash',
      x_expand: true,
      y_expand: true,
      visible: false,
    });
    this._cmdCollapse = new St.Button({
      style_class: 'noir-island-pillbtn',
      x_expand: true,
      x_align: Clutter.ActorAlign.FILL,
      y_align: Clutter.ActorAlign.CENTER,
      can_focus: false,
    });
    this._cmdCollapse.connect('clicked', () => this._collapse());

    this._cmdTile = new St.Bin({
      style_class: 'noir-island-cmd-tile',
      x_align: Clutter.ActorAlign.FILL,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._cmdIcon = new St.Icon({
      icon_name: 'utilities-terminal-symbolic',
      icon_size: 20,
      x_align: Clutter.ActorAlign.CENTER,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._cmdTile.set_child(this._cmdIcon);

    const cmdCol1 = this._statCol();
    this._cmdTitle = this._label('noir-island-title');
    const cmdStat = this._stat('KELUARAN', 'noir-island-cmd-output');
    this._cmdSub = cmdStat.value;
    cmdCol1.add_child(this._cmdTitle);
    cmdCol1.add_child(cmdStat.row);

    this._cmdCollapse.set_child(this._infoBox(this._cmdTile, cmdCol1));

    const cmdCol2 = new St.BoxLayout({
      style_class: 'noir-island-ctl noir-island-zone',
      y_align: Clutter.ActorAlign.CENTER,
      x_align: Clutter.ActorAlign.END,
    });
    const cmdGitBtn = new St.Button({
      style_class: 'noir-island-apple-pill',
      can_focus: true,
    });
    cmdGitBtn.set_child(new St.Label({text: 'GIT'}));
    cmdGitBtn.connect('clicked', () => this._execCmd('git'));

    const cmdIpBtn = new St.Button({
      style_class: 'noir-island-apple-pill',
      can_focus: true,
    });
    cmdIpBtn.set_child(new St.Label({text: 'IP'}));
    cmdIpBtn.connect('clicked', () => this._execCmd('ip'));

    const cmdAudioBtn = new St.Button({
      style_class: 'noir-island-apple-pill',
      can_focus: true,
    });
    cmdAudioBtn.set_child(new St.Label({text: 'PW-RST'}));
    cmdAudioBtn.connect('clicked', () => this._execCmd('audio'));

    cmdCol2.add_child(cmdGitBtn);
    cmdCol2.add_child(cmdIpBtn);
    cmdCol2.add_child(cmdAudioBtn);

    this._cmdRow.add_child(this._cmdCollapse);
    this._cmdRow.add_child(this._hairline('card'));
    this._cmdRow.add_child(cmdCol2);

    this._cardBox.add_child(this._cmdRow);

    // --------------------------------------------------- Team Radio Cockpit
    this._radioRow = new St.BoxLayout({
      style_class: 'noir-island-dash',
      x_expand: true,
      y_expand: true,
      visible: false,
    });
    this._radioCollapse = new St.Button({
      style_class: 'noir-island-pillbtn',
      x_expand: true,
      x_align: Clutter.ActorAlign.FILL,
      y_align: Clutter.ActorAlign.CENTER,
      can_focus: false,
    });
    this._radioCollapse.connect('clicked', () => this._collapse());

    this._radioTile = new St.Bin({
      style_class: 'noir-island-radio-tile',
      x_align: Clutter.ActorAlign.FILL,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._radioIcon = new St.Icon({
      icon_name: 'audio-input-microphone-symbolic',
      icon_size: 20,
      x_align: Clutter.ActorAlign.CENTER,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._radioTile.set_child(this._radioIcon);

    const radioCol1 = this._statCol();
    const radioHead = this._titleRow();
    this._radioTitle = radioHead.title;
    this._radioHero = radioHead.hero;
    const radioStat = this._stat('TRANSMISI',
      'noir-island-stat-value noir-island-radio-live');
    this._radioSub = radioStat.value;
    radioCol1.add_child(radioHead.row);
    radioCol1.add_child(radioStat.row);

    this._radioCollapse.set_child(this._infoBox(this._radioTile, radioCol1));

    const radioCol2 = new St.BoxLayout({
      style_class: 'noir-island-ctl noir-island-zone',
      y_align: Clutter.ActorAlign.CENTER,
      x_align: Clutter.ActorAlign.END,
    });
    this._radioMuteBtn = new St.Button({
      style_class: 'noir-island-apple-pill',
      can_focus: true,
    });
    this._radioMuteLabel = new St.Label({text: 'Mute'});
    this._radioMuteBtn.set_child(this._radioMuteLabel);
    this._radioMuteBtn.connect('clicked', () => {
      try {
        if (this._mixer) {
          const src = this._mixer.get_default_source();
          if (src) {
            const isMuted = src.get_is_muted();
            src.set_is_muted(!isMuted);
            this._fillRadio();
          }
        }
      } catch (_) {}
    });

    this._radioBriefBtn = new St.Button({
      style_class: 'noir-island-apple-pill',
      can_focus: true,
    });
    this._radioBriefBtn.set_child(new St.Label({text: '🌸 Brief'}));
    this._radioBriefBtn.connect('clicked', () => {
      try {
        const home = GLib.get_home_dir();
        GLib.spawn_command_line_async(`${home}/.hermes/voice-venv/bin/python3 ${home}/.hermes/profiles/assistant_sentinel_daemon.py --once`);
      } catch (_) {}
    });

    this._radioAuditBtn = new St.Button({
      style_class: 'noir-island-apple-pill',
      can_focus: true,
    });
    this._radioAuditBtn.set_child(new St.Label({text: '🔧 Audit'}));
    this._radioAuditBtn.connect('clicked', () => {
      try {
        const home = GLib.get_home_dir();
        GLib.spawn_command_line_async('/bin/bash -c "PYTHONPATH=' + home + '/.hermes/profiles ' + home + '/.hermes/voice-venv/bin/python3 -c \\"import assistant_tools as t, noir_island_bridge as n; d=t.check_docker_containers(); g=t.check_git_status(); n.notify_speech(\'jarvis\', f\'{d[\'summary\']} {g}\')\\""');
      } catch (_) {}
    });

    radioCol2.add_child(this._radioBriefBtn);
    radioCol2.add_child(this._radioAuditBtn);
    radioCol2.add_child(this._radioMuteBtn);

    this._radioBoxBtn = new St.Button({
      style_class: 'noir-island-apple-pill',
      can_focus: true,
    });
    this._radioBoxBtn.set_child(new St.Label({text: 'Box Box'}));
    this._radioBoxBtn.connect('clicked', () => {
      this._playSfx('radio');
    });
    radioCol2.add_child(this._radioBoxBtn);

    this._cameraBtn = new St.Button({
      style_class: 'noir-island-apple-pill',
      can_focus: true,
    });
    this._cameraLabel = new St.Label({text: 'Mirror'});
    this._cameraBtn.set_child(this._cameraLabel);
    this._cameraBtn.connect('clicked', () => {
      if (this._cameraMirror)
        this._cameraMirror.toggle();
    });

    this._prompterBtn = new St.Button({
      style_class: 'noir-island-apple-pill',
      can_focus: true,
    });
    this._prompterLabel = new St.Label({text: 'Prompter'});
    this._prompterBtn.set_child(this._prompterLabel);
    this._prompterBtn.connect('clicked', () => {
      if (this._teleprompter)
        this._teleprompter.togglePlay();
    });

    this._prompterWpmBtn = new St.Button({
      style_class: 'noir-island-apple-pill',
      can_focus: true,
    });
    this._prompterWpmLabel = new St.Label({
      style_class: 'noir-island-tabular',
      text: '130 WPM',
    });
    this._prompterWpmBtn.set_child(this._prompterWpmLabel);
    this._prompterWpmBtn.connect('clicked', () => {
      if (this._teleprompter)
        this._teleprompter.cycleWpm();
    });

    radioCol2.add_child(this._cameraBtn);
    radioCol2.add_child(this._prompterBtn);
    radioCol2.add_child(this._prompterWpmBtn);

    this._radioRow.add_child(this._radioCollapse);
    this._radioRow.add_child(this._hairline('card'));
    this._radioRow.add_child(radioCol2);

    this._cardBox.add_child(this._radioRow);

    // --------------------------------------------------- Track Map Mini-Radar
    this._radarRow = new St.BoxLayout({
      style_class: 'noir-island-dash',
      x_expand: true,
      y_expand: true,
      visible: false,
    });
    this._radarCollapse = new St.Button({
      style_class: 'noir-island-pillbtn',
      x_expand: true,
      x_align: Clutter.ActorAlign.FILL,
      y_align: Clutter.ActorAlign.CENTER,
      can_focus: false,
    });
    this._radarCollapse.connect('clicked', () => this._collapse());

    this._radarTile = new St.Bin({
      style_class: 'noir-island-radar-tile',
      x_align: Clutter.ActorAlign.FILL,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._radarIcon = new St.Icon({
      icon_name: 'find-location-symbolic',
      icon_size: 20,
      x_align: Clutter.ActorAlign.CENTER,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._radarTile.set_child(this._radarIcon);

    const radarCol1 = this._statCol();
    const radarHead = this._titleRow();
    this._radarTitle = radarHead.title;
    this._radarHero = radarHead.hero;
    const radarStat = this._stat('FOKUS');
    this._radarSub = radarStat.value;
    radarCol1.add_child(radarHead.row);
    radarCol1.add_child(radarStat.row);

    this._radarCollapse.set_child(this._infoBox(this._radarTile, radarCol1));

    // Chip mobil ditumpuk dua baris di dalam zona 208 px. Satu baris empat chip
    // tidak pernah muat, dan lebih buruk lagi: sisanya terpotong tanpa sisa
    // tempat yang terlihat, jadi kartu terasa rusak.
    this._radarCarsBox = new St.BoxLayout({
      vertical: true,
      style_class: 'noir-island-radar-track noir-island-zone',
      y_align: Clutter.ActorAlign.CENTER,
      x_align: Clutter.ActorAlign.END,
    });

    this._radarRow.add_child(this._radarCollapse);
    this._radarRow.add_child(this._hairline('card'));
    this._radarRow.add_child(this._radarCarsBox);

    this._cardBox.add_child(this._radarRow);

    // --------------------------------------------------- Ferrari Ignition HUD
    this._ignitionRow = new St.BoxLayout({
      style_class: 'noir-island-dash',
      x_expand: true,
      y_expand: true,
      visible: false,
    });
    this._igniteCollapse = new St.Button({
      style_class: 'noir-island-pillbtn',
      x_expand: true,
      x_align: Clutter.ActorAlign.FILL,
      y_align: Clutter.ActorAlign.CENTER,
      can_focus: false,
    });
    this._igniteCollapse.connect('clicked', () => this._collapse());

    this._igniteTile = new St.Bin({
      style_class: 'noir-island-ignite-tile',
      x_align: Clutter.ActorAlign.FILL,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._gantrySlot = this._igniteTile;
    this._igniteIcon = new St.Icon({
      icon_name: 'security-high-symbolic',
      icon_size: 20,
      x_align: Clutter.ActorAlign.CENTER,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._igniteTile.set_child(this._igniteIcon);

    const igniteCol1 = this._statCol();
    const igniteHead = this._titleRow();
    this._igniteTitle = igniteHead.title;
    this._igniteHero = igniteHead.hero;
    const igniteStat = this._stat('SISTEM');
    this._igniteSub = igniteStat.value;
    igniteCol1.add_child(igniteHead.row);
    igniteCol1.add_child(igniteStat.row);

    this._igniteCollapse.set_child(this._infoBox(this._igniteTile, igniteCol1));

    const igniteCol2 = new St.BoxLayout({
      style_class: 'noir-island-ctl noir-island-zone',
      y_align: Clutter.ActorAlign.CENTER,
      x_align: Clutter.ActorAlign.END,
    });
    this._igniteBtn = new St.Button({
      style_class: 'noir-island-apple-pill',
      can_focus: true,
    });
    this._igniteBtn.set_child(new St.Label({text: 'Start Engine'}));
    this._igniteBtn.connect('clicked', () => {
      this._igniteState = this._igniteState === 'IGNITED' ? 'READY' : 'IGNITED';
      this._playSfx('ignite');
      this._fillIgnition();
    });

    igniteCol2.add_child(this._igniteBtn);

    this._ignitionRow.add_child(this._igniteCollapse);
    this._ignitionRow.add_child(this._hairline('card'));
    this._ignitionRow.add_child(igniteCol2);

    this._cardBox.add_child(this._ignitionRow);

    // MediaMate-Style HUD Row
    this._hudRow = new St.BoxLayout({
      style_class: 'noir-island-hud noir-island-hud-pill',
      x_expand: true,
      y_expand: true,
      visible: false,
    });
    this._hudIcon = new St.Icon({
      style_class: 'noir-island-hud-icon',
      icon_size: 16,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._hudSlider = new St.Widget({
      style_class: 'noir-island-hud-slider',
      y_align: Clutter.ActorAlign.CENTER,
      layout_manager: new Clutter.BinLayout(),
    });
    this._hudSlider.set_size(100, 6);
    this._hudFill = new St.Widget({
      style_class: 'noir-island-hud-fill',
      x_align: Clutter.ActorAlign.START,
      y_align: Clutter.ActorAlign.FILL,
    });
    this._hudFill.set_size(0, 6);
    this._hudSlider.add_child(this._hudFill);

    this._hudLabel = new St.Label({
      style_class: 'noir-island-hud-label',
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._noEllipsis(this._hudLabel);

    this._hudRow.add_child(this._hudIcon);
    this._hudRow.add_child(this._hudSlider);
    this._hudRow.add_child(this._hudLabel);
    this._cardBox.add_child(this._hudRow);
  }

  // SFX lewat libcanberra, satu-satunya jalur suara event di shell. Dua berkas
  // radio ikut dikirim repo ini di sounds/, jadi island tetap berbunyi di mesin
  // yang tidak pernah memasang tema suara noir; sisanya memakai nama event
  // bawaan tema sistem dan gagal diam-diam kalau tidak ada.
  _playSfx(type) {
    try {
      const sounds = {
        click: 'button-toggle-on',
        open: 'dialog-information',
        ignite: 'audio-volume-change',
        drs: 'radio-lights',
        radio: 'radio-box',
      };
      const name = sounds[type] || 'button-toggle-on';
      const file = this._dir
        ? GLib.build_filenamev([this._dir, 'sounds', `${name}.oga`])
        : null;
      if (file && GLib.file_test(file, GLib.FileTest.EXISTS))
        GLib.spawn_command_line_async(`canberra-gtk-play -f "${file}" -d noir-island`);
      else
        GLib.spawn_command_line_async(`canberra-gtk-play -i ${name} -d noir-island`);
    } catch (_) {}
  }

  _stepNavMode(delta) {
    const modes = NAV_ITEMS.map(i => i.id);
    let cur = this._cardMode || (this._state === 'media' ? 'media' : 'telemetry');
    let idx = modes.indexOf(cur);
    if (idx === -1) idx = 0;
    let nextIdx = (idx + delta + modes.length) % modes.length;
    this._navDir = delta > 0 ? 1 : -1;
    this._cardMode = modes[nextIdx];
    this._cardOpen = true;
    this._playSfx('click');
    this._wake();
    this._render();
  }

  _buildDock() {
    const box = new St.BoxLayout({
      style_class: 'noir-island-nav-box noir-island-dock',
      x_align: Clutter.ActorAlign.CENTER,
      y_align: Clutter.ActorAlign.CENTER,
      visible: false,
    });
    this._dockBtns = new Map();
    for (const item of NAV_ITEMS) {
      const btn = new St.Button({
        style_class: `noir-island-nav-btn noir-island-nav-btn--${item.id}`,
        can_focus: false,
      });
      btn.set_child(new St.Icon({icon_name: item.icon, icon_size: 16}));
      btn.connect('clicked', () => this._goToMode(item.id));
      box.add_child(btn);
      this._dockBtns.set(item.id, btn);
    }
    box.connect('scroll-event', (actor, event) => {
      const dir = event.get_scroll_direction();
      let step = 0;
      if (dir === Clutter.ScrollDirection.UP || dir === Clutter.ScrollDirection.LEFT)
        step = -1;
      else if (dir === Clutter.ScrollDirection.DOWN || dir === Clutter.ScrollDirection.RIGHT)
        step = 1;
      else if (dir === Clutter.ScrollDirection.SMOOTH) {
        const [, dy] = event.get_scroll_delta();
        if (dy < -0.1) step = -1;
        else if (dy > 0.1) step = 1;
      }
      if (step !== 0) {
        this._stepNavMode(step);
        return Clutter.EVENT_STOP;
      }
      return Clutter.EVENT_PROPAGATE;
    });
    return box;
  }

  // Sorotan dock adalah satu-satunya bagian yang harus diperbarui saat mode
  // berganti. Dulu status aktif dipanggang ke tiap salinan dock; sekarang
  // cukup satu kelas yang dipindah.
  _syncDock(mode) {
    if (!this._dockBtns || this._dockMode === mode)
      return;
    this._dockMode = mode;
    for (const [id, btn] of this._dockBtns) {
      btn.set_style_class_name(`noir-island-nav-btn noir-island-nav-btn--${id}`
        + (id === mode ? ' noir-island-nav-btn--active' : ''));
    }
  }

  _buildPillTabs() {
    const dockContainer = new St.BoxLayout({
      style_class: 'noir-island-dock-container',
      x_align: Clutter.ActorAlign.CENTER,
      y_align: Clutter.ActorAlign.CENTER,
      visible: false,
    });

    const box = new St.BoxLayout({
      style_class: 'noir-island-floating-dock',
      x_align: Clutter.ActorAlign.CENTER,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._pillTabBtns = new Map();
    for (const item of NAV_ITEMS) {
      const btn = new St.Button({
        style_class: `noir-island-dock-item noir-island-dock-item--${item.id}`,
        can_focus: false,
        track_hover: true,
      });
      btn.set_child(new St.Icon({
        icon_name: item.icon,
        icon_size: 16,
        style_class: 'noir-island-dock-icon',
      }));
      btn.connect('clicked', () => this._goToMode(item.id));
      box.add_child(btn);
      this._pillTabBtns.set(item.id, btn);
    }
    dockContainer.add_child(box);
    dockContainer.connect('scroll-event', (actor, event) => {
      const dir = event.get_scroll_direction();
      let step = 0;
      if (dir === Clutter.ScrollDirection.UP || dir === Clutter.ScrollDirection.LEFT)
        step = -1;
      else if (dir === Clutter.ScrollDirection.DOWN || dir === Clutter.ScrollDirection.RIGHT)
        step = 1;
      else if (dir === Clutter.ScrollDirection.SMOOTH) {
        const [, dy] = event.get_scroll_delta();
        if (dy < -0.1) step = -1;
        else if (dy > 0.1) step = 1;
      }
      if (step !== 0) {
        this._stepNavMode(step);
        return Clutter.EVENT_STOP;
      }
      return Clutter.EVENT_PROPAGATE;
    });
    return dockContainer;
  }

  _syncPillTabs(mode) {
    if (!this._pillTabBtns || this._pillTabsMode === mode)
      return;
    this._pillTabsMode = mode;
    for (const [id, btn] of this._pillTabBtns) {
      btn.set_style_class_name(`noir-island-dock-item noir-island-dock-item--${id}`
        + (id === mode ? ' noir-island-dock-item--active' : ''));
    }
  }

  _goToMode(id) {
    const modes = NAV_ITEMS.map(i => i.id);
    const cur = this._cardMode || (this._state === 'media' ? 'media' : 'telemetry');
    if (id === cur && this._level === 'card')
      return;
    const a = modes.indexOf(cur);
    const b = modes.indexOf(id);
    this._navDir = a >= 0 && b >= 0 && b < a ? -1 : 1;
    this._cardMode = id;
    this._cardOpen = true;
    this._playSfx('click');
    this._wake();
    this._render();
  }

  // Varian 'card' memakai tinggi yang dipatok, bukan margin: di dalam kartu
  // tingginya mengikuti isi tetangga, jadi garis pemisah melompat-lompat antar
  // menu (48 px di kartu tiga baris, 48 di dua baris tapi posisinya beda).
  // Pill dan baris kontrol media tetap y_align FILL supaya tingginya ikut baris
  // tempat dia hidup.
  _hairline(varian) {
    return new St.Widget({
      style_class: 'noir-island-hairline' +
        (varian ? ` noir-island-hairline--${varian}` : ''),
      y_align: varian === 'card' ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.FILL,
    });
  }

  _label(className) {
    const label = new St.Label({
      style_class: className,
      x_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._ellipsize(label, Pango.EllipsizeMode.END);
    return label;
  }

  // ClutterText memanggang ellipsize END sebagai bawaan, jadi label pendek yang
  // tidak boleh terpotong (kicker, label tombol) harus dimatikan eksplisit.
  // Properti ini tidak lewat konstruktor St.Label, hanya lewat ClutterText-nya.
  _ellipsize(label, mode) {
    const ct = label.get_clutter_text();
    if (ct)
      ct.ellipsize = mode;
    return label;
  }

  _noEllipsis(label) {
    return this._ellipsize(label, Pango.EllipsizeMode.NONE);
  }

  // Kerangka tiga zona kartu. B (teks) isinya baris judul + angka utama lalu
  // nol-dua baris label→angka; labelnya dipatok 104 px supaya angkanya rata ke
  // kanan di semua menu. Perataan dipasang di JS, bukan CSS: St mengabaikan
  // x-align/x-expand yang ditulis di stylesheet.
  _stat(teksLabel, valueClass) {
    const row = new St.BoxLayout({style_class: 'noir-island-stat'});
    const label = this._noEllipsis(new St.Label({
      style_class: 'noir-island-stat-label',
      text: teksLabel,
      y_align: Clutter.ActorAlign.CENTER,
    }));
    const value = this._label(valueClass || 'noir-island-stat-value');
    value.x_align = Clutter.ActorAlign.END;
    row.add_child(label);
    row.add_child(value);
    return {row, label, value};
  }

  _titleRow() {
    const row = new St.BoxLayout({style_class: 'noir-island-row'});
    const title = this._label('noir-island-title');
    const hero = this._noEllipsis(new St.Label({
      style_class: 'noir-island-hero',
      y_align: Clutter.ActorAlign.CENTER,
    }));
    hero.x_align = Clutter.ActorAlign.END;
    row.add_child(title);
    row.add_child(hero);
    return {row, title, hero};
  }

  _statCol() {
    return new St.BoxLayout({
      vertical: true,
      x_expand: true,
      y_align: Clutter.ActorAlign.CENTER,
      style_class: 'noir-island-stat-col',
    });
  }

  // Isi kartu dibungkus St.Button, dan BinLayout menengahkan anak yang tidak
  // melebar. Tanpa x_expand kotak ini menyusut seukuran kontennya sendiri, jadi
  // tile zona A berpindah beberapa piksel dari satu menu ke menu berikutnya
  // (terukur: 0 sampai 80 px) dan kartu terlihat tidak pernah rata.
  _infoBox(...anak) {
    const box = new St.BoxLayout({
      style_class: 'noir-island-info',
      x_expand: true,
      x_align: Clutter.ActorAlign.FILL,
    });
    for (const a of anak)
      box.add_child(a);
    return box;
  }

  _iconButton(iconName, clicked, extraClass) {
    const btn = new St.Button({
      style_class: extraClass ? `noir-island-btn ${extraClass}` : 'noir-island-btn',
      child: new St.Icon({icon_name: iconName, icon_size: 16}),
      y_align: Clutter.ActorAlign.CENTER,
    });
    btn.connect('clicked', clicked);
    return btn;
  }

  _textButton(text, clicked, extraClass) {
    const btn = new St.Button({
      style_class: extraClass ? `noir-island-btn ${extraClass}` : 'noir-island-btn',
      child: this._noEllipsis(new St.Label({
        style_class: 'noir-island-btnlabel',
        text,
      })),
      y_align: Clutter.ActorAlign.CENTER,
    });
    btn.connect('clicked', clicked);
    return btn;
  }

  _setPlayIcon(status) {
    const name = status === 'Playing'
      ? 'media-playback-pause-symbolic' : 'media-playback-start-symbolic';
    if (this._btnPlay)
      this._btnPlay.set_child(new St.Icon({icon_name: name, icon_size: 16}));
  }

  _createGaugeRing(size = 36, strokeWidth = 3, color = [0.95, 0.95, 0.95, 1.0]) {
    const area = new St.DrawingArea({
      style_class: 'noir-island-telem-gauge',
      width: size,
      height: size,
      y_align: Clutter.ActorAlign.CENTER,
      x_align: Clutter.ActorAlign.CENTER,
    });
    area.set_size(size, size);
    let _pct = 0;
    area.connect('repaint', (a) => {
      const [w, h] = a.get_surface_size();
      const actualW = w > 0 ? w : size;
      const actualH = h > 0 ? h : size;
      const cr = a.get_context();
      const cx = actualW / 2;
      const cy = actualH / 2;
      const radius = Math.max(2, Math.min(cx, cy) - strokeWidth);

      // Background ring track
      cr.setSourceRGBA(1.0, 1.0, 1.0, 0.12);
      cr.setLineWidth(strokeWidth);
      cr.arc(cx, cy, radius, 0, 2 * Math.PI);
      cr.stroke();

      // Progress arc ring
      if (_pct > 0) {
        cr.setSourceRGBA(color[0], color[1], color[2], color[3]);
        cr.setLineWidth(strokeWidth);
        const start = -Math.PI / 2;
        const end = start + (Math.min(100, Math.max(0, _pct)) / 100) * 2 * Math.PI;
        cr.arc(cx, cy, radius, start, end);
        cr.stroke();
      }
      cr.$dispose();
    });
    area.setPercent = (val) => {
      const clamped = Math.max(0, Math.min(100, Math.round(val || 0)));
      if (_pct !== clamped) {
        _pct = clamped;
        area.queue_repaint();
      }
    };
    return area;
  }

  // Geometri monitor terakhir yang diketahui. primaryMonitor bisa kosong sesaat
  // (konfigurasi display berubah), dan morph yang batal diam-diam meninggalkan
  // card di ukuran state sebelumnya: log state tetap tercetak, pixel-nya tidak.
  _monitor() {
    const mon = Main.layoutManager.primaryMonitor;
    if (mon) {
      // Monitor pindah/ganti resolusi = sumbu lama tidak berlaku lagi; jangan
      // dipertahankan sampai dateMenu memberi alokasi baru.
      if (this._mon && (this._mon.x !== mon.x || this._mon.width !== mon.width))
        this._axis = null;
      this._mon = {x: mon.x, y: mon.y, width: mon.width};
    } else if (this._mon)
      log('noir-island: primaryMonitor kosong, morph pakai geometri terakhir');
    return this._mon;
  }

  // Sumbu tempat island harus menggantung: titik tengah seksi tanggal di panel,
  // bukan tengah monitor. Panel Ubuntu tidak meletakkan jam di sumbu monitor —
  // logo di kiri dan indikator di kanan menarik alokasinya — jadi rata-monitor
  // terbaca sebagai geser (terukur ~37 px di kiri jam pada 1920 px).
  //
  // Nilainya di-cache karena _setClock() menyembunyikan dateMenu begitu island
  // naik ke peek/card, dan actor tersembunyi tidak meninggalkan alokasi yang
  // bisa dibaca; tanpa cache, morph peek -> card akan menarik island kembali ke
  // tengah monitor di tengah layar.
  _clockCenter() {
    const mon = this._monitor();
    const clock = Main.panel?.statusArea?.dateMenu?.container;
    if (clock?.visible) {
      // get_allocation_box().x1 memakai koordinat orang tua (box kanan panel),
      // jadi yang terbaca di sana adalah offset di dalam panel, bukan posisi di
      // panggung. Yang satu ruang dengan geometri island adalah transform.
      const [ax] = clock.get_transformed_position();
      const c = Math.round(ax + clock.get_allocation_box().get_width() / 2);
      if (Number.isFinite(c) && c >= mon.x && c <= mon.x + mon.width) {
        this._axis = c;
        return c;
      }
    }
    return this._axis ?? Math.round(mon.x + mon.width / 2);
  }

  // Sudut kiri-atas card untuk satu lebar. Island menggantung rata di tepi
  // bawah panel, bukan melayang di bawahnya.
  _anchor(w) {
    const mon = this._monitor();
    return [
      Math.round(this._clockCenter() - w / 2),
      Math.round(mon.y + (Main.panel.height || 0)),
    ];
  }

  // ---------------------------------------------------------------- efek 3D
  //
  // Semua jalur di sini bersifat opsional dan tidak boleh melempar. Kalau modul
  // src/ hilang (mis. island.js disalin sendiri tanpa folder src), import
  // dinamis gagal dan island tetap jalan seperti biasa — itu sebabnya import
  // tidak ditaruh di kepala berkas.
  //
  // Catatan: kartu island TIDAK pernah dimiringkan. Percobaan pertama
  // memiringkan seluruh actor mengikuti pointer, dan hasilnya teks kartu ikut
  // berputar — objek 3D-nya yang harus bergerak, bukan wadah yang memuat teks.
  // Semua efek sekarang hidup di dalam kartu (ban, strip rev) atau di kotak
  // jam pill (Cavallino), jadi tidak ada satu baris pun di sini yang menyentuh
  // rotation_*.

  _buildFx() {
    if (this._fx || this._fxPending)
      return;

    // Probe menang atas mode: dia alat diagnosa, dan harus tetap bisa dipakai
    // walau fx-mode sedang off. Di sini hanya Cavallino yang dibangun — ban dan
    // strip rev punya jalur bangunnya sendiri.
    const probe = this._opt.fxProbe === true;
    if (!probe && this._opt.fxMode !== 'full')
      return;

    this._fxPending = true;
    const gen = this._fxGen;
    const load = probe
      ? Promise.all([
        import('./src/fx/Stage.js'),
        import('./src/fx/presets/probe.js'),
      ]).then(([{Stage}, {probe: preset}]) => ({Stage, preset}))
      : Promise.all([
        import('./src/fx/Stage.js'),
        import('./src/fx/presets/cavallino.js'),
      ]).then(([{Stage}, {cavallino: preset}]) => ({Stage, preset}));

    load.then(({Stage, preset}) => {
      if (gen !== this._fxGen)
        return;
      this._fxPending = false;
      if (this._dead || this._fx)
        return;

      const stage = new Stage({
        id: preset.id,
        width: LOGO_W,
        height: LOGO_H,
        preset,
        fps: this._opt.fxFps,
      });
      if (!stage.ready) {
        stage.destroy();
        log('noir-island: fx tidak tersedia di shell ini');
        return;
      }

      this._fx = stage;
      this._fxProbe = probe;
      // Menempatkan diri di slot (probe langsung punya tempat, badge menunggu
      // kejadian) sekaligus menyalakan visibility-nya.
      this._syncLogo();
      log(`noir-island: fx siap (${stage.backend})`);
    }).catch(e => {
      if (gen === this._fxGen)
        this._fxPending = false;
      log(`noir-island: fx dilewati: ${e.message}`);
    });
  }

  // Satu kejadian = satu pulsasi singkat. Tidak ada animasi yang menyala
  // selamanya: setelah jendela ini habis, _syncFx mengambil pulse-nya dan
  // kuda kembali berdiri diam di kotak jam pill.
  _fxCelebrate() {
    if (!this._fx || this._fxProbe || this._opt.fxMode !== 'full')
      return;
    if (this._fullscreen)
      return;
    this._fxPulseUntil = monoMs() + 2600;
    this._syncLogo();
    this._fx.setPulse(1);
  }

  // Dipanggil dari _tick (500 ms), bukan dari jalur render: keputusan "boleh
  // menggambar" cukup diambil dua kali per detik, dan biayanya nol.
  _syncFx() {
    // Strip tidak bergantung pada badge Cavallino: dia hidup selama kartu
    // telemetri terbuka, jadi jalurnya dipisah dan tidak boleh ikut berhenti
    // saat tidak ada notifikasi.
    this._syncRev();
    this._syncTyre();
    this._syncTacho();
    this._syncDrs();
    this._syncGantry();
    this._syncMicro3D();

    if (!this._fx)
      return;

    const sisa = this._fxPulseUntil ? this._fxPulseUntil - monoMs() : 0;
    if (sisa <= 0)
      this._fxPulseUntil = 0;

    // Redup bertahap, bukan mati mendadak.
    this._fx.setPulse(this._fxProbe ? 0 : Math.min(1, sisa / 2600));
    this._fx.setEnergy((this._cpuUsage || 0) / 100);
    this._syncLogo();
  }

  _initMicro3D() {
    if (!this._micro3d)
      return;

    // 1. Compact Pill: Ferrofluid / Mercury Orb (22x22)
    if (this._pillLogoBox) {
      this._micro3d.mount('orb', this._pillLogoBox, 22, 22, orbPreset);
    }

    // 2. Media Tab: 3D Smoked Glass Vinyl Disc (56x56)
    if (this._vinylSlot) {
      let vinylSpin = 0;
      this._micro3d.mount('vinyl', this._vinylSlot, 56, 56, vinylPreset, (dt) => {
        const p = this._pick();
        const playing = p?.status === 'Playing';
        if (playing)
          vinylSpin += dt * 3.5;
        return { uSpin: vinylSpin, uBass: playing ? 0.6 : 0.0 };
      });
    }

    // 3. AI Agent Command: 3D Glass Tesseract / Neural Core (48x48)
    if (this._neuralSlot) {
      let orbitSpin = 0;
      this._micro3d.mount('neuralcore', this._neuralSlot, 48, 48, neuralPreset, (dt) => {
        orbitSpin += dt * 1.5;
        const personas = this._hermesBridge?.getState()?.personas || {};
        let personaId = 0.0; // Jarvis
        if (personas.friday?.active) personaId = 1.0;
        else if (personas.rahela?.active) personaId = 2.0;
        return { uOrbitSpin: orbitSpin, uPersona: personaId, uPulse: 0.5 };
      });
    }

    // 4. Rosso Notch Drop: 3D Frosted Glass Tray / Gravity Portal (48x48)
    if (this._portalSlot) {
      this._micro3d.mount('portal', this._portalSlot, 48, 48, portalPreset);
    }

    // 5. Pit-Wall Telemetry: 3D Dark Silicon Server Node (48x48)
    if (this._serverNodeSlot) {
      this._micro3d.mount('servernode', this._serverNodeSlot, 48, 48, serverNodePreset);
    }

    // 6. Timer: 3D Titanium Chronometer Dial (48x48)
    if (this._timerTile) {
      let timerSpin = 0;
      this._micro3d.mount('chronometer', this._timerTile, 48, 48, chronoPreset, (dt) => {
        if (this._timerRunning)
          timerSpin += dt * 1.0;
        return { uSpin: timerSpin, uProgress: this._timerAccum > 0 ? 0.75 : 0.0 };
      });
    }

    // 7. Voice / Mic: 3D Studio Condenser Capsule (48x48)
    if (this._radioTile) {
      this._micro3d.mount('miccapsule', this._radioTile, 48, 48, micPreset);
    }

    // 8. Clipboard History: 3D Isometric Glass Card Stack (48x48)
    if (this._clipTile) {
      this._micro3d.mount('cardstack', this._clipTile, 48, 48, cardPreset);
    }

    // 9. Terminal / Shell Watcher: 3D Wireframe AST Node Cube (48x48)
    if (this._cmdTile) {
      let astSpin = 0;
      this._micro3d.mount('astcube', this._cmdTile, 48, 48, astPreset, (dt) => {
        astSpin += dt * 0.8;
        return { uSpin: astSpin, uActiveNode: (Math.sin(astSpin * 2.0) + 1.0) * 0.5, uSuccess: 1.0 };
      });
    }

    // 10. Privacy & Ghost Mode: 3D Mechanical Carbon Iris Shutter (48x48)
    if (this._igniteTile) {
      this._micro3d.mount('iris', this._igniteTile, 48, 48, irisPreset);
    }
  }

  _syncMicro3D() {
    if (!this._micro3d)
      return;

    const opt = this._opt;
    if (opt.fxMode === 'off' || this._stowed || this._fullscreen) {
      this._micro3d.setSlotVisible('orb', false);
      this._micro3d.setSlotVisible('vinyl', false);
      this._micro3d.setSlotVisible('neuralcore', false);
      this._micro3d.setSlotVisible('portal', false);
      this._micro3d.setSlotVisible('servernode', false);
      this._micro3d.setSlotVisible('chronometer', false);
      this._micro3d.setSlotVisible('miccapsule', false);
      this._micro3d.setSlotVisible('cardstack', false);
      this._micro3d.setSlotVisible('astcube', false);
      this._micro3d.setSlotVisible('iris', false);
      return;
    }

    // Zero-Idle-GPU: Only active tab runs 3D!
    this._micro3d.setSlotVisible('orb', this._level === 'pill');
    this._micro3d.setSlotVisible('vinyl', this._level === 'card' && !!this._mediaRow?.visible);
    this._micro3d.setSlotVisible('neuralcore', this._level === 'card' && !!this._agentsRow?.visible);
    this._micro3d.setSlotVisible('portal', this._level === 'card' && !!this._dropRow?.visible);
    this._micro3d.setSlotVisible('servernode', this._level === 'card' && !!this._telemetryRow?.visible && !!this._pwTowerPanel?.visible);
    this._micro3d.setSlotVisible('chronometer', this._level === 'card' && !!this._timerRow?.visible);
    this._micro3d.setSlotVisible('miccapsule', this._level === 'card' && !!this._radioRow?.visible);
    this._micro3d.setSlotVisible('cardstack', this._level === 'card' && !!this._clipRow?.visible);
    this._micro3d.setSlotVisible('astcube', this._level === 'card' && !!this._cmdRow?.visible);
    this._micro3d.setSlotVisible('iris', this._level === 'card' && !!this._ignitionRow?.visible);

    // Update dynamic params for active objects
    if (this._dropRow?.visible) {
      const hasFiles = this._droppedFiles && this._droppedFiles.length > 0;
      this._micro3d.updateParams('portal', { uHover: hasFiles ? 0.8 : 0.0, uPulse: 0.4 });
    }

    if (this._telemetryRow?.visible) {
      this._micro3d.updateParams('servernode', {
        uLoad: (this._cpuUsage || 0) / 100,
        uTemp: this._cpuTemp || 45,
        uPulse: 0.6,
      });
    }

    if (this._radioRow?.visible) {
      const isMuted = this._mixer?.get_default_source()?.get_is_muted() ? 1.0 : 0.0;
      this._micro3d.updateParams('miccapsule', {
        uMicLevel: this._micOn ? 0.75 : 0.0,
        uMuted: isMuted,
      });
    }

    if (this._ignitionRow?.visible) {
      this._micro3d.updateParams('iris', {
        uClosed: 0.2,
        uGhostMode: this._ghostMode?.isEnabled() ? 1.0 : 0.0,
      });
    }
  }

  // ------------------------------------------------------ Cavallino di pill
  //
  // Tempat kuda berdiri: slot kejadian di kartu selama pulsanya hidup dan
  // row-nya memang tampil, kalau tidak di slot jam pill. Null berarti dia
  // tidak punya tempat sama sekali (mode off/subtle, atau island lagi di
  // peek/card tanpa kejadian).
  _fxTarget() {
    if (!this._fx)
      return null;
    if (this._fxProbe)
      return this._notifFxSlot ?? null;
    if (this._fxPulseUntil && this._timerRow?.visible && this._timerFxSlot)
      return this._timerFxSlot;
    if (this._fxPulseUntil && this._notifRow?.visible && this._notifFxSlot)
      return this._notifFxSlot;
    if (this._opt.fxMode === 'full' && this._level === 'pill')
      return this._pillLogoBox ?? null;
    return null;
  }

  _syncFxTarget() {
    if (!this._fx)
      return;
    const target = this._fxTarget();
    const w = this._fx.widget;
    if (!target) {
      // Tidak ada slot yang memanggil = kuda pindah ke rumah kosong. Dulu jalur
      // ini keluar tanpa mencabut apa pun, jadi widget tetap duduk di kotak jam
      // pill sementara jamnya ikut menyala.
      if (w.get_parent() !== this._fxPark) {
        if (w.get_parent())
          w.get_parent().remove_child(w);
        this._fxPark.add_child(w);
      }
      return;
    }
    // Ukuran ikut slot: 40x40 di dalam kartu, 26x34 di kotak jam pill.
    // uSize dibaca ulang dari widget tiap frame, jadi pindah rumah tidak
    // perlu menyentuh stage-nya lagi.
    const pill = target === this._pillLogoBox;
    w.set_size(pill ? LOGO_W : FX_PX, pill ? LOGO_H : FX_PX);
    if (w.get_parent() === target)
      return;
    if (w.get_parent())
      w.get_parent().remove_child(w);
    // Slot kejadian adalah St.Bin dan punya set_child; kotak jam pill adalah
    // St.Widget ber-BinLayout, tempat kicker dan kuda memang ditumpuk di
    // kotak yang sama.
    if (pill)
      target.add_child(w);
    else
      target.set_child(w);
  }

  // Jam dan Cavallino berebut satu kotak di pill, dan aturannya ikut aturan
  // jam panel: _setClock(level === 'pill') hanya menyembunyikan jam panel di
  // peek/card, jadi di pill angka tetap milik panel — pill tidak perlu
  // menampilkannya untuk kedua kalinya.
  _syncLogo() {
    const target = this._fxTarget();
    this._syncFxTarget();
    if (this._pillKicker)
      this._pillKicker.visible = target !== this._pillLogoBox;
    // Stage-nya tidak pernah dipadamkan saat mode full: stop/play mereset
    // uTime, jadi kuda akan melompat ke fase nol setiap kali sebuah notifikasi
    // merebut lalu mengembalikan slotnya. Yang menentukan tampil atau tidak
    // adalah slotnya, dan slot yang tersembunyi otomatis meng-unmap widget
    // sehingga driver frame berhenti sendiri.
    if (this._fx)
      this._fx.setVisible(true);
    if (this._notifFxSlot)
      this._notifFxSlot.visible = target === this._notifFxSlot;
    if (this._timerFxSlot)
      this._timerFxSlot.visible = target === this._timerFxSlot;
  }

  // ------------------------------------------------------ transisi kartu
  //
  // Pindah menu tidak lagi menukar row secara mendadak. Row baru diungkap
  // dengan clip yang tumbuh dari tepi, jadi tidak ada satu frame pun kartu
  // kosong. Row lama tetap utuh di bawahnya sampai wipe selesai.
  //
  // Kenapa clip, bukan shader atau snapshot: Clutter.Clone di shell ini live
  // (membaca sumbernya saat paint), jadi tidak bisa dipakai membekukan kartu
  // lama; tidak ada paint_to_content di binding ini. Clip murni properti actor,
  // nol pass offscreen, dan tetap jalan di shell 45-51.
  _startWipe(content, incoming, outgoing, dir) {
    if (!incoming || !this._island)
      return;
    // Wipe lama mendarat lebih dulu. this._trans akan ditimpa di bawah, dan
    // tanpa ini row yang tadi jadi alas kehilangan penjaganya: tetap visible
    // dengan clip separuh, sementara clip p=1 yang seharusnya membereskan itu
    // ikut hilang bersama objek lama. Itulah isi pill yang menembus kartu.
    this._finishWipe();
    // _fadeTo() baru saja memasang ramp opacity untuk row ini. Wipe mengungkap
    // lewat clip, jadi ramp itu harus dibatalkan — kalau tidak, isinya tetap
    // transparan walau clip-nya sudah penuh.
    this._stopRamp(incoming, TULIS_OPACITY);
    incoming.set_opacity(255);
    incoming.set_translation(0, 0, 0);
    incoming.visible = true;

    if (outgoing && outgoing !== incoming) {
      this._stopRamp(outgoing, TULIS_OPACITY);
      outgoing.set_opacity(255);
      outgoing.set_translation(0, 0, 0);
      outgoing.visible = true;
      // Row baru harus di ATAS row lama; urutan anak di BinLayout mengikuti
      // urutan pembuatan, bukan urutan tampil.
      this._cardBox.set_child_above_sibling(incoming, outgoing);
    } else {
      this._cardBox.set_child_above_sibling(incoming, null);
    }

    const h = Math.max(1, this._island.height || CARD_H.telemetry);
    incoming.set_clip(0, 0, 0, h);
    this._trans = {
      content,
      incoming,
      outgoing: outgoing && outgoing !== incoming ? outgoing : null,
      dir,
      t0: monoMs(),
    };
    this._stepWipe(0);

    // Preferensi sistem "matikan animasi" harus dihormati: wipe 420 ms adalah
    // animasi, jadi mendaratkannya langsung lebih benar daripada memaksa
    // gerak.
    if (!this._animOn()) {
      this._stepWipe(1);
      this._finishWipe();
      return;
    }

    if (this._wipeTimer)
      GLib.source_remove(this._wipeTimer);
    this._wipeTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, RAMP_MS, () => {
      const tr = this._trans;
      if (!tr) {
        this._wipeTimer = 0;
        return GLib.SOURCE_REMOVE;
      }
      const p = Math.min(1, Math.max(0, (monoMs() - tr.t0) / WIPE_MS));
      this._stepWipe(p);
      if (p >= 1) {
        this._wipeTimer = 0;
        this._finishWipe();
        return GLib.SOURCE_REMOVE;
      }
      return GLib.SOURCE_CONTINUE;
    });
  }

  _stepWipe(p) {
    const tr = this._trans;
    if (!tr || !this._island)
      return;
    // Smoothstep: tepi masuk dan berhenti dengan lembut. Linear terbaca seperti
    // gambar yang digeser, bukan transisi.
    const e = p * p * (3 - 2 * p);
    const w = Math.max(1, this._island.width || CARD_W.telemetry);
    const h = Math.max(1, this._island.height || CARD_H.telemetry);
    // Tepi mulai setengah satuan lead di luar kiri dan berakhir setengah satuan
    // di luar kanan, jadi isinya benar-benar masuk dan keluar, bukan muncul
    // mendadak di tepi.
    const edge = -WIPE_LEAD / 2 + e * (w + WIPE_LEAD);
    const reveal = Math.max(0, Math.min(w, edge));
    // Kedua row di-clip, bukan hanya yang masuk. Row kartu transparan, jadi row
    // lama yang dibiarkan utuh menembus di area yang sudah ter-reveal: tombol
    // MODE/RESET kartu timer masih terbaca di atas kartu telemetri. Dengan dua
    // clip yang bertemu tepat di tepi, tidak ada piksel yang tumpang tindih.
    if (tr.dir < 0) {
      const cut = Math.round(w - reveal);
      tr.incoming.set_clip(cut, 0, w - cut, h);
      if (tr.outgoing)
        tr.outgoing.set_clip(0, 0, cut, h);
    } else {
      const cut = Math.round(reveal);
      tr.incoming.set_clip(0, 0, cut, h);
      if (tr.outgoing)
        tr.outgoing.set_clip(cut, 0, w - cut, h);
    }
    if (this._opt.fxProbe) {
      const cl = tr.incoming.get_clip();
      const co = tr.outgoing ? tr.outgoing.get_clip() : null;
      const o = tr.outgoing;
      log(`wipe p=${p.toFixed(2)} edge=${Math.round(edge)} in=${cl ? `${cl[0]},${cl[2]}` : 'none'} out=${co ? `${co[0]},${co[2]}` : 'none'} outvis=${o ? o.visible : '-'} outop=${o ? o.opacity : '-'} outpos=${o ? o.get_position() : '-'} outw=${o ? o.width : '-'} inw=${tr.incoming.width}`);
    }
  }

  _finishWipe() {
    if (this._wipeTimer) {
      GLib.source_remove(this._wipeTimer);
      this._wipeTimer = 0;
    }
    const tr = this._trans;
    this._trans = null;
    if (!tr)
      return;
    const {incoming, outgoing} = tr;
    if (incoming) {
      try {
        incoming.remove_clip();
      } catch (e) {
        // Actor yang sudah dilepas bukan alasan melempar saat pembongkaran.
      }
      incoming.set_opacity(255);
      incoming.set_translation(0, 0, 0);
    }
    if (outgoing && outgoing !== incoming) {
      try {
        outgoing.remove_clip();
      } catch (e) {
        // idem: actor yang sudah dilepas bukan alasan melempar.
      }
      outgoing.visible = false;
      outgoing.set_opacity(255);
      outgoing.set_translation(0, 0, 0);
    }
  }

  // gnome-shell mematikan animasinya sendiri saat renderer-nya software
  // (llvmpipe di rig Xephyr), dan itu bukan preferensi user. Yang dibaca di
  // sini preferensi aslinya, supaya rig tetap bisa menguji transisi sementara
  // user yang memang mematikan animasi tidak dipaksa melihatnya.
  _animOn() {
    try {
      this._iface ??= new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
      return this._iface.get_boolean('enable-animations');
    } catch (e) {
      return true;
    }
  }

  // ------------------------------------------------------------ rev strip
  //
  // Dibangun malas: impor modulnya baru terjadi saat kartu telemetri pertama
  // kali dibuka, dan hanya di mode full. Di mode off/subtle tidak ada satu pun
  // timer atau GLSL yang ikut dimuat.
  _buildRev() {
    if (this._rev || this._revPending)
      return;
    if (this._opt.fxMode !== 'full')
      return;

    this._revPending = true;
    const gen = this._fxGen;
    Promise.all([
      import('./src/fx/Stage.js'),
      import('./src/fx/presets/revstrip.js'),
    ]).then(([{Stage}, {revstrip: preset}]) => {
      if (gen !== this._fxGen)
        return;
      this._revPending = false;
      if (this._dead || this._rev)
        return;

      const stage = new Stage({
        id: preset.id,
        width: REV_W,
        height: REV_H,
        preset,
        fps: this._opt.fxFps,
      });
      if (!stage.ready) {
        stage.destroy();
        log('noir-island: rev strip tidak tersedia di shell ini');
        return;
      }

      this._rev = stage;
      // add_child, bukan set_child: _revSlot adalah St.Widget biasa (Clutter 14
      // tidak punya set_child pada St.Widget — hanya St.Bin). Sebelum ini
      // dipanggil, constructor melempar "set_child is not a function" dan strip
      // mati tanpa pernah terlihat.
      if (this._revSlot)
        this._revSlot.add_child(stage.widget);
      this._syncRev();
      log(`noir-island: rev strip siap (${stage.backend})`);
    }).catch(e => {
      if (gen === this._fxGen)
        this._revPending = false;
      log(`noir-island: rev strip dilewati: ${e.message}`);
    });
  }

  _syncRev() {
    if (this._revSlot)
      this._revSlot.visible = this._opt.fxMode === 'full';

    if (!this._rev) {
      // Syarat bangun sama dengan syarat tampil: kalau tidak akan terlihat,
      // tidak ada gunanya membangun timer 30 fps.
      if (this._telemetryRow?.visible && !this._fullscreen)
        this._buildRev();
      return;
    }

    // Syarat mode ikut diperiksa di sini, bukan hanya saat membangun: strip
    // yang sudah hidup dari mode full tidak boleh bertahan setelah user
    // menurunkannya ke subtle — kill-switch yang tidak mematikan apa pun
    // lebih buruk daripada tidak ada kill-switch.
    const on = this._opt.fxMode === 'full' &&
      !!this._telemetryRow?.visible && !this._fullscreen && !this._stowed;
    if (!on) {
      this._rev.setVisible(false);
      return;
    }

    this._pushRev();
    this._rev.setVisible(true);
  }

  _pushRev() {
    if (!this._rev)
      return;
    this._rev.setUniform('uRpm', (this._cpuUsage || 0) / 100);
    this._rev.setUniform('uHot', (this._cpuTemp ?? 0) >= REV_HOT_C ? 1 : 0);
    this._rev.setEnergy((this._cpuUsage || 0) / 100);
  }

  // ---------------------------------------------------------- takometer 3D
  //
  // Takometer memakai kotak ikon 40 px di kartu Chrono, bukan slot baru: kolom
  // instrumen sudah dipatok 208 px (ban 40 + strip 150 + spacing) dan menambah
  // slot di situ akan menggeser hairline semua kartu. Ikon jam di tile itu
  // dekoratif — waktunya tetap terbaca sebagai angka besar — jadi di mode full
  // dia diganti dial analog, dan dikembalikan saat efek dimatikan.
  _buildTacho() {
    if (this._tacho || this._tachoPending)
      return;
    if (this._opt.fxMode !== 'full')
      return;

    this._tachoPending = true;
    const gen = this._fxGen;
    Promise.all([
      import('./src/fx/Stage.js'),
      import('./src/fx/presets/tacho.js'),
    ]).then(([{Stage}, {tacho: preset}]) => {
      if (gen !== this._fxGen)
        return;
      this._tachoPending = false;
      if (this._dead || this._tacho || !this._timerTile)
        return;

      const stage = new Stage({
        id: preset.id,
        width: FX_PX,
        height: FX_PX,
        preset,
        fps: this._opt.fxFps,
      });
      if (!stage.ready) {
        stage.destroy();
        log('noir-island: takometer 3D tidak tersedia di shell ini');
        return;
      }

      this._tacho = stage;
      this._syncTacho();
      log(`noir-island: takometer 3D siap (${stage.backend})`);
    }).catch(e => {
      if (gen === this._fxGen)
        this._tachoPending = false;
      log(`noir-island: takometer dilewati: ${e.message}`);
    });
  }

  _pushTacho() {
    if (!this._tacho)
      return;
    this._tacho.setUniform('uRpm', (this._cpuUsage || 0) / 100);
    this._tacho.setUniform('uHot', (this._cpuTemp ?? 0) >= REV_HOT_C ? 1 : 0);
    this._tacho.setEnergy((this._cpuUsage || 0) / 100);
  }

  _syncTacho() {
    if (!this._tachoSlot || !this._tachoSlot.get_stage() || !this._tachoSlot.visible)
      return;

    const on = this._opt.fxMode === 'full' &&
      !!this._timerRow?.visible && !this._fullscreen && !this._stowed;

    if (!this._tacho) {
      // Syarat bangun = syarat tampil: dial yang tidak akan terlihat tidak
      // perlu timer 30 fps.
      if (on)
        this._buildTacho();
      return;
    }

    // St.Bin hanya punya satu anak, jadi ikon jam dan dial bergantian memakai
    // tile yang sama. _tachoOwnsTile mencegah set_child berulang tiap tick.
    if (on && !this._tachoOwnsTile) {
      if (this._timerTile.get_child() === this._tacho.widget)
        this._tachoOwnsTile = true;
      else {
        this._timerTile.set_child(this._tacho.widget);
        this._tachoOwnsTile = true;
      }
    } else if (!on && this._tachoOwnsTile) {
      this._tacho.setVisible(false);
      if (this._timerTile.get_child() === this._tacho.widget)
        this._timerTile.set_child(this._timerIcon);
      this._tachoOwnsTile = false;
      return;
    }

    if (this._tachoOwnsTile) {
      this._tacho.setVisible(true);
      this._pushTacho();
    }
  }

  // ---------------------------------------------------------------- DRS 3D
  //
  // Sayap belakang menempati slotnya sendiri di ujung kanan kolom instrumen
  // kartu telemetri. Bedanya dengan ban dan strip: dia tidak membawa bacaan
  // angka apa pun, jadi yang dipetakan ke geometri hanya beban CPU — flap
  // makin datar saat beban naik.
  _buildDrs() {
    if (this._drs || this._drsPending)
      return;
    if (this._opt.fxMode !== 'full')
      return;

    this._drsPending = true;
    const gen = this._fxGen;
    Promise.all([
      import('./src/fx/Stage.js'),
      import('./src/fx/presets/drs.js'),
    ]).then(([{Stage}, {drs: preset}]) => {
      if (gen !== this._fxGen)
        return;
      this._drsPending = false;
      if (this._dead || this._drs || !this._drsSlot)
        return;

      const stage = new Stage({
        id: preset.id,
        width: FX_PX,
        height: FX_PX,
        preset,
        fps: this._opt.fxFps,
      });
      if (!stage.ready) {
        stage.destroy();
        log('noir-island: sayap DRS 3D tidak tersedia di shell ini');
        return;
      }

      this._drs = stage;
      this._drsSlot.add_child(stage.widget);
      this._syncDrs();
      log(`noir-island: sayap DRS 3D siap (${stage.backend})`);
    }).catch(e => {
      if (gen === this._fxGen)
        this._drsPending = false;
      log(`noir-island: sayap DRS dilewati: ${e.message}`);
    });
  }

  _pushDrs() {
    if (!this._drs)
      return;
    this._drs.setEnergy((this._cpuUsage || 0) / 100);
  }

  _syncDrs() {
    if (!this._drsSlot || !this._drsSlot.get_stage() || !this._drsSlot.visible)
      return;

    const on = this._opt.fxMode === 'full' &&
      !!this._telemetryRow?.visible && !this._fullscreen && !this._stowed;

    if (!this._drs) {
      if (on)
        this._buildDrs();
      return;
    }
    if (this._drsSlot)
      this._drsSlot.visible = this._opt.fxMode === 'full';
    this._drs.setVisible(on);
    if (on)
      this._pushDrs();
  }

  // ------------------------------------------------------------- gantry 3D
  //
  // Gantry startlight menggantikan ikon perisai di kartu Ignition. Datanya
  // bukan angka: yang dipetakan ke geometri hanya status mesin. Stage
  // menspring uEnergy 0→1, dan tiap lampu di shader punya ambang sendiri,
  // jadi menyalanya berurutan tanpa timer tambahan di sisi JS.
  _buildGantry() {
    if (this._gantry || this._gantryPending)
      return;
    if (this._opt.fxMode !== 'full')
      return;

    this._gantryPending = true;
    const gen = this._fxGen;
    Promise.all([
      import('./src/fx/Stage.js'),
      import('./src/fx/presets/gantry.js'),
    ]).then(([{Stage}, {gantry: preset}]) => {
      if (gen !== this._fxGen)
        return;
      this._gantryPending = false;
      if (this._dead || this._gantry || !this._igniteTile)
        return;

      const stage = new Stage({
        id: preset.id,
        width: FX_PX,
        height: FX_PX,
        preset,
        fps: this._opt.fxFps,
      });
      if (!stage.ready) {
        stage.destroy();
        log('noir-island: gantry 3D tidak tersedia di shell ini');
        return;
      }

      this._gantry = stage;
      this._syncGantry();
      log(`noir-island: gantry startlight 3D siap (${stage.backend})`);
    }).catch(e => {
      if (gen === this._fxGen)
        this._gantryPending = false;
      log(`noir-island: gantry dilewati: ${e.message}`);
    });
  }

  _pushGantry() {
    if (!this._gantry)
      return;
    this._gantry.setEnergy(this._igniteState === 'IGNITED' ? 1 : 0);
  }

  _syncGantry() {
    if (!this._gantrySlot || !this._gantrySlot.get_stage() || !this._gantrySlot.visible)
      return;

    const on = this._opt.fxMode === 'full' &&
      !!this._ignitionRow?.visible && !this._fullscreen && !this._stowed;

    if (!this._gantry) {
      // Sama seperti takometer: gantry yang tidak terlihat tidak perlu timer.
      if (on)
        this._buildGantry();
      return;
    }

    // _igniteTile adalah St.Bin; ikon perisai dan gantry bergantian memakai
    // tile yang sama, dan _gantryOwnsTile mencegah set_child tiap tick.
    // Kelas --fx mematikan latar giallo tile: gantry punya ruang kosong di
    // antara tiang, jadi warna kartu di belakangnya akan ikut terlihat.
    if (on && !this._gantryOwnsTile) {
      this._igniteTile.set_child(this._gantry.widget);
      this._igniteTile.add_style_class_name('noir-island-ignite-tile--fx');
      this._gantryOwnsTile = true;
    } else if (!on && this._gantryOwnsTile) {
      this._gantry.setVisible(false);
      if (this._igniteTile.get_child() === this._gantry.widget)
        this._igniteTile.set_child(this._igniteIcon);
      this._igniteTile.remove_style_class_name('noir-island-ignite-tile--fx');
      this._gantryOwnsTile = false;
      return;
    }

    if (this._gantryOwnsTile) {
      this._gantry.setVisible(true);
      this._pushGantry();
    }
  }

  // ------------------------------------------------------------- ban 3D
  //
  // Roda hidup DI DALAM kartu (anak dari slot), bukan chrome. Karena itu dia
  // tidak perlu ditempatkan sendiri: layout kartu yang mengurus posisinya, dan
  // dia ikut tergeser bersama morph tanpa satu baris kode tambahan.
  _buildTyre() {
    if (this._tyre || this._tyrePending)
      return;
    // Ban adalah satu-satunya objek yang berada DI DALAM kartu, jadi dia juga
    // hidup di mode subtle. Strip rev dan Cavallino tetap butuh full.
    if (this._opt.fxMode === 'off')
      return;

    this._tyrePending = true;
    const gen = this._fxGen;
    // fxProbe = jalur diagnosa: slot 40 px itu dipakai untuk menguji preset
    // baru di kartu aslinya tanpa mengubah tampilan normal. Ban dan tuas punya
    // ukuran slot yang sama, jadi substitusinya cuma soal import.
    const lever = this._opt.fxProbe === true;
    Promise.all([
      import('./src/fx/Stage.js'),
      import(lever ? './src/fx/presets/lever.js' : './src/fx/presets/tyre.js'),
    ]).then(([{Stage}, mod]) => {
      const preset = lever ? mod.lever : mod.tyre;
      if (gen !== this._fxGen)
        return;
      this._tyrePending = false;
      if (this._dead || this._tyre || !this._tyreSlot)
        return;

      const stage = new Stage({
        id: preset.id,
        width: TYRE_PX,
        height: TYRE_PX,
        preset,
        fps: this._opt.fxFps,
      });
      if (!stage.ready) {
        stage.destroy();
        log(`noir-island: ${preset.id} 3D tidak tersedia di shell ini`);
        return;
      }

      // Sudut putar diintegrasikan per frame, bukan dihitung dari uTime:
      // kecepatan yang berubah membuat sudut berbasis uTime melompat.
      if (preset.id === 'tyre') {
        stage.onFrame = dt => {
          this._tyreSpin = (this._tyreSpin + dt * (0.5 + this._tyreLoad * 9.0))
            % (Math.PI * 2);
          stage.setUniform('uSpin', this._tyreSpin);
        };
      }

      this._tyre = stage;
      this._tyreIsLever = lever;
      this._tyreSlot.add_child(stage.widget);
      this._pushTyre();
      this._syncTyre();
      log(`noir-island: ${preset.id} 3D siap (${stage.backend})`);
    }).catch(e => {
      if (gen === this._fxGen)
        this._tyrePending = false;
      log(`noir-island: ban 3D dilewati: ${e.message}`);
    });
  }

  _pushTyre() {
    if (!this._tyre)
      return;
    // Inti tersibuk, bukan rata-rata: satu inti yang mentok adalah yang
    // benar-benar menaikkan suhu paket.
    const cores = this._cores;
    const load = cores && cores.length
      ? Math.max(...cores)
      : (this._cpuUsage || 0);
    this._tyreLoad = Math.min(1, load / 100);
    this._tyre.setUniform('uLoad', this._tyreLoad);
    this._tyre.setUniform('uTemp', this._cpuTemp ?? 0);
    // Tuas tidak punya uLoad/uTemp: kanal geraknya adalah miring, dan Stage
    // smoothing-nya lewat uEnergy.
    if (this._tyreIsLever)
      this._tyre.setEnergy(this._tyreLoad);
  }

  _syncTyre() {
    if (!this._tyreSlot || !this._tyreSlot.get_stage() || !this._tyreSlot.visible)
      return;

    if (!this._tyre) {
      if (this._telemetryRow?.visible && !this._fullscreen)
        this._buildTyre();
      return;
    }
    const on = !!this._telemetryRow?.visible && !this._fullscreen && !this._stowed;
    this._tyre.setVisible(on);
  }

  _destroyFx() {
    this._fxGen++;

    this._finishWipe();

    if (this._rev) {
      this._rev.destroy();
      this._rev = null;
    }
    this._revPending = false;

    if (this._tyre) {
      // destroy() melepas widget dari slot sekaligus mematikan timer frame.
      // Timer yang tertinggal di sini akan terus memanggil queue_repaint pada
      // efek yang sudah dilepas.
      this._tyre.destroy();
      this._tyre = null;
    }
    this._tyrePending = false;

    if (this._tacho) {
      // Kembalikan ikon jam sebelum dial dilepas, kalau tidak tile 40 px di
      // kartu Chrono tertinggal kosong sampai logout.
      if (this._tachoOwnsTile && this._timerTile &&
          this._timerTile.get_child() === this._tacho.widget)
        this._timerTile.set_child(this._timerIcon);
      this._tachoOwnsTile = false;
      this._tacho.destroy();
      this._tacho = null;
    }
    this._tachoPending = false;

    if (this._drs) {
      this._drs.destroy();
      this._drs = null;
    }
    this._drsPending = false;

    if (this._gantry) {
      // Kembalikan ikon perisai sebelum gantry dilepas, kalau tidak tile 40 px
      // di kartu Ignition tertinggal kosong sampai logout.
      if (this._gantryOwnsTile && this._igniteTile &&
          this._igniteTile.get_child() === this._gantry.widget)
        this._igniteTile.set_child(this._igniteIcon);
      if (this._igniteTile)
        this._igniteTile.remove_style_class_name('noir-island-ignite-tile--fx');
      this._gantryOwnsTile = false;
      this._gantry.destroy();
      this._gantry = null;
    }
    this._gantryPending = false;

    this._fxPending = false;
    if (this._fx) {
      this._fx.destroy();
      this._fx = null;
      this._fxProbe = false;
      this._fxPulseUntil = 0;
    }
    // Badge yang dibongkar tidak boleh meninggalkan kotak jam kosong: angka
    // pill mengambil alih kotaknya lagi.
    this._syncLogo();
  }

  _place(animate = false, mode = Clutter.AnimationMode.EASE_OUT_BACK) {
    if (!this._monitor() || !this._island)
      return;
    const w = this._island.width || PILL_W;
    const [x, y] = this._anchor(w);
    if (animate) {
      this._island.ease({
        x,
        y,
        duration: ANIM_MS,
        mode,
      });
    } else {
      this._island.set_position(x, y);
    }
    if (this._railLeft && this._railRight) {
      if (this._stowed || !this._island.visible)
        this._syncHorizonRail(0, 0);
      else
        this._syncHorizonRail(w, x, this._island.height || PEEK_H);
    }
  }

  _buildNotchWings() {
    this._notchContour = new St.DrawingArea({
      style_class: 'noir-island-contour',
      visible: false,
    });
    this._notchContour.connect('repaint', (area) => {
      const cr = area.get_context();
      const R = 14;
      const w = Math.max(10, Math.round(this._contourW || this._island?.width || PILL_W));
      const h = Math.max(R, Math.round(this._contourH || this._island?.height || PEEK_H));
      const Rc = h > 48 ? 28 : (this._hudOpen ? 14 : 26);
      const H = (h - 0.5) - 0.5;
      const yWingEnd = R;
      const yCornerStart = (h - 0.5) - Rc;

      if (yCornerStart >= yWingEnd) {
        // Mode terpisah (expanded card: h >= 48)
        // 1. Fill unified card body in solid black
        cr.moveTo(0, 0);
        cr.lineTo(2 * R + w, 0);
        cr.arcNegative(2 * R + w, R, R, -Math.PI / 2, -Math.PI);
        cr.lineTo(R + w, yCornerStart);
        cr.arc(R + w - Rc, yCornerStart, Rc, 0, Math.PI / 2);
        cr.lineTo(R + Rc, h);
        cr.arc(R + Rc, yCornerStart, Rc, Math.PI / 2, Math.PI);
        cr.lineTo(R, yWingEnd);
        cr.arcNegative(0, R, R, 0, -Math.PI / 2);
        cr.closePath();
        cr.setSourceRGBA(0, 0, 0, 1.0);
        cr.fill();

        // 2. Continuous Ferrari Red contour:
        cr.arc(0, R, R - 0.5, -Math.PI / 2, 0);
        cr.lineTo(R - 0.5, yCornerStart);
        cr.arcNegative(R - 0.5 + Rc, yCornerStart, Rc, Math.PI, Math.PI / 2);
        cr.lineTo(R + w - 0.5 - Rc, h - 0.5);
        cr.arcNegative(R + w - 0.5 - Rc, yCornerStart, Rc, Math.PI / 2, 0);
        cr.lineTo(R + w - 0.5, yWingEnd);
        cr.arc(2 * R + w - 1.0, R, R - 0.5, -Math.PI, -Math.PI / 2);
        cr.lineTo(2 * R + w, 0.5);
      } else {
        // Mode S-Curve kontinu (pill mode: h < 48)
        const DeltaX = (R - 0.5) + Rc;
        const S = (DeltaX * DeltaX + H * H) / (2 * H);
        const Rw = S - Rc;
        const Yw = Rw + 0.5;
        const Yc = (h - 0.5) - Rc;

        const Xcl = DeltaX;
        const Xcr = (R - 0.5) + w + (R - 0.5) - DeltaX;
        const Xwr = (R - 0.5) + w + (R - 0.5);

        const alphaL = Math.atan2(Yw - Yc, -DeltaX);
        const betaL = alphaL > 0 ? alphaL - Math.PI : alphaL + Math.PI;
        const alphaR = Math.atan2(Yw - Yc, DeltaX);
        const betaR = alphaR - Math.PI;

        const XiL = Xcl + Rc * Math.cos(alphaL);
        const YiL = Yc + Rc * Math.sin(alphaL);
        const XiR = Xcr + Rc * Math.cos(alphaR);
        const YiR = Yc + Rc * Math.sin(alphaR);

        // 1. Fill unified notch body in solid black
        cr.moveTo(0, 0);
        cr.lineTo(2 * R + w, 0);
        cr.lineTo(2 * R + w, 0.5);
        cr.arcNegative(Xwr, Yw, Rw, -Math.PI / 2, betaR);
        cr.arc(Xcr, Yc, Rc, alphaR, Math.PI / 2);
        cr.lineTo(Xcl, h - 0.5);
        cr.arc(Xcl, Yc, Rc, Math.PI / 2, alphaL);
        cr.arcNegative(0, Yw, Rw, betaL, -Math.PI / 2);
        cr.closePath();
        cr.setSourceRGBA(0, 0, 0, 1.0);
        cr.fill();

        // 2. Continuous Ferrari Red contour:
        cr.arc(0, Yw, Rw, -Math.PI / 2, betaL);
        cr.arcNegative(Xcl, Yc, Rc, alphaL, Math.PI / 2);
        cr.lineTo(Xcr, h - 0.5);
        cr.arcNegative(Xcr, Yc, Rc, Math.PI / 2, alphaR);
        cr.arc(Xwr, Yw, Rw, betaR, -Math.PI / 2);
        cr.lineTo(2 * R + w, 0.5);
      }

      // Signature Ferrari Rosso outer contour
      cr.setSourceRGBA(0.855, 0.161, 0.110, 1.0); // #da291c
      cr.setLineWidth(1.2);
      cr.stroke();

      cr.$dispose();
    });

    Main.layoutManager.addChrome(this._notchContour, {affectsInputRegion: false, trackFullscreen: true});
  }

  _syncNotchWings(w, x, h) {
    if (!this._notchContour)
      return;
    if (this._stowed || this._fullscreen || !this._island?.visible || w <= 0) {
      this._notchContour.visible = false;
      return;
    }
    const R = 14;
    const mon = this._monitor();
    if (!mon) return;
    const y = Math.round(mon.y + (Main.panel.height || 0));
    const curH = Math.round(h || this._island?.height || PEEK_H);
    this._contourW = w;
    this._contourH = curH;
    this._notchContour.set_position(Math.round(x - R), y);
    this._notchContour.set_size(Math.round(w + 2 * R), Math.round(curH + 2));
    this._notchContour.visible = true;
    this._notchContour.queue_repaint();
  }

  _syncHorizonRail(w, x, h) {
    this._syncNotchWings(w, x, h);
    const mon = this._monitor();
    if (!mon || !this._railLeft || !this._railRight)
      return;
    const panelH = Math.round(Main.panel.height || 0);
    const y = Math.round(mon.y + panelH);
    const railH = 1;

    if (this._fullscreen) {
      this._railLeft.visible = false;
      this._railRight.visible = false;
      return;
    }

    if (this._stowed || !this._island?.visible || w <= 0) {
      // Island sedang stowed / terlipat / tidak visible: garis merah utuh 100% selebar monitor
      this._railLeft.set_position(mon.x, y);
      this._railLeft.set_size(mon.width, railH);
      this._railLeft.visible = true;
      this._railRight.visible = false;
      return;
    }

    const R = 14;
    // Island aktif: pisahkan sayap kiri dan kanan mengikuti posisi sayap notch
    const leftW = Math.max(0, (x - R) - mon.x);
    const rightX = Math.round(x + w + R);
    const rightW = Math.max(0, (mon.x + mon.width) - rightX);

    this._railLeft.set_position(mon.x, y);
    this._railLeft.set_size(leftW, railH);
    this._railLeft.visible = leftW > 0;

    this._railRight.set_position(rightX, y);
    this._railRight.set_size(rightW, railH);
    this._railRight.visible = rightW > 0;
  }

  // Lebar card bergantung pada monitor, tingginya pada posisi panel. Keduanya
  // tidak ikut tersimpan di signature, jadi perubahan tata letak memaksa render
  // berikutnya menghitung morph ulang, bukan cuma memindah actor di tempat lama.
  _relayout() {
    this._sig = null;
    this._shape = '';
    this._place();
    this._render();
  }

  // Satu sakelar untuk seluruh konsekuensi "island sedang tampil": siapa yang
  // boleh merebut klik dan apakah key line rosso menyala. Jam panel BUKAN bagian
  // dari keputusan ini — dia baru dimakan mulai level peek/card, lihat _setClock.
  _setActive(on) {
    if (this._active === on || !this._island)
      return;
    this._active = on;
    // Input region chrome ditentukan saat actor dipasang, jadi bentuknya diganti
    // dengan pasang-ulang.
    Main.layoutManager.removeChrome(this._island);
    Main.layoutManager.addChrome(this._island, {affectsInputRegion: on, trackFullscreen: true});
    this._island.set_reactive(on);
    this._place();
    if (on)
      this._island.add_style_class_name('noir-island--live');
    else
      this._island.remove_style_class_name('noir-island--live');
  }

  // Jam panel hanya boleh dikembalikan kalau KITA yang menyembunyikannya: Just
  // Perfection menulis actor yang sama, dan show() buta akan memaksa tampil jam
  // yang memang dimatikan user di sana.
  //
  // Yang menyembunyikannya adalah LEVEL, bukan sekadar "island sedang tampil".
  // Pill tingginya 34 px dan menggantung di bawah panel, jadi dia tidak pernah
  // bisa membaca sebagai pengganti jam; melepaskan jam panel demi pill terbukti
  // menyisakan tengah panel yang kosong. Jam baru dimakan begitu island naik ke
  // peek/card dan isinya memang setingkat jam panel.
  _setClock(show) {
    const clock = Main.panel?.statusArea?.dateMenu?.container;
    if (!clock)
      return;
    if (show) {
      if (!this._clockHiddenByUs)
        return;
      this._clockHiddenByUs = false;
      clock.show();
    } else if (!this._clockHiddenByUs) {
      this._clockHiddenByUs = true;
      clock.hide();
    }
  }

  // Banner shell dan kartu island adalah dua wajah dari satu notifikasi. Selama
  // island sanggup menampilkannya, banner diblok lewat knob resmi shell sendiri —
  // MessageTray.bannerBlocked, setter publik yang dipakai panel.js:972 untuk menu
  // yang searah banner — bukan dengan menyembunyikan actor diam-diam. Begitu
  // island kalah (fullscreen atau DND) banner kembali seperti semula.
  _syncBannerBlock() {
    // Sesudah disable(), flag bukan milik kita lagi.
    if (this._dead)
      return;
    // panel.js menulis flag yang sama buta saat menu dibuka/ditutup; selama ada
    // menu terbuka keputusan bukan kita yang boleh menang.
    if (Main.panel.menuManager?.activeMenu)
      return;
    this._blockBanner(!this._fullscreen && !this._dndOff());
  }

  // Setter-nya sendiri idempoten (bandingkan lalu pulang), jadi memanggil ini
  // tiap tick tidak memicu _updateState() berulang.
  _blockBanner(on) {
    if (Main.messageTray)
      Main.messageTray.bannerBlocked = on;
  }

  // Hover diuji per poll, tidak pernah lewat sinyal: captured-event MOTION di
  // X11 tidak terkirim ke stage saat klien memegang pointer grab, dan track-input
  // tidak tersedia di Wayland.
  _pollHover() {
    if (this._fullscreen) {
      if (this._hoverOn) {
        this._hoverOn = false;
        this._hoverIn = 0;
        this._hoverOut = 0;
      }
      return;
    }
    const mon = this._monitor();
    if (!mon || !this._island)
      return;
    const [x, y] = global.get_pointer();
    const now = monoMs();
    if (this._lastPointerTime > 0 && now > this._lastPointerTime) {
      const dt = (now - this._lastPointerTime) / 1000;
      if (dt > 0.05) {
        const vx = (x - this._lastPointerX) / dt;
        const vy = (y - this._lastPointerY) / dt;
        const targetGx = Math.max(-12, Math.min(12, vx * 0.008));
        const targetGy = Math.max(-12, Math.min(12, vy * 0.008));
        this._gForceX = this._gForceX * 0.7 + targetGx * 0.3;
        this._gForceY = this._gForceY * 0.7 + targetGy * 0.3;
        if (this._gForceDot)
          this._gForceDot.set_translation(Math.round(this._gForceX), Math.round(this._gForceY), 0);
      }
    }
    this._lastPointerX = x;
    this._lastPointerY = y;
    this._lastPointerTime = now;
    const bawah = mon.y + (Main.panel.height || 0);
    // Sumbu hover = sumbu tempat island benar-benar digambar, bukan tengah
    // monitor: kalau dua hal ini beda, zona bangun meleset dari bentuk yang
    // baru saja dilihat pointer.
    const dx = Math.abs(x - this._clockCenter());
    const dekat = y >= mon.y && y <= bawah + HOVER_IN_Y && dx <= HOVER_IN_X;
    const jauh = y > bawah + HOVER_OUT_Y || dx > HOVER_OUT_X;
    if (this._hoverOn) {
      this._hoverIn = 0;
      if (!jauh) {
        this._hoverOut = 0;
        return;
      }
      if (++this._hoverOut < HOVER_OUT_POLLS)
        return;
      this._hoverOut = 0;
      this._hoverOn = false;
      // Pointer pergi = mulai hitung mundur tidur di sini; selama dia masih di
      // sekitar island, _awake() menahan card tanpa perlu jam diperpanjang.
      this._wake();
      this._render();
      // Card notif dan card yang dibuka lewat klik tidak ditopang hover, jadi
      // mereka tetap bangun. Hanya pill yang boleh meleleh sekarang juga, tanpa
      // menunggu grace: hover yang pergi adalah keputusan user, bukan fluktuasi.
      if (!this._level)
        this._stow();
      return;
    }
    this._hoverOut = 0;
    if (!dekat) {
      this._hoverIn = 0;
      return;
    }
    if (++this._hoverIn < HOVER_IN_POLLS)
      return;
    this._hoverIn = 0;
    this._hoverOn = true;
    this._render();
  }

  // Lebar dan tinggi dipatok per (level, content), hanya dipangkas kalau
  // monitornya sempit. Isi tidak boleh menentukan lebar: itu yang membuat morph
  // terasa sebagai kedip (156 -> 489 px tiap ganti trek, run baseline rig) dan
  // membuat ellipsis tidak pernah bekerja, karena actor selalu selebar teksnya.
  _capFor(level, content) {
    const want = level === 'hud' ? HUD_W
      : level === 'card' ? (CARD_W[content] ?? MEDIA_W)
      : (LEVEL_W[level] ?? PILL_W);
    const mon = this._monitor();
    if (!mon || !Number.isFinite(mon.width))
      return want;
    return Math.max(MIN_W, Math.min(want, Math.round(mon.width * 0.6)));
  }

  _heightFor(level, content) {
    if (level === 'hud')
      return HUD_H;
    if (level !== 'card')
      return PILL_H;
    if (content === 'notif' && this._notifRow) {
      const [, naturalH] = this._notifRow.get_preferred_height(this._capFor(level, content));
      if (naturalH > 0)
        return Math.max(NOTIF_H, Math.round(naturalH + 12));
    }
    const targetRow = this._rowFor(content);
    if (targetRow) {
      const [, naturalH] = targetRow.get_preferred_height(this._capFor(level, content));
      if (naturalH > 0) {
        const tabsH = (this._pillTabs && content !== 'notif') ? 34 : 0;
        const baseH = CARD_H[content] || 176;
        return Math.max(baseH, Math.round(naturalH + tabsH + DOCK_PAD_B + 10));
      }
    }
    const val = CARD_H[content];
    if (typeof val === 'function')
      return val(content);
    return val ?? CARD_H.media;
  }

  // Level adalah efek samping dari isi, pointer, klik, dan timer peek — bukan
  // state baru. Prioritas NOTIF > MEDIA > IDLE tetap diputuskan _decideState().
  // Card media hanya lewat klik; card notif selalu penuh karena notifikasi
  // adalah interupsi yang membawa tombolnya sendiri. Null = tidak ada yang boleh tampil.
  _levelFor(content) {
    if (content === 'notif')
      return 'card';
    if (this._fullscreen)
      return null;
    if (content === 'media') {
      const bangun = this._awake();
      if (this._cardOpen && bangun)
        return 'card';
      if (bangun && monoMs() < this._peekUntil)
        return 'peek';
      // Pill media tidak lagi bersyarat pointer: yang dijeda harus tetap bisa
      // diklik — tapi hanya selama island masih bangun. Jam idle yang jatuh
      // membuat pill ikut tidur; pointer yang datang lagi mengumpulkannya.
      if (this._opt.persistentPill && bangun)
        return 'pill';
      return this._hoverOn ? 'pill' : null;
    }
    if (content === 'weather' || content === 'telemetry' || content === 'agent' || content === 'timer' ||
        content === 'drop' || content === 'clip' || content === 'cmd' || content === 'radio' ||
        content === 'radar' || content === 'ignition') {
      const bangun = this._awake();
      return (this._cardOpen && bangun) ? 'card' : (this._hoverOn ? 'pill' : null);
    }
    if (content === 'idle') {
      const bangun = this._awake();
      if (this._cardOpen && bangun)
        return 'card';
    }
    return this._hoverOn || this._privacy() ? 'pill' : null;
  }

  // Ada aksi baru = island boleh menempel lagi `idle-hide-ms`. Hitung mundurnya
  // dimulai dari sekarang, bukan dari sisa jam sebelumnya, supaya pointer yang
  // mondar-mandir di dekat panel tidak pernah kehabisan jatah.
  _wake() {
    if (!this._opt.idleHide)
      return;
    this._wakeUntil = monoMs() + this._opt.idleHide;
  }

  // idleHide = 0 berarti tidak pernah tidur: pill persisten seperti sebelumnya.
  _awake() {
    return !this._opt.idleHide || this._hoverOn || monoMs() < this._wakeUntil;
  }

  // Isi = sesuatu yang boleh tampil (aturan ada di _decideState) plus notifikasi
  // yang masih mengantre, karena pill +N menahan jejaknya, plus pointer yang
  // sedang berdiri dekat panel: tanpa clause terakhir, grace _tick() akan
  // menidurkan pill jam di tengah hover. Clause privacy adalah pengecualian
  // sadar atas doktrin TIER 29 — lihat _privacy().
  _hasContent(player) {
    if (this._showingActivity)
      return true;
    if (this._fullscreen)
      return this._decideState(player) === 'notif';
    return this._decideState(player) !== 'idle' || this._pending.length > 0 ||
      this._hoverOn || this._privacy();
  }

  // Mundur ke dalam panel: tinggi menyusut ke 0 sambil seluruh card memudar,
  // lalu actor dimatikan. Row-row dihapus dari layout sebelum menyusut karena
  // Clutter tidak memotong anak — teks setinggi 67 px di dalam card setinggi
  // 0 px akan mencuat ke atas, ke area panel.
  _stow() {
    if (this._stowed || !this._island)
      return;
    // Wipe yang tertinggal akan menyisakan clip di kartu yang sudah
    // disembunyikan; mendaratkannya sekarang membuat render berikutnya bersih.
    this._finishWipe();
    this._stowed = true;
    this._stowAt = 0;
    this._isMorphing = false;
    this._cardOpen = false;
    this._cardMode = null;
    // Habis tidur, render berikutnya wajib menggambar lagi walau isinya sama
    // persis: actor-nya sendiri baru saja dimatikan.
    this._sig = null;
    this._armOutside(false);
    this._setActive(false);
    this._setClock(true);
    for (const row of [this._pillRow, this._mediaRow, this._notifRow, this._weatherRow, this._telemetryRow, this._timerRow, this._dropRow, this._clipRow, this._cmdRow, this._radioRow, this._radarRow, this._ignitionRow, this._hudRow, this._progress])
      if (row) row.visible = false;
    const [x, y] = this._anchor(this._island.width);
    this._syncHorizonRail(0, 0);
    this._island.set_pivot_point(0.5, 0.0);
    this._island.ease({
      height: 0,
      x,
      y,
      opacity: 0,
      scale_y: 0.9,
      duration: STOW_MS,
      mode: Clutter.AnimationMode.EASE_OUT_CUBIC,
      onComplete: () => {
        // Bisa sudah dibatalkan _unstash sebelum animasi ini selesai.
        if (this._stowed && this._island) {
          this._island.visible = false;
          this._island.scale_y = 1.0;
        }
      },
    });
    log('noir-island: stow');
  }

  _unstash(w, h, x, y) {
    if (!this._stowed)
      return;
    this._stowed = false;
    this._stowAt = 0;
    this._isMorphing = false;
    const island = this._island;
    // Sisa transisi _stow() masih menggenggam opacity dan tinggi actor. Kalau
    // tidak dilepas, island naik dengan opacity 0: tetap teralokasi dan tetap
    // terbaca sebagai SHOWING, tapi tidak satu pun pixel-nya tampil.
    island.remove_all_transitions();
    island.visible = true;
    island.set_opacity(255);
    island.set_pivot_point(0.5, 0.0);
    island.scale_x = 1.0;
    island.scale_y = 1.0;
    island.set_size(w, h);
    island.set_position(x, y);
    this._syncHorizonRail(w, x, h);
    log('noir-island: unhide');
  }

  _animateHeight(targetH, duration = ANIM_MS, mode = null) {
    if (!this._island)
      return;
    const isExpanding = targetH > (this._island.height || PILL_H);
    const animMode = mode ?? (isExpanding
      ? Clutter.AnimationMode.EASE_OUT_BACK
      : Clutter.AnimationMode.EASE_OUT_CUBIC);
    this._island.set_pivot_point(0.5, 0.0);
    this._island.ease({
      height: targetH,
      duration,
      mode: animMode,
    });
  }

  _animateWidth(targetW, duration = ANIM_MS, mode = null) {
    if (!this._island)
      return;
    const isExpanding = targetW > (this._island.width || PILL_W);
    const animMode = mode ?? (isExpanding
      ? Clutter.AnimationMode.EASE_OUT_BACK
      : Clutter.AnimationMode.EASE_OUT_CUBIC);
    const [targetX] = this._anchor(targetW);
    this._island.set_pivot_point(0.5, 0.0);
    this._island.ease({
      width: targetW,
      x: targetX,
      duration,
      mode: animMode,
      onComplete: () => {
        if (this._island)
          this._syncHorizonRail(targetW, targetX, targetH);
      },
    });
  }

  _applySquashAndStretch(isExpanding = true) {
    if (!this._island)
      return;
    this._island.set_pivot_point(0.5, 0.0);
    if (isExpanding) {
      this._island.scale_x = 0.96;
      this._island.scale_y = 1.04;
    } else {
      this._island.scale_x = 1.03;
      this._island.scale_y = 0.97;
    }
    this._island.ease({
      scale_x: 1.0,
      scale_y: 1.0,
      duration: ANIM_MS,
      mode: isExpanding
        ? Clutter.AnimationMode.EASE_OUT_BACK
        : Clutter.AnimationMode.EASE_OUT_CUBIC,
    });
  }

  _animateTo(level, content) {
    const mon = this._monitor();
    if (!mon)
      return;
    const w = this._capFor(level, content);
    const h = this._heightFor(level, content);
    this._targetW = w;
    this._targetH = h;
    const [x, y] = this._anchor(w);
    // Geometri ikut dicetak di log morph: tanpa ini island yang teralokasi di
    // luar layar / opacity 0 tidak bisa dibedakan dari island yang tidak jalan.
    // sumbu = titik tengah seksi tanggal yang jadi acuan x, supaya rig bisa
    // membuktikan island rata di bawah jam dan bukan di tengah monitor.
    this._geo = `${w}x${h} @${x},${y} panel=${Math.round(Main.panel.height || 0)} sumbu=${this._clockCenter()}`;
    this._progW = Math.max(0, w - 2 * PROG_INSET);
    const wasStowed = this._stowed;
    this._unstash(w, h, x, y);

    const startW = this._island.width || w;
    const startH = this._island.height || h;
    const diffW = w - startW;
    const diffH = h - startH;

    if (!wasStowed && (Math.abs(diffW) > 10 || Math.abs(diffH) > 6)) {
      if (this._bloomTimerId) {
        GLib.source_remove(this._bloomTimerId);
        this._bloomTimerId = 0;
      }
      this._isMorphing = true;
      const isExpanding = diffH > 0 || (diffH === 0 && diffW > 0);
      const t0 = monoMs();
      const dur = ANIM_MS;

      this._bloomTimerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, RAMP_MS, () => {
        if (!this._island || this._dead || this._stowed) {
          this._bloomTimerId = 0;
          this._isMorphing = false;
          return GLib.SOURCE_REMOVE;
        }
        const p = Math.min(1, Math.max(0, (monoMs() - t0) / dur));
        let factor;
        if (isExpanding) {
          const c1 = 1.35;
          const c3 = c1 + 1;
          const p1 = p - 1;
          factor = p >= 1 ? 1 : 1 + c3 * p1 * p1 * p1 + c1 * p1 * p1;
        } else {
          factor = 1 - Math.pow(1 - p, 3);
        }
        const curW = Math.round(startW + diffW * factor);
        const curH = Math.round(startH + diffH * factor);
        const [curX, curY] = this._anchor(curW);
        this._island.set_size(curW, curH);
        this._island.set_position(curX, curY);
        this._syncHorizonRail(curW, curX, curH);
        const pw = Math.max(0, curW - 2 * PROG_INSET);
        this._progress.set_size(pw, PROGRESS_H);
        if (p >= 1) {
          this._bloomTimerId = 0;
          this._isMorphing = false;
          this._island.set_size(w, h);
          this._island.set_position(x, y);
          this._syncHorizonRail(w, x, h);
          this._progress.set_size(this._progW, PROGRESS_H);
          return GLib.SOURCE_REMOVE;
        }
        return GLib.SOURCE_CONTINUE;
      });
    } else {
      if (this._bloomTimerId) {
        GLib.source_remove(this._bloomTimerId);
        this._bloomTimerId = 0;
      }
      this._isMorphing = false;
      this._island.set_size(w, h);
      this._island.set_position(x, y);
      this._island.scale_x = 1.0;
      this._island.scale_y = 1.0;
      this._syncHorizonRail(w, x, h);
      this._progress.set_size(this._progW, PROGRESS_H);
    }

    this._fadeTo(level, content);
    this._setActive(true);
    this._setClock(level === 'pill');
    this._armOutside(level === 'card' && (content === 'media' || content === 'weather' || content === 'telemetry' || content === 'agent' || content === 'timer' || content === 'drop' || content === 'clip' || content === 'cmd' || content === 'radio' || content === 'radar' || content === 'ignition'));

    if (level === 'card' && this._lastLevel !== 'card') {
      this._playSfx('drs');
      if (this._drsBadge) {
        this._drsBadge.set_text('DRS OPEN');
        this._drsBadge.set_style('color: #00e676; background-color: rgba(0, 230, 118, 0.22); box-shadow: inset 0 0 0 1px rgba(0, 230, 118, 0.5);');
      }
    } else if (level !== 'card' && this._lastLevel === 'card') {
      if (this._drsBadge) {
        this._drsBadge.set_text('DRS OFF');
        this._drsBadge.set_style('color: rgba(242, 242, 242, 0.35); background-color: rgba(255, 255, 255, 0.05); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.1);');
      }
    }
    this._lastLevel = level;
  }

  // Teks yang muncul mendadak di tengah morph ukuran terlihat pop. Isi state
  // baru dinaikkan opacity-nya telat, setelah card hampir selesai melebar —
  // pola island yang tumbuh dulu baru menampilkan isinya.
  _rowFor(content) {
    switch (content) {
      case 'hud': return this._hudRow;
      case 'media': return this._mediaRow;
      case 'notif': return this._notifRow;
      case 'weather': return this._weatherRow;
      case 'telemetry': return this._telemetryRow;
      case 'agent': return this._agentsRow;
      case 'timer': return this._timerRow;
      case 'drop': return this._dropRow;
      case 'clip': return this._clipRow;
      case 'cmd': return this._cmdRow;
      case 'radio': return this._radioRow;
      case 'radar': return this._radarRow;
      case 'ignition': return this._ignitionRow;
      default: return null;
    }
  }

  _fadeTo(level, content) {
    const rows = level === 'hud' ? [this._hudRow]
      : level !== 'card' ? [this._pillRow]
      : content === 'media' ? [this._mediaRow, this._progress]
      : [this._rowFor(content)];
    for (const row of rows) {
      if (!row)
        continue;
      this._rampTo(row, TULIS_OPACITY, 255,
        {dari: 0, tunda: Math.round(ANIM_MS * 0.35), dur: FADE_MS});
    }
  }

  // Clutter.ease() tidak boleh dipakai untuk apa pun yang nilainya harus
  // mendarat. Terbukti live di sesi Wayland mesin ini: transisi yang dibuat pada
  // frame yang sama dengan perubahan ukuran actor hilang tanpa meninggalkan
  // nilai akhirnya — opacity baris tetap 0 pada t=400 ms sementara transisinya
  // sudah tidak ada, padahal ease yang sama pada actor yang sudah tenang naik ke
  // 255 (A/B: noir-AB t400 op=0 trans=false → t950 easeTANPA-delay op=255).
  // Morph island SELALU mengubah ukuran di frame itu, jadi isinya tidak pernah
  // tergambar di mesin user. Rig X11 lolos karena di sana transisinya jalan, dan
  // assertion-nya cuma menghitung pixel non-hijau: badan card sudah cukup
  // memenuhi ambang walau teksnya nol pixel.
  //
  // Yang terbukti tetap berdetak di sini hanya GLib main loop (lihat _tick), dan
  // set_opacity/set_size langsung tergambar. Jadi transisi dirakit sendiri: satu
  // timer untuk semua ramp, berhenti saat tidak ada yang tersisa.
  _rampTo(actor, tulis, target, {dari = 0, tunda = 0, dur = FADE_MS} = {}) {
    this._ramps ??= new Set();
    for (const r of this._ramps) {
      if (r.actor === actor && r.tulis === tulis) {
        this._ramps.delete(r);
        break;
      }
    }
    const r = {
      actor, tulis, awal: dari, target, dur, mulai: monoMs() + tunda,
    };
    this._ramps.add(r);
    tulis(actor, dari);
    if (!this._rampId)
      this._rampId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, RAMP_MS,
        () => this._stepRamps());
  }

  // Ramp yang dibatalkan harus hilang dari Set, bukan hanya ditimpa: kalau
  // tidak, timer tetap berdetak sampai durasinya habis dan menulis opacity
  // yang sudah tidak relevan.
  _stopRamp(actor, tulis) {
    if (!this._ramps)
      return;
    for (const r of this._ramps) {
      if (r.actor === actor && r.tulis === tulis) {
        this._ramps.delete(r);
        return;
      }
    }
  }

  _stepRamps() {
    const kini = monoMs();
    for (const r of this._ramps) {
      const p = Math.min(1, Math.max(0, kini - r.mulai) / r.dur);
      // EASE_OUT yang mendekati bentuk lama: cepat di muka, melambat di ujung.
      const l = 1 - (1 - p) * (1 - p);
      r.tulis(r.actor, r.awal + (r.target - r.awal) * l);
      if (p >= 1)
        this._ramps.delete(r);
    }
    if (this._ramps.size)
      return GLib.SOURCE_CONTINUE;
    this._rampId = 0;
    return GLib.SOURCE_REMOVE;
  }

  // ------------------------------------------------------------------ render

  // Klik pill = minta card penuh. Sekaligus membatalkan pengumuman peek: user
  // sudah melihat cukup untuk memutuskan sendiri.
  _expand() {
    if (this._level === 'card')
      return;
    this._cardOpen = true;
    this._peekUntil = 0;
    this._forced = true;
    this._wake();
    this._render();
  }

  _collapse() {
    if (!this._cardOpen)
      return;
    this._finishWipe();
    this._cardOpen = false;
    this._cardMode = null;
    // Menyusut karena klik adalah aksi user: jam idle mulai ulang supaya pill
    // tidak ikut lenyap di tangan yang baru saja menutup card-nya.
    this._wake();
    this._render();
  }

  // Card media ditutup oleh tekanan pointer di mana pun di luar island. Preseden
  // yang sama dipakai noir-rail: tanpa pushModal, karena grab yang lupa dilepas
  // membuat desktop tidak bisa diklik sampai logout — terlalu mahal untuk
  // kenyamanan ini. Kartu notif tidak ikut dipantau: dia punya hold dan tombolnya
  // sendiri.
  // Escape ikut di jalur yang sama, tanpa mengonsumsi event-nya: kembali ke pill
  // adalah cara menutup card tanpa harus membidik satu titik di desktop.
  _armOutside(on) {
    if (on && !this._outsideId) {
      this._outsideId = global.stage.connect('captured-event', (stage, event) => {
        if (event.type() === Clutter.EventType.KEY_PRESS &&
            event.get_key_symbol() === Clutter.KEY_Escape &&
            this._level === 'card')
          this._collapse();
        else if (event.type() === Clutter.EventType.BUTTON_PRESS &&
                 !this._overIsland(event))
          this._collapse();
        return false;
      });
    } else if (!on && this._outsideId) {
      global.stage.disconnect(this._outsideId);
      this._outsideId = 0;
    }
  }

  // Sumber event bisa null (tekanan sintetis/latar), jadi yang diuji geometri
  // actor-nya, bukan sumber event — sama seperti noir-rail.
  _overIsland(event) {
    if (!this._island || !this._island.visible)
      return true;
    const [x, y] = event.get_coords();
    const [ax, ay] = this._island.get_transformed_position();
    const [aw, ah] = this._island.get_transformed_size();
    if (![ax, ay, aw, ah].every(Number.isFinite))
      return true;
    return x >= ax && x <= ax + aw && y >= ay && y <= ay + ah;
  }

  // Versi tanpa event dari uji yang sama: _tick() tidak memegang event, jadi
  // yang dibaca adalah posisi pointer hasil query. Island yang sedang tertidur
  // (visible false) tidak pernah menahan apa pun.
  _pointerOverIsland() {
    if (!this._island || !this._island.visible)
      return false;
    const [x, y] = global.get_pointer();
    const [ax, ay] = this._island.get_transformed_position();
    const [aw, ah] = this._island.get_transformed_size();
    if (![ax, ay, aw, ah].every(Number.isFinite))
      return false;
    return x >= ax && x <= ax + aw && y >= ay && y <= ay + ah;
  }

  // ---------------------------------------------------------------- ambient
  // Slot ambient adalah isi pil saat tidak ada notifikasi dan tidak ada trek.
  // Dia bukan state baru: _decideState() tetap menyebutnya 'idle', yang berubah
  // hanya siapa yang mengisi teksnya.
  //
  // Urutan array = prioritas, dan hanya satu yang menang. Tidak ada rotasi
  // otomatis: konten yang muncul sendiri tanpa diminta adalah alasan orang
  // mematikan fitur (Apple HIG Live Activities), dan rotasi menuntut jam kedua
  // yang tidak mau kita bayar.
  //
  // Kontraknya sengaja tiga hal. nilai() adalah satu-satunya alasan pil berubah
  // — perbandingan itu sudah ada di kunci lukisan _render(), jadi ambang "hanya
  // kalau berubah" tidak perlu ditulis ulang per sumber. kicker() memutuskan
  // apakah sumber itu boleh membawa jam (sumber ambient tidak mewarisi jam
  // default; dulu pil idle selalu menampilkan angka yang sama dengan yang 30 px
  // di atasnya). enabled() adalah sakelar user.
  _providers() {
    return this._providerList ??= [
      {
        id: 'mic',
        enabled: () => this._privacy(),
        kicker: () => false,
        // Aplikasi, bukan sekadar "mikrofon": dot privacy di kanan atas sudah
        // mengatakan BAHWA ada yang merekam; yang tidak bisa ia katakan adalah
        // SIAPA. Nilainya disiapkan _syncMic(), tidak dipindai saat render.
        nilai: () => this._micLabel,
      },
      {
        id: 'agenda',
        enabled: () => this._opt.ambientAgenda,
        kicker: () => false,
        // Jam acara adalah bagian dari nilainya, bukan dari kicker: slot kicker
        // adalah jam SEKARANG, dan menaruh jam sekarang di sebelah jam sekarang
        // yang sudah ada di panel adalah persis duplikasi yang bikin
        // ambient-clock dimatikan.
        nilai: () => this._agendaLabel,
      },
      {
        id: 'weather',
        enabled: () => this._opt.ambientWeather,
        kicker: () => false,
        // "26° Light rain": angka + kondisi, tanpa nama kota. Ringkasan milik
        // libgweather selalu diawali "Jakarta: ", dan kota adalah satu-satunya
        // bagian yang sudah pasti diketahui user — di pil 240 px ia hanya
        // memakan tempat yang lebih berguna untuk suhunya.
        nilai: () => this._weatherLabel,
      },
      {
        id: 'clock',
        enabled: () => this._opt.ambientClock,
        kicker: () => true,
        // Tanggal, bukan menit: menit sudah ikut ke kunci lukisan pill lewat
        // `jam`, jadi memasukkannya ke sini hanya membuat signature isi berganti
        // tiap 60 dtk seolah ada yang baru.
        nilai: () => GLib.DateTime.new_now_local().format('%a %d %b'),
      },
    ];
  }

  // Provider yang boleh tampil sekarang: yang pertama enabled() dan punya nilai.
  _ambient() {
    for (const p of this._providers())
      if (p.enabled() && p.nilai())
        return p;
    return null;
  }

  // Tenant privacy. Gvc jalan di DALAM proses shell — typelib-nya ikut paket
  // gnome-shell dan menu volume sudah lebih dulu memakainya — jadi "ada yang
  // merekam" adalah sinyal yang datang, bukan keadaan yang harus ditanya: tanpa
  // subprocess, tanpa polling, dan tanpa 6,6 MB pw-dump tiap beberapa detik.
  // Kamera sengaja TIDAK lewat sini: tidak ada sinyal in-proses untuknya.
  _startMic() {
    // Batas eksternal: MixerControl adalah koneksi ke server suara — ia bisa
    // gagal (typelib beda, PipeWire tidak jalan, sesi headless). Harganya pernah
    // terukur: enable() melempar SEBELUM _tick() dipasang, jadi island hidup
    // separuh — kartu notifikasi tergambar tapi tidak pernah maju atau tidur —
    // dan rig merah 13 tes sambil terlihat hidup. Satu tenant tidak boleh bisa
    // mematikan seluruh island.
    try {
      this._mixer = Gvc.MixerControl.new('noir-island');
      this._on(this._mixer, 'stream-added', () => this._syncMic());
      this._on(this._mixer, 'stream-removed', () => this._syncMic());
      // open() dan jumlah stream dicetak sekali di sini: tanpa baris ini, rig
      // tidak bisa membedakan "mixer tidak terhubung" dari "terhubung tapi tidak
      // pernah melihat rekaman" — dan obat untuk keduanya beda.
      const buka = this._mixer.open();
      log(`noir-island: mixer buka=${buka} `
        + `stream=${(this._mixer.get_source_outputs() ?? []).length}`);
      this._syncMic();
    } catch (e) {
      this._mixer = null;
      log(`noir-island: Gvc mati: ${e.message}`);
    }
  }

  _startVolume() {
    if (!this._mixer)
      return;
    this._sinkSignals = [];
    try {
      this._on(this._mixer, 'output-volume-changed', () => this._onVolumeChanged());
    } catch (_) {}
    this._on(this._mixer, 'state-changed', (m, state) => {
      if (state === Gvc.MixerControlState.READY)
        this._bindDefaultSink();
    });
    this._on(this._mixer, 'default-sink-changed', () => {
      this._bindDefaultSink();
    });
    this._on(this._mixer, 'active-output-update', () => {
      this._bindDefaultSink();
    });
    if (this._mixer.get_state() === Gvc.MixerControlState.READY)
      this._bindDefaultSink();
  }

  _bindDefaultSink() {
    if (!this._mixer || this._dead)
      return;
    const newSink = this._mixer.get_default_sink();
    if (this._defSink === newSink)
      return;
    if (this._defSink && this._sinkSignals) {
      for (const id of this._sinkSignals) {
        try { this._defSink.disconnect(id); } catch (_) {}
      }
    }
    this._sinkSignals = [];
    this._defSink = newSink;
    if (!newSink)
      return;

    this._lastSinkVol = newSink.get_volume();
    this._lastSinkMuted = newSink.get_is_muted();

    this._sinkSignals.push(newSink.connect('notify::volume', () => {
      this._onVolumeChanged();
    }));
    this._sinkSignals.push(newSink.connect('notify::is-muted', () => {
      this._onVolumeChanged();
    }));
  }

  _onVolumeChanged() {
    if (!this._defSink || !this._mixer || this._dead)
      return;
    const vol = this._defSink.get_volume();
    const muted = this._defSink.get_is_muted();
    if (vol === this._lastSinkVol && muted === this._lastSinkMuted)
      return;
    this._lastSinkVol = vol;
    this._lastSinkMuted = muted;

    if (this._volDebounceId) {
      GLib.source_remove(this._volDebounceId);
      this._volDebounceId = 0;
    }
    this._volDebounceId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 50, () => {
      this._volDebounceId = 0;
      if (this._dead || !this._defSink || !this._mixer)
        return GLib.SOURCE_REMOVE;
      const curVol = this._defSink.get_volume();
      const isMuted = this._defSink.get_is_muted();
      const maxNorm = this._mixer.get_vol_max_norm() || 65536;
      const pct = isMuted ? 0 : Math.min(100, Math.max(0, Math.round((curVol / maxNorm) * 100)));
      let icon = 'audio-volume-muted-symbolic';
      if (!isMuted && pct > 0) {
        if (pct < 33)
          icon = 'audio-volume-low-symbolic';
        else if (pct < 67)
          icon = 'audio-volume-medium-symbolic';
        else
          icon = 'audio-volume-high-symbolic';
      }
      this._showHud('volume', pct, icon, 100);
      return GLib.SOURCE_REMOVE;
    });
  }

  _startBrightness() {
    try {
      this._powerProxy = Gio.DBusProxy.new_sync(
        Gio.DBus.session,
        Gio.DBusProxyFlags.NONE,
        null,
        'org.gnome.SettingsDaemon.Power',
        '/org/gnome/SettingsDaemon/Power',
        'org.gnome.SettingsDaemon.Power.Screen',
        null
      );
      const val = this._powerProxy.get_cached_property('Brightness');
      this._lastBrightness = val ? val.unpack() : -1;

      this._powerProxyId = this._powerProxy.connect('g-properties-changed', (proxy, changed) => {
        const b = changed.lookup_value('Brightness', null);
        if (b) {
          const newB = b.unpack();
          this._onBrightnessChanged(newB);
        }
      });
    } catch (e) {
      this._powerProxy = null;
      log(`noir-island: brightness proxy mati: ${e.message}`);
    }
  }

  _onBrightnessChanged(newB) {
    if (this._dead || typeof newB !== 'number')
      return;
    if (newB === this._lastBrightness)
      return;
    this._lastBrightness = newB;

    if (this._brightDebounceId) {
      GLib.source_remove(this._brightDebounceId);
      this._brightDebounceId = 0;
    }
    this._brightDebounceId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 50, () => {
      this._brightDebounceId = 0;
      if (this._dead)
        return GLib.SOURCE_REMOVE;
      const pct = Math.min(100, Math.max(0, Math.round(newB)));
      const icon = 'display-brightness-symbolic';
      this._showHud('brightness', pct, icon, 100);
      return GLib.SOURCE_REMOVE;
    });
  }

  _showHud(type, value, icon, max = 100) {
    if (!this._island || this._dead || this._fullscreen)
      return;

    const normMax = max || 100;
    const pct = Math.min(100, Math.max(0, Math.round((value / normMax) * 100)));
    let iconName = icon;
    if (!iconName) {
      if (type === 'brightness') {
        iconName = 'display-brightness-symbolic';
      } else {
        if (pct === 0)
          iconName = 'audio-volume-muted-symbolic';
        else if (pct < 33)
          iconName = 'audio-volume-low-symbolic';
        else if (pct < 67)
          iconName = 'audio-volume-medium-symbolic';
        else
          iconName = 'audio-volume-high-symbolic';
      }
    }

    if (this._hudIcon)
      this._hudIcon.set_icon_name(iconName);
    if (this._hudLabel)
      this._hudLabel.set_text(`${pct}%`);

    log(`noir-island: hud ${type} ${pct}% icon=${iconName}`);

    const sliderW = 100;
    const fillW = Math.max(0, Math.min(sliderW, Math.round((pct / 100) * sliderW)));
    if (this._hudFill) {
      if (fillW === 0) {
        this._hudFill.visible = false;
        this._hudFill.set_width(0);
      } else {
        this._hudFill.visible = true;
        this._hudFill.ease({
          width: fillW,
          duration: 120,
          mode: Clutter.AnimationMode.EASE_OUT_QUAD,
        });
      }
    }

    const wasStowed = this._stowed;
    if (!this._hudActive) {
      this._hudPrevStowed = wasStowed;
      this._hudPrevLevel = this._lastLevel;
      this._hudPrevContent = this._lastCardContent;
      this._hudActive = true;
    }

    if (this._island)
      this._island.add_style_class_name('noir-island--hud');

    for (const row of [this._pillRow, this._mediaRow, this._notifRow, this._weatherRow, this._telemetryRow, this._timerRow, this._dropRow, this._clipRow, this._cmdRow, this._radioRow, this._radarRow, this._ignitionRow, this._progress]) {
      if (row) row.visible = false;
    }
    if (this._hudRow) {
      this._hudRow.visible = true;
      this._hudRow.opacity = 255;
    }

    const mon = this._monitor();
    if (mon) {
      const w = HUD_W;
      const h = HUD_H;
      const [x, y] = this._anchor(w);

      if (wasStowed) {
        this._stowed = false;
        this._stowAt = 0;
        this._island.remove_all_transitions();
        this._island.visible = true;
        this._island.set_pivot_point(0.5, 0.0);
        this._island.set_position(x, y);
        this._island.set_size(w, 0);
        this._island.opacity = 0;
        this._island.scale_y = 0.5;
        this._island.ease({
          height: h,
          opacity: 255,
          scale_y: 1.0,
          duration: 240,
          mode: Clutter.AnimationMode.EASE_OUT_BACK,
        });
        this._syncHorizonRail(w, x, h);
        this._setActive(true);
        this._setClock(false);
      } else {
        this._animateTo('hud', 'hud');
      }
    }

    if (this._hudTimerId) {
      GLib.source_remove(this._hudTimerId);
      this._hudTimerId = 0;
    }
    this._hudTimerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1800, () => {
      this._hudTimerId = 0;
      this._hideHud();
      return GLib.SOURCE_REMOVE;
    });
  }

  _hideHud() {
    if (!this._hudActive)
      return;
    this._hudActive = false;
    if (this._hudTimerId) {
      GLib.source_remove(this._hudTimerId);
      this._hudTimerId = 0;
    }
    if (this._island)
      this._island.remove_style_class_name('noir-island--hud');
    if (this._hudRow)
      this._hudRow.visible = false;

    if (this._hudPrevStowed) {
      this._stow();
    } else {
      this._sig = null;
      this._render();
    }
  }

  // --------------------------------------------------- Drag & Drop Staging Shelf
  _startDnd() {
    this._dragMonitor = {
      dragMotion: (dragEvent) => this._onDragMotion(dragEvent),
      dragDrop: (dropEvent) => this._onDragDrop(dropEvent),
    };
    try {
      DND.addDragMonitor(this._dragMonitor);
    } catch (_) {}

    if (Main.xdndHandler) {
      try {
        this._xdndEndId = Main.xdndHandler.connect('drag-end', () => {
          if (this._dropShelf) {
            this._dropShelf.remove_style_class_name('noir-island-drop-shelf--hover');
            this._dropShelf.remove_style_class_name('noir-island-drop-shelf--active');
          }
        });
      } catch (_) {}
    }
  }

  _onDragMotion(dragEvent) {
    if (this._dead || !this._island || this._fullscreen)
      return DND.DragMotionResult.CONTINUE;

    const mon = this._monitor();
    if (!mon)
      return DND.DragMotionResult.CONTINUE;

    const panelH = Main.panel?.height || 32;
    const notchCenter = this._clockCenter();
    const inNotchZone = (
      dragEvent.y >= mon.y &&
      dragEvent.y <= mon.y + panelH + 90 &&
      Math.abs(dragEvent.x - notchCenter) <= 220
    );

    const isOverIsland = (
      this._island.visible &&
      (dragEvent.targetActor === this._island || this._island.contains(dragEvent.targetActor))
    );

    if (inNotchZone || isOverIsland) {
      if (this._stowed || !this._cardOpen || this._cardMode !== 'drop') {
        this._wake();
        this._cardOpen = true;
        this._cardMode = 'drop';
        this._render();
      }
      if (this._dropShelf)
        this._dropShelf.add_style_class_name('noir-island-drop-shelf--hover');
      return DND.DragMotionResult.COPY_DROP;
    }

    if (this._dropShelf)
      this._dropShelf.remove_style_class_name('noir-island-drop-shelf--hover');

    return DND.DragMotionResult.CONTINUE;
  }

  _onDragDrop(dropEvent) {
    if (this._dead || !this._island)
      return DND.DragDropResult.CONTINUE;

    if (this._dropShelf)
      this._dropShelf.remove_style_class_name('noir-island-drop-shelf--hover');

    const mon = this._monitor();
    const panelH = Main.panel?.height || 32;
    const notchCenter = this._clockCenter();
    const [dropX, dropY] = dropEvent.clutterEvent ? dropEvent.clutterEvent.get_coords() : [0, 0];

    const inNotchZone = mon && (
      dropY >= mon.y &&
      dropY <= mon.y + panelH + 120 &&
      Math.abs(dropX - notchCenter) <= 240
    );

    const isOverIsland = (
      this._island.visible &&
      (dropEvent.targetActor === this._island || this._island.contains(dropEvent.targetActor))
    );

    if (inNotchZone || isOverIsland) {
      if (this._dropShelf) {
        this._dropShelf.add_style_class_name('noir-island-drop-shelf--active');
        GLib.timeout_add(GLib.PRIORITY_DEFAULT, 600, () => {
          if (!this._dead && this._dropShelf)
            this._dropShelf.remove_style_class_name('noir-island-drop-shelf--active');
          return GLib.SOURCE_REMOVE;
        });
      }
      this._acceptDroppedItems(dropEvent.source || dropEvent.dropActor, dropEvent.dropActor);
      return DND.DragDropResult.SUCCESS;
    }

    return DND.DragDropResult.CONTINUE;
  }

  handleDragOver(source, actor, x, y, time) {
    if (this._stowed || !this._cardOpen || this._cardMode !== 'drop') {
      this._wake();
      this._cardOpen = true;
      this._cardMode = 'drop';
      this._render();
    }
    if (this._dropShelf)
      this._dropShelf.add_style_class_name('noir-island-drop-shelf--hover');
    return DND.DragMotionResult.COPY_DROP;
  }

  acceptDrop(source, actor, x, y, time) {
    if (this._dropShelf) {
      this._dropShelf.remove_style_class_name('noir-island-drop-shelf--hover');
      this._dropShelf.add_style_class_name('noir-island-drop-shelf--active');
      GLib.timeout_add(GLib.PRIORITY_DEFAULT, 600, () => {
        if (!this._dead && this._dropShelf)
          this._dropShelf.remove_style_class_name('noir-island-drop-shelf--active');
        return GLib.SOURCE_REMOVE;
      });
    }
    this._acceptDroppedItems(source, actor);
    return true;
  }

  _acceptDroppedItems(source, actor) {
    const now = monoMs();
    if (this._lastDropTime && (now - this._lastDropTime) < 500)
      return;
    this._lastDropTime = now;

    const uris = this._extractUrisFromSource(source, actor);
    if (uris.length > 0) {
      this._addDroppedUris(uris);
    } else {
      this._fetchDndSelectionUris(asyncUris => {
        if (asyncUris && asyncUris.length > 0)
          this._addDroppedUris(asyncUris);
      });
    }
  }

  _addDroppedUris(uris) {
    if (this._dead)
      return;
    if (!uris || uris.length === 0)
      return;
    const newItems = uris.map(u => this._fileInfoFromUri(u));
    const existingUris = new Set(this._droppedFiles.map(f => f.uri));
    const toAdd = newItems.filter(item => !existingUris.has(item.uri));
    if (toAdd.length === 0)
      return;
    this._droppedFiles = [...toAdd, ...this._droppedFiles].slice(0, 10);
    this._wake();
    this._cardOpen = true;
    this._cardMode = 'drop';
    this._fillDrop();
    this._render();
  }

  _extractUrisFromSource(source, actor) {
    const uris = [];
    if (!source && !actor)
      return uris;

    if (Array.isArray(source?.uris))
      uris.push(...source.uris);
    else if (typeof source?.uri === 'string')
      uris.push(source.uri);

    if (typeof source?.get_uris === 'function') {
      try {
        const u = source.get_uris();
        if (Array.isArray(u))
          uris.push(...u);
      } catch (_) {}
    }
    if (typeof source?.get_uri_list === 'function') {
      try {
        const u = source.get_uri_list();
        if (Array.isArray(u))
          uris.push(...u);
        else if (typeof u === 'string')
          uris.push(...u.split(/[\r\n]+/));
      } catch (_) {}
    }

    if (source?.realFile?.get_uri)
      uris.push(source.realFile.get_uri());
    if (source?.file?.get_uri)
      uris.push(source.file.get_uri());
    if (typeof source?.getFiles === 'function') {
      try {
        const files = source.getFiles();
        if (Array.isArray(files)) {
          for (const f of files) {
            if (f?.get_uri)
              uris.push(f.get_uri());
          }
        }
      } catch (_) {}
    }

    if (actor?._delegate)
      uris.push(...this._extractUrisFromSource(actor._delegate, null));

    if (typeof source?.text === 'string') {
      const lines = source.text.split(/[\r\n]+/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith('file://') || trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('/'))
          uris.push(trimmed);
      }
    }
    if (typeof source?.url === 'string')
      uris.push(source.url);

    if (source?.app?.get_app_info) {
      const appInfo = source.app.get_app_info();
      const fn = appInfo?.get_filename?.();
      if (fn)
        uris.push(GLib.filename_to_uri(fn, null));
    }

    return [...new Set(uris.map(u => String(u).trim()).filter(Boolean))];
  }

  _fileInfoFromUri(uri) {
    let name = 'File';
    let path = '';
    let size = 'ukuran tidak diketahui';
    let iconName = 'text-x-generic-symbolic';
    let rawSize = 0;

    try {
      let file;
      if (uri.startsWith('file://')) {
        file = Gio.File.new_for_uri(uri);
        path = file.get_path() || '';
      } else if (uri.startsWith('/')) {
        path = uri;
        file = Gio.File.new_for_path(uri);
        uri = file.get_uri();
      } else if (uri.startsWith('http://') || uri.startsWith('https://')) {
        const cleanUri = uri.split('?')[0];
        name = cleanUri.split('/').pop() || uri;
        return {
          uri,
          name: decodeURIComponent(name) || uri,
          path: uri,
          size: 'web link',
          iconName: 'web-browser-symbolic',
          rawSize: 0,
        };
      } else {
        file = Gio.File.new_for_commandline_arg(uri);
        path = file.get_path() || '';
        uri = file.get_uri();
      }

      name = decodeURIComponent(file.get_basename() || 'File');

      try {
        const info = file.query_info(
          'standard::size,standard::icon,standard::display-name',
          Gio.FileQueryInfoFlags.NONE,
          null
        );
        if (info.has_attribute('standard::display-name'))
          name = info.get_display_name();
        if (info.has_attribute('standard::size')) {
          rawSize = info.get_size();
          size = this._formatFileSize(rawSize);
        }
        const gicon = info.get_icon();
        if (gicon && gicon.get_names) {
          const names = gicon.get_names();
          if (names && names.length > 0)
            iconName = names[0];
        }
      } catch (_) {}
    } catch (_) {}

    return { uri, name, path, size, iconName, rawSize };
  }

  _formatFileSize(bytes) {
    if (bytes == null || isNaN(bytes) || bytes < 0)
      return 'ukuran tidak diketahui';
    if (bytes < 1024)
      return `${bytes} B`;
    if (bytes < 1024 * 1024)
      return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024)
      return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  }

  _fetchDndSelectionUris(callback) {
    try {
      const selection = global.display?.get_selection?.();
      if (!selection || !Meta.SelectionType) {
        callback([]);
        return;
      }
      const mimetypes = selection.get_mimetypes(Meta.SelectionType.SELECTION_DND);
      if (!mimetypes || (!mimetypes.includes('text/uri-list') && !mimetypes.includes('text/plain'))) {
        callback([]);
        return;
      }
      const mime = mimetypes.includes('text/uri-list') ? 'text/uri-list' : 'text/plain';
      const stream = Gio.MemoryOutputStream.new_resizable();
      selection.transfer_async(
        Meta.SelectionType.SELECTION_DND,
        mime,
        -1,
        stream,
        null,
        () => {
          try {
            stream.close(null);
            const bytes = stream.steal_as_bytes();
            const text = new TextDecoder().decode(bytes.toArray());
            const uris = text.split(/[\r\n]+/)
              .map(s => s.trim())
              .filter(s => s && !s.startsWith('#'));
            callback(uris);
            return;
          } catch (_) {}
          callback([]);
        }
      );
    } catch (_) {
      callback([]);
    }
  }

  _openDropped() {
    if (this._droppedFiles.length === 0) {
      try {
        const dlDir = GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_DOWNLOAD) || GLib.get_home_dir();
        Gio.AppInfo.launch_default_for_uri(GLib.filename_to_uri(dlDir, null), null);
      } catch (_) {}
      return;
    }
    const top = this._droppedFiles[0];
    try {
      if (top.uri && top.uri.startsWith('file://')) {
        const file = Gio.File.new_for_uri(top.uri);
        const parent = file.get_parent();
        if (parent) {
          Gio.AppInfo.launch_default_for_uri(parent.get_uri(), null);
          return;
        }
      }
      Gio.AppInfo.launch_default_for_uri(top.uri, null);
    } catch (_) {
      this._spawnOut(['xdg-open', top.path || top.uri], () => {});
    }
  }

  _copyDroppedPath() {
    if (this._droppedFiles.length === 0)
      return;
    const top = this._droppedFiles[0];
    const toCopy = top.path || top.uri;
    St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, toCopy);
    if (this._dropHero)
      this._dropHero.set_text('Disalin!');
  }

  // Source-output = stream yang MEMBACA sebuah sumber. TANPA filter state, dan
  // itu terukur bukan diasumsikan: pipewire-pulse melaporkan stream-nya sebagai
  // GVC_STREAM_STATE_INVALID dan is_running() False padahal rekaman sedang
  // berjalan (probe pw-record: 8 baris state=INVALID running=False, lalu 0 stream
  // setelahnya). Menyaring pada state akan membunuh tenant ini diam-diam — persis
  // kegagalan R6 pertama. Yang tersisa hanyalah keberadaan stream, dan itu cukup:
  // dia lahir saat ada yang merekam dan mati saat berhenti.
  _recorder() {
    if (!this._mixer)
      return null;
    return (this._mixer.get_source_outputs() ?? [])[0] ?? null;
  }

  // Yang diisi server suara untuk stream rekaman: application_id kosong untuk
  // klien PipeWire (terukur: None), get_name() berisi nama klien — 'PW-CAT' untuk
  // pw-record, 'Firefox' untuk peramban. ID D-Bus/flatpak dipotong ke nama paling
  // kanan supaya muat di pil 240 px.
  _micApp(s) {
    const id = String(s.get_application_id() ?? '');
    const dariId = id.split('.').filter(x => x && !/^\d+$/.test(x)).pop();
    let name = String(dariId || s.get_name() || 'Mikrofon');
    if (name.toLowerCase() === 'pw-cat' || name.toLowerCase() === 'pipewire')
      name = 'PipeWire';
    else
      name = name.charAt(0).toUpperCase() + name.slice(1);
    return name;
  }

  // Edge-trigger: yang membangunkan island hanyalah perpindahan tidak-ada ->
  // ada. Stream yang lahir dan mati beruntun (ganti device, stream dipindah)
  // tidak boleh jadi kedip, dan matinya rekaman tidak boleh menambah jatah bangun.
  _syncMic() {
    const s = this._recorder();
    const sebelum = this._micOn;
    if (s && !sebelum)
      this._wake();
    this._micOn = !!s;
    // Label dihitung di sini, bukan di dalam nilai(): _render() berjalan tiap
    // 500 dtk, dan memindai daftar stream setiap kali artinya membayar kembali
    // polling yang baru saja kita hindari dengan memakai Gvc.
    this._micLabel = s ? this._micApp(s) : '';
    // Hanya perpindahan yang dicetak: "pil tidak bangun" dan "mixer tidak pernah
    // mendapat sinyal" terbaca sama di layar, dan yang pertama itu bug island
    // sementara yang kedua bukan.
    if (!!s !== sebelum)
      log(`noir-island: mic ${s ? `nyala ${this._micLabel}` : 'mati'}`);
    this._render();
  }

  // Satu-satunya ambient yang boleh menghitung sebagai ISI. Doktrin TIER 29
  // melarang provider menahan island di liangnya karena konten yang muncul
  // sendiri tanpa diminta adalah alasan orang mematikan fitur; keadaan "mic
  // sedang dipakai" bukan konten, dia peringatan.
  _privacy() {
    return !this._fullscreen && this._micOn && this._opt.ambientMic;
  }

  // -------------------------------------------------------------------- agenda
  // Tenant agenda. Sama seperti Gvc, dia dibungkus try/catch: satu tenant tidak
  // boleh bisa mematikan seluruh island, dan pelajaran dari mic adalah lemparan
  // di dalam enable() terjadi SEBELUM _tick() dipasang — island hidup separuh
  // tanpa satu pun pesan yang menunjuk ke penyebabnya.
  _startAgenda() {
    try {
      this._agendaProxy = Gio.DBusProxy.new_sync(Gio.DBus.session,
        Gio.DBusProxyFlags.NONE, null, CAL_NAME, CAL_PATH, CAL_IFACE, null);
    } catch (e) {
      this._agendaProxy = null;
      log(`noir-island: agenda mati: ${e.message}`);
      return;
    }
    this._on(this._agendaProxy, 'g-signal', (p, sender, member, params) =>
      this._onAgenda(member, params));
    // Servernya di-aktif-on-demand. Kalau nama belum punya pemilik saat
    // enable(), jangan menyerah: _askAgenda() dipanggil lagi dari celah
    // hitungan menit di _tick().
    if (this._agendaProxy.g_name_owner)
      this._askAgenda();
  }

  // Kebijakan (b): satu kali melebarkan, tidak pernah menyempitkan, tidak pernah
  // mengulang. force_reload sengaja True — tanpa itu server yang sudah pernah
  // dipakai menu tanggal tidak mengirim isinya kepada kita.
  _askAgenda() {
    if (this._agendaAsked || !this._agendaProxy?.g_name_owner)
      return;
    this._agendaAsked = true;
    const now = Math.floor(GLib.DateTime.new_now_local().to_unix());
    this._agendaProxy.call('SetTimeRange',
      new GLib.Variant('(xxb)', [now - CAL_BEHIND_S, now + CAL_AHEAD_S, true]),
      Gio.DBusCallFlags.NONE, CAL_ASK_TIMEOUT_MS, null, (proxy, res) => {
        try {
          proxy.call_finish(res);
          log(`noir-island: agenda rentang=${CAL_BEHIND_S}..${CAL_AHEAD_S / 86400}h`);
        } catch (e) {
          // Gagal = belum ditanya. Buka pintu untuk percobaan menit berikutnya.
          this._agendaAsked = false;
          log(`noir-island: agenda gagal: ${e.message}`);
        }
      });
  }

  // unpack() mengembalikan Variant bersarang untuk tipe kompleks (terukur di
  // gjs 1.80: isi[0] bertipe "variant of type a(ssxxa{sv})", bukan array), jadi
  // yang dipakai deep_unpack() — sama seperti yang dilakukan menu tanggal shell.
  _onAgenda(member, params) {
    const isi = params.deep_unpack();
    if (member === 'EventsAddedOrUpdated') {
      for (const [id, ringkas, mulai, akhir] of isi[0])
        this._agenda.set(id, {ringkas, mulai, akhir});
    } else if (member === 'EventsRemoved') {
      for (const id of isi[0])
        this._dropAgenda(id);
    } else if (member === 'ClientDisappeared') {
      this._dropAgenda(`${isi[0]}\n`);
    } else {
      return;
    }
    this._syncAgenda();
  }

  // Id event dari server adalah `uid_sumber\nuid_event\n`, jadi pembersihan
  // bekerja per prefiks: satu sumber yang hilang sekaligus membuang seluruh
  // acaranya (aturan yang sama dipakai menu tanggal shell).
  _dropAgenda(prefiks) {
    for (const id of [...this._agenda.keys()])
      if (id.startsWith(prefiks))
        this._agenda.delete(id);
  }

  // Yang diambil bukan "acara hari ini" tapi acara pertama yang BELUM lewat:
  // 08.00-09.00 yang masih terdaftar jam 10.00 adalah noise, sementara rapat
  // yang sedang berlangsung justru masih layak dibaca.
  _nextEvent() {
    const now = Math.floor(GLib.DateTime.new_now_local().to_unix());
    let pilih = null;
    for (const e of this._agenda.values()) {
      if (e.akhir <= now)
        continue;
      if (!pilih || e.mulai < pilih.mulai)
        pilih = e;
    }
    return [pilih, now];
  }

  _syncAgenda() {
    const [e, now] = this._nextEvent();
    const baru = e ? this._formatAgenda(e, now) : '';
    // Sama seperti provider lain: hanya nilai yang berubah yang boleh memanggil
    // _render(). Island TIDAK dibangunkan di sini — agenda bukan peringatan,
    // dan doktrin TIER 29 tetap berlaku untuk dia.
    if (baru === this._agendaLabel)
      return;
    this._agendaLabel = baru;
    this._render();
  }

  // Semua hari dihitung dari tengah malam LOKAL: VALUE=DATE 20261025 terukur
  // datang sebagai 1792861200 = 00:00 WIB, bukan 00:00 UTC. Dari selisih
  // hari inilah "BSK" dan ambang seharian disimpulkan — server tidak mengirim
  // flag apa pun (additional tetap {} walau LOCATION/CATEGORIES/VALARM diisi).
  _formatAgenda(e, now) {
    const mulai = GLib.DateTime.new_from_unix_local(e.mulai);
    const zona = mulai.get_utc_offset();
    const hari = Math.floor((e.mulai + zona) / 86400) -
      Math.floor((now + zona) / 86400);
    const seharian = e.akhir - e.mulai >= 86400 &&
      mulai.get_hour() === 0 && mulai.get_minute() === 0;
    const awal = hari <= 0 ? '' : hari === 1 ? 'BSK ' : `${mulai.format('%d/%m')} `;
    const jam = seharian ? '' : `${mulai.format('%H:%M')} `;
    return `${awal}${jam}${e.ringkas}`.trim();
  }

  // -------------------------------------------------------------------- cuaca
  // Tenant cuaca. try/catch-nya wajib seperti dua tenant sebelumnya, dan dia
  // menambah satu keadaan yang harganya harus NOL: lokasi belum diisi. Itulah
  // kenapa Info tidak pernah dibangun sebelum ada koordinat — terukur,
  // update() tanpa lokasi kembali dalam 0 dtk, tidak pernah menurunkan
  // 'updated', dan tidak menyentuh jaringan sama sekali.
  _startWeather() {
    if (this._weatherInfo) {
      this._weatherInfo.abort();
      this._weatherInfo.run_dispose();
      this._weatherInfo = null;
    }
    this._weatherLabel = '';
    this._weatherCityName = null;
    const [teks, city] = this._weatherLoc();
    if (!teks) {
      log('noir-island: cuaca tanpa lokasi');
      this._render();
      return;
    }
    if (!city) {
      log(`noir-island: cuaca lokasi tidak sah: "${teks}"`);
      this._render();
      return;
    }
    try {
      this._weatherCityName = city.get_city_name();
      this._weatherInfo = new GWeather.Info({
        application_id: 'noir.island.Weather',
        contact_info: 'noir-island@arkan (extension GNOME Shell, mesin lokal)',
        enabled_providers: WEATHER_PROVIDERS,
      });
      this._weatherInfo.set_location(city);
      this._on(this._weatherInfo, 'updated', () => this._syncWeather());
      log(`noir-island: cuaca kota=${this._weatherCityName} ${teks}`);
      this._refreshWeather();
    } catch (e) {
      this._weatherInfo = null;
      this._weatherCityName = null;
      log(`noir-island: cuaca mati: ${e.message}`);
      this._render();
    }
  }

  // "lat,lon" adalah satu-satunya format yang harus dihafal. Bentuk serian
  // milik shell (org.gnome.shell.weather locations, av dari "(uv)") sengaja
  // tidak dipakai: isinya opaque, tidak stabil lintas versi libgweather, dan
  // menguncinya berarti ikut membaca setting internal shell.
  _weatherLoc() {
    // get_string() di GJS 1.80 mengembalikan string BIASA, bukan [ok, nilai]:
    // indeks [1] pada "-6.2,106.8" adalah karakter '6', dan rig membacanya sebagai
    // lokasi tidak sah. Bentuk get_value().unpack() sama seperti _syncOpts().
    const teks = String(this._settings.get_value('weather-location').unpack() ?? '').trim();
    if (!teks)
      return [teks, null];
    const [lat, lon] = teks.split(',').map(x => parseFloat(x));
    if (!Number.isFinite(lat) || !Number.isFinite(lon) ||
        Math.abs(lat) > 90 || Math.abs(lon) > 180)
      return [teks, null];
    return [teks, GWeather.Location.get_world().find_nearest_city(lat, lon)];
  }

  // Yang dibatasi adalah umur DATA, bukan umur panggilan: ambang 10 menit di
  // bawah kedaluwarsa met.no (±31 menit) berarti sebagian celah menit dijawab
  // cache dalam proses. Saat fetch gagal, get_value_update() kembali false dan
  // umurnya jadi -1 — itu pintu retry menit berikutnya, bukan jalan keluar.
  // Tidak perlu flag "sedang di udara": tiga update() beruntun sebelum satu pun
  // 'updated' terukur hanya menghasilkan satu connect(:443), jadi libgweather
  // sudah menjaganya sendiri.
  _refreshWeather() {
    if (!this._weatherInfo)
      return;
    const [has, epoch] = this._weatherInfo.get_value_update();
    const now = Math.floor(GLib.DateTime.new_now_local().to_unix());
    if (has && now - epoch >= 0 && now - epoch < WEATHER_STALE_S)
      return;
    this._weatherInfo.update();
  }

  _syncWeather() {
    const baru = this._weatherText();
    // Dua kata kunci yang berbeda untuk dua hasil yang di layar terbaca sama:
    // "cuaca ->" adalah data yang mendarat, "cuaca gagal" adalah jaringan/provider
    // yang menolak. Rig menuntut yang pertama dan membedakan penyebabnya lewat
    // yang kedua, tanpa perlu menebak dari panjang baris.
    log(`noir-island: cuaca ${baru ? `-> "${baru}"` : `gagal (${this._weatherError()})`}`);
    if (baru === this._weatherLabel)
      return;
    this._weatherLabel = baru;
    // Tidak ada _wake() di sini: cuaca bukan peringatan. Dia hanya menggantikan
    // tulisan pil ketika pil sudah bangun (doktrin TIER 29).
    this._render();
  }

  _weatherError() {
    const e = this._weatherInfo?.network_error();
    if (e)
      return e.message;
    return String(this._weatherInfo?.get_weather_summary() ?? '') || 'tidak valid';
  }

  // Sumber angkanya penting: get_temp()/get_pressure()/get_wind() mengabaikan
  // unit yang diminta dan mengikuti KONVENSI LOKASI (terukur: Jakarta menghasilkan
  // "79.0 °F" dan "29.86 inHg"), dan schema org.gnome.system.units memang tidak
  // ada di Ubuntu ini — jadi satu-satunya jalan keluar adalah memformat sendiri
  // dari get_value_temp(CENTIGRADE). get_conditions()/get_value_conditions()
  // juga terukur kosong untuk MET_NO (flags=0), sehingga nuansa hujan hanya ada
  // di teks ringkasan — itu yang dipakai, dipotong dari depan "Jakarta: ".
  _weatherText() {
    const i = this._weatherInfo;
    if (!i || !i.is_valid())
      return '';
    const [has, t] = i.get_value_temp(GWeather.TemperatureUnit.CENTIGRADE);
    // Sky INVALID (-1, bukan 0) berarti MET_NO mengirim suhu jam ini TANPA
    // kondisi: terukur di rig, labelnya lahir sebagai "27° Unknown" padahal
    // get_sky()=-1 dan forecast_list[0] epoch=0 + "Retrieval failed". "Unknown"
    // di pil 240 px adalah kata yang mengklaim sesuatu yang tidak kita tahu,
    // jadi yang tersisa hanyalah angkanya.
    const buta = i.get_sky() === GWeather.Sky.INVALID;
    let teks = '';
    if (!buta) {
      teks = String(i.get_weather_summary() ?? '');
      const pisah = teks.indexOf(': ');
      if (pisah >= 0)
        teks = teks.slice(pisah + 2);
      if (teks === 'Unknown')
        teks = '';
    }
    if (!has)
      return teks.trim();
    return `${Math.round(t)}° ${teks}`.trim();
  }

  // Satu-satunya tempat yang memutuskan state mana yang BOLEH tampil. Aturan
  // "isi" di _hasContent() harus dibaca dari sini, bukan dari daftarnya sendiri:
  // dulu trek Playing di bawah jendela fullscreen ditolak di sini tapi tetap
  // dihitung isi, sehingga jam mundur stow tidak pernah mulai dan island duduk
  // sebagai pill sampai treknya berhenti.
  _decideState(player) {
    if (this._showingActivity)
      return 'notif';
    if (!this._showing && this._pending.length > 0 && !this._dndOff())
      this._surface();
    if (this._showing && !this._dndOff()) {
      const critical = this._showing.n.urgency >= Urgency.CRITICAL;
      return !this._fullscreen || critical ? 'notif' : 'idle';
    }
    const ada = player && (player.status === 'Playing' ||
      (this._opt.showPaused && player.status === 'Paused'));
    return ada && !this._fullscreen ? 'media' : 'idle';
  }

  // Hasil _decideState boleh ditahan sebentar sebelum benar-benar diterima.
  // Yang lolos tanpa menunggu: bangun dari kosong, notifikasi apa pun, dan
  // perintah user. Yang ditahan adalah penurunan (notif -> media, media -> idle)
  // — persis jalur yang dipakai player yang flap Playing/Paused untuk membuat
  // card unfold-stow tanpa henti.
  _debounceState(next) {
    const now = monoMs();
    if (next === this._state) {
      this._wantState = null;
      return next;
    }
    if (this._forced || this._stowed || this._state === 'idle' || next === 'notif') {
      this._forced = false;
      this._wantState = next;
      this._wantAt = now;
      return next;
    }
    if (this._wantState !== next) {
      this._wantState = next;
      this._wantAt = now;
    }
    const sisa = DWELL_MS - (now - this._wantAt);
    if (sisa > 0) {
      // _render() tidak dipanggil tiap tick, jadi kandidat yang sedang ditahan
      // harus punya alarm sendiri; tanpa ini kartu notif menggantung selamanya
      // setelah hold-nya kedaluwarsa.
      if (!this._dwellId) {
        this._dwellId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, Math.ceil(sisa), () => {
          this._dwellId = 0;
          this._render();
          return GLib.SOURCE_REMOVE;
        });
      }
      return this._state;
    }
    return next;
  }

  // Ringkasan isi yang akan tampil. Yang TIDAK ikut: posisi progres dan label
  // waktu (disuapi _tick() langsung, tanpa lewat render), geometri monitor
  // (dibersihkan lewat _relayout), dan badge antrean (hanya angka di sudut, bukan
  // pengumuman — lihat kunci lukisan di _render). Jam masuk sebagai menit,
  // bukan detik.
  _signature(player, state) {
    if (state === 'notif') {
      if (this._showingActivity) {
        const a = this._showingActivity;
        return `activity|${a.id}|${a.source}|${a.title}|${a.subtitle}|${a.progress}|${a.status}`;
      }
      const {src, n} = this._showing;
      return `notif|${src?.title ?? ''}|${n.title}|${n.body}|${n.urgency}`;
    }
    if (state === 'media') {
      const m = player.meta;
      return `media|${m.title}|${m.artist}|${m.album}|${player.status}`
        + `|${player.canPrev}${player.canNext}|${m.key ?? m.title}`;
    }
    if (state === 'weather') {
      return `weather|${this._weatherCityName ?? ''}|${this._weatherLabel}`;
    }
    if (state === 'telemetry') {
      return `telemetry|${Math.round(this._cpuUsage)}|${this._memUsedText}|${this._netRxText}`;
    }
    if (state === 'agent') {
      const s = this._hermesBridge?.getState()?.summary;
      return `agent|${s?.healthy ?? 0}|${s?.warnings ?? 0}|${this._scheduleMonitor?.getSummary() ?? ''}`;
    }
    if (state === 'timer') {
      return `timer|${this._timerMode}|${this._timerRunning}|${Math.floor(this._timerAccum / 1000)}`;
    }
    if (state === 'drop') {
      return `drop|${this._droppedFiles.length}|${this._droppedFiles[0]?.name ?? ''}`;
    }
    if (state === 'clip') {
      return `clip|${this._clipStack.length}|${this._clipStack[0] ?? ''}`;
    }
    if (state === 'cmd') {
      return `cmd|${this._cmdOutput}`;
    }
    if (state === 'radio') {
      return `radio|${this._micOn}|${this._radioDuration}`;
    }
    if (state === 'radar') {
      return `radar|${this._radarCarsBox?.get_n_children?.() ?? 0}`;
    }
    if (state === 'ignition') {
      return `ignition|${this._igniteState}`;
    }
    const p = this._ambient();
    this._ambientId = p?.id ?? '-';
    this._ambientNilai = p ? p.nilai() : '';
    const resting = player?.meta?.title ? player : null;
    return `idle|${this._ambientId}|${this._ambientNilai}`
      + `|${resting ? resting.meta.title : ''}`;
  }

  _render() {
    if (!this._island || this._dead || this._hudActive)
      return;
    // Level dan kartu sebelumnya dicatat sebelum apa pun berubah: wipe butuh
    // row lama yang masih terlihat, dan _animateTo() menimpa _lastLevel.
    const prevLevel = this._lastLevel;
    const prevCardContent = this._lastCardContent;
    const prevCardRow = this._lastCardRow;
    // Keputusan banner didahulukan dari keputusan kartu: selama island sanggup
    // jadi wajah notifikasi, shell tidak boleh menampilkan yang kedua — dan itu
    // berlaku bahkan ketika island sedang tertidur.
    this._syncBannerBlock();
    const player = this._pick();
    // Tidak ada trek, tidak ada notifikasi, tidak ada pointer: biarkan island
    // tertidur di dalam panel. Yang membangunkannya hanya _animateTo lewat
    // _unstash. Cek ini di depan supaya dwell tidak memasang alarm untuk isi
    // yang tidak ada.
    if (this._stowed && !this._hasContent(player))
      return;
    const raw = this._decideState(player);
    let content = this._debounceState(raw);
    // State lama yang sedang ditahan bisa kehilangan isinya di tengah dwell
    // (kartu notif masih dilukis padahal _showing sudah kedaluwarsa). Kalau
    // tidak ada yang bisa dilukis, terima kandidat barunya.
    if ((content === 'notif' && !this._showing && !this._showingActivity) || (content === 'media' && !player))
      content = raw;
    // Card adalah permintaan eksplisit; kalau isinya sudah jadi idle, tidak ada
    // lagi yang bisa dibuka.
    if (this._cardOpen && content !== 'notif') {
      if (this._cardMode === 'media' && !player)
        content = 'telemetry';
      else if (this._cardMode)
        content = this._cardMode;
      else if (content === 'idle')
        content = (this._ambient()?.id === 'weather') ? 'weather' : 'telemetry';
    } else if (content === 'idle') {
      this._cardOpen = false;
    }

    // Isi dihitung dulu, baru level: _peekUntil yang dipasang di sini adalah
    // yang membuat level berikutnya jadi 'peek'.
    const isi = this._signature(player, content);
    if (isi !== this._isi) {
      this._isi = isi;
      if (content !== 'idle') {
        this._peekUntil = monoMs() + this._opt.peekMs;
        // Isi baru = ada yang diumumkan, jadi jam idle mulai dari sekarang.
        // Tanpa ini island yang sudah terlanjur tidur tidak pernah bangun lagi
        // untuk trek berikutnya.
        this._wake();
      }
    }
    const level = this._levelFor(content);
    if (!level) {
      this._level = null;
      // Isi yang habis dibiarkan menempel sampai grace _tick() berhitung (celah
      // antar trek tidak boleh jadi kedip). Pengumuman yang sudah selesai tidak
      // punya alasan untuk tetap duduk di layar.
      if (content !== 'idle' || this._fullscreen)
        this._stow();
      return;
    }
    this._armOutside(level === 'card' && (content === 'media' || content === 'weather' || content === 'telemetry' || content === 'agent' || content === 'timer' || content === 'drop' || content === 'clip' || content === 'cmd' || content === 'radio' || content === 'radar' || content === 'ignition'));

    // Jam menit masuk ke kunci lukisan pill, bukan ke signature isi: pill harus
    // mengganti angkanya sekali semenet, tapi card media tidak boleh tergambar
    // ulang karena jam. Badge masuk ke kunci yang sama, bukan ke signature:
    // antrean yang berubah bukan pengumuman baru, ia hanya angka di sudut pil —
    // di signature dia akan ikut memperpanjang peek dan membangunkan island.
    const jam = GLib.DateTime.new_now_local().format('%H:%M');
    const badge = this._unread();
    // Card media tidak memuat badge, jadi angkanya tidak boleh menggambarnya
    // ulang; pill, peek dan card notif selalu memuat.
    const kunci = level === 'card'
      ? content === 'notif' ? `${isi}|${level}|${badge}` : `${isi}|${level}`
      : `${isi}|${level}|${jam}|${badge}`;

    // Isi yang tidak berubah tidak digambar ulang. Tiap set_text memicu request
    // layout pada card yang sedang di-morph, dan render ulang tanpa perubahan
    // itulah yang terbaca mata sebagai kedip.
    if (kunci === this._sig && !this._stowed)
      return;
    this._sig = kunci;

    // Konten baru datang di tengah wipe: mendaratkan wipe dulu. Menahan render
    // sampai animasi selesai jauh lebih rumit dan bisa meninggalkan row yang
    // salah terlihat kalau ada notifikasi yang menang.
    if (this._trans && this._trans.content !== content)
      this._finishWipe();

    const card = level === 'card';
    this._cardBox.visible = true;
    if (this._dock)
      this._dock.visible = false;
    this._syncDock(content);
    if (this._pillTabs) {
      this._pillTabs.visible = card && content !== 'notif';
      this._syncPillTabs(content);
    }

    // Wipe hanya untuk perpindahan yang terlihat: buka kartu pertama, atau
    // pindah menu. Notifikasi punya ukuran sendiri dan tidak ikut di-wipe.
    // Mode off berarti tidak ada gerak sama sekali: wipe tanpa objek terlihat
    // seperti garis potong yang menyapu teks, jadi off tetap memakai fade lama.
    const wipe = this._opt.fxMode !== 'off' && card && content !== 'notif'
      && prevCardContent !== 'notif'
      && (prevLevel !== 'card' || (prevCardContent && prevCardContent !== content));
    const outgoing = prevLevel === 'card' && prevCardContent !== content
      ? prevCardRow
      : (prevLevel === 'pill' && card ? this._pillRow : null);
    this._pillRow.visible = !card || (wipe && outgoing === this._pillRow);
    this._mediaRow.visible = card && content === 'media';
    if (this._progress)
      this._progress.visible = false;
    this._notifRow.visible = card && content === 'notif';
    this._weatherRow.visible = card && content === 'weather';
    this._telemetryRow.visible = card && content === 'telemetry';
    this._agentsRow.visible = card && content === 'agent';
    this._timerRow.visible = card && content === 'timer';
    this._dropRow.visible = card && content === 'drop';
    this._clipRow.visible = card && content === 'clip';
    this._cmdRow.visible = card && content === 'cmd';
    this._radioRow.visible = card && content === 'radio';
    this._radarRow.visible = card && content === 'radar';
    this._ignitionRow.visible = card && content === 'ignition';
    if (this._hudRow)
      this._hudRow.visible = false;
    // Render ulang di tengah wipe (tick telemetri mengubah angka CPU setiap
    // 500 ms) akan menyembunyikan row lama lewat blok di atas, dan separuh
    // kartu yang belum ter-reveal jadi kosong. Row yang sedang jadi alas wipe
    // tidak boleh ikut disembunyikan sampai wipe-nya mendarat.
    if (this._trans && this._trans.outgoing)
      this._trans.outgoing.visible = true;

    if (card && content === 'notif')
      this._fillNotif(badge);
    else if (card && content === 'media')
      this._fillMedia(player);
    else if (card && content === 'weather')
      this._fillWeather();
    else if (card && content === 'telemetry')
      this._fillTelemetry();
    else if (card && content === 'agent')
      this._fillAgents();
    else if (card && content === 'timer')
      this._fillTimer();
    else if (card && content === 'drop')
      this._fillDrop();
    else if (card && content === 'clip')
      this._fillClip();
    else if (card && content === 'cmd')
      this._fillCmd();
    else if (card && content === 'radio')
      this._fillRadio();
    else if (card && content === 'radar')
      this._fillRadar();
    else if (card && content === 'ignition')
      this._fillIgnition();
    else
      this._fillPill(player, content, jam, badge);

    // Morph jika bentuk berganti, island baru bangun, atau ukuran belum sinkron target.
    // Ganti trek di dalam level yang sama menurunkan opacity/isi, bukan ukuran.
    const targetW = this._capFor(level, content);
    const targetH = this._heightFor(level, content);
    const bentuk = `${level}|${content}`;
    const needsMorph = bentuk !== this._shape || this._stowed ||
      (!this._bloomTimerId && (this._island.width !== targetW || this._island.height !== targetH)) ||
      (this._bloomTimerId && (this._targetW !== targetW || this._targetH !== targetH));
    if (needsMorph)
      this._animateTo(level, content);
    if (wipe)
      this._startWipe(content, this._rowFor(content), outgoing, this._navDir || 1);
    this._navDir = 0;
    const asal = content === 'media' ? player.identity
      : content === 'notif' ? String(this._showingActivity?.source ?? this._showing?.src?.title ?? '?') : '';
    // ambient ikut dicetak: provider adalah satu-satunya bagian island yang tidak
    // bisa dibuktikan dari screenshot (pil kosong dan pil mati terlihat sama),
    // dan rig membacanya dari sini.
    const amb = content === 'idle'
      ? ` ambient=${this._ambientId ?? '-'}`
        // Nilainya ikut, bukan hanya id: "siapa yang merekam" adalah satu-satunya
        // alasan tenant privacy ada, dan screenshot tidak bisa membacanya.
        + (this._ambientNilai ? `:${this._ambientNilai}` : '')
      : '';
    log(`noir-island: ${asal ? `${content} <- ${asal}` : content} ${level} ${this._geo}${amb}`
      + ` antre=${badge}`);
    this._state = content;
    this._level = level;
    this._shape = bentuk;
    // Setelah _level terisi: gantian jam ↔ Cavallino di kotak pill mengikuti
    // level (angka yang di peek/card, logo yang di pill).
    this._syncLogo();
    // Row terakhir yang menempati kartu. Dipakai wipe berikutnya sebagai alas.
    this._lastCardContent = card ? content : null;
    this._lastCardRow = card ? this._rowFor(content) : null;
    if (!this._stowed && this._island?.visible) {
      const curW = this._island.width || targetW;
      const curH = this._island.height || targetH;
      const curX = this._island.x || this._anchor(curW)[0];
      this._syncHorizonRail(curW, curX, curH);
    }
  }

  _fillPill(player, content, jam, badge) {
    // Pill media selalu membawa jam di slot kicker: di level pill angka itu cuma
    // pengiring, di peek/card dialah pengganti jam panel — island tidak boleh
    // memakan jam lalu menggantinya dengan judul lagu. Slot ambient berbeda: di
    // sana provider yang memutuskan, dan tanpa provider pil memang hanya berisi
    // titik rosso.
    if (content === 'media') {
      const wsIdx = global.workspace_manager ? global.workspace_manager.get_active_workspace_index() + 1 : 1;
      this._pillKicker.set_text(`G${wsIdx} · ${jam}`);
      this._pillText.set_text(player.meta.title);
      if (this._pillEq) {
        this._pillEq.visible = true;
        this._updateEq(player);
      }
    } else {
      const p = this._ambient();
      this._pillKicker.set_text(p?.kicker() ? jam : '');
      this._pillText.set_text(p?.nilai() ?? '');
      if (this._pillEq)
        this._pillEq.visible = false;
    }
    // Antrean tetap terlihat saat island diam: notifikasi yang tertahan
    // (fullscreen / DND) tidak boleh hilang tanpa jejak.
    this._pillBadge.visible = badge > 0;
    this._pillBadge.set_text(badge > 0 ? `+${badge}` : '');
  }

  _fillMedia(player) {
    const m = player.meta;
    // Trek berganti saat kartunya sudah di layar: teks diturunkan ke opacity 0
    // dulu, diisi, lalu dinaikkan — tanpa itu ada satu frame yang mencampur
    // judul lagu lama dengan artis lagu baru.
    const kunci = m.key || `${m.title}|${m.artist}`;
    const ganti = kunci !== this._shownKey;
    this._shownKey = kunci;
    if (ganti)
      this._mediaRow.set_opacity(0);
    this._mTitle.set_text(m.title);
    this._mArtist.set_text(m.artist || player.identity);
    this._mAlbum.set_text(m.album);
    if (this._devicePill)
      this._devicePill.set_text(player.identity || 'Speaker');
    this._fitText();
    this._setPlayIcon(player.status);
    // canControl/canSeek selama ini terbaca di bus lalu dibuang. Sekarang keduanya
    // dipakai: player yang tidak mau dikendalikan tidak boleh ditawari tombol, dan
    // rail yang tidak bisa di-seret tidak boleh bereaksi terhadap klik.
    const boleh = player.canControl !== false;
    this._btnPrev.visible = boleh && player.canPrev !== false;
    this._btnNext.visible = boleh && player.canNext !== false;
    this._btnPlay.visible = boleh;
    if (this._progress)
      this._progress.reactive = boleh && player.canSeek !== false && !!m.length;
    if (this._waveScrubber)
      this._waveScrubber.reactive = boleh && player.canSeek !== false && !!m.length;
    this._loadCover(m.art, m.key);
    this._updateProgress(player);
    if (ganti) {
      this._rampTo(this._mediaRow, TULIS_OPACITY, 255, {dari: 0});
    }

    const lyricKey = `${m.title}|${m.artist}`;
    if (lyricKey !== this._lyricsKey) {
      this._lyricsKey = lyricKey;
      this._currentLyrics = this._lyricsCache.get(lyricKey) || null;
      if (this._mLyric) {
        this._mLyric.visible = false;
        this._mLyric.set_text('');
      }
    }
    if (this._lyricsCache.has(lyricKey)) {
      this._currentLyrics = this._lyricsCache.get(lyricKey);
      this._updateLyrics(player);
    } else if (this._lyricsFetching !== lyricKey) {
      this._fetchLyrics(player);
    }
  }

  // Waktu tidak pernah dikorbankan. "0:12 / 3:30" adalah alasan orang membuka
  // card media, dan menyembunyikannya terbukti tidak membuat judul panjang
  // benar-benar muat (rig: judul tetap terpotong, waktunya hilang). Yang mengalah
  // adalah baris sekunder — album lebih dulu, lalu artis — sesuai urutan
  // prioritas; judul selalu tinggal sendiri dan memotong dirinya dengan elipsis.
  _fitText() {
    this._mArtist.visible = true;
    this._mAlbum.visible = false;
  }

  _updateProgress(player) {
    const m = player.meta;
    let elapsed = player.status === 'Playing'
      ? player.pos + player.rate * (monoMs() - player.posAt) / 1000
      : player.pos;
    // Dead reckoning tidak boleh melampaui panjang trek: sampel Position bisa
    // tertinggal satu tick, dan "44:17 / 4:04" lebih buruk daripada diam di 4:04.
    elapsed = Math.max(0, m.length ? Math.min(elapsed, m.length) : elapsed);
    if (this._timeElapsed)
      this._timeElapsed.set_text(mmss(elapsed));
    if (this._timeTotal)
      this._timeTotal.set_text(m.length ? mmss(m.length) : '--:--');
    this._time.set_text(m.length
      ? `${mmss(elapsed)} / ${mmss(m.length)}` : mmss(elapsed));
    const ratio = m.length ? Math.min(1, Math.max(0, elapsed / m.length)) : 0;
    const isPlaying = player.status === 'Playing';
    const futureElapsed = (isPlaying && m.length)
      ? Math.min(m.length, elapsed + (TICK_MS / 1000) * (player.rate || 1.0))
      : elapsed;
    const futureRatio = m.length ? Math.min(1, Math.max(0, futureElapsed / m.length)) : 0;

    // Proyeksikan pergerakan playhead ke depan sepanjang TICK_MS dengan laju linear
    // sehingga animasi meluncur mulus 60fps tanpa lagging atau jitter.
    if (this._progressFill) {
      this._progressFill.ease({
        width: Math.round(this._progW * (isPlaying ? futureRatio : ratio)),
        duration: isPlaying ? TICK_MS : 120,
        mode: isPlaying ? Clutter.AnimationMode.LINEAR : Clutter.AnimationMode.EASE_OUT_QUAD,
      });
    }
    if (this._scrubberFill && this._scrubberTrack) {
      const trackW = this._scrubberTrack.get_allocation_box().get_width();
      if (trackW > 0) {
        this._scrubberFill.ease({
          width: Math.round(trackW * (isPlaying ? futureRatio : ratio)),
          duration: isPlaying ? TICK_MS : 120,
          mode: isPlaying ? Clutter.AnimationMode.LINEAR : Clutter.AnimationMode.EASE_OUT_QUAD,
        });
      }
    }
    if (this._waveBars && this._waveBars.length > 0) {
      const activeCount = Math.floor(ratio * this._waveBars.length) - 1;
      for (let i = 0; i < this._waveBars.length; i++) {
        if (i <= activeCount)
          this._waveBars[i].add_style_class_name('noir-island-wave-bar--active');
        else
          this._waveBars[i].remove_style_class_name('noir-island-wave-bar--active');
      }
    }
    this._updateLyrics(player, elapsed);
    this._updateRevLights(player, elapsed);
    this._updateEq(player);
  }

  _fillNotif(badge) {
    if (this._showingActivity) {
      const act = this._showingActivity;
      this._nKicker.set_text(act.source ? act.source.toUpperCase() : 'ACTIVITY');
      if (act.priority === 'urgent' || act.status === 'error') {
        this._nKicker.add_style_class_name('noir-island-kicker--hot');
      } else {
        this._nKicker.remove_style_class_name('noir-island-kicker--hot');
      }
      this._nTitle.set_text(act.title || '');
      const bodyText = this._oneLine(act.subtitle || '', BODY_MAX);
      this._nBody.set_text(bodyText);
      this._nBody.visible = !!bodyText;
      this._badge.visible = badge > 0;
      this._badge.set_text(badge > 0 ? `+${badge}` : '');
      this._fillActivityActions(act);
      return;
    }

    const {src, n} = this._showing;
    const critical = n.urgency >= Urgency.CRITICAL;
    if (critical) {
      this._nKicker.set_text('📻 Team Radio: Race Engineer');
      this._nKicker.add_style_class_name('noir-island-kicker--hot');
      if (this._shownNotif !== n)
        this._playSfx('radio');
    } else {
      this._nKicker.set_text(String(src.title || 'Notifikasi'));
      this._nKicker.remove_style_class_name('noir-island-kicker--hot');
    }
    this._nTitle.set_text(n.title || '');
    const bodyText = this._oneLine(n.body || '', BODY_MAX);
    this._nBody.set_text(bodyText);
    this._nBody.visible = !!bodyText;
    this._badge.visible = badge > 0;
    this._badge.set_text(badge > 0 ? `+${badge}` : '');
    this._iconBin.set_child(this._notifIcon(src));
    this._fillActions(n);
    // Rel rosso adalah gestur masuknya kartu: dialirkan dari tepi atas ke bawah
    // sekali per notifikasi. Baris ini dipanggil ulang tiap ada kejadian lain,
    // jadi animasinya dibedakan lewat identitas notifikasinya, tidak tiap render.
    if (this._shownNotif !== n) {
      this._shownNotif = n;
      this._rail.set_pivot_point(0.5, 0);
      this._rampTo(this._rail, TULIS_SCALE_Y, 1, {dari: 0, dur: RAIL_MS});
    }
  }

  _fillActivityActions(act) {
    this._actBox.destroy_all_children();
    const acts = (act.actions || []).slice(0, ACT_MAX);
    for (const a of acts) {
      const label = this._oneLine(a.label || '', ACT_LABEL_MAX);
      if (!label)
        continue;
      this._actBox.add_child(this._textButton(
        label, () => {
          if (act.id && act.id.startsWith('approval-')) {
            try {
              const replyFile = Gio.File.new_for_path(`/tmp/island-${act.id}.reply`);
              replyFile.replace_contents(a.id, null, false, Gio.FileCreateFlags.REPLACE_DESTINATION, null);
            } catch (_) {}
          }
          if (this._liveActivityEngine)
            this._liveActivityEngine.dismiss(act.id);
          this._render();
        }, 'noir-island-btn--act'));
    }
  }

  _fillAgents() {
    if (!this._hermesBridge || !this._personaWidgets)
      return;
    const state = this._hermesBridge.getState();
    const personas = state.personas || {};

    for (const [id, w] of Object.entries(this._personaWidgets)) {
      const p = personas[id];
      if (!p) continue;

      if (p.warning) {
        w.dot.set_style('background-color: #ff9f0a;');
        w.status.set_text(p.warning.includes('Conflict') ? 'Telegram Conflict' : 'Warning');
        w.status.set_style('color: #ff9f0a;');
      } else if (p.status === 'online') {
        w.dot.set_style('background-color: #30d158;');
        w.status.set_text(p.telegram === 'connected' ? 'Online · TG Active' : 'Online · Active');
        w.status.set_style('color: #30d158;');
      } else {
        w.dot.set_style('background-color: #8e8e93;');
        w.status.set_text('Offline');
        w.status.set_style('color: #8e8e93;');
      }
    }

    if (this._scheduleMonitor && this._schedLabel) {
      const summary = this._scheduleMonitor.getSummary();
      this._schedLabel.set_text(summary || 'No scheduled jobs upcoming');
    }
  }

  // Tombol bawaan notifikasi: shell memasang "Show in Files" pada screenshot,
  // pembuat pesan boleh memasang aksinya sendiri. Dua yang muat terbaca di
  // satu baris; sisanya tetap tersedia di banner asli.
  _fillActions(n) {
    this._actBox.destroy_all_children();
    const acts = (n.actions || []).slice(0, ACT_MAX);
    for (const a of acts) {
      const label = this._oneLine(a.label || '', ACT_LABEL_MAX);
      if (!label)
        continue;
      this._actBox.add_child(this._textButton(
        label, () => this._invokeAction(n, a), 'noir-island-btn--act'));
    }
    this._actBox.visible = this._actBox.get_n_children() > 0;
    // "Buka" adalah aksi tunggal milik island; begitu notifikasinya punya
    // tombol sendiri, dua pintu ke satu tempat jadi satu.
    this._btnOpen.visible = !this._actBox.visible;
  }

  _invokeAction(n, action) {
    this._wake();
    try {
      action.activate();
    } catch (e) {
      log(`noir-island: aksi "${action.label}" gagal: ${e.message}`);
    }
  }

  _notifIcon(src) {
    const ic = src?.icon;
    if (ic instanceof Gio.Icon)
      return new St.Icon({gicon: ic, icon_size: 22});
    if (typeof ic === 'string' && ic)
      return new St.Icon({icon_name: ic, icon_size: 22});
    return new St.Icon({
      icon_name: 'preferences-system-notifications-symbolic',
      icon_size: 22,
    });
  }

  _oneLine(text, max) {
    // Body notifikasi boleh berisi markup Pango; yang membaca pill bukan
    // penanda tangannya.
    const flat = text.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
  }

  _dndOff() {
    return !this._notifSettings.get_boolean('show-banners');
  }

  _fillWeather() {
    const i = this._weatherInfo;
    if (!i || !i.is_valid())
      return;
    const [hasT, t] = i.get_value_temp(GWeather.TemperatureUnit.CENTIGRADE);
    const tempStr = hasT ? `${Math.round(t)}°` : '--°';
    const cityStr = this._weatherCityName || 'Cuaca';
    const summary = String(i.get_weather_summary() ?? '');
    const condStr = summary.includes(': ') ? summary.split(': ')[1] : summary;
    const iconName = i.get_symbolic_icon_name() || 'weather-clear-symbolic';

    const cond = condStr === 'Unknown' ? '' : condStr;
    this._wIcon.set_icon_name(iconName);
    this._wCity.set_text(cityStr);
    this._wCond.set_text(cond);
    this._wCondRow.visible = cond !== '';
    this._wTemp.set_text(tempStr);

    const list = i.get_forecast_list() ?? [];
    let minT = 999;
    let maxT = -999;
    const validHours = [];

    // Loop mulai dari index 1 untuk menghindari forecast_list[0] rusak (epoch=0)
    for (let idx = 1; idx < list.length && idx <= 24; idx++) {
      const item = list[idx];
      const [hasVal, tempVal] = item.get_value_temp(GWeather.TemperatureUnit.CENTIGRADE);
      const [hasUp, epoch] = item.get_value_update();
      if (!hasVal || !hasUp || epoch <= 0)
        continue;
      if (tempVal < minT) minT = tempVal;
      if (tempVal > maxT) maxT = tempVal;

      if (validHours.length < 4) {
        const dt = GLib.DateTime.new_from_unix_local(epoch);
        const jam = dt ? dt.format('%H:%M') : '';
        const hIcon = item.get_symbolic_icon_name() || 'weather-clear-symbolic';
        validHours.push({
          jam,
          icon: hIcon,
          temp: `${Math.round(tempVal)}°`,
        });
      }
    }

    if (minT <= maxT && minT !== 999) {
      this._wRange.set_text(`${Math.round(maxT)}° / ${Math.round(minT)}°`);
      this._wRangeRow.visible = true;
    } else {
      this._wRangeRow.visible = false;
    }

    for (let slotIdx = 0; slotIdx < 4; slotIdx++) {
      const slot = this._wSlots[slotIdx];
      const data = validHours[slotIdx];
      if (data) {
        slot.jam.set_text(data.jam);
        slot.icon.set_icon_name(data.icon);
        slot.temp.set_text(data.temp);
        slot.box.visible = true;
      } else {
        slot.box.visible = false;
      }
    }
  }

  _sampleTelemetry() {
    try {
      const [okStat, bytesStat] = GLib.file_get_contents('/proc/stat');
      if (okStat) {
        const statStr = new TextDecoder().decode(bytesStat);
        const parts = statStr.split('\n')[0].trim().split(/\s+/).slice(1).map(Number);
        const total = parts.reduce((a, b) => a + b, 0);
        const idle = parts[3] + (parts[4] || 0);
        if (this._lastCpuTotal > 0 && total > this._lastCpuTotal) {
          const diffTotal = total - this._lastCpuTotal;
          const diffIdle = idle - this._lastCpuIdle;
          this._cpuUsage = Math.max(0, Math.min(100, Math.round((1 - diffIdle / diffTotal) * 100)));
        }
        this._lastCpuTotal = total;
        this._lastCpuIdle = idle;

        // Beban per inti: ban 3D memakainya sebagai kecepatan putar per roda,
        // jadi harus dari inti yang sama, bukan rata-rata.
        const cores = [];
        for (const line of statStr.split('\n')) {
          const m = line.match(/^cpu(\d+)\s+(.*)$/);
          if (!m)
            continue;
          const p = m[2].trim().split(/\s+/).map(Number);
          const totalC = p.reduce((a, b) => a + b, 0);
          cores.push({total: totalC, idle: p[3] + (p[4] || 0)});
        }
        const prev = this._prevCores;
        this._cores = cores.map((c, i) => {
          const q = prev?.[i];
          if (!q || c.total <= q.total)
            return 0;
          const dt = c.total - q.total;
          return Math.max(0, Math.min(100,
            Math.round((1 - (c.idle - q.idle) / dt) * 100)));
        });
        this._prevCores = cores;
      }
    } catch (_) {}

    try {
      const [okMem, bytesMem] = GLib.file_get_contents('/proc/meminfo');
      if (okMem) {
        const memStr = new TextDecoder().decode(bytesMem);
        const totalMatch = memStr.match(/MemTotal:\s+(\d+)\s+kB/);
        const availMatch = memStr.match(/MemAvailable:\s+(\d+)\s+kB/);
        if (totalMatch && availMatch) {
          const totalKb = parseInt(totalMatch[1], 10);
          const availKb = parseInt(availMatch[1], 10);
          const usedKb = totalKb - availKb;
          this._memPct = Math.round((usedKb / totalKb) * 100);
          this._memUsedText = `${(usedKb / 1048576).toFixed(1)}G`;
          this._memTotalText = `${(totalKb / 1048576).toFixed(1)}G`;
        }
      }
    } catch (_) {}

    try {
      const [okNet, bytesNet] = GLib.file_get_contents('/proc/net/dev');
      if (okNet) {
        const netStr = new TextDecoder().decode(bytesNet);
        const lines = netStr.split('\n');
        let rx = 0;
        let tx = 0;
        for (const line of lines) {
          if (!line.includes(':') || line.includes('lo:'))
            continue;
          const cols = line.split(':')[1].trim().split(/\s+/).map(Number);
          rx += cols[0] || 0;
          tx += cols[8] || 0;
        }
        const now = monoMs();
        if (this._lastNetSample > 0 && now > this._lastNetSample) {
          const dtSec = (now - this._lastNetSample) / 1000;
          const rxRate = Math.max(0, (rx - this._lastNetRx) / dtSec);
          const txRate = Math.max(0, (tx - this._lastNetTx) / dtSec);
          const fmtRate = (bytes) => {
            if (bytes >= 1048576)
              return `${(bytes / 1048576).toFixed(1)}M/s`;
            return `${Math.round(bytes / 1024)}K/s`;
          };
          this._netRxText = fmtRate(rxRate);
          this._netTxText = fmtRate(txRate);
        }
        this._lastNetRx = rx;
        this._lastNetTx = tx;
        this._lastNetSample = now;
      }
    } catch (_) {}

    if (this._cpuUsage > 60) {
      if (this._island && !this._turboActive) {
        this._turboActive = true;
        this._island.add_style_class_name('noir-island--turbo-flame');
      }
    } else {
      if (this._turboActive) {
        this._turboActive = false;
        if (this._island)
          this._island.remove_style_class_name('noir-island--turbo-flame');
      }
    }
  }

  // ------------------------------------------------------------- sensor nyata
  //
  // Prinsip: angka di kartu telemetri harus berasal dari sensor. Kalau sensor
  // tidak ada, nilainya tetap ditampilkan tetapi diberi tanda "~" dan kelas
  // redup. Menyamarkan estimasi sebagai pembacaan sensor adalah satu-satunya
  // kebohongan yang benar-benar berbahaya di sini, karena user memakainya untuk
  // memutuskan apakah mesinnya kepanasan.

  _readThermalZones() {
    const zones = [];
    let dir = null;
    try {
      dir = GLib.Dir.open('/sys/class/thermal', 0);
      let name;
      while ((name = dir.read_name()) !== null) {
        if (!name.startsWith('thermal_zone'))
          continue;
        const base = `/sys/class/thermal/${name}`;
        const [okType, typeBuf] = GLib.file_get_contents(`${base}/type`);
        const [okTemp, tempBuf] = GLib.file_get_contents(`${base}/temp`);
        if (!okType || !okTemp)
          continue;
        const type = new TextDecoder().decode(typeBuf).trim();
        const raw = parseInt(new TextDecoder().decode(tempBuf).trim(), 10);
        if (!Number.isFinite(raw) || raw <= 0)
          continue;
        // Sebagian driver melaporkan miliderajat, sebagian derajat.
        zones.push({type, temp: Math.round(raw > 1000 ? raw / 1000 : raw)});
      }
    } catch (_) {
      // /sys tidak ada (container, sandbox ketat): bukan alasan mematikan kartu.
    } finally {
      if (dir) {
        try {
          dir.close();
        } catch (_) {}
      }
    }
    return zones;
  }

  _sampleThermal() {
    const zones = this._readThermalZones();
    // x86_pkg_temp adalah paket CPU. acpitz sering hanya suhu chassis dan
    // terbaca jauh lebih rendah, jadi urutannya bukan selera.
    let found = null;
    for (const want of ['x86_pkg_temp', 'TCPU_PCI', 'acpitz']) {
      found = zones.find(z => z.type === want) ?? null;
      if (found)
        break;
    }
    this._thermalZones = zones;
    if (found) {
      this._cpuTemp = found.temp;
      this._cpuTempSrc = found.type;
    } else {
      this._cpuTemp = Math.round(42 + (this._cpuUsage || 0) * 0.45);
      this._cpuTempSrc = null;
    }
  }

  // nvidia-smi dipanggil asinkron dan dibatasi 2 dtk sekali: di laptop hybrid,
  // query ini membangunkan dGPU, jadi tidak boleh jalan saat kartu tertutup
  // (pemanggilnya _fillTelemetry, yang hanya hidup saat kartu terbuka).
  _refreshGpu(now) {
    if (this._gpuState === 'missing' || this._gpuBusy)
      return;
    if (now - this._gpuAt < 2000)
      return;
    this._gpuAt = now;
    this._gpuBusy = true;

    let proc;
    try {
      proc = Gio.Subprocess.new(
        ['nvidia-smi', '--query-gpu=temperature.gpu,utilization.gpu',
          '--format=csv,noheader,nounits'],
        Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
    } catch (e) {
      // Biner tidak ada: jangan coba lagi setiap 2 dtk selamanya.
      this._gpuState = 'missing';
      this._gpuBusy = false;
      return;
    }

    proc.communicate_utf8_async(null, null, (p, res) => {
      this._gpuBusy = false;
      try {
        const [, out] = p.communicate_utf8_finish(res);
        const [t, u] = String(out).trim().split(',')
          .map(v => parseInt(v.trim(), 10));
        if (Number.isFinite(t)) {
          this._gpuTemp = t;
          this._gpuLoad = Number.isFinite(u) ? u : null;
          this._gpuState = 'ok';
        }
      } catch (e) {
        // Satu kegagalan (driver di-reset, dst.) tidak mematikan pembacaan
        // berikutnya; state dibiarkan apa adanya.
      }
    });
  }

  _fillTelemetry() {
    this._sampleTelemetry();
    this._sampleThermal();
    this._refreshGpu(monoMs());

    // CPU Pill
    this._telemHero.set_text(`${this._cpuUsage}%`);
    const baseTemp = this._cpuTemp;
    const estimasi = this._cpuTempSrc === null;
    this._telemCpuTitle.set_text(`${estimasi ? '~' : ''}${baseTemp}°C · Turbo`);
    if (this._cpuGauge)
      this._cpuGauge.setPercent(this._cpuUsage);

    // RAM Pill
    const ramPct = this._memPct || 0;
    if (this._telemRamHero)
      this._telemRamHero.set_text(`${ramPct}%`);
    this._telemRamText.set_text(`${this._memUsedText} / ${this._memTotalText}`);
    if (this._ramGauge)
      this._ramGauge.setPercent(ramPct);

    // Network Pill
    const rx = this._netRxText || '0K/s';
    const tx = this._netTxText || '0K/s';
    this._telemTurboText.set_text(`↓${rx}`);
    if (this._telemNetSub) {
      const gpu = this._gpuTemp;
      this._telemNetSub.set_text(gpu === null ? `↑${tx}` : `↑${tx} · ${gpu}°C`);
    }
    if (this._netGauge) {
      const rxNum = parseFloat(rx) || 0;
      const isM = rx.includes('M');
      const rateKb = isM ? rxNum * 1024 : rxNum;
      const netPct = Math.min(100, Math.round((rateKb / 5120) * 100));
      this._netGauge.setPercent(Math.max(8, netPct));
    }

    if (this._tyreTempLabel) {
      this._tyreTempLabel.set_text(`${estimasi ? '~' : ''}${baseTemp}°C`);
      if (estimasi)
        this._tyreTempLabel.add_style_class_name('noir-island-tyre-label--est');
      else
        this._tyreTempLabel.remove_style_class_name('noir-island-tyre-label--est');
    }
    this._pushTyre();
    this._pushRev();
    this._pushTacho();
    this._pushDrs();
    this._pushGantry();
    this._fillPitWall();
  }

  _fillPitWall() {
    if (!this._pitWallManager)
      return;
    const state = this._pitWallManager.getState();
    const isTower = state.mode === 'tower';

    if (this._pwToggleLabel)
      this._pwToggleLabel.set_text(isTower ? 'Tower Mode' : 'OpenF1 Mode');

    if (this._pwTowerPanel)
      this._pwTowerPanel.visible = isTower;
    if (this._pwF1Panel)
      this._pwF1Panel.visible = !isTower;

    if (isTower) {
      if (this._pwHostSlo)
        this._pwHostSlo.set_text(state.host?.sloText || 'LAPTOP 10/10');
      if (this._pwCloudSlo)
        this._pwCloudSlo.set_text(state.cloud?.sloText || 'VM 11/11');
      if (this._pwVpcPing)
        this._pwVpcPing.set_text(`${state.cloud?.latencyMs || 24}ms VPC`);
    } else {
      const f1 = state.f1 || {};
      if (this._pwDriverBadge)
        this._pwDriverBadge.set_text(`${f1.driver || 'LEC'} #${f1.number || '16'}`);
      if (this._pwGapLabel)
        this._pwGapLabel.set_text(f1.gap || '+0.241s');
      if (this._pwLapLabel)
        this._pwLapLabel.set_text(`L${f1.lap || '42/57'}`);
      if (this._pwFlagBadge)
        this._pwFlagBadge.set_text(f1.flag || 'GREEN');
      if (this._pwTireBadge)
        this._pwTireBadge.set_text(f1.tire || 'SOFT');
    }
  }

  _fillTimer() {
    let elapsed = this._timerAccum;
    if (this._timerRunning)
      elapsed += monoMs() - this._timerStart;

    let ratio = 0;
    if (this._timerMode === 'pomodoro') {
      const POMO_TOTAL = 25 * 60 * 1000;
      const remainMs = Math.max(0, POMO_TOTAL - elapsed);
      const remainSec = Math.floor(remainMs / 1000);
      ratio = Math.min(1, Math.max(0, remainMs / POMO_TOTAL));
      if (remainSec === 0) {
        if (!this._pomoDone) {
          this._pomoDone = true;
          this._fxCelebrate();
        }
      } else {
        this._pomoDone = false;
      }
      this._timerModeLabel.set_text(remainSec === 0 ? 'Pit Stop Required' : 'Stint Focus');
      this._timerTimeLabel.set_text(mmss(remainSec));
    } else {
      const sec = Math.floor(elapsed / 1000);
      const ms = Math.floor((elapsed % 1000) / 100);
      ratio = (sec % 60) / 60;
      this._timerModeLabel.set_text('Chronograph');
      this._timerTimeLabel.set_text(`${mmss(sec)}.${ms}`);
    }

    if (this._timerProgFill && this._timerProgTrack) {
      const trackW = this._timerProgTrack.get_allocation_box().get_width();
      if (trackW > 0) {
        this._timerProgFill.ease({
          width: Math.round(trackW * ratio),
          duration: TICK_MS,
          mode: Clutter.AnimationMode.LINEAR,
        });
      }
    }

    // Angka saja tidak menjawab pertanyaan yang muncul setelah melirik kartu:
    // jam ini sedang jalan atau diparkir?
    this._timerStateText.set_text(this._timerRunning
      ? 'Jalan' : (this._timerAccum > 0 ? 'Jeda' : 'Siap'));

    if (this._timerPlayBtn) {
      this._timerPlayBtn.set_child(new St.Icon({
        icon_name: this._timerRunning ? 'media-playback-pause-symbolic' : 'media-playback-start-symbolic',
        icon_size: 16,
      }));
    }
  }

  _fillDrop() {
    if (!this._dropRow)
      return;

    if (this._dropletStatusLabel) {
      this._dropletStatusLabel.set_text(this._dropletManager?.getStatusText() || 'Siap');
    }

    if (this._droppedFiles.length === 0) {
      if (this._dropEmptyBox)
        this._dropEmptyBox.visible = true;
      if (this._dropItemsBox) {
        this._dropItemsBox.visible = false;
        this._dropItemsBox.destroy_all_children();
      }
      this._dropTitle?.set_text('Rosso Notch Drop');
      this._dropHero?.set_text('0 berkas');
      this._dropSub?.set_text('Menunggu berkas');
      this._dropTile?.remove_style_class_name('noir-island-drop-tile--active');
      return;
    }

    if (this._dropEmptyBox)
      this._dropEmptyBox.visible = false;
    if (this._dropItemsBox) {
      this._dropItemsBox.visible = true;
      this._dropItemsBox.destroy_all_children();

      const displayFiles = this._droppedFiles.slice(0, 2);
      for (const file of displayFiles) {
        const capsule = new St.BoxLayout({
          style_class: 'noir-island-drop-item',
          reactive: true,
          x_expand: true,
          y_align: Clutter.ActorAlign.CENTER,
        });

        try {
          DND.makeDraggable(capsule, {manualMode: false});
          capsule._delegate = {
            get_uris: () => [file.uri],
            get_uri_list: () => file.uri,
            realFile: file.uri && file.uri.startsWith('file://') ? Gio.File.new_for_uri(file.uri) : null,
          };
        } catch (_) {}

        const icon = new St.Icon({
          style_class: 'noir-island-drop-item-icon',
          icon_name: file.iconName || 'text-x-generic-symbolic',
          icon_size: 20,
          y_align: Clutter.ActorAlign.CENTER,
        });

        const meta = new St.BoxLayout({
          style_class: 'noir-island-drop-item-meta',
          vertical: true,
          x_expand: true,
          y_align: Clutter.ActorAlign.CENTER,
        });
        const nameLabel = new St.Label({
          style_class: 'noir-island-drop-item-name',
          text: this._oneLine(file.name || 'Berkas', 24),
          y_align: Clutter.ActorAlign.CENTER,
        });
        const sizeLabel = new St.Label({
          style_class: 'noir-island-drop-item-size',
          text: file.size || 'ukuran tidak diketahui',
          y_align: Clutter.ActorAlign.CENTER,
        });
        meta.add_child(nameLabel);
        meta.add_child(sizeLabel);

        const actions = new St.BoxLayout({
          style_class: 'noir-island-drop-actions',
          x_align: Clutter.ActorAlign.END,
          y_align: Clutter.ActorAlign.CENTER,
        });

        const btnOpen = new St.Button({
          style_class: 'noir-island-drop-btn',
          can_focus: true,
        });
        btnOpen.set_child(new St.Label({text: 'Buka'}));
        btnOpen.connect('clicked', () => {
          try {
            Gio.AppInfo.launch_default_for_uri(file.uri, null);
          } catch (_) {
            this._spawnOut(['xdg-open', file.path || file.uri], () => {});
          }
        });

        const btnCopy = new St.Button({
          style_class: 'noir-island-drop-btn',
          can_focus: true,
        });
        btnCopy.set_child(new St.Label({text: 'Salin'}));
        btnCopy.connect('clicked', () => {
          St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, file.path || file.uri);
          if (this._dropHero)
            this._dropHero.set_text('Disalin!');
        });

        const btnDel = new St.Button({
          style_class: 'noir-island-drop-btn',
          can_focus: true,
        });
        btnDel.set_child(new St.Label({text: '✕'}));
        btnDel.connect('clicked', () => {
          this._droppedFiles = this._droppedFiles.filter(f => f.uri !== file.uri);
          this._fillDrop();
        });

        actions.add_child(btnOpen);
        actions.add_child(btnCopy);
        actions.add_child(btnDel);

        capsule.add_child(icon);
        capsule.add_child(meta);
        capsule.add_child(actions);

        this._dropItemsBox.add_child(capsule);
      }
    }

    const count = this._droppedFiles.length;
    this._dropHero?.set_text(`${count} berkas`);
    const top = this._droppedFiles[0];
    this._dropTitle?.set_text(top.name || 'File Tersimpan');
    this._dropSub?.set_text(top.size || 'ukuran tidak diketahui');
    this._dropTile?.add_style_class_name('noir-island-drop-tile--active');
  }

  _syncClip() {
    try {
      St.Clipboard.get_default().get_text(St.ClipboardType.CLIPBOARD, (_, text) => {
        if (!text || text === this._lastClipText)
          return;
        this._lastClipText = text;
        const trimmed = text.trim();
        if (!trimmed)
          return;
        this._clipStack = [trimmed, ...this._clipStack.filter(x => x !== trimmed)].slice(0, 5);
        if (this._clipRow && this._clipRow.visible)
          this._fillClip();
      });
    } catch (_) {}
  }

  _fillClip() {
    if (this._clipStack.length === 0) {
      this._clipTitle.set_text('PAPAN KLIP KOSONG');
      this._clipHero.set_text('0');
      this._clipSub.set_text('menunggu salinan');
      this._clipSwatch.visible = false;
      return;
    }
    const current = this._clipStack[0];
    const isHex = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(current);
    if (isHex) {
      this._clipSwatch.set_style(`background-color: ${current};`);
      this._clipSwatch.visible = true;
      this._clipTitle.set_text(`WARNA HEX: ${current.toUpperCase()}`);
    } else {
      this._clipSwatch.visible = false;
      // Teks penuh dibiarkan utuh: judul punya ellipsize sendiri, dan memotong
      // di sini membuat sisa isi tidak pernah bisa terbaca seberapa panjang.
      this._clipTitle.set_text(current.replace(/\s+/g, ' '));
    }
    this._clipHero.set_text(String(this._clipStack.length));
    this._clipSub.set_text(`${current.length} karakter`);
  }

  // Spawn sinkron di loop shell membekukan compositor selama prosesnya hidup,
  // dan `git status` di repo besar bisa ratusan milidetik. Semua perintah di
  // sini memakai Gio.Subprocess async; hasil yang datang setelah disable()
  // dibuang, bukan menyentuh aktor yang sudah dihancurkan.
  _spawnOut(argv, callback) {
    let proc;
    try {
      proc = Gio.Subprocess.new(argv,
        Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
    } catch (e) {
      callback(null, e);
      return;
    }
    proc.communicate_utf8_async(null, null, (p, res) => {
      if (this._dead)
        return;
      try {
        const [, out] = p.communicate_utf8_finish(res);
        callback(out ?? '', null);
      } catch (e) {
        callback(null, e);
      }
    });
  }

  _execCmd(cmdType) {
    if (cmdType === 'git') {
      const repoDir = this._opt.commandRepoPath;
      if (!repoDir) {
        this._cmdOutput = 'GIT: ATUR COMMAND-REPO-PATH';
        this._fillCmd();
        return;
      }
      this._spawnOut(['git', '-C', repoDir, 'status', '-s'], (out, err) => {
        if (err) {
          this._cmdOutput = 'GIT: GAGAL CEK';
        } else {
          const lines = out.trim() ? out.trim().split('\n').length : 0;
          this._cmdOutput = lines === 0 ? 'GIT: BERSIH' : `GIT: ${lines} FILE BERUBAH`;
        }
        this._fillCmd();
      });
    } else if (cmdType === 'ip') {
      this._spawnOut(['hostname', '-I'], (out, err) => {
        const ip = (out || '').trim().split(/\s+/)[0];
        this._cmdOutput = !err && ip ? `IP: ${ip}` : 'IP: TIDAK TERSEDIA';
        this._fillCmd();
      });
    } else if (cmdType === 'audio') {
      try {
        // Tidak butuh output: async tanpa pipe, jadi tidak ada proses anak yang
        // menunggu di-reap oleh loop kita.
        GLib.spawn_command_line_async('systemctl --user restart pipewire-pulse');
        this._cmdOutput = 'PW-RST: PIPEWIRE DI-RESTART';
      } catch (e) {
        this._cmdOutput = 'PW-RST: GAGAL';
      }
      this._fillCmd();
    } else {
      this._fillCmd();
    }
  }

  _fillCmd() {
    this._cmdTitle.set_text('PIT COMMAND BAR');
    this._cmdSub.set_text(this._cmdOutput);
  }

  _fillRadio() {
    let appName = 'OFFLINE';
    let isMuted = false;
    if (this._mixer) {
      const src = this._mixer.get_default_source();
      if (src)
        isMuted = src.get_is_muted();
      const s = this._recorder();
      if (s)
        appName = this._micApp(s);
    }
    this._radioTitle.set_text('AI Pit Wall · Sekawan Trio');
    this._radioHero.set_text(isMuted ? 'Mute' : '24/7');
    this._radioSub.set_text(isMuted
      ? 'Muted · Suara mati'
      : (this._micOn ? `Rec: ${appName} (${mmss(this._radioDuration)})` : 'Standby · 🌸 Rahela | 🔧 Jarvis | 🤖 Friday'));
    if (this._radioSub) {
      if (isMuted)
        this._radioSub.add_style_class_name('noir-island-radio-live--muted');
      else
        this._radioSub.remove_style_class_name('noir-island-radio-live--muted');
    }
    if (this._radioMuteLabel)
      this._radioMuteLabel.set_text(isMuted ? 'Unmute' : 'Mute');
    if (this._prompterLabel && this._teleprompter)
      this._prompterLabel.set_text(this._teleprompter.isPlaying() ? 'Jeda' : 'Prompter');
    if (this._cameraLabel && this._cameraMirror)
      this._cameraLabel.set_text(this._cameraMirror.isActive() ? 'Tutup Cam' : 'Mirror Cam');
  }

  _renderPrompter() {
    if (!this._teleprompter) return;
    const s = this._teleprompter.getState();
    if (this._prompterLabel)
      this._prompterLabel.set_text(s.playing ? 'Jeda' : 'Prompter');
    if (this._prompterWpmLabel)
      this._prompterWpmLabel.set_text(`${s.wpm} WPM`);
    if (s.playing && s.currentLine && this._liveActivityEngine) {
      this._liveActivityEngine.push({
        id: 'teleprompter',
        source: 'media',
        priority: 'normal',
        title: `Prompter [${s.index + 1}/${s.total}]`,
        subtitle: s.currentLine,
        ttl: 4,
        status: 'running',
      });
    }
  }

  _renderCamera() {
    if (!this._cameraMirror) return;
    const active = this._cameraMirror.isActive();
    if (this._cameraLabel)
      this._cameraLabel.set_text(active ? 'Tutup Cam' : 'Mirror Cam');
  }

  _winShortName(win) {
    const name = win.get_wm_class() || win.get_title() || 'Car';
    return name.split('.').pop().slice(0, 8);
  }

  _fillRadar() {
    this._radarTitle.set_text('Autodromo Monza · Radar');
    let winList = [];
    try {
      const ws = global.workspace_manager?.get_active_workspace();
      if (ws) {
        winList = ws.list_windows().filter(w => !w.is_skip_taskbar());
      }
    } catch (_) {}

    this._radarHero.set_text(String(winList.length));
    let fokus = null;
    try {
      fokus = global.display.get_focus_window();
    } catch (_) {}
    this._radarSub.set_text(fokus ? this._winShortName(fokus) : 'tanpa fokus');
    if (this._radarCarsBox) {
      this._radarCarsBox.destroy_all_children();
      const cars = winList.slice(0, 4);
      for (let i = 0; i < cars.length; i += 2) {
        const baris = new St.BoxLayout({style_class: 'noir-island-row'});
        for (const win of cars.slice(i, i + 2)) {
          const carBtn = new St.Button({
            style_class: 'noir-island-radar-car',
            can_focus: true,
          });
          carBtn.set_child(new St.Label({text: `🏎 ${this._winShortName(win)}`}));
          carBtn.connect('clicked', () => {
            this._playSfx('click');
            win.activate(global.get_current_time());
          });
          baris.add_child(carBtn);
        }
        this._radarCarsBox.add_child(baris);
      }
    }
  }

  _fillIgnition() {
    if (this._igniteState === 'IGNITED') {
      this._igniteTitle.set_text('V6 Hybrid Power Unit Online');
      this._igniteHero.set_text('On');
      this._igniteSub.set_text('Diotorisasi · Mode Race Active');
      if (this._igniteBtn)
        this._igniteBtn.set_child(new St.Label({text: 'Pit Stop'}));
    } else {
      this._igniteTitle.set_text('Scuderia Security · Engine Start');
      this._igniteHero.set_text('Off');
      this._igniteSub.set_text('Siapkan sidik jari / otorisasi');
      if (this._igniteBtn)
        this._igniteBtn.set_child(new St.Label({text: 'Start Engine'}));
    }
    // Tombol langsung memberi umpan balik ke gantry; tanpa ini lampu baru
    // menyalakan setelah tick berikutnya (500 ms) - terasa seperti tidak
    // merespons sama sekali.
    this._pushGantry();
  }

  _fetchLyrics(player) {
    const m = player?.meta;
    if (!m || !m.title)
      return;
    const key = `${m.title}|${m.artist}`;
    if (this._lyricsCache.has(key)) {
      this._currentLyrics = this._lyricsCache.get(key);
      this._lyricsKey = key;
      this._updateLyrics(player);
      return;
    }
    if (this._lyricsFetching === key || !this._soupSession)
      return;
    this._lyricsFetching = key;
    this._updateLyrics(player);

    const url = `https://lrclib.net/api/get?track_name=${encodeURIComponent(m.title)}&artist_name=${encodeURIComponent(m.artist || '')}&duration=${Math.round(m.length || 0)}`;
    log(`noir-island: lirik cari "${m.title}" (${m.artist})`);
    try {
      const msg = Soup.Message.new('GET', url);
      msg.request_headers.append('User-Agent',
        'noir-island/1.0 (https://github.com/ArkanFzi/noir-island)');
      this._soupSession.send_and_read_async(msg, GLib.PRIORITY_DEFAULT, null, (session, res) => {
        this._lyricsFetching = null;
        try {
          const bytes = session.send_and_read_finish(res);
          const text = new TextDecoder().decode(bytes.get_data());
          const data = JSON.parse(text);
          if (data && data.syncedLyrics) {
            const parsed = this._parseLRC(data.syncedLyrics);
            this._lyricsCache.set(key, parsed);
            log(`noir-island: lirik ok "${m.title}" -> ${parsed ? parsed.length : 0} baris`);
            if (this._shownKey === (m.key || `${m.title}|${m.artist}`) ||
                (player.meta && player.meta.title === m.title)) {
              this._currentLyrics = parsed;
              this._lyricsKey = key;
              this._updateLyrics(player);
            }
          } else if (data && data.instrumental) {
            this._lyricsCache.set(key, 'INSTRUMENTAL');
            log(`noir-island: lirik instrumental "${m.title}"`);
            if (this._shownKey === (m.key || `${m.title}|${m.artist}`) ||
                (player.meta && player.meta.title === m.title)) {
              this._currentLyrics = 'INSTRUMENTAL';
              this._lyricsKey = key;
              this._updateLyrics(player);
            }
          } else {
            this._lyricsCache.set(key, null);
            log(`noir-island: lirik nihil "${m.title}"`);
            if (player.meta && player.meta.title === m.title) {
              this._updateLyrics(player);
            }
          }
        } catch (e) {
          this._lyricsCache.set(key, null);
          log(`noir-island: lirik gagal "${m.title}": ${e}`);
          if (player.meta && player.meta.title === m.title) {
            this._updateLyrics(player);
          }
        }
      });
    } catch (e) {
      this._lyricsFetching = null;
    }
  }

  _parseLRC(lrcText) {
    const lines = lrcText.split('\n');
    const result = [];
    const reg = /^\[(\d{2}):(\d{2}(?:\.\d+)?)\](.*)$/;
    for (const line of lines) {
      const trimmed = line.trim();
      const match = reg.exec(trimmed);
      if (match) {
        const min = parseInt(match[1], 10);
        const sec = parseFloat(match[2]);
        const text = match[3].trim();
        result.push({
          t: min * 60 + sec,
          text: text || '♪ Interlude ♪',
          isBreak: !text,
        });
      }
    }
    result.sort((a, b) => a.t - b.t);
    return result.length > 0 ? result : null;
  }

  _slideLyric(newText) {
    if (!this._mLyric)
      return;
    const isMuted = newText.startsWith('♪') || newText.includes('...');
    const styleClass = isMuted ? 'noir-island-lyric-muted' : 'noir-island-lyric-active';

    const player = this._pick();
    if (player?.meta?.title) {
      const m = player.meta;
      this._mTitle.set_text(m.title);
      if (this._mArtist)
        this._mArtist.set_text(m.artist || player.identity);
    }

    if (!this._mLyric.text || !this._mLyric.visible) {
      this._mLyric.set_style_class_name(styleClass);
      this._mLyric.set_text(newText);
      this._mLyric.set_translation(0, 0, 0);
      this._mLyric.set_opacity(255);
      this._mLyric.visible = true;
      this._fitText();
      return;
    }
    if (this._lyricSlidingText === newText)
      return;
    this._lyricSlidingText = newText;

    // Fase 1: slide up sedikit (-5px) sambil fade out
    this._rampTo(this._mLyric, TULIS_OPACITY, 0, {dari: this._mLyric.opacity, dur: 90});
    this._rampTo(this._mLyric, TULIS_TRANSLATION_Y, -5, {dari: 0, dur: 90});

    if (this._lyricTimerId)
      GLib.source_remove(this._lyricTimerId);

    this._lyricTimerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 95, () => {
      this._lyricTimerId = 0;
      if (!this._island || this._dead || !this._mLyric)
        return GLib.SOURCE_REMOVE;
      this._mLyric.set_style_class_name(styleClass);
      this._mLyric.set_text(newText);
      this._mLyric.visible = true;
      this._fitText();
      // Fase 2: slide in dari bawah (+5px -> 0px) sambil fade in
      this._rampTo(this._mLyric, TULIS_OPACITY, 255, {dari: 0, dur: 140});
      this._rampTo(this._mLyric, TULIS_TRANSLATION_Y, 0, {dari: 5, dur: 140});
      return GLib.SOURCE_REMOVE;
    });
  }

  _updateLyrics(player, elapsed) {
    if (!this._mLyric || !player?.meta?.title) {
      if (this._mLyric && this._mLyric.visible) {
        this._mLyric.set_text('');
      }
      return;
    }

    const m = player.meta;
    const key = `${m.title}|${m.artist}`;

    // Sedang fetching lirik ke LRCLIB
    if (this._lyricsFetching === key) {
      this._slideLyric('Memuat lirik...');
      return;
    }

    // Lagu instrumental
    if (this._currentLyrics === 'INSTRUMENTAL') {
      this._slideLyric('♪ Instrumental ♪');
      return;
    }

    // Lirik tidak ditemukan / kosong
    if (!this._currentLyrics || !Array.isArray(this._currentLyrics) || this._currentLyrics.length === 0) {
      const fallback = m.album ? `♪ ${m.album} ♪` : '♪ Maranello Sound System ♪';
      if (this._mLyric.text !== fallback) {
        this._slideLyric(fallback);
      }
      return;
    }

    const cur = elapsed ?? (player.status === 'Playing'
      ? player.pos + player.rate * (monoMs() - player.posAt) / 1000
      : player.pos);

    // Intro: waktu sebelum lirik pertama dimulai
    if (cur < this._currentLyrics[0].t) {
      this._slideLyric('♪ Intro ♪');
      return;
    }

    let active = null;
    for (let i = 0; i < this._currentLyrics.length; i++) {
      if (cur >= this._currentLyrics[i].t) {
        active = this._currentLyrics[i];
      } else {
        break;
      }
    }
    if (active) {
      if (active.text !== this._mLyric.text || !this._mLyric.visible) {
        this._slideLyric(active.text);
      }
    } else if (this._mLyric.visible) {
      const fallback = m.album ? `♪ ${m.album} ♪` : '♪ Maranello Sound System ♪';
      if (this._mLyric.text !== fallback)
        this._slideLyric(fallback);
    }
  }

  _updateRevLights(player, elapsed) {
    if (!this._revBox || !this._mediaRow.visible || !this._revLeds)
      return;
    const playing = player?.status === 'Playing';
    if (!playing) {
      for (const {led} of this._revLeds) {
        led.remove_style_class_name('noir-island-rev-led--flash');
        led.set_opacity(25);
      }
      if (this._drsBadge) {
        this._drsBadge.set_text('DRS OFF');
        this._drsBadge.set_style('color: rgba(242, 242, 242, 0.35); background-color: rgba(255, 255, 255, 0.05); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.1);');
      }
      return;
    }
    if (this._drsBadge) {
      this._drsBadge.set_text(this._cardOpen ? 'DRS OPEN' : 'DRS ACT');
      this._drsBadge.set_style('color: #00e676; background-color: rgba(0, 230, 118, 0.18); box-shadow: inset 0 0 0 1px rgba(0, 230, 118, 0.4);');
    }
    const cur = elapsed ?? (player.status === 'Playing'
      ? player.pos + player.rate * (monoMs() - player.posAt) / 1000
      : player.pos);

    // Skala volume player (0.2 .. 1.0)
    const vol = typeof player.volume === 'number' ? Math.max(0.2, Math.min(1.0, player.volume)) : 1.0;
    if (this._ersBadge) {
      const volPct = Math.round(vol * 100);
      this._ersBadge.set_text(`ERS ${volPct}%`);
    }

    // Overdrive Flash: Jika CPU > 85%, shift flash simultan di 13,000 RPM
    const isOverdrive = (this._cpuUsage || 0) > 85;
    if (isOverdrive) {
      if (this._drsBadge) {
        this._drsBadge.set_text('SHIFT 13K');
        this._drsBadge.set_style('color: #ffffff; background-color: rgba(218, 41, 28, 0.35); box-shadow: inset 0 0 0 1px rgba(218, 41, 28, 0.8);');
      }
      const flashOn = (monoMs() % 160) < 80;
      for (const {led} of this._revLeds) {
        led.add_style_class_name('noir-island-rev-led--flash');
        led.set_opacity(flashOn ? 255 : 40);
      }
      return;
    }

    for (const {led} of this._revLeds)
      led.remove_style_class_name('noir-island-rev-led--flash');

    // 1. Pita Bass / Low (LED 0, 1, 2 - Hijau):
    // Denyut ketukan drum (tempo ~120 BPM = 2 Hz), power wave
    const beat = Math.pow(Math.abs(Math.sin(cur * Math.PI * 2)), 2.5);
    const bassLevel = Math.min(1.0, beat * 1.25);

    // 2. Pita Vokal / Melodi (LED 3, 4, 5, 6 - Merah Rosso):
    // Mengikuti kehadiran lirik aktif dan modulasi nada vokal
    const isVocalActive = this._mLyric && this._mLyric.visible &&
      !this._mLyric.text?.startsWith('♪') && !this._mLyric.text?.includes('...');
    const vocalWave = isVocalActive
      ? 0.5 + 0.5 * Math.sin(cur * 7.8) * Math.cos(cur * 3.4)
      : 0.25 + 0.25 * Math.abs(Math.sin(cur * 4.2));
    const vocalLevel = Math.min(1.0, vocalWave * 1.2);

    // 3. Pita Treble / High (LED 7, 8, 9 - Biru Racing):
    // Percikan nada tinggi (cymbal/hi-hat) pada syncopation (fase offset)
    const treble = Math.pow(Math.abs(Math.cos(cur * Math.PI * 4 + 0.7)), 3.0);
    const trebleLevel = Math.min(1.0, treble * 1.3);

    // Pemetaan 10 LED ke 3 pita frekuensi nada:
    const tBass = [0.2, 0.5, 0.8];
    for (let i = 0; i < 3; i++) {
      const active = bassLevel >= tBass[i];
      const op = active ? Math.round(255 * vol) : Math.round(30 * vol);
      this._revLeds[i].led.set_opacity(op);
    }

    const tVocal = [0.2, 0.45, 0.7, 0.9];
    for (let i = 0; i < 4; i++) {
      const active = vocalLevel >= tVocal[i];
      const op = active ? Math.round(255 * vol) : Math.round(30 * vol);
      this._revLeds[3 + i].led.set_opacity(op);
    }

    const tTreble = [0.3, 0.6, 0.85];
    for (let i = 0; i < 3; i++) {
      const active = trebleLevel >= tTreble[i];
      const op = active ? Math.round(255 * vol) : Math.round(30 * vol);
      this._revLeds[7 + i].led.set_opacity(op);
    }
  }

  _updateEq(player) {
    const playing = player?.status === 'Playing';
    const cur = (player?.pos + player?.rate * (monoMs() - (player?.posAt || 0)) / 1000) || (monoMs() / 1000);
    const vol = typeof player?.volume === 'number' ? Math.max(0.3, Math.min(1.0, player.volume)) : 1.0;

    // 1. Equalizer di pill
    if (this._pillEq && this._pillEq.visible && this._eqBars) {
      if (!playing) {
        for (let i = 0; i < 4; i++) {
          this._eqBars[i].ease({
            height: 3,
            duration: TICK_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
          });
        }
      } else {
        const b0 = Math.round((3 + 9 * Math.pow(Math.abs(Math.sin(cur * Math.PI * 2)), 2)) * vol);
        const b1 = Math.round((4 + 11 * Math.abs(Math.sin(cur * 4.5 + 0.8))) * vol);
        const isVocal = this._mLyric && this._mLyric.visible &&
          !this._mLyric.text?.startsWith('♪') && !this._mLyric.text?.includes('...');
        const b2 = Math.round((isVocal ? 6 + 8 * Math.abs(Math.cos(cur * 7.2)) : 3 + 5 * Math.abs(Math.sin(cur * 3.5))) * vol);
        const b3 = Math.round((3 + 8 * Math.pow(Math.abs(Math.cos(cur * Math.PI * 4 + 0.5)), 2)) * vol);

        const heights = [
          Math.max(3, Math.min(14, b0)),
          Math.max(3, Math.min(15, b1)),
          Math.max(3, Math.min(14, b2)),
          Math.max(3, Math.min(12, b3)),
        ];

        for (let i = 0; i < 4; i++) {
          this._eqBars[i].ease({
            height: heights[i],
            duration: TICK_MS,
            mode: Clutter.AnimationMode.EASE_IN_OUT_QUAD,
          });
        }
      }
    }

    // 2. Micro Equalizer di Lirik Strip (Cockpit Card)
    if (this._mediaRow && this._mediaRow.visible && this._lyricEqBars && this._lyricEqBars.length === 3) {
      if (!playing) {
        for (let i = 0; i < 3; i++) {
          this._lyricEqBars[i].ease({
            height: 3,
            duration: TICK_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
          });
        }
      } else {
        const lb0 = Math.max(3, Math.min(10, Math.round((3 + 7 * Math.pow(Math.abs(Math.sin(cur * Math.PI * 2)), 2)) * vol)));
        const lb1 = Math.max(3, Math.min(10, Math.round((4 + 6 * Math.abs(Math.sin(cur * 4.5 + 0.8))) * vol)));
        const lb2 = Math.max(3, Math.min(10, Math.round((3 + 7 * Math.pow(Math.abs(Math.cos(cur * Math.PI * 4 + 0.5)), 2)) * vol)));
        this._lyricEqBars[0].ease({ height: lb0, duration: TICK_MS, mode: Clutter.AnimationMode.EASE_OUT_QUAD });
        this._lyricEqBars[1].ease({ height: lb1, duration: TICK_MS, mode: Clutter.AnimationMode.EASE_OUT_QUAD });
        this._lyricEqBars[2].ease({ height: lb2, duration: TICK_MS, mode: Clutter.AnimationMode.EASE_OUT_QUAD });
      }
    }

    // 3. Audio-Reactive Breathing Pulse pada Horizon Rail
    if (this._railLeft && this._railRight) {
      if (!playing) {
        this._railLeft.set_opacity(255);
        this._railRight.set_opacity(255);
      } else {
        const beat = Math.pow(Math.abs(Math.sin(cur * Math.PI * 2)), 2);
        const pulse = Math.round((0.80 + 0.20 * beat * vol) * 255);
        this._railLeft.set_opacity(pulse);
        this._railRight.set_opacity(pulse);
      }
    }
  }

  _changeVolume(player, delta) {
    const cur = typeof player.volume === 'number' ? player.volume : 1.0;
    const next = Math.max(0, Math.min(1.0, cur + delta));
    player.volume = next;
    Gio.DBus.session.call(player.name, MPRIS_PATH, PROPS_IFACE, 'Set',
      new GLib.Variant('(ssv)', [PLAYER_IFACE, 'Volume', new GLib.Variant('d', next)]),
      null, Gio.DBusCallFlags.NONE, DBUS_TIMEOUT_MS, null, () => {});
    this._wake();
    log(`noir-island: volume ${(next * 100).toFixed(0)}% (${player.identity})`);
  }

  _raisePlayer(player) {
    this._wake();
    log(`noir-island: raise ${player.identity}`);
    Gio.DBus.session.call(player.name, MPRIS_PATH, MPRIS_ROOT, 'Raise',
      null, null, Gio.DBusCallFlags.NONE, DBUS_TIMEOUT_MS, null, () => {});
  }

  // -------------------------------------------------------------------- media

  _startMpris() {
    // Nama player dipoll, bukan dipantau lewat NameOwnerChanged: jalur sinyal
    // itu tidak pernah memanggil handler di rig shell 46, dan pola poll yang
    // sama sudah terbukti dipakai noir-telemetry.
    this._scan();
  }

  _scan() {
    const names = new Set(this._listNames().filter(n => n.startsWith(MPRIS_PREFIX)));
    for (const name of names) {
      const entry = this._players.get(name);
      if (!entry) {
        this._attachPlayer(name);
      } else if (!entry.meta && entry.blindTry < BLIND_RETRY_MAX) {
        // GetAll saat lahir bisa gagal diam-diam (player lambat, bus sibuk) dan
        // tanpa jalur ini pemain itu buta selamanya: _players sudah menyimpannya
        // jadi tidak ada yang bertanya lagi. Terbukti di rig — island duduk
        // idle walaupun trek Paused sudah terdaftar di bus. Dibatasi supaya
        // nama yang memang bukan player tidak ditanya seumur hidup.
        entry.blindTry++;
        this._readAll(name);
      }
    }
    for (const name of [...this._players.keys()]) {
      if (!names.has(name))
        this._dropPlayer(name);
    }
  }

  // call_sync, bukan async: pola yang sama dipakai noir-telemetry dan sudah
  // terbukti menjawab di rig ini, termasuk saat player mati di tengah roundtrip.
  _listNames() {
    try {
      const reply = Gio.DBus.session.call_sync(DBUS_IFACE, DBUS_PATH, DBUS_IFACE,
        'ListNames', null, new GLib.VariantType('(as)'),
        Gio.DBusCallFlags.NONE, DBUS_TIMEOUT_MS, null);
      return reply.get_child_value(0).get_strv();
    } catch (e) {
      // Tanpa cabang ini seluruh trek hilang diam-diam: 400 dtk di ListNames
      // berarti daemon sibuk (rig Xephyr membuktikannya, dan dia pulih sendiri
      // pada tick berikutnya), jadi dia harus terdengar di log.
      log(`noir-island: ListNames gagal: ${e.message}`);
      return [];
    }
  }

  _attachPlayer(name) {
    if (this._players.has(name)) {
      this._readAll(name);
      return;
    }
    let proxy;
    try {
      proxy = Gio.DBusProxy.new_sync(Gio.DBus.session, Gio.DBusProxyFlags.NONE,
        null, name, MPRIS_PATH, PLAYER_IFACE, null);
    } catch (e) {
      return;
    }
    const entry = {
      name,
      proxy,
      status: 'Stopped',
      meta: null,
      identity: name.slice(MPRIS_PREFIX.length),
      pos: 0,
      posAt: monoMs(),
      posQuery: false,
      rate: 1,
      // Hitungan percobaan ulang untuk pemain yang lahir tanpa metadata.
      blindTry: 0,
      seen: monoMs(),
    };
    this._players.set(name, entry);
    // Kelahiran/kematian player adalah satu-satunya penjelasan "island tidak
    // muncul" yang bisa dibaca dari log, jadi keduanya dicatat.
    log(`noir-island: + player ${entry.identity}`);
    // PropertiesChanged datang lewat sinyal proxy (g-properties-changed), bukan
    // lewat connectSignal(): proxy ini terikat interface Player, jadi sinyal milik
    // org.freedesktop.DBus.Properties tidak diteruskan sebagai sinyal nama.
    proxy.connect('g-properties-changed', (p, changed) => {
      this._applyProps(entry, this._dict(changed));
      this._render();
    });
    this._readAll(name);
  }

  _readAll(name) {
    const entry = this._players.get(name);
    if (!entry)
      return;
    this._applyProps(entry, this._getAll(entry.name, PLAYER_IFACE));
    const root = this._getAll(entry.name, MPRIS_ROOT);
    const identity = this._val(root.Identity);
    if (identity)
      entry.identity = identity;
    this._render();
  }

  _dropPlayer(name) {
    const entry = this._players.get(name);
    if (!entry)
      return;
    // run_dispose melepas semua handler proxy; disconnect() tanpa id justru
    // memicu g_signal_handler_disconnect assertion.
    entry.proxy.run_dispose();
    this._players.delete(name);
    log(`noir-island: - player ${entry.identity}`);
    this._render();
  }

  _getAll(dest, iface) {
    try {
      const reply = Gio.DBus.session.call_sync(dest, MPRIS_PATH, PROPS_IFACE,
        'GetAll', new GLib.Variant('(s)', [iface]),
        new GLib.VariantType('(a{sv})'), Gio.DBusCallFlags.NONE,
        DBUS_TIMEOUT_MS, null);
      return this._dict(reply.get_child_value(0));
    } catch (e) {
      log(`noir-island: GetAll ${iface} dari ${dest} gagal: ${e.message}`);
      return {};
    }
  }

  // Posisi adalah satu-satunya properti MPRIS yang tidak pernah diumumkan lewat
  // PropertiesChanged, jadi harus ditanya. Ambil satu per pemain: guard posQuery
  // menahan antrean bila player lambat, dan jalur async supaya satu tick tidak
  // pernah memblokir loop shell.
  _samplePosition(entry) {
    if (!entry || entry.posQuery)
      return;
    entry.posQuery = true;
    Gio.DBus.session.call(entry.name, MPRIS_PATH, PROPS_IFACE, 'Get',
      new GLib.Variant('(ss)', [PLAYER_IFACE, 'Position']),
      new GLib.VariantType('(v)'), Gio.DBusCallFlags.NONE, DBUS_TIMEOUT_MS,
      null, (conn, res) => {
        entry.posQuery = false;
        let pos;
        try {
          pos = this._val(conn.call_finish(res).get_child_value(0));
        } catch (e) {
          return;
        }
        if (typeof pos !== 'number' || !isFinite(pos) || pos < 0)
          return;
        entry.pos = pos / 1e6;
        entry.posAt = monoMs();
        if (this._state === 'media' && this._pick() === entry && this._island)
          this._updateProgress(entry);
      });
  }

  _applyProps(entry, props) {
    const status = this._val(props.PlaybackStatus);
    if (status && status !== entry.status) {
      entry.status = status;
      // Titik acuan ditulis ulang saat status berubah: tanpa ini resume
      // melanjutkan jam dari posisi terakhir yang sempat terbaca, dan jeda
      // panjang ikut terhitung sebagai waktu play.
      entry.posAt = monoMs();
      this._samplePosition(entry);
    } else if (status)
      entry.status = status;
    if (props.Position !== undefined) {
      entry.pos = this._val(props.Position) || 0;
      entry.pos /= 1e6;
      entry.posAt = monoMs();
    }
    const rate = this._val(props.Rate);
    if (rate)
      entry.rate = rate;
    if (props.CanControl !== undefined)
      entry.canControl = this._val(props.CanControl) !== false;
    if (props.CanGoNext !== undefined)
      entry.canNext = this._val(props.CanGoNext) !== false;
    if (props.CanGoPrevious !== undefined)
      entry.canPrev = this._val(props.CanGoPrevious) !== false;
    if (props.CanSeek !== undefined)
      entry.canSeek = this._val(props.CanSeek) !== false;
    if (props.Metadata !== undefined)
      entry.meta = this._parseMeta(this._val(props.Metadata));
    entry.seen = monoMs();
  }

  // Nilai a{sv} datang berlapis: Variant "v" yang membungkus Variant aslinya.
  // Sekali unpack masih menyisakan objek Variant, jadi dibuka sampai habis —
  // kalau tidak, PlaybackStatus terbaca sebagai "[object variant]" dan tidak
  // pernah sama dengan 'Playing'.
  _val(v) {
    let out = v;
    for (let i = 0; i < 3 && out instanceof GLib.Variant; i++)
      out = out.unpack();
    return out;
  }

  _dict(v) {
    const raw = this._val(v);
    return raw && typeof raw === 'object' ? raw : {};
  }

  _parseMeta(meta) {
    if (!meta || typeof meta !== 'object')
      return null;
    const title = this._val(meta['xesam:title']);
    if (!title)
      return null;
    // Elemen array pun masih bisa berupa Variant (mis. xesam:artist bertipe as).
    const artist = this._val(meta['xesam:artist']);
    const artistText = (Array.isArray(artist) ? artist.map(a => this._val(a)) : [artist])
      .filter(Boolean).join(', ');
    const album = this._val(meta['xesam:album']);
    const len = this._val(meta['mpris:length']);
    const trackId = this._val(meta['mpris:trackid']);
    return {
      title: String(this._val(title)),
      artist: String(artistText),
      album: album ? String(this._val(album)) : '',
      art: String(this._val(meta['mpris:artUrl']) ?? ''),
      length: len ? Number(len) / 1e6 : 0,
      // path mentah dipakai SetPosition (butuh object path asli); key adalah
      // bentuk aman untuk nama file cache artwork.
      path: trackId ? String(trackId) : '',
      key: trackId ? String(trackId).replace(/[^A-Za-z0-9_-]/g, '_') : '',
    };
  }

  // Yang sedang Playing menang; kalau tidak ada, track Paused terakhir masih
  // layak dibaca di pill.
  _pick() {
    const list = [...this._players.values()].filter(e => e.meta?.title);
    list.sort((a, b) => {
      const ap = a.status === 'Playing' ? 1 : 0;
      const bp = b.status === 'Playing' ? 1 : 0;
      return bp - ap || b.seen - a.seen;
    });
    return list[0] || null;
  }

  _transport(method) {
    const player = this._pick();
    if (!player)
      return;
    this._wake();
    Gio.DBus.session.call(player.name, MPRIS_PATH, PLAYER_IFACE, method, null,
      null, Gio.DBusCallFlags.NONE, DBUS_TIMEOUT_MS, null, (conn, res) => {
        try {
          conn.call_finish(res);
        } catch (e) {
          // Player menolak metode: status dari PropertiesChanged yang bicara.
        }
      });
  }

  // Seek dimulai dari tekanan pada band progres; rasionya dihitung dari alokasi
  // actor, jadi pemangkasan lebar di monitor sempit ikut benar.
  _seekAt(event, targetActor = null) {
    const player = this._pick();
    const m = player?.meta;
    if (!player || !m?.length || player.canSeek === false ||
        player.canControl === false)
      return false;
    const actor = targetActor || this._waveScrubber || this._progress;
    if (!actor)
      return false;
    const [ax] = actor.get_transformed_position();
    const lebar = actor.get_allocation_box().get_width();
    if (lebar <= 0)
      return false;
    const [x] = event.get_coords();
    const ratio = Math.min(1, Math.max(0, (x - ax) / lebar));
    this._seek(player, ratio * m.length);
    return true;
  }

  // SetPosition kalau trackId-nya diketahui, Seek (relatif) kalau tidak. Posisi
  // akhir tetap milik bus; tulisan lokal di sini cuma supaya rail tidak menunggu
  // gema satu tick penuh.
  _seek(player, sec) {
    this._wake();
    const dari = player.status === 'Playing'
      ? player.pos + (monoMs() - player.posAt) / 1000 : player.pos;
    const punyaPath = !!player.meta.path;
    const method = punyaPath ? 'SetPosition' : 'Seek';
    const params = punyaPath
      ? new GLib.Variant('(ox)', [player.meta.path, Math.round(sec * 1e6)])
      : new GLib.Variant('(x)', [Math.round((sec - dari) * 1e6)]);
    player.pos = sec;
    player.posAt = monoMs();
    this._updateProgress(player);
    log(`noir-island: seek ${mmss(dari)} -> ${mmss(sec)}`);
    Gio.DBus.session.call(player.name, MPRIS_PATH, PLAYER_IFACE, method, params,
      null, Gio.DBusCallFlags.NONE, DBUS_TIMEOUT_MS, null, (conn, res) => {
        try {
          conn.call_finish(res);
        } catch (e) {
          // Player menolak: minta posisi sebenarnya kembali, jangan biarkan rail
          // berpura-pura sudah pindah.
          log(`noir-island: ${method} ditolak`);
          this._samplePosition(player);
        }
      });
  }

  // Artwork diturunkan ke file cache lalu dipasang sebagai background-image:
  // St tidak punya jalur pixbuf langsung (Gio.Icon.new_for_pixbuf tidak ada).
  _loadCover(url, key) {
    const id = key || 'tanpa-id';
    if (this._coverKey === id)
      return;
    this._coverKey = id;

    const dir = GLib.build_filenamev([GLib.get_user_cache_dir(), 'noir-island']);
    GLib.mkdir_with_parents(dir, 0o755);
    const file = Gio.File.new_for_path(
      GLib.build_filenamev([dir, `cover-${id}.png`]));

    if (file.query_exists(null)) {
      this._paintCover(file.get_path());
      return;
    }
    if (!url || !/^(https?|file):/.test(url)) {
      this._paintCover(null);
      return;
    }

    Gio.File.new_for_uri(url).load_contents_async(null, (src, res) => {
      let bytes;
      try {
        [, bytes] = src.load_contents_finish(res);
      } catch (e) {
        this._paintCover(null);
        return;
      }
      // GJS 1.80 mengembalikan Uint8Array, bukan GLib.Bytes, dari
      // load_contents_finish — MemoryInputStream hanya mau yang kedua.
      if (this._coverKey !== id || !bytes || !bytes.get_size && !bytes.length)
        return;
      try {
        const raw = bytes.get_size ? bytes : GLib.Bytes.new(bytes);
        const stream = Gio.MemoryInputStream.new_from_bytes(raw);
        const pixbuf = GdkPixbuf.Pixbuf.new_from_stream_at_scale(
          stream, 2 * COVER_PX, 2 * COVER_PX, true, null);
        pixbuf.savev(file.get_path(), 'png', [], []);
      } catch (e) {
        this._paintCover(null);
        return;
      }
      if (this._coverKey === id)
        this._paintCover(file.get_path());
    });
  }

  _paintCover(path) {
    if (!this._cover)
      return;
    this._coverIcon.visible = !path;
    this._cover.set_style(path
      ? `background-image: url("${path}"); background-size: cover; background-position: center;`
      : 'background-image: none;');
  }

  // ------------------------------------------------------------- notifikasi

  _startTray() {
    this._tray = Main.messageTray;
    this._on(this._tray, 'source-added', (t, src) => this._watch(src));
    this._on(this._tray, 'source-removed', (t, src) => this._unwatch(src));
    for (const src of this._tray.getSources())
      this._watch(src);
  }

  _watch(src) {
    if (this._watched.has(src))
      return;
    const ids = [
      src.connect('notification-added', (s, n) => this._onNotify(s, n)),
      src.connect('notify::count', () => this._render()),
    ];
    this._watched.set(src, {src, ids});
    for (const n of src.notifications ?? [])
      this._hook(n);
    this._render();
  }

  _unwatch(src) {
    const rec = this._watched.get(src);
    if (!rec)
      return;
    rec.ids.forEach(id => src.disconnect(id));
    this._watched.delete(src);
    this._pending = this._pending.filter(x => x.src !== src);
    if (this._showing?.src === src) {
      this._showing = null;
      this._surface();
    }
    this._render();
  }

  _hook(n) {
    if (this._hooked.has(n))
      return;
    this._hooked.set(n, [
      n.connect('destroy', () => {
        // Notifikasinya sudah mati, jadi handler-nya ikut mati bersama objeknya;
        // yang perlu dilepas hanyalah entri Map-nya.
        this._hooked.delete(n);
        this._pending = this._pending.filter(x => x.n !== n);
        if (this._showing?.n === n) {
          this._showing = null;
          this._surface();
        }
        this._render();
      }),
      // Tombol bisa lahir setelah notifikasinya muncul (shell menambahkan
      // "Show in Files" pada screenshot), jadi isinya harus ikut dipantau.
      n.connect('action-added', () => this._onActions(n)),
      n.connect('action-removed', () => this._onActions(n)),
    ]);
  }

  // Diisi ulang tanpa menyentuh mesin state: kartu yang sedang tampil tidak
  // boleh berkedip hanya karena satu tombol tambahan tiba.
  _onActions(n) {
    if (this._showing?.n === n)
      this._fillActions(n);
  }

  // Satu titik catat: _onNotify, sebelum DND berhak menolak menampilkan. Pesan
  // kembar dari aplikasi yang sama menyatu di kepala karena daftar tersortir
  // terbaru-di-depan, dan `unread`-nya dihitung per kedatangan — bukan per
  // record — supaya tiga pesan sama yang satu di antaranya sempat tampil masih
  // menyisakan dua di badge.
  _catat(src, n) {
    const app = String(src?.title ?? '');
    const judul = String(n.title ?? '');
    const sekarang = monoMs();
    let rec = this._log[0];
    if (!rec || rec.app !== app || rec.title !== judul) {
      rec = {app, title: judul, at: sekarang, unread: 0};
      this._log.unshift(rec);
      while (this._log.length > LOG_MAX)
        this._log.pop();
    }
    rec.at = sekarang;
    rec.unread++;
    return rec;
  }

  _unread() {
    const batas = monoMs() - LOG_TTL_MS;
    let banyak = 0;
    for (const r of this._log) {
      if (r.at < batas)
        break;
      banyak += r.unread;
    }
    return banyak;
  }

  // Antrean selalu tersortir urgensi turun, dan sisipnya memakai "<" ketat
  // sehingga sesama urgensi tetap FIFO. `_surface()` tinggal mengambil kepala;
  // kalau tidak tersortir, critical yang baru masuk harus menunggu satu hold
  // penuh di belakang yang dia singkirkan sendiri.
  _enqueue(item) {
    let i = this._pending.length;
    while (i > 0 && this._pending[i - 1].n.urgency < item.n.urgency)
      i--;
    this._pending.splice(i, 0, item);
    while (this._pending.length > QUEUE_MAX)
      this._pending.pop();
  }

  _onNotify(src, n) {
    this._hook(n);
    if (this._showing?.n === n || this._pending.some(x => x.n === n))
      return;
    // Dicatat sebelum DND menolak: jejak tinggal di badge meski island tidak
    // pernah menampilkan, dan menyalakan DND tidak boleh membuat pesan hilang
    // tanpa bekas.
    const rec = this._catat(src, n);
    if (this._dndOff())
      return;

    // Island yang sedang tidur dibangunkan oleh notifikasi baru, sama seperti
    // pointer yang datang dekat panel.
    this._wake();
    this._fxCelebrate();
    this._enqueue({src, n, rec});

    // Yang lebih urgent menyingkirkan yang sedang tampil; yang lama masuk
    // kembali lewat sisip yang sama, jadi ia tidak hilang dan tidak ikut
    // mendorong antrean.
    if (this._showing && n.urgency > this._showing.n.urgency) {
      const lama = this._showing;
      this._showing = null;
      this._enqueue({src: lama.src, n: lama.n, rec: lama.rec});
    }
    if (!this._showing)
      this._surface();
    // Tutup manual = perintah user, bukan fluktuasi isi: state berikutnya harus
    // langsung diterima, tidak boleh ditahan dwell.
    this._forced = true;
    this._render();
  }

  _surface() {
    // DND aktif: antrean yang tertinggal dibuang, bukan ditahan. Kalau tidak,
    // _pending tetap terisi selamanya dan _hasContent() tidak pernah memberi
    // izin tidur.
    if (this._dndOff()) {
      this._pending = [];
      return;
    }
    if (this._showing || !this._pending.length)
      return;
    const item = this._pending.shift();
    const urgency = item.n.urgency;
    // Tampil = terbayar: record-nya kehilangan satu tagihan badge. Yang tidak
    // pernah sampai ke baris ini (DND membuang antrean, aktornya mati duluan)
    // tetap tertagih, dan itu justru isi badge.
    if (item.rec && item.rec.unread > 0)
      item.rec.unread--;
    // Critical tidak kedaluwarsa menurut freedesktop, tapi tanpa batas island
    // jadi sandera satu kartu: media dan notif berikutnya tidak pernah tampil
    // lagi dan tidak ada satu pun log baru. Batas panjang tapi nyata.
    const hold = urgency >= Urgency.CRITICAL ? this._opt.holdCritical
      : urgency >= Urgency.HIGH ? this._opt.holdHigh : this._opt.holdNormal;
    const sekarang = monoMs();
    this._showing = {
      src: item.src,
      n: item.n,
      rec: item.rec,
      until: sekarang + hold,
      // Atap untuk perpanjangan saat pointer di atas kartu. Tanpa atap, pointer
      // yang ditinggal duduk di atas island mengunci satu kartu selamanya.
      ceiling: sekarang + hold + this._opt.holdHoverExtra,
    };
    // Suara dulu dimainkan messageTray lewat _updateShowingNotification(); begitu
    // banner diblok jalur itu tidak pernah jalan lagi, dan satu-satunya pemanggil
    // playSound() di shell 46 adalah sana. Island yang mengambil alih tampilnya
    // notifikasi, jadi ia juga yang mengambil alih suaranya.
    item.n.playSound();
  }

  _dismiss() {
    const showing = this._showing;
    if (!showing)
      return;
    this._showing = null;
    showing.n.destroy();
    this._surface();
    this._render();
  }

  _onLiveActivityChanged(activity) {
    this._showingActivity = activity;
    if (activity) {
      this._wake();
      if (activity.priority === 'urgent' || activity.status === 'error') {
        this._cardOpen = true;
        this._cardMode = 'notif';
      }
    } else {
      if (this._cardMode === 'notif')
        this._cardOpen = false;
    }
    this._render();
  }

  _onIpcPayload(payload) {
    if (!payload || typeof payload !== 'object')
      return;
    if (payload.action === 'ghost' || payload.type === 'ghost') {
      if (this._ghostMode) {
        if (payload.mode === 'toggle')
          this._ghostMode.toggle();
        else if (payload.mode === 'on')
          this._ghostMode.enable();
        else if (payload.mode === 'off')
          this._ghostMode.disable();
      }
      return;
    }
    if (payload.action === 'tab' || payload.type === 'tab' || payload.mode_switch) {
      const targetMode = payload.tab || payload.mode_switch;
      if (targetMode)
        this._goToMode(targetMode);
      return;
    }
    if (payload.action === 'dismiss' || payload.type === 'dismiss') {
      if (payload.id && this._liveActivityEngine)
        this._liveActivityEngine.dismiss(payload.id);
      return;
    }
    if (this._liveActivityEngine)
      this._liveActivityEngine.push(payload);
  }

  _openTarget() {
    const showing = this._showing;
    if (!showing)
      return;
    this._wake();
    this._showing = null;
    showing.n.activate();
    this._surface();
    this._render();
  }

  _tick() {
    // panel.js menulis bannerBlocked buta saat menu searah banner ditutup, jadi
    // blok kita bisa hilang tanpa ada kejadian yang memberi tahu island. Tick
    // 500 dtk adalah cara termurah untuk tidak pernah kalah balapan dengan shell.
    this._syncBannerBlock();
    this._syncFx();
    if (++this._scanEvery >= SCAN_TICKS) {
      this._scanEvery = 0;
      this._scan();
    }
    // Agenda punya jam sendiri yang lebih lambat: labelnya berisi jam acara,
    // jadi satu menit cukup untuk memindahkan pil ke acara berikutnya. Celah
    // ini juga pintu kedua untuk _askAgenda() — kalau CalendarServer belum
    // punya pemilik nama saat enable(), percobaan berikutnya datang dari sini.
    if (++this._agendaEvery >= AGENDA_TICKS) {
      this._agendaEvery = 0;
      this._askAgenda();
      this._syncAgenda();
    }
    // Cuaca juga dipanggil per menit, tapi kerjanya hanya satu perbandingan umur:
    // kalau datanya masih segar, jalur ini tidak menyentuh jaringan sama sekali.
    if (++this._weatherEvery >= WEATHER_TICKS) {
      this._weatherEvery = 0;
      this._refreshWeather();
    }
    // Pengumuman kedaluwarsa: peek turun ke pill, atau island tidur kalau
    // pointer tidak pernah ikut datang. Tick 500 ms sudah cukup murah untuk
    // jadi satu-satunya jam peek, timer kedua cuma menambah jalur yang bisa
    // bocor saat disable().
    if (this._peekUntil && monoMs() >= this._peekUntil) {
      this._peekUntil = 0;
      this._render();
    }
    // Jam idle: tanpa aksi, island menutup total — card turun lebih dulu, pill
    // media ikut tidur. Yang membangunkannya hanya pointer yang datang dekat
    // panel (lihat _pollHover), notifikasi baru (lihat _onNotify), dan isi baru
    // (lihat _render); yang tidak membangunkan adalah waktu yang berlalu.
    // Pointer yang BERDIRI di atas island dikecualikan: _awake() sudah
    // memperlakukan hoverOn sebagai bangun, jadi jam yang menjatuhkan card di
    // tengah tangan adalah kontradiksi — dan itu membuat jalan pulang lewat klik
    // (kolom teks card media) tidak pernah sempat dipanggil. Rig menangkapnya
    // sebagai card yang menyusut sendiri 6 dtk sesudah dibuka tanpa pointer
    // bergerak sama sekali.
    if (this._wakeUntil && monoMs() >= this._wakeUntil && !this._hoverOn && !this._hudActive) {
      this._wakeUntil = 0;
      this._peekUntil = 0;
      this._cardOpen = false;
      this._render();
    }
    // Kartu notif tidak boleh kabur di depan mata: selama pointer berdiri di
    // atas island, jam jatuhnya digeser ikut tick (dibatasi ceiling dari
    // _surface()). Tanpa ini masa tampil 15 dtk adalah satu-satunya kesempatan
    // user membaca sebelum kartunya hilang — dan banner messageTray sudah kita
    // blokir, jadi tidak ada wajah kedua yang menampung sisanya.
    if (this._showing) {
      if (this._pointerOverIsland())
        this._showing.until = Math.min(this._showing.until + TICK_MS,
          this._showing.ceiling);
      if (monoMs() >= this._showing.until) {
        this._showing = null;
        this._surface();
        this._render();
      }
    } else if (this._state === 'media') {
      const player = this._pick();
      if (player) {
        if (player.status === 'Playing')
          this._samplePosition(player);
        this._updateProgress(player);
      }
    }

    if (this._telemetryRow && this._telemetryRow.visible)
      this._fillTelemetry();
    if (this._timerRow && this._timerRow.visible)
      this._fillTimer();
    if (this._dropRow && this._dropRow.visible)
      this._fillDrop();
    if (this._clipRow && this._clipRow.visible)
      this._fillClip();
    if (this._cmdRow && this._cmdRow.visible)
      this._fillCmd();
    if (this._radioRow && this._radioRow.visible) {
      if (this._micOn)
        this._radioDuration++;
      else
        this._radioDuration = 0;
      this._fillRadio();
    }
    if (this._radarRow && this._radarRow.visible)
      this._fillRadar();
    if (this._ignitionRow && this._ignitionRow.visible)
      this._fillIgnition();
    this._syncClip();

    // Jam mundur mulai jalan saat memang tidak ada isi. Celah 1 dtk antara trek
    // terakhir dan trek berikutnya tidak boleh membuat island kedip masuk-keluar.
    const bicara = this._hasContent(this._pick());
    if (bicara || this._stowed || this._hudActive) {
      this._stowAt = 0;
    } else if (this._stowAt) {
      if (monoMs() >= this._stowAt)
        this._stow();
    } else {
      this._stowAt = monoMs() + STOW_GRACE_MS;
    }
    // Slot ambient ikut diuji tiap tick, bukan hanya saat ada kejadian: provider
    // adalah satu-satunya isi yang bisa berubah tanpa sinyal apa pun (nilai
    // sensor, agenda berikutnya, cuaca). _render() sudah memotong di kunci
    // lukisan dan di cek "tidur tanpa isi", jadi memanggilnya buta tiap 500 dtk
    // lebih murah daripada merawat jam kedua yang bisa bocor saat disable().
    this._render();
  }
}
