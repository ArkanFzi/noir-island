// noir-island — 3D Speaker Cone & Light Core Preset.
// Controls / Display HUD hero object (48px).
// Anodized aluminum acoustic cone membrane and luminous optical core.

import { DECLS } from '../glsl/common.js';
import { PRIMS } from '../glsl/sdf.js';
import { APPLE_3D_DECLS } from '../glsl/apple3d.js';

const UNIFORMS = `
uniform float uVolume;     // 0..1 volume / acoustic amplitude
uniform float uBrightness; // 0..1 screen brightness level
uniform float uTilt;       // cursor tilt parallax
`;

const SCENE = `
float sdSpeakerCone(vec3 p) {
  vec3 q = p;
  q.yz = rot2(-0.25) * q.yz;

  // Outer speaker basket rim
  float rim = sdTorus(q, vec2(0.80, 0.06));

  // Membrane cone cavity
  float r = length(q.xy);
  float cone = abs(q.z + (0.80 - r) * 0.35) - 0.02;
  cone = max(cone, r - 0.78);

  // Center optical light core (dome)
  vec3 domePos = q - vec3(0.0, 0.0, 0.08 * sin(uTime * 12.0) * uVolume);
  float dome = sdSphere(domePos, 0.26);

  return min(min(rim, cone), dome);
}

float sdScene(vec3 p) {
  vec3 q = appleParallaxTilt(p, uTilt);
  return sdSpeakerCone(q);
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

    float r = length(q.xy);
    bool isDome = r < 0.26;

    vec3 base = isDome ? vec3(0.95, 0.95, 1.00) : MATTE_TITANIUM;
    float roughness = isDome ? 0.15 : 0.40;
    float metallic  = isDome ? 0.20 : 0.90;
    float glow      = isDome ? (0.4 + 0.6 * uBrightness) : (uVolume * 0.4);

    outColor = appleShadePBR(
      pos, n, rd,
      base,
      roughness,
      metallic,
      vec3(1.0, 0.75, 0.35), // warm optical core glow
      glow,
      cov * 0.95
    );
  }

  cogl_color_out = outColor;
`;

export const preset = {
  id: 'speakercone',
  uniforms: ['uVolume', 'uBrightness', 'uTilt'],
  declarations: `${DECLS}\n${PRIMS}\n${APPLE_3D_DECLS}\n${UNIFORMS}\n${SCENE}`,
  body: BODY,
};
