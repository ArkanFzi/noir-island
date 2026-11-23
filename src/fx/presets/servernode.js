// noir-island — 3D Dark-Glass Server Node / Chipset Preset.
// Telemetry & Pit-Wall tab hero object (56px).
// Minimalist translucent silicon monolith with thermal core and dual-node GCP heartbeat.

import { DECLS } from '../glsl/common.js';
import { PRIMS } from '../glsl/sdf.js';
import { APPLE_3D_DECLS } from '../glsl/apple3d.js';

const UNIFORMS = `
uniform float uLoad;   // 0..1 CPU/GPU load
uniform float uTemp;   // degrees Celsius (30..90)
uniform float uPulse;  // 0..1 dual-node heartbeat pulse
uniform float uTilt;   // cursor tilt parallax
`;

const SCENE = `
vec3 thermalColor(float load, float temp) {
  vec3 coolWhite = vec3(0.92, 0.95, 1.00);
  vec3 amberWarn  = vec3(1.00, 0.62, 0.04); // #FF9F0A
  vec3 scuderiaRed = ROSSO;                  // #FF3B30
  if (temp < 55.0 && load < 0.50)
    return mix(coolWhite, amberWarn, load * 1.5);
  if (temp < 75.0 && load < 0.80)
    return mix(amberWarn, scuderiaRed, (temp - 55.0) / 20.0);
  return scuderiaRed;
}

float sdServerNode(vec3 p) {
  vec3 q = p;
  q.xz = rot2(-0.35) * q.xz; // 3/4 isometric perspective
  q.yz = rot2(-0.20) * q.yz;

  // Main monolithic dark silicon chassis
  float chassis = sdRoundBox(q, vec3(0.42, 0.65, 0.14), 0.035);

  // Dual floating satellite nodes (Laptop node and GCP VM node)
  vec3 node1Pos = q - vec3(-0.48, 0.35 * sin(uTime * 3.0), 0.22);
  float node1 = sdSphere(node1Pos, 0.09);

  vec3 node2Pos = q - vec3( 0.48, 0.35 * -sin(uTime * 3.0), 0.22);
  float node2 = sdSphere(node2Pos, 0.09);

  float nodes = min(node1, node2);
  return min(chassis, nodes);
}

float sdScene(vec3 p) {
  vec3 q = appleParallaxTilt(p, uTilt);
  return sdServerNode(q);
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

    vec3 coreCol = thermalColor(uLoad, uTemp);
    bool isNode = abs(q.x) > 0.40;

    vec3 base = isNode ? coreCol : SMOKED_GLASS;
    float roughness = isNode ? 0.20 : 0.28;
    float metallic  = isNode ? 0.85 : 0.40;
    float glow      = isNode ? (0.6 + 0.4 * uPulse) : (uLoad * 0.35);

    outColor = appleShadePBR(
      pos, n, rd,
      base,
      roughness,
      metallic,
      coreCol,
      glow,
      cov * 0.95
    );
  }

  cogl_color_out = outColor;
`;

export const preset = {
  id: 'servernode',
  uniforms: ['uLoad', 'uTemp', 'uPulse', 'uTilt'],
  declarations: `${DECLS}\n${PRIMS}\n${APPLE_3D_DECLS}\n${UNIFORMS}\n${SCENE}`,
  body: BODY,
};
