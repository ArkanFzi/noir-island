// noir-island — 3D Faceted Obsidian Crystal Preset.
// Schedule / Obsidian Timers hero object (48px).
// Sharp low-poly dark volcanic-glass crystal emitting specular edge gleams.

import { DECLS } from '../glsl/common.js';
import { PRIMS } from '../glsl/sdf.js';
import { APPLE_3D_DECLS } from '../glsl/apple3d.js';

const UNIFORMS = `
uniform float uGleam; // 0..1 imminent countdown specular gleam
uniform float uSpin;  // slow meditative rotation
uniform float uTilt;  // cursor tilt parallax
`;

const SCENE = `
float sdOctahedron(vec3 p, float s) {
  p = abs(p);
  return (p.x + p.y + p.z - s) * 0.57735027;
}

float sdObsidianCrystal(vec3 p) {
  vec3 q = p;
  q.xz = rot2(uSpin) * q.xz;
  q.yz = rot2(0.35) * q.yz;

  // Faceted bipyramidal volcanic crystal
  float oct1 = sdOctahedron(q, 1.15);
  float oct2 = sdOctahedron(q * vec3(1.0, 0.7, 1.0), 0.95);
  float boxCut = sdBox(q, vec3(0.65, 0.95, 0.65));

  return max(max(oct1, oct2), boxCut);
}

float sdScene(vec3 p) {
  vec3 q = appleParallaxTilt(p, uTilt);
  return sdObsidianCrystal(q);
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

    vec2 eps = vec2(0.0035, 0.0);
    vec3 n = normalize(vec3(
      sdScene(pos + eps.xyy) - sdScene(pos - eps.xyy),
      sdScene(pos + eps.yxy) - sdScene(pos - eps.yxy),
      sdScene(pos + eps.yyx) - sdScene(pos - eps.yyx)
    ));

    outColor = appleShadePBR(
      pos, n, rd,
      POLISHED_OBSID,
      0.12, // roughness (sharp specular)
      0.20, // metallic
      vec3(0.75, 0.35, 0.95), // subtle violet specular gleam
      uGleam * 0.75,
      cov * 0.96
    );
  }

  cogl_color_out = outColor;
`;

export const preset = {
  id: 'obsidiancrystal',
  uniforms: ['uGleam', 'uSpin', 'uTilt'],
  declarations: `${DECLS}\n${PRIMS}\n${APPLE_3D_DECLS}\n${UNIFORMS}\n${SCENE}`,
  body: BODY,
};
