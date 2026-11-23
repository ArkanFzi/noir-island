import { Stage } from './Stage.js';

export class Micro3DManager {
  constructor(getOptions = () => ({ fxMode: 'full', fxFps: 30 })) {
    this._getOptions = getOptions;
    this._stages = new Map();
    this._dead = false;
  }

  mount(id, slotActor, width, height, presetMod, onFrame = null) {
    if (this._dead || !slotActor)
      return null;

    if (this._stages.has(id)) {
      const existing = this._stages.get(id);
      return existing;
    }

    try {
      const opt = this._getOptions();
      const stage = Stage.createMicro3D({
        preset: presetMod.preset || presetMod,
        width,
        height,
        fps: opt.fxFps || 30,
        onFrame,
      });

      if (!stage.ready) {
        stage.destroy();
        return null;
      }

      slotActor.add_child(stage.widget);
      stage.widget.visible = true;
      this._stages.set(id, { stage, slot: slotActor, width, height });
      return stage;
    } catch (_) {
      return null;
    }
  }

  getStage(id) {
    const entry = this._stages.get(id);
    return entry ? entry.stage : null;
  }

  setSlotVisible(id, visible) {
    const entry = this._stages.get(id);
    if (!entry) return;
    const opt = this._getOptions();
    const canRun = visible && opt.fxMode !== 'off';
    entry.stage.setVisible(canRun);
  }

  updateParams(id, params) {
    const stage = this.getStage(id);
    if (!stage) return;
    stage.setParams(params);
  }

  destroy() {
    this._dead = true;
    for (const [, entry] of this._stages) {
      try {
        if (entry.stage)
          entry.stage.destroy();
      } catch (_) {}
    }
    this._stages.clear();
  }
}
