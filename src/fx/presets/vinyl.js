// noir-island — 3D Smoked Glass Vinyl Disc Preset.
// Media tab hero object (56px).
// Smoked translucent glass vinyl with micro-grooves and inertia spin.

import { DECLS } from '../glsl/common.js';
import { PRIMS } from '../glsl/sdf.js';
import { APPLE_3D_DECLS } from '../glsl/apple3d.js';

const UNIFORMS = `
uniform float uSpin;   // rotational angle in radians
uniform float uTilt;   // cursor tilt parallax
uniform float uBass;   // 0..1 low frequency audio amplitude
`;

const SCENE = `
float sdVinyl(vec3 p) {
  vec3 q = p;
  q.xy = rot2(uSpin) * q.xy;
  q.yz = rot2(-0.25) * q.yz; // isometric tilt view

  // Disc body (radius 0.88, thickness 0.04)
  float disc = sdCappedCylinder(q, 0.02, 0.88);

  // Spindle hole
  float hole = sdCappedCylinder(q, 0.05, 0.08);
  disc = max(disc, -hole);

  // Micro-grooves along disc radius
  float r = length(q.xy);
  if (r > 0.30 && r < 0.86) {
    float grooves = sin(r * 52.0) * 0.003;
    disc += grooves;
  }

  return disc;
}

float sdScene(vec3 p) {
  vec3 q = appleParallaxTilt(p, uTilt);
  return sdVinyl(q);
}
`;

const BODY = `
  vec2 uv = vec2(ICOORD.x, 1.0 - ICOORD.y);
  vec2 p = (uv - 0.5) * 2.0;

  vec3 ro = vec3(0.0, 0.0, 2.6);
  vec3 rd = normalize(vec3(p * 0.70, -1.6));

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

    float r = length(q.xy);
    vec3 base = (r < 0.28) ? ROSSO : SMOKED_GLASS;
    float roughness = (r < 0.28) ? 0.40 : 0.22;
    float metallic  = (r < 0.28) ? 0.10 : 0.65;

    outColor = appleShadePBR(
      pos, n, rd,
      base,
      roughness,
      metallic,
      ROSSO,
      uBass * 0.5,
      cov * 0.94
    );
  }

  cogl_color_out = outColor;
`;

export const preset = {
  id: 'vinyl',
  uniforms: ['uSpin', 'uTilt', 'uBass'],
  declarations: `${DECLS}\n${PRIMS}\n${APPLE_3D_DECLS}\n${UNIFORMS}\n${SCENE}`,
  body: BODY,
};
