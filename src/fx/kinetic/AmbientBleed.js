// AmbientBleed — Soft Apple-grade Radial Color Bleed for OLED Depth
import Cairo from 'cairo';
import Clutter from 'gi://Clutter';
import St from 'gi://St';

export class AmbientBleed {
  constructor({
    radius = 48,
    color = [1.0, 0.27, 0.23, 0.20], // Default subtle red
  } = {}) {
    this._radius = radius;
    this._color = color;

    const size = radius * 2;
    this._area = new St.DrawingArea({
      width: size,
      height: size,
      y_align: Clutter.ActorAlign.CENTER,
      x_align: Clutter.ActorAlign.CENTER,
    });
    this._area.set_size(size, size);
    this._area.connect('repaint', () => this._paint());
  }

  get actor() {
    return this._area;
  }

  setColor(rgba) {
    this._color = rgba;
    this._area.queue_repaint();
  }

  _paint() {
    const cr = this._area.get_context();
    const cx = this._radius;
    const cy = this._radius;

    const pat = new Cairo.RadialGradient(cx, cy, 2, cx, cy, this._radius);
    pat.addColorStopRGBA(0, this._color[0], this._color[1], this._color[2], this._color[3]);
    pat.addColorStopRGBA(0.65, this._color[0], this._color[1], this._color[2], this._color[3] * 0.4);
    pat.addColorStopRGBA(1, this._color[0], this._color[1], this._color[2], 0.0);

    cr.arc(cx, cy, this._radius, 0, Math.PI * 2);
    cr.setSource(pat);
    cr.fill();
    cr.$dispose();
  }

  destroy() {
    this._area.destroy();
  }
}
