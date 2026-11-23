import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

export class HermesBridge {
  constructor(onUpdate = null) {
    this._onUpdate = onUpdate;
    this._pollTimerId = 0;
    this._pollIntervalSec = 5;
    this._state = {
      gatewayOnline: false,
      pid: 0,
      version: '',
      activeAgents: 0,
      personas: {
        jarvis: { name: 'Jarvis', role: 'Lead System Agent', status: 'offline', telegram: 'unknown', warning: null },
        friday: { name: 'Friday', role: 'Daily Ops & Telegram', status: 'offline', telegram: 'unknown', warning: null },
        rahela: { name: 'Rahela', role: 'Assistant Persona', status: 'offline', telegram: 'unknown', warning: null },
      },
      summary: { total: 3, healthy: 0, warnings: 0 },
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
    try {
      const home = GLib.get_home_dir();
      const stateFile = Gio.File.new_for_path(`${home}/.hermes/gateway_state.json`);
      if (!stateFile.query_exists(null)) {
        this._updateOffline();
        return;
      }

      const [, contents] = stateFile.load_contents(null);
      const text = new TextDecoder('utf-8').decode(contents);
      const data = JSON.parse(text);

      const platforms = data.platforms || {};
      const gatewayRunning = data.gateway_state === 'running';

      const fridayTg = platforms['friday:telegram'] || {};
      const jarvisTg = platforms['jarvis:telegram'] || {};
      const rahelaTg = platforms['rahela:telegram'] || {};

      const personas = {
        jarvis: {
          name: 'Jarvis',
          role: 'Lead System Agent',
          status: gatewayRunning ? 'online' : 'offline',
          telegram: jarvisTg.state || 'offline',
          warning: jarvisTg.error_code === 'duplicate_credential' ? 'Telegram Credential Conflict' : (jarvisTg.error_message || null),
        },
        friday: {
          name: 'Friday',
          role: 'Daily Ops & Telegram',
          status: gatewayRunning ? 'online' : 'offline',
          telegram: fridayTg.state || 'offline',
          warning: fridayTg.error_message || null,
        },
        rahela: {
          name: 'Rahela',
          role: 'Assistant Persona',
          status: gatewayRunning ? 'online' : 'offline',
          telegram: rahelaTg.state || 'offline',
          warning: rahelaTg.error_code === 'duplicate_credential' ? 'Telegram Credential Conflict' : (rahelaTg.error_message || null),
        },
      };

      let healthy = 0;
      let warnings = 0;
      for (const p of Object.values(personas)) {
        if (p.status === 'online' && !p.warning) {
          healthy++;
        } else if (p.warning) {
          warnings++;
        }
      }

      this._state = {
        gatewayOnline: gatewayRunning,
        pid: data.pid || 0,
        version: data.code_version || '',
        activeAgents: data.active_agents || 0,
        personas,
        summary: { total: 3, healthy, warnings },
      };

      if (this._onUpdate) {
        this._onUpdate(this._state);
      }
    } catch (_) {
      this._updateOffline();
    }
  }

  _updateOffline() {
    this._state.gatewayOnline = false;
    for (const key of Object.keys(this._state.personas)) {
      this._state.personas[key].status = 'offline';
    }
    this._state.summary = { total: 3, healthy: 0, warnings: 0 };
    if (this._onUpdate) {
      this._onUpdate(this._state);
    }
  }

  getState() {
    return this._state;
  }
}
