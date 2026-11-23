import GLib from 'gi://GLib';

export class Teleprompter {
  constructor(onUpdate = null) {
    this._onUpdate = onUpdate;
    this._lines = [
      'Welcome to the Hybrid Agentic Command Center.',
      'All local and cloud services are nominal.',
      'Jarvis, Friday, and Rahela are online and ready.',
    ];
    this._index = 0;
    this._wpm = 130;
    this._playing = false;
    this._timerId = 0;
  }

  getLines() {
    return this._lines;
  }

  getCurrentLine() {
    return this._lines[this._index] || '';
  }

  getIndex() {
    return this._index;
  }

  getTotal() {
    return this._lines.length;
  }

  getWpm() {
    return this._wpm;
  }

  isPlaying() {
    return this._playing;
  }

  setText(text) {
    if (!text) return;
    this._lines = text
      .split('\n')
      .map(l => l.trim())
      .filter(l => l.length > 0);
    this._index = 0;
    this._notify();
  }

  setWpm(wpm) {
    this._wpm = Math.max(60, Math.min(300, wpm));
    if (this._playing) {
      this._restartTimer();
    }
    this._notify();
  }

  cycleWpm() {
    const speeds = [100, 130, 160, 200];
    const nextIdx = (speeds.indexOf(this._wpm) + 1) % speeds.length;
    this.setWpm(speeds[nextIdx]);
  }

  togglePlay() {
    if (this._playing)
      this.pause();
    else
      this.play();
  }

  play() {
    if (this._playing) return;
    this._playing = true;
    this._restartTimer();
    this._notify();
  }

  pause() {
    if (!this._playing) return;
    this._playing = false;
    if (this._timerId) {
      GLib.source_remove(this._timerId);
      this._timerId = 0;
    }
    this._notify();
  }

  next() {
    if (this._lines.length === 0) return;
    this._index = (this._index + 1) % this._lines.length;
    this._notify();
  }

  prev() {
    if (this._lines.length === 0) return;
    this._index = (this._index - 1 + this._lines.length) % this._lines.length;
    this._notify();
  }

  reset() {
    this.pause();
    this._index = 0;
    this._notify();
  }

  _restartTimer() {
    if (this._timerId) {
      GLib.source_remove(this._timerId);
      this._timerId = 0;
    }
    // Calculate ms per line based on words per minute (assuming ~6 words per line)
    const wordsPerLine = 6;
    const intervalMs = Math.round((60 / this._wpm) * wordsPerLine * 1000);

    this._timerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, intervalMs, () => {
      if (!this._playing) return GLib.SOURCE_REMOVE;
      this.next();
      return GLib.SOURCE_CONTINUE;
    });
  }

  _notify() {
    if (this._onUpdate) {
      this._onUpdate(this.getState());
    }
  }

  getState() {
    return {
      playing: this._playing,
      wpm: this._wpm,
      index: this._index,
      total: this._lines.length,
      currentLine: this.getCurrentLine(),
    };
  }

  destroy() {
    this.pause();
    this._onUpdate = null;
  }
}
