// HeartbeatLine — Minimalist EKG Heartbeat Line for Pit-Wall Telemetry
import Cairo from 'cairo';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

export class HeartbeatLine {
  constructor({
    width = 110,
    height = 28,
    color = [0.19, 0.82, 0.35, 1.0], // Emerald #30D158
  } = {}) {
    this._w = width;
    this._h = height;
    this._color = color;
    this._offset = 0;
    this._timerId = 0;

    this._area = new St.DrawingArea({
      width,
      height,
      y_align: Clutter.ActorAlign.CENTER,
      x_align: Clutter.ActorAlign.CENTER,
    });
    this._area.set_size(width, height);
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
    this._timerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 40, () => {
      this._offset = (this._offset + 2) % this._w;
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
    const midY = this._h / 2;

    cr.setLineWidth(1.5);
    cr.setLineCap(Cairo.LineCap.ROUND);
    cr.setLineJoin(Cairo.LineJoin.ROUND);
    cr.setSourceRGBA(this._color[0], this._color[1], this._color[2], this._color[3]);

    cr.moveTo(0, midY);

    for (let x = 0; x <= this._w; x += 2) {
      const distFromPulse = (x - this._offset + this._w) % this._w;
      let y = midY;

      // EKG QRS spike wave
      if (distFromPulse >= 20 && distFromPulse < 25) {
        y = midY + 4; // Q
      } else if (distFromPulse >= 25 && distFromPulse < 32) {
        y = midY - 11; // R peak
      } else if (distFromPulse >= 32 && distFromPulse < 38) {
        y = midY + 7; // S dip
      } else if (distFromPulse >= 44 && distFromPulse < 52) {
        y = midY - 3; // T wave
      }

      cr.lineTo(x, y);
    }

    cr.stroke();

    // Pulse leading beam
    const headX = this._offset;
    cr.arc(headX, midY, 2.0, 0, Math.PI * 2);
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
