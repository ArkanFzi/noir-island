// noir-island — satu-satunya pemilik efek 3D.
//
// Kenapa satu kelas, bukan tiap preset punya timeline sendiri:
// timer yang lupa di-stop adalah cara termudah membuat GNOME Shell memutar
// 60 fps selamanya (dan di laptop NVIDIA itu berarti dGPU tidak pernah tidur).
// Semua preset karenanya hanya menyumbang GLSL; yang mengurus waktu,
// visibilitas, dan pembongkaran tetap di sini.
//
// Penggerak frame memakai Clutter.Timeline yang ditempel ke actor milik Stage
// itu sendiri, BUKAN GLib.timeout_add. Timeout 33 ms di panel 144,149 Hz itu
// interval 4,76 frame: tidak pernah jatuh pas di batas vsync, jadi dua frame
// berturut-turut bisa bergeser 1 pixel — itulah "kurang smooth" yang terbaca
// sebagai getaran halus. Timeline datang dari frame clock compositor, jadi
// selalu sinkron vsync dan dt yang diberikan sudah exact.
//
// Dua hal yang bikin percobaan timeline sebelumnya "tidak pernah tick" sudah
// ditangani di sini: clutter_timeline_start() keluar lebih awal kalau actor
// belum dipasang ATAU belum mapped (jadi start ditunda sampai notify::mapped),
// dan kalau setelah start tidak ada new-frame dalam 500 ms — atau frame clock
// macet di tengah jalan — supervisor menurunkan Stage ke GLib.timeout_add
// supaya animasi tetap jalan daripada diam.
//
// Dua backend, dipilih sekali saat modul dimuat:
//   Shell.GLSLEffect    — GNOME 45..50 (dipakai di mesin ini)
//   Clutter.ShaderEffect— GNOME 51+, karena GLSLEffect dihapus di sana
//
// Kalau dua-duanya tidak ada, Stage tetap "hidup" tapi tidak pernah menggambar.
// Tidak ada jalur di kelas ini yang boleh melempar ke pemanggil: island harus
// tetap jalan walau GPU/driver menolak shader.

import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Shell from 'gi://Shell';
import St from 'gi://St';

import {DECLS} from './glsl/common.js';

const TYPE_PREFIX = 'NoirIslandFx_';

function pickBackend() {
  if (typeof Shell.GLSLEffect === 'function')
    return 'glsl';
  if (typeof Clutter.ShaderEffect === 'function')
    return 'shader';
  return 'none';
}

const BACKEND = pickBackend();
const REGISTERED = new Map();

// Konstanta waktu spring per uniform, dalam detik: [naik, turun]. Uniform yang
// tidak ada di daftar dikirim apa adanya — uSpin misalnya, sudut yang sudah
// diintegrasikan pemanggil di luar, kalau di-smooth lagi jadi berputar mundur.
//
// Naik dan turun dibedakan karena bentuk geraknya memang asimetris: rpm mesin
// melesat lalu turun pelan, hot/cold ban membebani cepat lalu lepas pelan.
const SPRING = {
  uEnergy: [0.25, 0.25],
  uPulse: [0.15, 0.15],
  uRpm: [0.12, 0.35],
  uLoad: [0.18, 0.32],
  uTilt: [0.40, 0.40],
};

// Damping eksponensial. Bentuk closed-form ini tidak peduli berapa lama dt-nya:
// 30 fps, 144 fps, atau setelah laptop lama tidur, hasilnya sama. Versi lama
// (`v += (target - v) * 0.15` per panggilan dari tick 500 ms) bergerak secepat
// pemanggil menekan tombol, bukan secepat waktu berjalan.
function spring(cur, target, dt, tau) {
  if (cur === target)
    return cur;
  if (Math.abs(target - cur) < 1e-5)
    return target;
  return cur + (target - cur) * (1.0 - Math.exp(-dt / tau));
}

