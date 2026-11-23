import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

export class CameraMirror {
  constructor(onUpdate = null) {
    this._onUpdate = onUpdate;
    this._proc = null;
    this._active = false;
  }

  isAvailable() {
    return Gio.File.new_for_path('/dev/video0').query_exists(null);
  }

  isActive() {
    return this._active;
  }

  toggle() {
    if (this._active)
      this.stop();
    else
      this.start();
  }

  start() {
    if (this._active || !this.isAvailable())
      return;

    try {
      const helper = Gio.File.new_for_path('bin/island-camera');
      const helperPath = helper.query_exists(null)
        ? helper.get_path()
        : GLib.build_filenamev([GLib.get_home_dir(), '.local/share/gnome-shell/extensions/noir-island@arkan/bin/island-camera']);

      this._proc = Gio.Subprocess.new(
        ['python3', helperPath, 'start'],
        Gio.SubprocessFlags.STDOUT_SILENCE | Gio.SubprocessFlags.STDERR_SILENCE
      );
      this._active = true;

      this._proc.wait_check_async(null, (p, res) => {
        try {
          p.wait_check_finish(res);
        } catch (_) {}
        this._active = false;
        this._proc = null;
        if (this._onUpdate)
          this._onUpdate(false);
      });

      if (this._onUpdate)
        this._onUpdate(true);
    } catch (_) {
      this._active = false;
      this._proc = null;
    }
  }

  stop() {
    if (!this._active)
      return;

    try {
      const helper = Gio.File.new_for_path('bin/island-camera');
      const helperPath = helper.query_exists(null)
        ? helper.get_path()
        : GLib.build_filenamev([GLib.get_home_dir(), '.local/share/gnome-shell/extensions/noir-island@arkan/bin/island-camera']);

      Gio.Subprocess.new(
        ['python3', helperPath, 'stop'],
        Gio.SubprocessFlags.STDOUT_SILENCE | Gio.SubprocessFlags.STDERR_SILENCE
      );
    } catch (_) {}

    this._active = false;
    this._proc = null;
    if (this._onUpdate)
      this._onUpdate(false);
  }

  destroy() {
    this.stop();
    this._onUpdate = null;
  }
}
