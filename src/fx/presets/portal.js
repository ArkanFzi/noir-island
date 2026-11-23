// noir-island — 3D Frosted Glass Tray / Gravity Portal Preset.
// Rosso Notch Drop / File Shelf hero object (56px).
// Tilted frosted-glass tray with concentric gravity ripple on file hover.

import { DECLS } from '../glsl/common.js';
import { PRIMS } from '../glsl/sdf.js';
import { APPLE_3D_DECLS } from '../glsl/apple3d.js';

const UNIFORMS = `
uniform float uHover;  // 0..1 active drag hover intensity
uniform float uPulse;  // subtle ambient glow
uniform float uTilt;   // cursor tilt parallax
`;

const SCENE = `
float sdPortal(vec3 p) {
  vec3 q = p;
  q.yz = rot2(-0.45) * q.yz; // 3D tilted shelf angle

  // Concentric gravity ripple during dragHover
  float ripple = sin(length(q.xy) * 18.0 - uTime * 4.5) * 0.025 * uHover;

  // Outer receptacle tray
  float outerTray = sdRoundBox(q, vec3(0.70, 0.48, 0.10), 0.04);

  // Carved inner basin
  vec3 cavityPos = q - vec3(0.0, 0.0, 0.04);
  float innerCavity = sdRoundBox(cavityPos, vec3(0.60, 0.38, 0.08), 0.03);

  float tray = max(outerTray, -innerCavity) + ripple;
  return tray;
}

float sdScene(vec3 p) {
  vec3 q = appleParallaxTilt(p, uTilt);
  return sdPortal(q);
}
`;

const BODY = `
  vec2 uv = vec2(ICOORD.x, 1.0 - ICOORD.y);
  vec2 p = (uv - 0.5) * 2.0;

  vec3 ro = vec3(0.0, 0.0, 2.5);
  vec3 rd = normalize(vec3(p * 0.65, -1.6));

  float t = 0.0;
  float hit = 0.0;
  float minD = 1e5;
  float tMin = 0.0;

  for (int i = 0; i < 30; i++) {
    float d = sdScene(ro + rd * t);
    if (d < minD) { minD = d; tMin = t; }
    if (d < 0.0) { hit = 1.0; break; }
    t += d;
    if (t > 4.5) break;
  }

  float cov = hit > 0.5 ? 1.0 : aaCover(minD);
  vec4 outColor = vec4(0.0);

  if (hit > 0.5 || cov > 0.0) {
    vec3 pos = hit > 0.5 ? ro + rd * t : ro + rd * tMin;
    vec3 q = appleParallaxTilt(pos, uTilt);

    vec2 eps = vec2(0.0035, 0.0);
    vec3 n = normalize(vec3(
      sdScene(pos + eps.xyy) - sdScene(pos - eps.xyy),
      sdScene(pos + eps.yxy) - sdScene(pos - eps.yxy),
      sdScene(pos + eps.yyx) - sdScene(pos - eps.yyx)
    ));

    vec3 base = mix(SMOKED_GLASS, ROSSO * 0.6, uHover * 0.35);
    outColor = appleShadePBR(
      pos, n, rd,
      base,
      0.26, // roughness
      0.30, // metallic
      ROSSO,
      0.25 + uHover * 0.65 + uPulse * 0.2,
      cov * 0.94
    );
  }

  cogl_color_out = outColor;
`;

export const preset = {
  id: 'portal',
  uniforms: ['uHover', 'uPulse', 'uTilt'],
  declarations: `${DECLS}\n${PRIMS}\n${APPLE_3D_DECLS}\n${UNIFORMS}\n${SCENE}`,
  body: BODY,
};