// Shell.GLSLEffect meng-cache source shader per KELAS, bukan per instance
// (terverifikasi di shell-glsl-effect.c). Karena itu tiap preset harus punya
// GType sendiri; kalau tidak, preset kedua akan diam-diam memakai shader
// preset pertama.
//
// Nama kelasnya ikut membawa hash source-nya, bukan hanya id. GType tidak bisa
// dibatalkan registrasi seumur proses shell, jadi nama berbasis id saja membuat
// setiap iterasi shader baru diam-diam memakai kelas lama: dev reload maupun
// upgrade tanpa logout tampak tidak mengubah apa pun di layar.
function srcHash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

function shaderType(preset) {
  if (REGISTERED.has(preset.id))
    return REGISTERED.get(preset.id);

  const gtypeName = `${TYPE_PREFIX}${preset.id}_${srcHash(`${preset.declarations}\n${preset.body}`)}`;
  const existing = GObject.type_from_name(gtypeName);
  if (existing) {
    // Build yang sama dimuat ulang (disable/enable cepat): source-nya identik,
    // jadi kelas lama memang kelas yang benar.
    REGISTERED.set(preset.id, {gtype: existing, ctor: null});
    return REGISTERED.get(preset.id);
  }

  let ctor = null;

  if (BACKEND === 'glsl') {
    ctor = GObject.registerClass({GTypeName: gtypeName}, class extends Shell.GLSLEffect {
      _init() {
        super._init();
      }

      // Dipanggil sekali per kelas oleh konstruktor induk.
      vfunc_build_pipeline() {
        const hook = Cogl.SnippetHook?.FRAGMENT ?? Shell.SnippetHook?.FRAGMENT;
        this.add_glsl_snippet(hook, preset.declarations, preset.body, true);
      }

      vfunc_paint_target(...args) {
        // Sejak GNOME 44.2 alpha tidak ditulis ke target secara default.
        // Tanpa ini, latar transparan island berubah jadi kotak hitam.
        try {
          this.get_pipeline()?.set_blend(
            'RGBA = ADD (SRC_COLOR * (SRC_COLOR[A]), DST_COLOR * (1-SRC_COLOR[A]))');
        } catch (e) {
          // Pipeline belum siap: bukan alasan membatalkan paint.
        }
        super.vfunc_paint_target(...args);
      }
    });
  } else if (BACKEND === 'shader') {
    ctor = GObject.registerClass({GTypeName: gtypeName}, class extends Clutter.ShaderEffect {
      _init() {
        super._init({shader_type: Clutter.ShaderType.FRAGMENT});
      }

      vfunc_get_static_snippet() {
        const snippet = Cogl.Snippet.new(Cogl.SnippetHook.FRAGMENT,
          preset.declarations, null);
        snippet.set_replace(preset.body);
        return snippet;
      }

      vfunc_paint_target(...args) {
        try {
          this.get_pipeline()?.set_blend(
            'RGBA = ADD (SRC_COLOR * (SRC_COLOR[A]), DST_COLOR * (1-SRC_COLOR[A]))');
        } catch (e) {
          // idem
        }
        super.vfunc_paint_target(...args);
      }
    });
  }

  const entry = {gtype: null, ctor};
  REGISTERED.set(preset.id, entry);
  return entry;
}

