import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

export class HostMonitor {
  constructor(onUpdate = null) {
    this._onUpdate = onUpdate;
    this._pollTimerId = 0;
    this._pollIntervalSec = 5;
    this._data = {
      systemd: {
        sentinel: false,
        gateway: false,
        towerAgent: false,
        dispatcher: false,
      },
      docker: {
        litellm: false,
        chromadb: false,
        webhook: false,
        openclawDocs: false,
        geminiAgent: false,
        mysql: false,
      },
      sloText: 'LAPTOP 0/10',
      allHealthy: false,
    };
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
    // 1. Check systemd units
    this._checkSystemd();
    // 2. Check docker containers
    this._checkDocker();
  }

  _checkSystemd() {
    try {
      const proc = Gio.Subprocess.new(
        ['systemctl', '--user', 'is-active',
          'agentic-sentinel.service',
          'hermes-gateway.service',
          'hermes-tower-agent.service',
          'hermes-telegram-dispatcher.service'],
        Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE
      );

      proc.communicate_utf8_async(null, null, (p, res) => {
        try {
          const [, out] = p.communicate_utf8_finish(res);
          if (out) {
            const lines = out.trim().split('\n');
            this._data.systemd.sentinel = lines[0] === 'active';
            this._data.systemd.gateway = lines[1] === 'active';
            this._data.systemd.towerAgent = lines[2] === 'active';
            this._data.systemd.dispatcher = lines[3] === 'active';
            this._computeSlo();
          }
        } catch (_) {}
      });
    } catch (_) {}
  }

  _checkDocker() {
    try {
      const proc = Gio.Subprocess.new(
        ['docker', 'ps', '--format', '{{.Names}}|{{.Status}}'],
        Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE
      );

      proc.communicate_utf8_async(null, null, (p, res) => {
        try {
          const [, out] = p.communicate_utf8_finish(res);
          if (out) {
            const raw = out.trim();
            this._data.docker.litellm = raw.includes('litellm-proxy');
            this._data.docker.chromadb = raw.includes('chromadb');
            this._data.docker.webhook = raw.includes('webhook-proxy');
            this._data.docker.openclawDocs = raw.includes('openclaw-docs');
            this._data.docker.geminiAgent = raw.includes('gemini-agent');
            this._data.docker.mysql = raw.includes('devstack-mysql');
            this._computeSlo();
          }
        } catch (_) {}
      });
    } catch (_) {}
  }

  _computeSlo() {
    let active = 0;
    const total = 10;
    for (const v of Object.values(this._data.systemd)) {
      if (v) active++;
    }
    for (const v of Object.values(this._data.docker)) {
      if (v) active++;
    }
    this._data.sloText = `LAPTOP ${active}/${total}`;
    this._data.allHealthy = active >= 9;

    if (this._onUpdate) {
      this._onUpdate(this._data);
    }
  }

  getData() {
    return this._data;
  }
}
