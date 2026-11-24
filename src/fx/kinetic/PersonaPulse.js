// PersonaPulse — 3-Ring Concentric Pulse Indicator for AI Agent Command Center
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

export class PersonaPulse {
  constructor({
    size = 48,
    persona = 'jarvis', // jarvis, friday, rahela
  } = {}) {
    this._size = size;
    this._persona = persona;
    this._state = 'idle'; // idle, thinking, awaiting_approval
    this._phase = 0;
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

  setPersona(p) {
    this._persona = p;
    this._area.queue_repaint();
  }

  setState(st) {
    this._state = st;
    this._area.queue_repaint();
  }

  _getColor() {
    if (this._state === 'awaiting_approval') {
      return [1.0, 0.62, 0.04]; // Amber #FF9F0A
    }
    switch (this._persona) {
      case 'friday':
        return [0.19, 0.82, 0.35]; // Emerald #30D158
      case 'rahela':
        return [0.75, 0.35, 0.95]; // AI Violet #BF5AF2
      case 'jarvis':
      default:
        return [1.0, 0.27, 0.23]; // iOS Red #FF453A
    }
  }

  _start() {
    if (this._timerId) return;
    this._timerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 40, () => {
      const speed = this._state === 'thinking' ? 0.08 : 0.03;
      this._phase = (this._phase + speed) % 1.0;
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
    const color = this._getColor();

    // 3 concentric expanding rings
    const ringCount = 3;
    cr.setLineWidth(1.2);

    for (let i = 0; i < ringCount; i++) {
      const offset = (this._phase + i / ringCount) % 1.0;
      const r = 8 + offset * (maxR - 8);
      const alpha = Math.max(0, (1.0 - offset) * 0.45);

      cr.arc(cx, cy, r, 0, Math.PI * 2);
      cr.setSourceRGBA(color[0], color[1], color[2], alpha);
      cr.stroke();
    }

    // Inner glowing core
    const coreR = this._state === 'thinking' ? 5.5 + Math.sin(this._phase * Math.PI * 4) * 1.5 : 5.0;
    cr.arc(cx, cy, coreR, 0, Math.PI * 2);
    cr.setSourceRGBA(color[0], color[1], color[2], 0.9);
    cr.fill();

    // White micro-center
    cr.arc(cx, cy, 2.0, 0, Math.PI * 2);
    cr.setSourceRGBA(1.0, 1.0, 1.0, 1.0);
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
