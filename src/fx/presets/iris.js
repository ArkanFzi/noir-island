// noir-island — 3D Mechanical Carbon Iris Shutter Preset.
// Privacy / Security & Ghost Mode hero object (48px).
// Matte carbon aperture blades snapping closed on mute, transitioning to holographic wireframe in Ghost Mode.

import { DECLS } from '../glsl/common.js';
import { PRIMS } from '../glsl/sdf.js';
import { APPLE_3D_DECLS } from '../glsl/apple3d.js';

const UNIFORMS = `
uniform float uClosed;    // 0..1 aperture closed phase (1 = fully closed)
uniform float uGhostMode; // 1.0 = ghost hologram mode, 0.0 = solid carbon
uniform float uTilt;      // cursor tilt parallax
`;

const SCENE = `
float sdIrisShutter(vec3 p) {
  vec3 q = p;
  q.yz = rot2(-0.25) * q.yz;

  // Outer aperture chassis housing
  float housing = sdTorus(q, vec2(0.82, 0.07));

  // Center aperture aperture opening radius (0.65 when open, 0.05 when closed)
  float openRadius = mix(0.65, 0.06, clamp(uClosed, 0.0, 1.0));
  float r = length(q.xy);

  // Aperture blades (represented as overlapping spiral wedges)
  float angle = atan(q.y, q.x);
  float bladePattern = sin(angle * 8.0 + r * 6.0 * (1.0 - uClosed)) * 0.015;

  float blades = abs(q.z) - 0.025 + bladePattern;
  blades = max(blades, r - 0.80);
  blades = max(blades, -(r - openRadius));

  return min(housing, blades);
}

float sdScene(vec3 p) {
  vec3 q = appleParallaxTilt(p, uTilt);
  return sdIrisShutter(q);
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

    bool isGhost = uGhostMode > 0.5;
    vec3 base = isGhost ? vec3(0.35, 0.75, 1.0) : CARBON;
    float roughness = isGhost ? 0.15 : 0.45;
    float metallic  = isGhost ? 0.30 : 0.85;
    float alpha     = isGhost ? 0.45 : (cov * 0.96);
    float glow      = isGhost ? 0.65 : (uClosed * 0.25);

    vec3 accent = isGhost ? vec3(0.20, 0.60, 1.0) : ROSSO;

    outColor = appleShadePBR(
      pos, n, rd,
      base,
      roughness,
      metallic,
      accent,
      glow,
      alpha
    );
  }

  cogl_color_out = outColor;
`;

export const preset = {
  id: 'iris',
  uniforms: ['uClosed', 'uGhostMode', 'uTilt'],
  declarations: `${DECLS}\n${PRIMS}\n${APPLE_3D_DECLS}\n${UNIFORMS}\n${SCENE}`,
  body: BODY,
};
