// Unix Domain Socket IPC Server for Noir Island Live Activities
// Listens on /tmp/dynamic-island.sock via Gio.SocketService

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

export const SOCKET_PATH = '/tmp/dynamic-island.sock';

export class IpcServer {
  constructor(onPayload) {
    this._onPayload = onPayload;
    this._service = null;
    this._incomingId = 0;
    this._initSocket();
  }

  _initSocket() {
    try {
      // Unlink any stale socket file
      const file = Gio.File.new_for_path(SOCKET_PATH);
      if (file.query_exists(null)) {
        file.delete(null);
      }

      this._service = new Gio.SocketService();
      const addr = Gio.UnixSocketAddress.new(SOCKET_PATH);
      this._service.add_address(addr, Gio.SocketType.STREAM, Gio.SocketProtocol.DEFAULT, null);

      this._incomingId = this._service.connect('incoming', (service, connection) => {
        this._handleConnection(connection);
        return true;
      });

      this._service.start();
      log(`noir-island: IpcServer listening on ${SOCKET_PATH}`);
    } catch (err) {
      log(`noir-island: failed to start IpcServer on ${SOCKET_PATH}: ${err.message}`);
    }
  }

  _handleConnection(connection) {
    const inputStream = connection.get_input_stream();
    const dataStream = new Gio.DataInputStream({ base_stream: inputStream });

    dataStream.read_line_async(GLib.PRIORITY_DEFAULT, null, (stream, res) => {
      try {
        const [line] = stream.read_line_finish_utf8(res);
        if (line) {
          const payload = JSON.parse(line);
          if (this._onPayload) {
            this._onPayload(payload, connection);
          }
        }
      } catch (err) {
        log(`noir-island: IpcServer read error: ${err.message}`);
      }
    });
  }

  destroy() {
    if (this._incomingId && this._service) {
      this._service.disconnect(this._incomingId);
      this._incomingId = 0;
    }
    if (this._service) {
      this._service.stop();
      this._service.close(null);
      this._service = null;
    }
    try {
      const file = Gio.File.new_for_path(SOCKET_PATH);
      if (file.query_exists(null)) {
        file.delete(null);
      }
    } catch (_) {}
    log(`noir-island: IpcServer stopped and unlinked ${SOCKET_PATH}`);
  }
}
