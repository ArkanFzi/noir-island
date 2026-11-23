// noir-island — 3D Neural Core / Glass Tesseract Preset.
// AI Agent Command Center hero object (56px).
// Multi-layered frosted glass cube with inner glowing core and orbital rings.

import { DECLS } from '../glsl/common.js';
import { PRIMS } from '../glsl/sdf.js';
import { APPLE_3D_DECLS } from '../glsl/apple3d.js';

const UNIFORMS = `
uniform float uOrbitSpin; // accelerated during thinking / tool_calling
uniform float uPulse;     // 0..1 pulse on active state / awaiting_approval
uniform float uPersona;   // 0.0 = Jarvis, 1.0 = Friday, 2.0 = Rahela
uniform float uTilt;      // cursor tilt parallax
`;

const SCENE = `
vec3 personaColor(float id) {
  if (id > 1.5)
    return vec3(0.749, 0.353, 0.949); // Rahela: Soft Violet (#BF5AF2)
  if (id > 0.5)
    return vec3(0.188, 0.820, 0.345); // Friday: Emerald (#30D158)
  return vec3(0.920, 0.120, 0.150);   // Jarvis: Cool White / Scuderia Red (#FF3B30)
}

float sdTesseract(vec3 p) {
  vec3 q = p;
  q.xz = rot2(uOrbitSpin * 0.4) * q.xz;
  q.yz = rot2(uOrbitSpin * 0.25) * q.yz;

  // Outer frosted glass cube with smooth chamfer
  float outerBox = sdRoundBox(q, vec3(0.50), 0.06);

  // Inner glowing micro-core
  float core = sdSphere(q, 0.22);

  // Orbiting ring 1
  vec3 r1 = q;
  r1.xy = rot2(uOrbitSpin * 1.5) * r1.xy;
  float ring1 = sdTorus(r1, vec2(0.42, 0.022));

  // Orbiting ring 2
  vec3 r2 = q;
  r2.yz = rot2(uOrbitSpin * 1.2) * r2.yz;
  float ring2 = sdTorus(r2, vec2(0.38, 0.020));

  float rings = min(ring1, ring2);
  float inner = min(core, rings);

  return min(outerBox, inner);
}

float sdScene(vec3 p) {
  vec3 q = appleParallaxTilt(p, uTilt);
  return sdTesseract(q);
}
`;

const BODY = `
  vec2 uv = vec2(ICOORD.x, 1.0 - ICOORD.y);
  vec2 p = (uv - 0.5) * 2.0;

  vec3 ro = vec3(0.0, 0.0, 2.6);
  vec3 rd = normalize(vec3(p * 0.65, -1.6));

  float t = 0.0;
  float hit = 0.0;
  float minD = 1e5;
  float tMin = 0.0;

  for (int i = 0; i < 32; i++) {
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

    vec3 col = personaColor(uPersona);
    float distToCore = length(q);
    bool isInner = distToCore < 0.44;

    vec3 base = isInner ? col : SMOKED_GLASS;
    float roughness = isInner ? 0.20 : 0.32;
    float metallic  = isInner ? 0.85 : 0.15;
    float glow      = isInner ? (0.8 + 0.4 * uPulse) : 0.0;

    outColor = appleShadePBR(
      pos, n, rd,
      base,
      roughness,
      metallic,
      col,
      glow,
      cov * 0.96
    );
  }

  cogl_color_out = outColor;
`;

export const preset = {
  id: 'neuralcore',
  uniforms: ['uOrbitSpin', 'uPulse', 'uPersona', 'uTilt'],
  declarations: `${DECLS}\n${PRIMS}\n${APPLE_3D_DECLS}\n${UNIFORMS}\n${SCENE}`,
  body: BODY,
};
