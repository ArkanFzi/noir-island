// noir-island — 3D Titanium Chronometer Dial / Hourglass Preset.
// Timer tab hero object (48px).
// Dark titanium dial with sweeping Scuderia seconds hand and smoked-glass center.

import { DECLS } from '../glsl/common.js';
import { PRIMS } from '../glsl/sdf.js';
import { APPLE_3D_DECLS } from '../glsl/apple3d.js';

const UNIFORMS = `
uniform float uProgress; // 0..1 timer elapsed ratio
uniform float uSpin;     // seconds hand sweep angle
uniform float uTilt;     // cursor tilt parallax
`;

const SCENE = `
float sdChronometer(vec3 p) {
  vec3 q = p;
  q.yz = rot2(-0.28) * q.yz; // 3/4 isometric tilt

  // Outer titanium bezel ring
  float bezel = sdTorus(q, vec2(0.82, 0.065));

  // Inner dial plate
  float dial = sdCappedCylinder(q, 0.015, 0.80);

  // Center hub pin
  float hub = sdSphere(q, 0.08);

  // Sweeping second/progress hand
  vec3 handPos = q;
  handPos.xy = rot2(-uSpin) * handPos.xy;
  float hand = sdRoundBox(handPos - vec3(0.0, 0.35, 0.02), vec3(0.02, 0.32, 0.01), 0.005);

  float clock = min(min(bezel, dial), min(hub, hand));
  return clock;
}

float sdScene(vec3 p) {
  vec3 q = appleParallaxTilt(p, uTilt);
  return sdChronometer(q);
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
    bool isBezel = r > 0.76;
    bool isHand  = abs(q.z) > 0.025;

    vec3 base = isHand ? ROSSO : (isBezel ? MATTE_TITANIUM * 1.6 : SMOKED_GLASS);
    float roughness = isBezel ? 0.35 : 0.20;
    float metallic  = isBezel ? 0.90 : 0.40;
    float glow      = isHand ? 0.60 : (uProgress * 0.30);

    outColor = appleShadePBR(
      pos, n, rd,
      base,
      roughness,
      metallic,
      ROSSO,
      glow,
      cov * 0.95
    );
  }

  cogl_color_out = outColor;
`;

export const preset = {
  id: 'chronometer',
  uniforms: ['uProgress', 'uSpin', 'uTilt'],
  declarations: `${DECLS}\n${PRIMS}\n${APPLE_3D_DECLS}\n${UNIFORMS}\n${SCENE}`,
  body: BODY,
};
