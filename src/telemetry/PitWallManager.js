import { HostMonitor } from './HostMonitor.js';
import { CloudClusterMonitor } from './CloudClusterMonitor.js';
import { OpenF1Client } from './OpenF1Client.js';

export class PitWallManager {
  constructor(onUpdate = null) {
    this._onUpdate = onUpdate;
    this._mode = 'tower'; // 'tower' or 'openf1'
    this._hostMonitor = new HostMonitor(() => this._notify());
    this._cloudMonitor = new CloudClusterMonitor(() => this._notify());
    this._openF1Client = new OpenF1Client(() => this._notify());
  }

  start() {
    this._hostMonitor.start();
    this._cloudMonitor.start();
    this._openF1Client.start();
  }

  stop() {
    this._hostMonitor.stop();
    this._cloudMonitor.stop();
    this._openF1Client.stop();
  }

  destroy() {
    this._hostMonitor.destroy();
    this._cloudMonitor.destroy();
    this._openF1Client.destroy();
    this._onUpdate = null;
  }

  getMode() {
    return this._mode;
  }

  setMode(mode) {
    if (this._mode !== mode) {
      this._mode = mode;
      this._notify();
    }
  }

  toggleMode() {
    this.setMode(this._mode === 'tower' ? 'openf1' : 'tower');
  }

  _notify() {
    if (this._onUpdate) {
      this._onUpdate(this.getState());
    }
  }

  getState() {
    return {
      mode: this._mode,
      host: this._hostMonitor.getData(),
      cloud: this._cloudMonitor.getData(),
      f1: this._openF1Client.getData(),
    };
  }
}
