// ElasticControls — Reactive SVG/Cairo Icons for macOS Control Center Sliders
import Cairo from 'cairo';
import Clutter from 'gi://Clutter';
import St from 'gi://St';

export class ElasticControls {
  // 1. Reactive Speaker with dynamic volume arcs (0..3)
  static createSpeakerIcon({ size = 20, color = [1.0, 1.0, 1.0, 0.9] } = {}) {
    const area = new St.DrawingArea({ width: size, height: size });
    area.set_size(size, size);
    let _vol = 0.5;

    area.connect('repaint', () => {
      const cr = area.get_context();
      const cx = size / 2;
      const cy = size / 2;
      cr.setLineWidth(1.5);
      cr.setLineCap(Cairo.LineCap.ROUND);
      cr.setSourceRGBA(color[0], color[1], color[2], color[3]);

      // Speaker body
      cr.moveTo(3, cy - 3);
      cr.lineTo(7, cy - 3);
      cr.lineTo(11, cy - 7);
      cr.lineTo(11, cy + 7);
      cr.lineTo(7, cy + 3);
      cr.lineTo(3, cy + 3);
      cr.closePath();
      cr.fill();

      // Soundwave arcs based on volume (0..1)
      if (_vol > 0.05) {
        cr.arc(11, cy, 3, -Math.PI * 0.3, Math.PI * 0.3);
        cr.stroke();
      }
      if (_vol > 0.40) {
        cr.arc(11, cy, 5.5, -Math.PI * 0.35, Math.PI * 0.35);
        cr.stroke();
      }
      if (_vol > 0.75) {
        cr.arc(11, cy, 8, -Math.PI * 0.4, Math.PI * 0.4);
        cr.stroke();
      }
      cr.$dispose();
    });

    return {
      actor: area,
      setVolume(v) {
        _vol = Math.max(0, Math.min(1, Number(v) || 0));
        area.queue_repaint();
      },
      destroy() { area.destroy(); }
    };
  }

  // 2. Reactive Sun with rotating rays
  static createSunIcon({ size = 20, color = [1.0, 1.0, 1.0, 0.9] } = {}) {
    const area = new St.DrawingArea({ width: size, height: size });
    area.set_size(size, size);
    let _level = 0.5;

    area.connect('repaint', () => {
      const cr = area.get_context();
      const cx = size / 2;
      const cy = size / 2;
      const rayCount = 8;
      const rot = _level * Math.PI * 0.5;

      cr.setLineWidth(1.4);
      cr.setLineCap(Cairo.LineCap.ROUND);
      cr.setSourceRGBA(color[0], color[1], color[2], color[3]);

      // Central sun disc
      cr.arc(cx, cy, 3.5, 0, Math.PI * 2);
      cr.fill();

      // Sun rays
      const innerR = 5.5;
      const outerR = 5.5 + _level * 3.5;

      for (let i = 0; i < rayCount; i++) {
        const a = rot + (i * Math.PI * 2) / rayCount;
        cr.moveTo(cx + Math.cos(a) * innerR, cy + Math.sin(a) * innerR);
        cr.lineTo(cx + Math.cos(a) * outerR, cy + Math.sin(a) * outerR);
        cr.stroke();
      }
      cr.$dispose();
    });

    return {
      actor: area,
      setLevel(lvl) {
        _level = Math.max(0.1, Math.min(1, Number(lvl) || 0));
        area.queue_repaint();
      },
      destroy() { area.destroy(); }
    };
  }
}
