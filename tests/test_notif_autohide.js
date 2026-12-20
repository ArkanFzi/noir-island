// Unit & regression verification for noir-island notification auto-hide timing and state exits.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMA_PATH = path.join(ROOT_DIR, 'schemas', 'org.gnome.shell.extensions.noir-island.gschema.xml');
const ISLAND_PATH = path.join(ROOT_DIR, 'island.js');

const schema = fs.readFileSync(SCHEMA_PATH, 'utf8');
const island = fs.readFileSync(ISLAND_PATH, 'utf8');

function extractDefault(key) {
  const re = new RegExp(`<key name="${key}"[^>]*>[\\s\\S]*?<default>(\\d+)</default>`);
  const m = schema.match(re);
  return m ? Number(m[1]) : null;
}

// 1. GSchema concise auto-hide defaults (5s normal / 7s high / 12s critical / +6s hover cap)
assert.equal(extractDefault('hold-normal-ms'), 5000, 'hold-normal-ms default should be 5000');
assert.equal(extractDefault('hold-high-ms'), 7000, 'hold-high-ms default should be 7000');
assert.equal(extractDefault('hold-critical-ms'), 12000, 'hold-critical-ms default should be 12000');
assert.equal(extractDefault('hold-hover-extra-ms'), 6000, 'hold-hover-extra-ms default should be 6000');

// 2. Exit dwell bypass when leaving 'notif' after hold expires
const debounceSec = island.slice(island.indexOf('_debounceState(next)'), island.indexOf('_signature(player, state)'));
assert.ok(
  debounceSec.includes("this._state === 'notif' && !this._showing && !this._showingActivity"),
  '_debounceState must immediately exit notif state once notification & live activity finish',
);

// 3. Guard against false media re-peek when returning from notification card
const renderSec = island.slice(island.indexOf('const isi = this._signature(player, content);'), island.indexOf('const level = this._levelFor(content);'));
assert.ok(
  renderSec.includes("prevCardContent === 'notif' && content !== 'notif'")
    && renderSec.includes('!returningFromNotif'),
  '_render must skip peek/wake re-announcement when returning from notif to existing media',
);

// 4. Clean notification-only wake flag & hover grace delay before extending until
assert.ok(
  island.includes('this._wokenOnlyByNotif')
    && island.includes('shownAt: sekarang')
    && island.includes('monoMs() - this._showing.shownAt >= 800'),
  '_surface / _tick must track _wokenOnlyByNotif and wait 800ms before extending hold on pointer hover',
);

// 5. Direct stow on notification expiration when woke only for notification
const tickNotifSec = island.slice(island.indexOf('if (this._showing) {'), island.indexOf("} else if (this._state === 'media'"));
assert.ok(
  tickNotifSec.includes('this._stow()') && tickNotifSec.includes('this._wakeUntil = 0'),
  '_tick must clear _wakeUntil and stow immediately when notification-only wake completes',
);

console.log('ALL NOTIF AUTO-HIDE TESTS PASSED');
