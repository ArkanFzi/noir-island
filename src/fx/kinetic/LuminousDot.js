// LuminousDot — 6px Luminous Breathing Dot with Sine-Wave Opacity Pulse
import Cairo from 'cairo';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

export class LuminousDot {
  constructor({
    size = 18,
    dotRadius = 3,
    color = [0.855, 0.161, 0.110, 1.0], // Rosso #da291c
  } = {}) {
    this._size = size;
    this._dotRadius = dotRadius;
    this._color = color;
    this._pulse = 0.8;
    this._timerId = 0;

    this._area = new St.DrawingArea({
      width: size,
      height: size,
      y_align: Clutter.ActorAlign.CENTER,
      x_align: Clutter.ActorAlign.CENTER,
    });
    this._area.set_size(size, size);
    this._area.connect('repaint', () => this._paint());

    this._start();
  }

  get actor() {
    return this._area;
  }

  setColor(rgba) {
    this._color = rgba;
    this._area.queue_repaint();
  }

  _start() {
    if (this._timerId) return;
    let t = 0;
    this._timerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 50, () => {
      t += 0.08;
      // Gentle sine-wave breathing opacity pulse between 0.45 and 1.0
      this._pulse = 0.725 + Math.sin(t) * 0.275;
      this._area.queue_repaint();
      return GLib.SOURCE_CONTINUE;
    });
  }

  pause() {
    if (this._timerId) {
      GLib.source_remove(this._timerId);
      this._timerId = 0;
    }
  }

  resume() {
    this._start();
  }

  _paint() {
    const cr = this._area.get_context();
    const cx = this._size / 2;
    const cy = this._size / 2;

    // Outer subtle ambient aura
    const auraR = this._dotRadius + 3.0;
    const pat = new Cairo.RadialGradient(cx, cy, this._dotRadius * 0.8, cx, cy, auraR);
    pat.addColorStopRGBA(0, this._color[0], this._color[1], this._color[2], 0.45 * this._pulse);
    pat.addColorStopRGBA(1, this._color[0], this._color[1], this._color[2], 0.0);

    cr.arc(cx, cy, auraR, 0, Math.PI * 2);
    cr.setSource(pat);
    cr.fill();

    // 6px sharp center dot
    cr.arc(cx, cy, this._dotRadius, 0, Math.PI * 2);
    cr.setSourceRGBA(this._color[0], this._color[1], this._color[2], this._pulse);
    cr.fill();

    cr.$dispose();
  }

  destroy() {
    if (this._timerId) {
      GLib.source_remove(this._timerId);
      this._timerId = 0;
    }
    this._area.destroy();
  }
}
