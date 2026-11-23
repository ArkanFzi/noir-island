// Click-Through Ghost Mode for Noir Island
// Provides pass-through for gaming/fullscreen with 40% opacity & modifier hold restore

import Clutter from 'gi://Clutter';

export class GhostMode {
  constructor(islandActor, onStateChange) {
    this._actor = islandActor;
    this._onStateChange = onStateChange;
    this._enabled = false;
    this._hoverRestored = false;
  }

  enable() {
    if (this._enabled) return;
    this._enabled = true;
    this._apply();
    if (this._onStateChange) this._onStateChange(true);
    log('noir-island: Ghost Mode enabled (click-through active)');
  }

  disable() {
    if (!this._enabled) return;
    this._enabled = false;
    this._hoverRestored = false;
    this._restore();
    if (this._onStateChange) this._onStateChange(false);
    log('noir-island: Ghost Mode disabled (normal interaction restored)');
  }

  toggle() {
    if (this._enabled) {
      this.disable();
    } else {
      this.enable();
    }
    return this._enabled;
  }

  isEnabled() {
    return this._enabled;
  }

  isActive() {
    return this._enabled;
  }

  _apply() {
    if (!this._actor) return;
    this._actor.opacity = 102; // ~40% opacity
    this._actor.reactive = false; // Wayland input pass-through
  }

  _restore() {
    if (!this._actor) return;
    this._actor.opacity = 255;
    this._actor.reactive = true;
  }

  // Temporary restoration when modifier (Super/Alt) is pressed
  setTemporaryRestore(restore) {
    if (!this._enabled || !this._actor) return;
    if (restore) {
      this._hoverRestored = true;
      this._actor.opacity = 230;
      this._actor.reactive = true;
    } else {
      this._hoverRestored = false;
      this._apply();
    }
  }

  destroy() {
    this._restore();
    this._enabled = false;
    this._actor = null;
  }
}