export class Stage {
  constructor({id, width = 96, height = 96, preset, fps = 30}) {
    this._id = id ?? preset.id;
    this._preset = preset;
    this._fps = Math.min(60, Math.max(1, fps));
    this._intervalMs = Math.max(8, Math.round(1000 / this._fps));
    this._ready = false;
    this._destroyed = false;
    this._playing = false;
    this._visible = false;
    this._frames = 0;
    this._lastUs = 0;
    this._timeoutId = 0;
    this._timeline = null;
    this._mappedId = 0;
    this._supervisorId = 0;
    this._driver = 'none';
    // Pengukuran interval panel (EMA, ms) dan jumlah frame yang boleh dilompati
    // sebelum repaint berikutnya; lihat _onFrame.
    this._panelMs = 0;
    this._skipFrames = 1;
    this._tickCount = 0;
    this._t0 = 0;
    this._uniforms = new Map();
    // Uniform milik preset (mis. uRpm di rev strip). Disimpan supaya nilainya
    // bertahan walau frame berikutnya menimpa uniform standar.
    this._params = new Map();
    // Nilai yang benar-benar dikirim ke shader, hasil spring dari _params.
    this._cur = new Map();
    // Callback per frame (dt detik, waktu total detik). Dipakai preset yang
    // perlu mengintegrasikan nilai antar frame — sudut putar ban, misalnya.
    // Di GLSL nilai seperti itu harus dihitung dari uTime, dan begitu
    // kecepatannya berubah, sudutnya melompat karena uTime terus membesar.
    this.onFrame = null;

    this._widget = new St.Widget({
      style_class: 'noir-island-fx',
      reactive: false,
    });
    // Ukuran harus dipasang lewat set_size(): properti width/height di
    // konstruktor St.Widget hanya menjadi "preferred size" dan bisa kalah oleh
    // alokasi 0 dari parent tanpa layout. Terukur di rig: tanpa ini efek hanya
    // mendapat tinggi ~10 px dan objeknya terpotong jadi garis.
    this._widget.set_size(width, height);
    this._widget.visible = false;

    try {
      this._build();
    } catch (e) {
      this._ready = false;
      log(`noir-island: fx ${this._id} tidak bisa dibangun: ${e.message}`);
    }
  }

  get widget() {
    return this._widget;
  }

  get ready() {
    return this._ready;
  }

  get backend() {
    return BACKEND;
  }

  get frames() {
    return this._frames;
  }

  get playing() {
    return this._playing;
  }

  _build() {
    if (BACKEND === 'none')
      return;

    const entry = shaderType(this._preset);
    this._effect = entry.ctor ? new entry.ctor() : GObject.Object.new(entry.gtype, {});
    this._widget.add_effect_with_name('noir-fx', this._effect);

    for (const name of this._preset.uniforms ?? [])
      this._uniforms.set(name, this._loc(name));

    this._ready = true;
  }

  _loc(name) {
    try {
      return this._effect.get_uniform_location(name);
    } catch (e) {
      return -1;
    }
  }

  _setUniform(name, values) {
    if (!this._ready || this._destroyed)
      return;
    const loc = this._uniforms.get(name);
    if (loc === undefined || loc === null || loc < 0)
      return;
    try {
      this._effect.set_uniform_float(loc, values.length, values);
    } catch (e) {
      // Uniform yang dioptimalkan keluar oleh kompiler bukan error.
    }
  }

  setEnergy(v) {
    const n = Number(v);
    if (!Number.isFinite(n))
      return;
    this._params.set('uEnergy', Math.min(1, Math.max(0, n)));
  }

  setPulse(v) {
    const n = Number(v);
    if (!Number.isFinite(n))
      return;
    this._params.set('uPulse', Math.min(1, Math.max(0, n)));
  }

  setUniform(name, value) {
    const n = Number(value);
    if (!Number.isFinite(n))
      return;
    this._params.set(name, n);
  }

  setTilt(v) {
    const n = Number(v);
    if (!Number.isFinite(n))
      return;
    this._params.set('uTilt', n);
  }

  setUniformVec3(name, rgb) {
    if (!this._ready || this._destroyed || !Array.isArray(rgb))
      return;
    const loc = this._uniforms.get(name);
    if (loc === undefined || loc === null || loc < 0)
      return;
    try {
      this._effect.set_uniform_float(loc, 3, rgb);
    } catch (_) {}
  }

  setParams(obj) {
    if (!obj || typeof obj !== 'object')
      return;
    for (const [k, v] of Object.entries(obj)) {
      if (Array.isArray(v)) {
        if (v.length === 3)
          this.setUniformVec3(k, v);
        else
          this._setUniform(k, v);
      } else {
        this.setUniform(k, v);
      }
    }
  }

  static createMicro3D({preset, width = 48, height = 48, fps = 30, onFrame = null}) {
    const s = new Stage({id: preset.id, width, height, preset, fps});
    if (onFrame)
      s.onFrame = onFrame;
    return s;
  }

