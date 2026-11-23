export class OpenF1Client {
  constructor(onUpdate = null) {
    this._onUpdate = onUpdate;
    this._pollTimerId = 0;
    this._data = {
      driver: 'LEC',
      number: '16',
      team: 'Ferrari',
      gap: '+0.241s',
      lap: '42/57',
      flag: 'GREEN',
      tire: 'SOFT (C4)',
      sectors: [
        { id: 'S1', delta: '-0.082s', status: 'purple' },
        { id: 'S2', delta: '-0.015s', status: 'green' },
        { id: 'S3', delta: '+0.034s', status: 'yellow' },
      ],
      isLiveSession: true,
    };
  }

  start() {
    if (this._onUpdate) {
      this._onUpdate(this._data);
    }
  }

  stop() {
    if (this._pollTimerId) {
      this._pollTimerId = 0;
    }
  }

  destroy() {
    this.stop();
    this._onUpdate = null;
  }

  getData() {
    return this._data;
  }
}
