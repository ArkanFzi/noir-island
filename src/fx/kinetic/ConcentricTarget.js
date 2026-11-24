// ConcentricTarget — Rosso Notch Drop Magnetic Concentric Target Ring
import Cairo from 'cairo';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

export class ConcentricTarget {
  constructor({
    size = 48,
    color = [0.855, 0.161, 0.110, 0.85], // Rosso #da291c
  } = {}) {
    this._size = size;
    this._color = color;
    this._hover = false;
    this._angle = 0;
    this._pulse = 0;
    this._timerId = 0;
    this._targetTighten = 0; // 0..1
    this._tighten = 0;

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

  setHover(isHovered) {
    this._hover = isHovered;
    this._targetTighten = isHovered ? 1.0 : 0.0;
  }

  _start() {
    if (this._timerId) return;
    this._timerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 40, () => {
      this._angle += 0.02;
      this._pulse = (Math.sin(this._angle * 3) + 1) * 0.5;
      this._tighten += (this._targetTighten - this._tighten) * 0.25;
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
    const maxR = (this._size - 4) / 2;

    // Outer dashed target ring
    const r1 = maxR - this._tighten * 4;
    cr.setLineWidth(1.5);
    cr.setSourceRGBA(this._color[0], this._color[1], this._color[2], 0.35 + this._tighten * 0.4);

    // 4 curved dashed segments
    const dashCount = 4;
    const arcSpan = (Math.PI * 2) / dashCount;
    const pad = 0.25;

    for (let i = 0; i < dashCount; i++) {
      const aStart = this._angle + i * arcSpan + pad;
      const aEnd = aStart + arcSpan - pad * 2;
      cr.arc(cx, cy, r1, aStart, aEnd);
      cr.stroke();
    }

    // Inner reticle circle
    const r2 = Math.max(4, 9 - this._tighten * 3);
    cr.setLineWidth(1.2);
    cr.setSourceRGBA(this._color[0], this._color[1], this._color[2], 0.6 + this._pulse * 0.3);
    cr.arc(cx, cy, r2, 0, Math.PI * 2);
    cr.stroke();

    // Center micro-dot
    const r3 = this._hover ? 3.5 : 2.0;
    cr.arc(cx, cy, r3, 0, Math.PI * 2);
    cr.setSourceRGBA(1.0, 1.0, 1.0, 0.95);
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
