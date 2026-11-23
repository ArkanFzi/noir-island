// noir-island — 3D Wireframe AST Node Cube Preset.
// Terminal / Shell Watcher tab hero object (48px).
// Translucent glass cube enclosing hairline AST node-and-edge topology with sequential pulses.

import { DECLS } from '../glsl/common.js';
import { PRIMS } from '../glsl/sdf.js';
import { APPLE_3D_DECLS } from '../glsl/apple3d.js';

const UNIFORMS = `
uniform float uActiveNode; // 0..1 active node index phase
uniform float uSuccess;    // 1.0 = success (emerald), 0.0 = error (red)
uniform float uSpin;       // rotation
uniform float uTilt;       // cursor tilt parallax
`;

const SCENE = `
float sdWireCube(vec3 p, vec3 b, float e) {
  p = abs(p) - b;
  vec3 q = abs(p + e) - e;
  return min(min(
    length(max(vec3(p.x, q.y, q.z), 0.0)) + min(max(p.x, max(q.y, q.z)), 0.0),
    length(max(vec3(q.x, p.y, q.z), 0.0)) + min(max(q.x, max(p.y, q.z)), 0.0)),
    length(max(vec3(q.x, q.y, p.z), 0.0)) + min(max(q.x, max(q.y, p.z)), 0.0));
}

float sdAstCube(vec3 p) {
  vec3 q = p;
  q.xz = rot2(uSpin * 0.5) * q.xz;
  q.yz = rot2(uSpin * 0.3) * q.yz;

  // Outer wireframe bounding cube
  float wire = sdWireCube(q, vec3(0.60), 0.035);

  // Center node
  float centerNode = sdSphere(q, 0.12);

  // Corner AST satellite nodes
  float n1 = sdSphere(q - vec3( 0.40,  0.40,  0.40), 0.08);
  float n2 = sdSphere(q - vec3(-0.40,  0.40, -0.40), 0.08);
  float n3 = sdSphere(q - vec3( 0.40, -0.40, -0.40), 0.08);
  float n4 = sdSphere(q - vec3(-0.40, -0.40,  0.40), 0.08);

  float nodes = min(centerNode, min(min(n1, n2), min(n3, n4)));
  return min(wire, nodes);
}

float sdScene(vec3 p) {
  vec3 q = appleParallaxTilt(p, uTilt);
  return sdAstCube(q);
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

    vec3 statusCol = uSuccess > 0.5 ? vec3(0.19, 0.82, 0.35) : vec3(1.00, 0.23, 0.19);
    outColor = appleShadePBR(
      pos, n, rd,
      MATTE_TITANIUM * 1.6,
      0.28,
      0.80,
      statusCol,
      0.35 + 0.45 * sin(uTime * 4.0 + uActiveNode * 6.28),
      cov * 0.95
    );
  }

  cogl_color_out = outColor;
`;

export const preset = {
  id: 'astcube',
  uniforms: ['uActiveNode', 'uSuccess', 'uSpin', 'uTilt'],
  declarations: `${DECLS}\n${PRIMS}\n${APPLE_3D_DECLS}\n${UNIFORMS}\n${SCENE}`,
  body: BODY,
};
