import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

export class DropletManager {
  constructor(onUpdate = null) {
    this._onUpdate = onUpdate;
    this._busy = false;
    this._statusText = 'Siap';
    this._lastResult = null;
  }

  isBusy() {
    return this._busy;
  }

  getStatusText() {
    return this._statusText;
  }

  getLastResult() {
    return this._lastResult;
  }

  run(action, filePath, callback = null) {
    if (!filePath || this._busy)
      return;

    this._busy = true;
    this._statusText = `Memproses ${action}...`;
    if (this._onUpdate)
      this._onUpdate();

    try {
      const helper = Gio.File.new_for_path('bin/island-droplet');
      const helperPath = helper.query_exists(null)
        ? helper.get_path()
        : GLib.build_filenamev([GLib.get_home_dir(), '.local/share/gnome-shell/extensions/noir-island@arkan/bin/island-droplet']);

      const proc = Gio.Subprocess.new(
        ['python3', helperPath, action, filePath],
        Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE
      );

      proc.communicate_utf8_async(null, null, (p, res) => {
        this._busy = false;
        try {
          const [, out, err] = p.communicate_utf8_finish(res);
          if (out) {
            const data = JSON.parse(out.trim());
            this._lastResult = data;
            if (data.ok) {
              if (action === 'webp')
                this._statusText = `WebP hemat ${data.saved || '0%'}`;
              else if (action === 'chroma')
                this._statusText = 'Tersimpan di VectorDB';
              else if (action === 'summary')
                this._statusText = 'Ringkasan disalin';
            } else {
              this._statusText = data.error || 'Gagal memproses';
            }
          } else {
            this._statusText = err ? 'Gagal' : 'Selesai';
          }
        } catch (e) {
          this._statusText = 'Gagal memproses';
        }

        if (this._onUpdate)
          this._onUpdate();
        if (callback)
          callback(this._lastResult);
      });
    } catch (e) {
      this._busy = false;
      this._statusText = 'Gagal menjalankan';
      if (this._onUpdate)
        this._onUpdate();
      if (callback)
        callback({ ok: false, error: e.message });
    }
  }

  destroy() {
    this._onUpdate = null;
  }
}
