// ChronoRing — 60-Tick Apple Watch Chronograph Ring
import Cairo from 'cairo';
import Clutter from 'gi://Clutter';
import St from 'gi://St';

export class ChronoRing {
  constructor({
    size = 48,
    strokeWidth = 1.2,
    leadColor = [1.0, 0.27, 0.23, 1.0], // iOS Red #FF453A
    activeColor = [1.0, 1.0, 1.0, 0.85],
    dimColor = [1.0, 1.0, 1.0, 0.15],
  } = {}) {
    this._size = size;
    this._strokeWidth = strokeWidth;
    this._leadColor = leadColor;
    this._activeColor = activeColor;
    this._dimColor = dimColor;
    this._seconds = 0; // 0..59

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

  setSeconds(sec) {
    const s = Math.floor(sec) % 60;
    if (s !== this._seconds) {
      this._seconds = s;
      this._area.queue_repaint();
    }
  }

  _paint() {
    const cr = this._area.get_context();
    const cx = this._size / 2;
    const cy = this._size / 2;
    const maxR = (this._size - 4) / 2;
    const tickLen = 3.5;
    const tickCount = 60;
    const angleStep = (Math.PI * 2) / tickCount;

    cr.setLineWidth(this._strokeWidth);
    cr.setLineCap(Cairo.LineCap.ROUND);

    for (let i = 0; i < tickCount; i++) {
      // Start from 12 o'clock (-PI/2)
      const angle = -Math.PI * 0.5 + i * angleStep;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const innerR = maxR - tickLen;
      const outerR = maxR;

      if (i === this._seconds) {
        // Leading tick
        cr.setSourceRGBA(this._leadColor[0], this._leadColor[1], this._leadColor[2], this._leadColor[3]);
      } else if (i < this._seconds) {
        // Elapsed tick
        cr.setSourceRGBA(this._activeColor[0], this._activeColor[1], this._activeColor[2], this._activeColor[3]);
      } else {
        // Remaining dim tick
        cr.setSourceRGBA(this._dimColor[0], this._dimColor[1], this._dimColor[2], this._dimColor[3]);
      }

      cr.moveTo(cx + innerR * cos, cy + innerR * sin);
      cr.lineTo(cx + outerR * cos, cy + outerR * sin);
      cr.stroke();
    }

    cr.$dispose();
  }

  destroy() {
    this._area.destroy();
  }
}
