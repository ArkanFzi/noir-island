// HairlineSparkline — 1.5px Real-Time SVG/Cairo Sparkline with Vertical Gradient Fade
import Cairo from 'cairo';
import Clutter from 'gi://Clutter';
import St from 'gi://St';

export class HairlineSparkline {
  constructor({
    width = 120,
    height = 32,
    strokeWidth = 1.5,
    maxPoints = 24,
    color = [0.19, 0.82, 0.35, 1.0], // Default Emerald #30D158
    minVal = null,
    maxVal = null,
  } = {}) {
    this._w = width;
    this._h = height;
    this._strokeWidth = strokeWidth;
    this._maxPoints = maxPoints;
    this._color = color;
    this._minVal = minVal;
    this._maxVal = maxVal;
    this._points = [];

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

  get width() {
    return this._w;
  }

  get height() {
    return this._h;
  }

  getPoints() {
    return this._points;
  }

  push(val) {
    const v = Number(val);
    if (!Number.isFinite(v)) return;

    this._points.push(v);
    if (this._points.length > this._maxPoints) {
      this._points.shift();
    }
    this._area.queue_repaint();
  }

  setPoints(pts) {
    this._points = pts.map(p => Number(p)).filter(p => Number.isFinite(p)).slice(-this._maxPoints);
    this._area.queue_repaint();
  }

  setColor(rgba) {
    this._color = rgba;
    this._area.queue_repaint();
  }

  _paint() {
    const cr = this._area.get_context();
    const pts = this._points;
    if (pts.length < 2) {
      cr.$dispose();
      return;
    }

    const min = this._minVal !== null ? this._minVal : Math.min(...pts);
    const max = this._maxVal !== null ? this._maxVal : Math.max(...pts);
    const range = Math.max(1e-4, max - min);
    const pad = this._strokeWidth + 1;
    const drawH = this._h - pad * 2;
    const stepX = (this._w - pad * 2) / (this._maxPoints - 1);
    const offsetX = (this._maxPoints - pts.length) * stepX + pad;

    const getX = (i) => offsetX + i * stepX;
    const getY = (val) => pad + drawH - ((val - min) / range) * drawH;

    // 1. Draw gradient fill underneath
    const fillPattern = new Cairo.LinearGradient(0, pad, 0, this._h);
    fillPattern.addColorStopRGBA(0, this._color[0], this._color[1], this._color[2], 0.28);
    fillPattern.addColorStopRGBA(1, this._color[0], this._color[1], this._color[2], 0.0);

    cr.moveTo(getX(0), getY(pts[0]));
    for (let i = 1; i < pts.length; i++) {
      cr.lineTo(getX(i), getY(pts[i]));
    }
    cr.lineTo(getX(pts.length - 1), this._h);
    cr.lineTo(getX(0), this._h);
    cr.closePath();
    cr.setSource(fillPattern);
    cr.fill();

    // 2. Draw 1.5px stroke path
    cr.setLineWidth(this._strokeWidth);
    cr.setLineCap(Cairo.LineCap.ROUND);
    cr.setLineJoin(Cairo.LineJoin.ROUND);
    cr.setSourceRGBA(this._color[0], this._color[1], this._color[2], this._color[3]);

    cr.moveTo(getX(0), getY(pts[0]));
    for (let i = 1; i < pts.length; i++) {
      cr.lineTo(getX(i), getY(pts[i]));
    }
    cr.stroke();

    // 3. Tip live micro-dot
    const lastIdx = pts.length - 1;
    const tipX = getX(lastIdx);
    const tipY = getY(pts[lastIdx]);
    cr.arc(tipX, tipY, 2.0, 0, Math.PI * 2);
    cr.setSourceRGBA(1.0, 1.0, 1.0, 1.0);
    cr.fill();

    cr.$dispose();
  }

  destroy() {
    this._area.destroy();
  }
}
