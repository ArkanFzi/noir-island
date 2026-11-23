// RollingNumber — Precision Tabular Animated Odometer
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

export class RollingNumber {
  constructor({
    initialValue = 0,
    precision = 0,
    prefix = '',
    suffix = '',
    styleClass = 'noir-island-tabular',
    durationMs = 280,
  } = {}) {
    this._value = Number(initialValue) || 0;
    this._targetValue = this._value;
    this._precision = precision;
    this._prefix = prefix;
    this._suffix = suffix;
    this._durationMs = durationMs;
    this._animating = false;
    this._timerId = 0;

    this._label = new St.Label({
      style_class: styleClass,
      text: this.getFormatted(),
      y_align: Clutter.ActorAlign.CENTER,
    });
  }

  get actor() {
    return this._label;
  }

  getValue() {
    return this._value;
  }

  getTargetValue() {
    return this._targetValue;
  }

  getFormatted() {
    const formatted = this._value.toFixed(this._precision);
    return `${this._prefix}${formatted}${this._suffix}`;
  }

  setValue(newVal, animate = true) {
    const target = Number(newVal);
    if (!Number.isFinite(target)) return;

    this._targetValue = target;

    if (!animate || Math.abs(this._targetValue - this._value) < 1e-4) {
      this._value = this._targetValue;
      this._updateLabel();
      return;
    }

    if (this._animating) return;

    this._animating = true;
    const startTime = GLib.get_monotonic_time();
    const startVal = this._value;
    const diff = this._targetValue - startVal;

    if (this._timerId) {
      GLib.source_remove(this._timerId);
      this._timerId = 0;
    }

    this._timerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 16, () => {
      const now = GLib.get_monotonic_time();
      const elapsedMs = (now - startTime) / 1000;
      const progress = Math.min(1.0, elapsedMs / this._durationMs);

      // Apple spring-like easeOutCubic
      const ease = 1 - Math.pow(1 - progress, 3);
      this._value = startVal + diff * ease;
      this._updateLabel();

      if (progress >= 1.0) {
        this._value = this._targetValue;
        this._updateLabel();
        this._animating = false;
        this._timerId = 0;
        return GLib.SOURCE_REMOVE;
      }
      return GLib.SOURCE_CONTINUE;
    });
  }

  _updateLabel() {
    if (this._label) {
      this._label.set_text(this.getFormatted());
    }
  }

  destroy() {
    if (this._timerId) {
      GLib.source_remove(this._timerId);
      this._timerId = 0;
    }
    this._animating = false;
  }
}
