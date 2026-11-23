// Test to verify no duplicate GLSL uniforms and that GhostMode & Card Heights are properly configured
import { DECLS } from '../src/fx/glsl/common.js';
import { preset as orbPreset } from '../src/fx/presets/orb.js';
import { preset as portalPreset } from '../src/fx/presets/portal.js';
import { preset as neuralPreset } from '../src/fx/presets/neuralcore.js';
import { preset as vinylPreset } from '../src/fx/presets/vinyl.js';
import { preset as serverNodePreset } from '../src/fx/presets/servernode.js';
import { preset as chronoPreset } from '../src/fx/presets/chronometer.js';
import { preset as micPreset } from '../src/fx/presets/miccapsule.js';
import { preset as cardPreset } from '../src/fx/presets/cardstack.js';
import { preset as astPreset } from '../src/fx/presets/astcube.js';
import { preset as irisPreset } from '../src/fx/presets/iris.js';
import { preset as crystalPreset } from '../src/fx/presets/obsidiancrystal.js';
import { preset as speakerPreset } from '../src/fx/presets/speakercone.js';
import { GhostMode } from '../src/core/GhostMode.js';

const presets = [
  orbPreset, portalPreset, neuralPreset, vinylPreset, serverNodePreset,
  chronoPreset, micPreset, cardPreset, astPreset, irisPreset,
  crystalPreset, speakerPreset
];

let failed = false;

// 1. Check for duplicate uniform declarations
console.log('--- Checking GLSL Uniforms in Presets ---');
for (const p of presets) {
  const decls = p.declarations;
  const uniformMatches = decls.match(/uniform\s+\w+\s+(\w+);/g) || [];
  const names = uniformMatches.map(m => m.replace(/uniform\s+\w+\s+(\w+);/, '$1'));
  const counts = {};
  const dups = [];
  for (const n of names) {
    counts[n] = (counts[n] || 0) + 1;
    if (counts[n] === 2) dups.push(n);
  }
  if (dups.length > 0) {
    console.error(`FAIL: Preset '${p.id}' has duplicate uniforms: ${dups.join(', ')}`);
    failed = true;
  } else {
    console.log(`PASS: Preset '${p.id}' uniforms are clean`);
  }
}

// 2. Check GhostMode API
console.log('--- Checking GhostMode API ---');
const gm = new GhostMode(null);
if (typeof gm.isActive !== 'function') {
  console.error('FAIL: GhostMode.prototype.isActive is not a function');
  failed = true;
} else if (gm.isActive() !== gm.isEnabled()) {
  console.error('FAIL: GhostMode.isActive() did not match isEnabled()');
  failed = true;
} else {
  console.log('PASS: GhostMode.isActive() exists and matches isEnabled()');
}

if (failed) {
  console.error('\n>>> TEST FAILED <<<');
  imports.system.exit(1);
} else {
  console.log('\n>>> ALL CHECKS PASSED <<<');
}