  setVisible(on) {
    if (this._destroyed || !this._ready || on === this._visible)
      return;
    this._visible = on;
    if (on)
      this.play();
    else
      this.stop();
  }

  play() {
    if (this._destroyed || !this._ready || this._playing)
      return;
    this._playing = true;
    this._visible = true;
    this._widget.visible = true;
    this._t0 = GLib.get_monotonic_time();
    this._lastUs = this._t0;
    this._tickCount = 0;

    // Uniform ukuran dipasang sebelum paint pertama. Tanpa ini frame pertama
    // memakai uSize = (0,0) dan objeknya muncul sebagai garis tipis selama satu
    // frame — terlihat sebagai kedipan di island.
    this._setUniform('uSize', [this._widget.width || 1, this._widget.height || 1]);

    // Handler dipasang sekali seumur Stage dan tidak pernah dilepas sampai
    // destroy: shell bisa meng-unmap actor kapan saja (workspace lain, layar
    // blank, monitor copot) dan kita mau berhenti menggambar saat itu juga,
    // bukan berhenti selamanya.
    if (!this._mappedId)
      this._mappedId = this._widget.connect('notify::mapped', () => this._syncDriver());

    // Penjaga 1 Hz. Task timeline tidak bisa dipantau dari dalam kalau
    // timeline-nya sendiri yang diam, jadi pemantauan harus datang dari sumber
    // yang tidak bergantung ke frame clock.
    this._supervisorId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1000, () => {
      this._supervise();
      return GLib.SOURCE_CONTINUE;
    });

