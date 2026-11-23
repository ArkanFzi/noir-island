// noir-island — 3D Studio Condenser Capsule Preset.
// Voice / Mic Recorder tab hero object (48px).
// Anodized studio microphone capsule with acoustic ripple rings.

import { DECLS } from '../glsl/common.js';
import { PRIMS } from '../glsl/sdf.js';
import { APPLE_3D_DECLS } from '../glsl/apple3d.js';

const UNIFORMS = `
uniform float uMicLevel; // 0..1 live microphone amplitude
uniform float uMuted;    // 1.0 = muted, 0.0 = live
uniform float uTilt;     // cursor tilt parallax
`;

const SCENE = `
float sdMicCapsule(vec3 p) {
  vec3 q = p;
  q.yz = rot2(-0.20) * q.yz;

  // Central capsule body (cylinder with rounded hemispherical cap)
  float body = sdCappedCylinder(q, 0.45, 0.28);
  float dome = sdSphere(q - vec3(0.0, 0.40, 0.0), 0.28);
  float capsule = min(body, dome);

  // Concentric acoustic soundwave rings
  float ring1 = sdTorus(q - vec3(0.0, 0.10, 0.0), vec2(0.55 + 0.10 * uMicLevel, 0.015));
  float ring2 = sdTorus(q - vec3(0.0, 0.00, 0.0), vec2(0.72 + 0.15 * uMicLevel, 0.015));

  float rings = min(ring1, ring2);
  return min(capsule, rings);
}

float sdScene(vec3 p) {
  vec3 q = appleParallaxTilt(p, uTilt);
  return sdMicCapsule(q);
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

    bool isRing = length(q.xz) > 0.35;
    vec3 accent = uMuted > 0.5 ? vec3(1.0, 0.23, 0.19) : vec3(0.19, 0.82, 0.35); // Red if muted, Emerald if live

    vec3 base = isRing ? accent : MATTE_TITANIUM * 1.5;
    float roughness = isRing ? 0.20 : 0.32;
    float metallic  = isRing ? 0.90 : 0.85;
    float glow      = isRing ? (0.4 + 0.6 * uMicLevel) : (uMuted * 0.3);

    outColor = appleShadePBR(
      pos, n, rd,
      base,
      roughness,
      metallic,
      accent,
      glow,
      cov * 0.95
    );
  }

  cogl_color_out = outColor;
`;

export const preset = {
  id: 'miccapsule',
  uniforms: ['uMicLevel', 'uMuted', 'uTilt'],
  declarations: `${DECLS}\n${PRIMS}\n${APPLE_3D_DECLS}\n${UNIFORMS}\n${SCENE}`,
  body: BODY,
};
