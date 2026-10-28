// noir-island — preset uji: ban yang berputar.
//
// Preset ini bukan hiasan. Dia ada untuk membuktikan empat hal sekaligus
// sebelum preset lain ditulis:
//   1. snippet FRAGMENT benar-benar terpasang di shell ini,
//   2. uniform uTime/uTilt/uEnergy sampai ke shader,
//   3. alpha tetap transparan (bukan kotak hitam) setelah perbaikan blend,
//   4. biaya frame masih di bawah anggaran saat dipakai preset yang lebih berat.
//
// Bentuknya torus, jadi nanti bisa dipakai ulang sebagai ban di kartu telemetri.

import {DECLS} from '../glsl/common.js';
import {PRIMS, LIGHTING} from '../glsl/sdf.js';

const SCENE = `
// Satu transform dipakai bersama oleh sdScene dan normal, supaya bayangan dan
// permukaan tidak pernah berbeda ruang.
vec3 warp(vec3 p) {
  vec3 q = p;
  q.xz = rot2(uTime * 0.8) * q.xz;
  q.yz = rot2(1.05 + uTilt * 0.35) * q.yz;
  return q;
}

float sdScene(vec3 p) {
  return sdTorus(warp(p), vec2(0.78, 0.30));
}
`;

export const probe = {
  id: 'probe',
  uniforms: ['uTime', 'uSize', 'uEnergy', 'uPulse', 'uTilt', 'uPixelRatio'],
  declarations: DECLS + PRIMS + SCENE + LIGHTING,
  body: `
  vec2 p = (ICOORD - 0.5) * vec2(uSize.x / max(uSize.y, 1.0), 1.0) * 2.0;
  vec3 ro = vec3(0.0, 0.0, 3.0);
  vec3 rd = normalize(vec3(p, -1.6));

  float t = 0.0;
  float hit = 0.0;
  for (int i = 0; i < 48; i++) {
    float d = sdScene(ro + rd * t);
    if (d < 0.002) { hit = 1.0; break; }
    t += d * 0.9;
    if (t > 6.0) break;
  }

  vec4 outColor = vec4(0.0);
  if (hit > 0.5) {
    vec3 pos = ro + rd * t;
    vec3 n = sdfNormal(pos, 0.002);
    vec3 key = normalize(vec3(-0.55, 0.75, 0.6));

    float dif = max(dot(n, key), 0.0);
    float rim = pow(1.0 - max(dot(n, -rd), 0.0), 2.5);
    float sh = softShadow(pos + n * 0.01, key);
    float ao = ambientOcclusion(pos, n);

    vec3 col = ROSSO * (0.18 + 0.82 * dif * sh) * ao;
    col += CREAM * rim * (0.35 + 0.65 * uPulse);
    col += ROSSO * 0.2 * uEnergy;
    outColor = vec4(tonemap(col), 1.0);
  }

  cogl_color_out = outColor;
`,
};
