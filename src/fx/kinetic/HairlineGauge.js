// HairlineGauge — Apple Watch-style 1.5px Hairline Segmented & Arc Vector Gauge
import Cairo from 'cairo';
import Clutter from 'gi://Clutter';
import St from 'gi://St';

export class HairlineGauge {
  constructor({
    size = 48,
    strokeWidth = 1.5,
    ticks = 0, // 0 = continuous arc, >0 = segmented radial ticks
    color = [1.0, 1.0, 1.0, 0.9],
    trackColor = [1.0, 1.0, 1.0, 0.12],
    startAngle = -Math.PI * 0.5,
    endAngle = Math.PI * 1.5,
  } = {}) {
    this._size = size;
    this._strokeWidth = strokeWidth;
    this._ticks = ticks;
    this._color = color;
    this._trackColor = trackColor;
    this._startAngle = startAngle;
    this._endAngle = endAngle;
    this._value = 0; // 0..1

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

  get size() {
    return this._size;
  }

  getValue() {
    return this._value;
  }

  setValue(val) {
    const v = Math.min(1.0, Math.max(0.0, Number(val) || 0));
    if (Math.abs(v - this._value) > 1e-4) {
      this._value = v;
      this._area.queue_repaint();
    }
  }

  setColor(rgba) {
    this._color = rgba;
    this._area.queue_repaint();
  }

  _paint() {
    const cr = this._area.get_context();
    const cx = this._size / 2;
    const cy = this._size / 2;
    const r = (this._size - this._strokeWidth * 2) / 2;

    if (this._ticks > 0) {
      // Segmented Apple Watch-style tick ring
      const totalSpan = this._endAngle - this._startAngle;
      const tickStep = totalSpan / this._ticks;
      const activeTicks = Math.round(this._value * this._ticks);

      cr.setLineWidth(this._strokeWidth);
      cr.setLineCap(Cairo.LineCap.ROUND);

      for (let i = 0; i < this._ticks; i++) {
        const angle = this._startAngle + i * tickStep;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const innerR = r - 3;
        const outerR = r;

        if (i < activeTicks) {
          cr.setSourceRGBA(this._color[0], this._color[1], this._color[2], this._color[3]);
        } else {
          cr.setSourceRGBA(this._trackColor[0], this._trackColor[1], this._trackColor[2], this._trackColor[3]);
        }

        cr.moveTo(cx + innerR * cos, cy + innerR * sin);
        cr.lineTo(cx + outerR * cos, cy + outerR * sin);
        cr.stroke();
      }
    } else {
      // Continuous Hairline Arc
      cr.setLineWidth(this._strokeWidth);
      cr.setLineCap(Cairo.LineCap.ROUND);

      // Track
      cr.setSourceRGBA(this._trackColor[0], this._trackColor[1], this._trackColor[2], this._trackColor[3]);
      cr.arc(cx, cy, r, this._startAngle, this._endAngle);
      cr.stroke();

      // Active fill
      if (this._value > 0.005) {
        const sweep = this._startAngle + (this._endAngle - this._startAngle) * this._value;
        cr.setSourceRGBA(this._color[0], this._color[1], this._color[2], this._color[3]);
        cr.arc(cx, cy, r, this._startAngle, sweep);
        cr.stroke();
      }
    }

    cr.$dispose();
  }

  destroy() {
    this._area.destroy();
  }
}
