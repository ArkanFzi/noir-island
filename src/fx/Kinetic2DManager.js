// Kinetic2DManager — Central Lifecycle Coordinator for 2D Vector Instruments
// Guarantees zero idle CPU/GPU drain when island is collapsed or occluded

export class Kinetic2DManager {
  constructor() {
    this._instruments = new Map();
    this._paused = false;
  }

  register(id, instrument) {
    if (this._instruments.has(id)) {
      try {
        this._instruments.get(id).destroy();
      } catch (_) {}
    }
    this._instruments.set(id, instrument);
    return instrument;
  }

  get(id) {
    return this._instruments.get(id) || null;
  }

  pauseAll() {
    if (this._paused) return;
    this._paused = true;
    for (const [, inst] of this._instruments) {
      if (typeof inst.pause === 'function') {
        try { inst.pause(); } catch (_) {}
      }
    }
  }

  resumeAll() {
    if (!this._paused) return;
    this._paused = false;
    for (const [, inst] of this._instruments) {
      if (typeof inst.resume === 'function') {
        try { inst.resume(); } catch (_) {}
      }
    }
  }

  isPaused() {
    return this._paused;
  }

  destroy() {
    for (const [, inst] of this._instruments) {
      if (typeof inst.destroy === 'function') {
        try { inst.destroy(); } catch (_) {}
      }
    }
    this._instruments.clear();
  }
}
