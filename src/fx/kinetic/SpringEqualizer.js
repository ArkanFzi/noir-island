// SpringEqualizer — Apple-grade 5-Bar Kinetic Waveform Equalizer
import Cairo from 'cairo';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

export class SpringEqualizer {
  constructor({
    width = 44,
    height = 24,
    barCount = 5,
    barWidth = 3,
    gap = 3,
    color = [0.855, 0.161, 0.110, 1.0], // Rosso #da291c
  } = {}) {
    this._w = width;
    this._h = height;
    this._barCount = barCount;
    this._barWidth = barWidth;
    this._gap = gap;
    this._color = color;
    this._playing = false;
    this._heights = new Array(barCount).fill(0.2);
    this._targets = new Array(barCount).fill(0.2);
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

  setPlaying(isPlaying) {
    this._playing = isPlaying;
    if (isPlaying) {
      this._start();
    } else {
      this._stop();
    }
  }

  setColor(rgba) {
    this._color = rgba;
    this._area.queue_repaint();
  }

  _start() {
    if (this._timerId) return;
    let t = 0;
    this._timerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 33, () => {
      t += 0.08;
      for (let i = 0; i < this._barCount; i++) {
        // Multi-frequency harmonic wave for organic rhythm
        const wave = Math.sin(t * 3.2 + i * 1.4) * 0.4 + Math.cos(t * 2.1 - i * 0.9) * 0.3;
        this._targets[i] = Math.max(0.15, Math.min(0.95, 0.55 + wave));
        // Spring ease
        this._heights[i] += (this._targets[i] - this._heights[i]) * 0.35;
      }
      this._area.queue_repaint();
      return GLib.SOURCE_CONTINUE;
    });
  }

  _stop() {
    if (this._timerId) {
      GLib.source_remove(this._timerId);
      this._timerId = 0;
    }
    // Return gently to resting baseline
    for (let i = 0; i < this._barCount; i++) {
      this._heights[i] = 0.2;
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
    if (this._playing) {
      this._start();
    }
  }

  _paint() {
    const cr = this._area.get_context();
    const totalBarsW = this._barCount * this._barWidth + (this._barCount - 1) * this._gap;
    const startX = (this._w - totalBarsW) / 2;
    const maxBarH = this._h - 2;

    cr.setSourceRGBA(this._color[0], this._color[1], this._color[2], this._color[3]);

    for (let i = 0; i < this._barCount; i++) {
      const bh = Math.max(2.5, this._heights[i] * maxBarH);
      const bx = startX + i * (this._barWidth + this._gap);
      const by = (this._h - bh) / 2;
      const radius = this._barWidth / 2;

      // Rounded bar cap
      cr.arc(bx + radius, by + radius, radius, Math.PI, 0);
      cr.lineTo(bx + this._barWidth, by + bh - radius);
      cr.arc(bx + radius, by + bh - radius, radius, 0, Math.PI);
      cr.closePath();
      cr.fill();
    }

    cr.$dispose();
  }

  destroy() {
    this._stop();
    this._area.destroy();
  }
}
