// noir-island — 3D Isometric Glass Card Stack Preset.
// Clipboard History tab hero object (48px).
// Stack of 3 translucent smoked-glass cards with depth fade and scroll translation.

import { DECLS } from '../glsl/common.js';
import { PRIMS } from '../glsl/sdf.js';
import { APPLE_3D_DECLS } from '../glsl/apple3d.js';

const UNIFORMS = `
uniform float uScroll; // scroll offset / cycling phase
uniform float uTilt;   // cursor tilt parallax
`;

const SCENE = `
float sdCardStack(vec3 p) {
  vec3 q = p;
  q.xz = rot2(-0.45) * q.xz; // isometric angle
  q.yz = rot2(-0.35) * q.yz;

  float shift = fract(uScroll) * 0.10;

  // Front card
  float c1 = sdRoundBox(q - vec3(0.0, -0.06 + shift, 0.12), vec3(0.52, 0.36, 0.02), 0.025);
  // Middle card
  float c2 = sdRoundBox(q - vec3(0.0, 0.02 + shift, 0.00), vec3(0.48, 0.33, 0.02), 0.025);
  // Back card
  float c3 = sdRoundBox(q - vec3(0.0, 0.10 + shift, -0.12), vec3(0.44, 0.30, 0.02), 0.025);

  return min(c1, min(c2, c3));
}

float sdScene(vec3 p) {
  vec3 q = appleParallaxTilt(p, uTilt);
  return sdCardStack(q);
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
      SMOKED_GLASS * 1.5,
      0.24, // roughness
      0.45, // metallic
      vec3(0.60, 0.60, 0.70), // subtle glass rim reflection
      0.25,
      cov * 0.94
    );
  }

  cogl_color_out = outColor;
`;

export const preset = {
  id: 'cardstack',
  uniforms: ['uScroll', 'uTilt'],
  declarations: `${DECLS}\n${PRIMS}\n${APPLE_3D_DECLS}\n${UNIFORMS}\n${SCENE}`,
  body: BODY,
};
