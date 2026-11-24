// LaserBeam — 2px Indeterminate Laser Beam Gradient for Terminal Watcher
import Cairo from 'cairo';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

export class LaserBeam {
  constructor({
    width = 160,
    height = 4,
    color = [0.19, 0.82, 0.35, 1.0], // Emerald #30D158
  } = {}) {
    this._w = width;
    this._h = height;
    this._color = color;
    this._active = false;
    this._pos = 0;
    this._timerId = 0;

    this._area = new St.DrawingArea({
      width,
      height,
      y_align: Clutter.ActorAlign.CENTER,
      x_align: Clutter.ActorAlign.CENTER,
    });
    this._area.set_size(width, height);
    this._area.connect('repaint', () => this._paint());
  }

  get actor() {
    return this._area;
  }

  setActive(isActive) {
    this._active = isActive;
    if (isActive) this._start();
    else this._stop();
  }

  _start() {
    if (this._timerId) return;
    this._timerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 30, () => {
      this._pos = (this._pos + 4) % (this._w + 60);
      this._area.queue_repaint();
      return GLib.SOURCE_CONTINUE;
    });
  }

  _stop() {
    if (this._timerId) {
      GLib.source_remove(this._timerId);
      this._timerId = 0;
    }
    this._area.queue_repaint();
  }

  pause() {
    if (this._timerId) {
      GLib.source_remove(this._timerId);
      this._timerId = 0;
    }
  }

  resume() {
    if (this._active) this._start();
  }

  _paint() {
    const cr = this._area.get_context();
    const beamW = 40;
    const beamX = this._pos - 30;

    if (!this._active) {
      // Subtle resting rail
      cr.setSourceRGBA(1.0, 1.0, 1.0, 0.10);
      cr.rectangle(0, (this._h - 1.5) / 2, this._w, 1.5);
      cr.fill();
      cr.$dispose();
      return;
    }

    // Laser gradient beam
    const pat = new Cairo.LinearGradient(beamX - beamW / 2, 0, beamX + beamW / 2, 0);
    pat.addColorStopRGBA(0, this._color[0], this._color[1], this._color[2], 0.0);
    pat.addColorStopRGBA(0.5, 1.0, 1.0, 1.0, 1.0);
    pat.addColorStopRGBA(1, this._color[0], this._color[1], this._color[2], 0.0);

    cr.rectangle(0, (this._h - 2) / 2, this._w, 2);
    cr.setSource(pat);
    cr.fill();

    cr.$dispose();
  }

  destroy() {
    this._stop();
    this._area.destroy();
  }
}