    this._syncDriver();
  }

  _makeTimeline() {
    const tl = new Clutter.Timeline({duration: 1000});
    tl.set_repeat_count(-1);
    // Actor = widget Stage ini, bukan global.stage. Timeline yang dipasangi
    // actor hanya meminta update untuk actor itu; menempelkan ke global.stage
    // (pola yang dipakai blur-my-shell untuk animasi_wave yang sebentar) akan
    // membuat seluruh shell di-repaint tiap frame, dan island menyala terus.
    tl.set_actor(this._widget);
    tl.connect('new-frame', timeline => this._onFrame(timeline.get_delta() / 1000.0));
    return tl;
  }

  _syncDriver() {
    if (this._destroyed || !this._playing || !this._widget.mapped) {
      this._stopDriver();
      return;
    }
    if (this._driver !== 'none')
      return;
    if (this._timelineOk === false) {
      this._startTimeout();
      return;
    }
    this._startTimeline();
  }

  _startTimeline() {
    try {
      if (!this._timeline)
        this._timeline = this._makeTimeline();
      this._driver = 'timeline';
      this._lastUs = GLib.get_monotonic_time();
      this._timeline.start();
    } catch (e) {
      this._driver = 'none';
      this._timelineOk = false;
      this._startTimeout();
    }
  }

  _startTimeout() {
    this._driver = 'timeout';
    this._lastUs = GLib.get_monotonic_time();
    this._timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, this._intervalMs, () => {
      const now = GLib.get_monotonic_time();
      this._onFrame((now - this._lastUs) / 1000.0);
      return GLib.SOURCE_CONTINUE;
    });
  }

  _stopDriver() {
    if (this._driver === 'timeout' && this._timeoutId) {
      GLib.source_remove(this._timeoutId);
      this._timeoutId = 0;
    }
    if (this._driver === 'timeline' && this._timeline) {
      try {
        this._timeline.stop();
      } catch (e) {
        // Timeline yang actor-nya sudah dilepas tidak bisa dihentikan; bukan
        // alasan meninggalkan sumber aktif.
      }
    }
    this._driver = 'none';
  }

  _supervise() {
    if (!this._playing || this._destroyed)
      return;
    if (!this._widget.mapped) {
      this._stopDriver();
      return;
    }
    if (this._driver === 'none') {
      this._syncDriver();
      return;
    }
    // Frame clock mati di tengah jalan (driver, atau policy compositor yang
    // menolak menaikkan clock tanpa transaksi). Turunkan ke timeout sekali
    // untuk Stage ini; animasi tetap jalan meski tidak sepotong vsync.
    if (this._driver === 'timeline' &&
        GLib.get_monotonic_time() - this._lastUs > 1000 * Math.max(1500, 3 * this._intervalMs)) {
      log(`noir-island: fx ${this._id} tidak dapat frame, pakai timeout`);
      this._stopDriver();
      this._timelineOk = false;
      this._startTimeout();
    }
  }

  stop() {
    this._visible = false;
    if (this._widget)
      this._widget.visible = false;
    if (this._supervisorId) {
      GLib.source_remove(this._supervisorId);
      this._supervisorId = 0;
    }
    if (!this._playing)
      return;
    this._playing = false;
    this._stopDriver();
  }

  _onFrame(dtMs) {
    if (!this._playing || this._destroyed)
      return;

    const now = GLib.get_monotonic_time();
    const rawMs = Number.isFinite(dtMs) && dtMs > 0 ? dtMs : (now - this._lastUs) / 1000.0;

    // Target fps dibulatkan ke kelipatan frame panel yang utuh. 30 fps di panel
    // 144,149 Hz berarti interval 4,76 frame: kalau dilompati apa adanya,
    // polanya jadi 5,5,4,5 — dan selisih setengah frame itu terbaca sebagai
    // getaran, persis keluhan yang bikin jalur ini dicari. 5 frame terus (28,8
    // fps) rata, dan justru lebih halus daripada 30 yang tidak rata.
    if (rawMs > 0 && rawMs < 100) {
      this._panelMs = this._panelMs ? this._panelMs * 0.9 + rawMs * 0.1 : rawMs;
      this._skipFrames = Math.min(16, Math.max(1, Math.round(this._intervalMs / this._panelMs)));
    }

    this._tickCount = (this._tickCount + 1) % this._skipFrames;
    if (this._tickCount !== 0)
      return;

    // dt yang dipakai maju = waktu nyata sejak frame terakhir yang benar-benar
    // digambar, bukan sejak tick barusan. Setelah jeda panjang (layar mati,
    // island disembunyikan) selisihnya bisa beberapa detik; dipangkas supaya
    // roda tidak langsung berputar beberapa putaran dalam satu frame.
    const step = Math.min(0.25, Math.max(0, (now - this._lastUs) / 1e6));
    this._lastUs = now;
    this._frames++;

    const t = (now - this._t0) / 1e6;

    if (this.onFrame) {
      try {
        this.onFrame(step, t);
      } catch (e) {
        // Callback milik pemanggil; kegagalannya tidak boleh menghentikan
        // driver frame.
      }
    }

    this._setUniform('uTime', [t]);
    this._setUniform('uSize', [this._widget.width || 1, this._widget.height || 1]);
    this._setUniform('uPixelRatio', [
      St.ThemeContext.get_for_stage(global.stage).scale_factor || 1,
    ]);

    for (const [name, target] of this._params) {
      const tau = SPRING[name];
      let v = target;
      if (tau) {
        const cur = this._cur.has(name) ? this._cur.get(name) : target;
        v = spring(cur, target, step, target > cur ? tau[0] : tau[1]);
        this._cur.set(name, v);
      }
      this._setUniform(name, [v]);
    }

    try {
      this._effect.queue_repaint();
    } catch (e) {
      // Efek yang sudah dilepas tidak perlu repaint.
    }
  }

  destroy() {
    if (this._destroyed)
      return;
    this._destroyed = true;
    this._playing = false;
    if (this._supervisorId) {
      GLib.source_remove(this._supervisorId);
      this._supervisorId = 0;
    }
    this._stopDriver();
    if (this._mappedId) {
      try {
        this._widget.disconnect(this._mappedId);
      } catch (e) {
        // idem
      }
      this._mappedId = 0;
    }
    this._timeline = null;
    try {
      if (this._effect)
        this._widget.remove_effect(this._effect);
    } catch (e) {
      // idem
    }
    this._effect = null;
    try {
      this._widget.destroy();
    } catch (e) {
      // idem
    }
  }
}
