// OscilloscopeTape — Apple Voice Memos Live Scrolling Waveform Tape
import Cairo from 'cairo';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

export class OscilloscopeTape {
  constructor({
    width = 96,
    height = 36,
    barWidth = 2,
    gap = 2,
    playheadColor = [1.0, 0.27, 0.23, 1.0], // #FF453A
    barColor = [1.0, 1.0, 1.0, 0.75],
  } = {}) {
    this._w = width;
    this._h = height;
    this._barWidth = barWidth;
    this._gap = gap;
    this._playheadColor = playheadColor;
    this._barColor = barColor;
    this._recording = false;
    this._tape = [];
    this._timerId = 0;

    const maxBars = Math.ceil(width / (barWidth + gap)) + 2;
    this._maxBars = maxBars;
    for (let i = 0; i < maxBars; i++) {
      this._tape.push(0.1);
    }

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

  setRecording(isRec) {
    this._recording = isRec;
    if (isRec) this._start();
    else this._stop();
  }

  _start() {
    if (this._timerId) return;
    let t = 0;
    this._timerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 40, () => {
      t += 0.12;
      // Synthesize audio amplitude stream
      const amp = Math.max(0.08, Math.min(0.95, (Math.sin(t * 4.5) * 0.4 + Math.cos(t * 7.1) * 0.3 + 0.35)));
      this._tape.push(amp);
      if (this._tape.length > this._maxBars) {
        this._tape.shift();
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
  }

  pause() {
    if (this._timerId) {
      GLib.source_remove(this._timerId);
      this._timerId = 0;
    }
  }

  resume() {
    if (this._recording) this._start();
  }

  _paint() {
    const cr = this._area.get_context();
    const midY = this._h / 2;
    const step = this._barWidth + this._gap;

    // Draw scrolling bars
    cr.setSourceRGBA(this._barColor[0], this._barColor[1], this._barColor[2], this._barColor[3]);

    for (let i = 0; i < this._tape.length; i++) {
      const bh = Math.max(3, this._tape[i] * (this._h - 4));
      const bx = i * step;
      const by = midY - bh / 2;

      cr.rectangle(bx, by, this._barWidth, bh);
      cr.fill();
    }

    // Fixed center playhead
    const centerX = this._w / 2;
    cr.setLineWidth(1.5);
    cr.setSourceRGBA(this._playheadColor[0], this._playheadColor[1], this._playheadColor[2], 1.0);
    cr.moveTo(centerX, 0);
    cr.lineTo(centerX, this._h);
    cr.stroke();

    cr.$dispose();
  }

  destroy() {
    this._stop();
    this._area.destroy();
  }
}
