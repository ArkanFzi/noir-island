import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

export class ScheduleMonitor {
  constructor(onUpdate = null) {
    this._onUpdate = onUpdate;
    this._pollTimerId = 0;
    this._pollIntervalSec = 30;
    this._timers = [];
    this._summaryText = '';
  }

  start() {
    this.poll();
    this._pollTimerId = GLib.timeout_add_seconds(GLib.PRIORITY_LOW, this._pollIntervalSec, () => {
      this.poll();
      return GLib.SOURCE_CONTINUE;
    });
  }

  stop() {
    if (this._pollTimerId) {
      GLib.source_remove(this._pollTimerId);
      this._pollTimerId = 0;
    }
  }

  destroy() {
    this.stop();
    this._onUpdate = null;
  }

  poll() {
    try {
      const proc = Gio.Subprocess.new(
        ['systemctl', '--user', 'list-timers', '--all', '--output=json'],
        Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE
      );

      proc.communicate_utf8_async(null, null, (obj, res) => {
        try {
          const [, stdout] = obj.communicate_utf8_finish(res);
          if (!stdout) return;
          const items = JSON.parse(stdout);
          this._processTimers(items);
        } catch (_) {}
      });
    } catch (_) {}
  }

  _formatRemaining(diffSec) {
    if (diffSec <= 0) return 'sekarang';
    if (diffSec < 60) return `${diffSec}s`;
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h`;
    return `${Math.floor(diffSec / 86400)}d`;
  }

  _processTimers(items) {
    const tracked = [
      { unit: 'obsidian-daily-intel.timer', name: 'Intel' },
      { unit: 'obsidian-daily-digest.timer', name: 'Digest' },
      { unit: 'agentic-laptop-backup.timer', name: 'Backup' },
      { unit: 'obsidian-meeting-notes.timer', name: 'Notes' },
    ];

    const nowSec = Date.now() / 1000;
    const result = [];

    for (const target of tracked) {
      const found = items.find(i => i.unit === target.unit);
      if (found && found.next) {
        const nextSec = found.next / 1000000;
        const diffSec = Math.max(0, Math.round(nextSec - nowSec));
        result.push({
          unit: target.unit,
          name: target.name,
          diffSec,
          countdown: this._formatRemaining(diffSec),
        });
      }
    }

    this._timers = result;
    this._summaryText = result
      .slice(0, 3)
      .map(t => `${t.name} ${t.countdown}`)
      .join(' · ');

    if (this._onUpdate) {
      this._onUpdate(this._timers, this._summaryText);
    }
  }

  getTimers() {
    return this._timers;
  }

  getSummary() {
    return this._summaryText;
  }
}
