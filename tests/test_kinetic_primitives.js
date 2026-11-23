// Unit test for Kinetic2DManager and 2D Primitives logic
import { Kinetic2DManager } from '../src/fx/Kinetic2DManager.js';

let failed = false;

console.log('--- Testing Kinetic2DManager Lifecycle ---');
const km = new Kinetic2DManager();
let paused = false;
let destroyed = false;

const mockInstrument = {
  pause() { paused = true; },
  resume() { paused = false; },
  destroy() { destroyed = true; }
};

km.register('inst1', mockInstrument);

if (km.get('inst1') !== mockInstrument) {
  console.error('FAIL: Kinetic2DManager get() mismatch');
  failed = true;
}

km.pauseAll();
if (!km.isPaused() || !paused) {
  console.error('FAIL: Kinetic2DManager pauseAll() did not pause instruments');
  failed = true;
}

km.resumeAll();
if (km.isPaused() || paused) {
  console.error('FAIL: Kinetic2DManager resumeAll() did not resume instruments');
  failed = true;
}

km.destroy();
if (!destroyed || km.get('inst1') !== null) {
  console.error('FAIL: Kinetic2DManager destroy() did not clean up');
  failed = true;
}

if (!failed) {
  console.log('PASS: Kinetic2DManager pure lifecycle verified');
}

if (failed) {
  console.error('\n>>> TEST FAILED <<<');
  imports.system.exit(1);
} else {
  console.log('\n>>> KINETIC 2D SUITE PASSED <<<');
}
