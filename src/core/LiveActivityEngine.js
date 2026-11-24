// Priority-based Live Activity Engine for Noir Island
// Manages alert queues, TTL timers, and notifications from Sentinel, Antigravity, & Shell

import GLib from 'gi://GLib';

const PRIORITY_WEIGHT = {
  urgent: 3,
  normal: 2,
  low: 1,
};

export class LiveActivityEngine {
  constructor(onChange) {
    this._onChange = onChange;
    this._activities = new Map(); // id -> activity
    this._timers = new Map(); // id -> sourceId
    this._active = null;
  }

  push(payload) {
    if (!payload || !payload.id) {
      payload = {
        id: `activity-${Date.now()}`,
        ...payload,
      };
    }

    const activity = {
      id: payload.id,
      source: payload.source || 'antigravity',
      priority: payload.priority || 'normal',
      title: payload.title || 'Live Activity',
      subtitle: payload.subtitle || '',
      progress: typeof payload.progress === 'number' ? payload.progress : null,
      status: payload.status || 'healthy', // running | waiting_approval | healthy | warning | error
      actions: Array.isArray(payload.actions) ? payload.actions : [],
      ttl: typeof payload.ttl === 'number' ? payload.ttl : (payload.priority === 'urgent' ? 12 : 8),
      timestamp: Date.now(),
    };

    // Clear existing timer if updating
    if (this._timers.has(activity.id)) {
      GLib.source_remove(this._timers.get(activity.id));
      this._timers.delete(activity.id);
    }

    this._activities.set(activity.id, activity);

    // Set TTL timer if ttl > 0
    if (activity.ttl > 0) {
      const timerId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, activity.ttl, () => {
        this.dismiss(activity.id);
        return GLib.SOURCE_REMOVE;
      });
      this._timers.set(activity.id, timerId);
    }

    this._recomputeActive();
    return activity;
  }

  dismiss(id) {
    if (this._timers.has(id)) {
      GLib.source_remove(this._timers.get(id));
      this._timers.delete(id);
    }
    if (this._activities.has(id)) {
      this._activities.delete(id);
      this._recomputeActive();
    }
  }

  _recomputeActive() {
    let top = null;
    let maxWeight = -1;
    let latestTs = 0;

    for (const activity of this._activities.values()) {
      const w = PRIORITY_WEIGHT[activity.priority] || 1;
      if (w > maxWeight || (w === maxWeight && activity.timestamp > latestTs)) {
        maxWeight = w;
        latestTs = activity.timestamp;
        top = activity;
      }
    }

    const prevId = this._active?.id;
    this._active = top;

    if (prevId !== top?.id && this._onChange) {
      this._onChange(this._active);
    }
  }

  getActive() {
    return this._active;
  }

  getAll() {
    return Array.from(this._activities.values());
  }

  destroy() {
    for (const timerId of this._timers.values()) {
      GLib.source_remove(timerId);
    }
    this._timers.clear();
    this._activities.clear();
    this._active = null;
  }
}
