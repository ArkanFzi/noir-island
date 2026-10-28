// noir-island — satu-satunya pemilik efek 3D.
//
// Kenapa satu kelas, bukan tiap preset punya timeline sendiri:
// timer yang lupa di-stop adalah cara termudah membuat GNOME Shell memutar
// 60 fps selamanya (dan di laptop NVIDIA itu berarti dGPU tidak pernah tidur).
// Semua preset karenanya hanya menyumbang GLSL; yang mengurus waktu,
// visibilitas, dan pembongkaran tetap di sini.
//
// Penggerak frame memakai GLib.timeout_add + queue_repaint(), BUKAN
// Clutter.Timeline. Terukur di rig: timeline tidak pernah tick kalau tidak ada
// yang menjadwalkan redraw (new-frame tidak datang sekali pun), sedangkan
// timeout berjalan independen dari frame clock. Bonusnya, kita tidak perlu
// global.begin_work() — yang kalau dipakai terus-menerus akan menahan screen
// blanking selama island terlihat.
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

// Shell.GLSLEffect meng-cache source shader per KELAS, bukan per instance
// (terverifikasi di shell-glsl-effect.c). Karena itu tiap preset harus punya
// GType sendiri; kalau tidak, preset kedua akan diam-diam memakai shader
// preset pertama.
function shaderType(preset) {
  if (REGISTERED.has(preset.id))
    return REGISTERED.get(preset.id);

  const gtypeName = `${TYPE_PREFIX}${preset.id}`;
  const existing = GObject.type_from_name(gtypeName);
  if (existing) {
    // Sisa enable sebelumnya di proses shell yang sama. Instance baru tetap
    // bisa dibuat lewat GObject.Object.new; _init-nya memakai closure lama,
    // yang isinya source yang sama karena id-nya sama.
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
    this._t0 = 0;
    this._uniforms = new Map();
    // Uniform milik preset (mis. uRpm di rev strip). Disimpan supaya nilainya
    // bertahan walau frame berikutnya menimpa uniform standar.
    this._params = new Map();
    this._energy = 0;
    this._pulse = 0;
    this._tilt = 0;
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
    // Pelan-pelan, bukan langsung: lompatan 0->1 terbaca sebagai kedipan.
    this._energy += (Math.min(1, Math.max(0, n)) - this._energy) * 0.15;
  }

  setPulse(v) {
    const n = Number(v);
    if (!Number.isFinite(n))
      return;
    this._pulse = Math.min(1, Math.max(0, n));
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
    this._tilt = n;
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
    this._lastUs = 0;

    // Uniform ukuran dipasang sebelum paint pertama. Tanpa ini frame pertama
    // memakai uSize = (0,0) dan objeknya muncul sebagai garis tipis selama satu
    // frame — terlihat sebagai kedipan di island.
    this._setUniform('uSize', [this._widget.width || 1, this._widget.height || 1]);

    try {
      this._timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, this._intervalMs,
        () => {
          this._onFrame();
          return GLib.SOURCE_CONTINUE;
        });
    } catch (e) {
      this._playing = false;
      log(`noir-island: fx ${this._id} gagal mulai: ${e.message}`);
    }
  }

  stop() {
    this._visible = false;
    if (this._widget)
      this._widget.visible = false;
    if (!this._playing)
      return;
    this._playing = false;
    if (this._timeoutId) {
      GLib.source_remove(this._timeoutId);
      this._timeoutId = 0;
    }
  }

  _onFrame() {
    if (!this._playing || this._destroyed)
      return;

    const now = GLib.get_monotonic_time();
    this._frames++;

    const t = (now - this._t0) / 1e6;

    if (this.onFrame) {
      // dt dipangkas: setelah jeda panjang (layar mati, island disembunyikan)
      // selisihnya bisa beberapa detik dan roda langsung berputar beberapa
      // putaran dalam satu frame.
      const dt = this._lastUs ? Math.min(0.25, (now - this._lastUs) / 1e6) : 0;
      try {
        this.onFrame(dt, t);
      } catch (e) {
        // Callback milik pemanggil; kegagalannya tidak boleh menghentikan
        // driver frame.
      }
    }
    this._lastUs = now;

    this._setUniform('uTime', [t]);
    this._setUniform('uSize', [this._widget.width || 1, this._widget.height || 1]);
    this._setUniform('uEnergy', [this._energy]);
    this._setUniform('uPulse', [this._pulse]);
    this._setUniform('uTilt', [this._tilt]);
    this._setUniform('uPixelRatio', [
      St.ThemeContext.get_for_stage(global.stage).scale_factor || 1,
    ]);
    for (const [name, value] of this._params)
      this._setUniform(name, [value]);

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
    if (this._timeoutId) {
      GLib.source_remove(this._timeoutId);
      this._timeoutId = 0;
    }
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
