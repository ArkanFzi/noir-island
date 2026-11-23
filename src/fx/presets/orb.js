// noir-island — Micro Ferrofluid / Mercury Orb 3D Preset.
// Compact pill hero object (22px).
// Organic harmonic rippling on media playback, AI processing, or sentinel alerts.

import { DECLS } from '../glsl/common.js';
import { PRIMS } from '../glsl/sdf.js';
import { APPLE_3D_DECLS } from '../glsl/apple3d.js';

const UNIFORMS = `
uniform float uEnergy;  // 0..1 audio energy / activity level
uniform float uPulse;   // 0..1 agent pulse / alert ripple
uniform float uTilt;    // cursor tilt parallax
`;

const SCENE = `
float sdOrb(vec3 p) {
  // Harmonic organic surface ripple
  float ripple = sin(p.x * 7.0 + uTime * 3.5) * cos(p.y * 7.0 + uTime * 2.5) * 0.04 * uEnergy;
  ripple += sin(length(p) * 12.0 - uTime * 5.0) * 0.03 * uPulse;
  return sdSphere(p, 0.72) + ripple;
}

float sdScene(vec3 p) {
  vec3 q = appleParallaxTilt(p, uTilt);
  return sdOrb(q);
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

  for (int i = 0; i < 28; i++) {
    float d = sdScene(ro + rd * t);
    if (d < minD) { minD = d; tMin = t; }
    if (d < 0.0) { hit = 1.0; break; }
    t += d;
    if (t > 4.0) break;
  }

  float cov = hit > 0.5 ? 1.0 : aaCover(minD);
  vec4 outColor = vec4(0.0);

  if (hit > 0.5 || cov > 0.0) {
    vec3 pos = hit > 0.5 ? ro + rd * t : ro + rd * tMin;
    vec3 q = appleParallaxTilt(pos, uTilt);

    // Analytical normal estimation
    vec2 eps = vec2(0.004, 0.0);
    vec3 n = normalize(vec3(
      sdScene(pos + eps.xyy) - sdScene(pos - eps.xyy),
      sdScene(pos + eps.yxy) - sdScene(pos - eps.yxy),
      sdScene(pos + eps.yyx) - sdScene(pos - eps.yyx)
    ));

    vec3 accent = mix(ROSSO, vec3(0.75, 0.35, 0.95), uPulse);
    outColor = appleShadePBR(
      pos, n, rd,
      MATTE_TITANIUM * 1.8,
      0.18, // roughness
      0.92, // metallic
      accent,
      uEnergy * 0.4 + uPulse * 0.6,
      cov
    );
  }

  cogl_color_out = outColor;
`;

export const preset = {
  id: 'orb',
  uniforms: ['uEnergy', 'uPulse', 'uTilt'],
  declarations: `${DECLS}\n${PRIMS}\n${APPLE_3D_DECLS}\n${UNIFORMS}\n${SCENE}`,
  body: BODY,
};
