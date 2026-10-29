// noir-island — Ban Balap F1 Pirelli 18" 3D.
//
// Geometri Ban Balap Presisi:
//   - Profil penampang kotak membulat (tapak kontak rata + shoulder radius F1)
//   - Pelek tempa BBS 10-spoke berkedalaman dengan baut tengah anodized
//   - Piringan rem karbon-keramik yang menyala saat suhu CPU tinggi
//   - Dinding ban Pirelli dengan strip compound dinamis dari sensor suhu
//   - Pencahayaan PBR studio dengan refleksi lingkungan

import {DECLS} from '../glsl/common.js';
import {PRIMS, LIGHTING} from '../glsl/sdf.js';

const UNIFORMS = `
uniform float uSpin;   // radian, diintegrasikan di JS
uniform float uLoad;   // 0..1 beban inti tersibuk
uniform float uTemp;   // derajat Celsius dari sensor
`;

const SCENE = `
vec3 wheelSpace(vec3 p) {
  vec3 q = p;
  q.xz = rot2(-0.58) * q.xz;   // 3/4 view
  q.yz = rot2(-0.30) * q.yz;   // camber balap
  q.xy = rot2(uSpin) * q.xy;   // putaran roda
  return q;
}

float sdWheel(vec3 p) {
  vec3 q = wheelSpace(p);

  // Profil ban F1 Pirelli 18": penampang kontak rata dengan bahu membulat
  float tyreRubber = sdTyreTorus(q, 0.74, vec2(0.24, 0.28), 0.08);

  // Pelek roda tempa: bibir pelek + ceruk dalam
  float rimWell = max(length(q.xy) - 0.52, abs(q.z) - 0.22);
  float rimLip = abs(length(q.xy) - 0.51) - 0.025;
  rimLip = max(rimLip, abs(q.z) - 0.22);

  // Piringan rem keramik di dalam pelek
  float brakeDisc = max(length(q.xy) - 0.36, abs(q.z + 0.05) - 0.04);

  // Hub tengah baut roda
  float hubNut = max(length(q.xy) - 0.12, abs(q.z) - 0.24);

  float dWheel = min(tyreRubber, min(rimWell, min(rimLip, hubNut)));
  return min(dWheel, brakeDisc);
}

float sdScene(vec3 p) {
  return sdWheel(p);
}

// Skema Compound Otentik F1 Pirelli
vec3 compound(float t) {
  vec3 whiteHard = vec3(0.92, 0.92, 0.95);    // Hard compound
  vec3 yellowMed = GIALLO;                     // Medium compound (optimal)
  vec3 redSoft   = ROSSO;                      // Soft / Hot
  if (t < 52.0)
    return mix(vec3(0.10, 0.75, 0.95), whiteHard, smoothstep(35.0, 50.0, t));
  if (t < 74.0)
    return mix(whiteHard, yellowMed, smoothstep(52.0, 72.0, t));
  return mix(yellowMed, redSoft, smoothstep(74.0, 92.0, t));
}
`;

const BODY = `
  vec2 uv = vec2(ICOORD.x, 1.0 - ICOORD.y);
  vec2 p = (uv - 0.5) * 2.0;

  vec3 ro = vec3(0.0, 0.0, 3.2);
  vec3 rd = normalize(vec3(p * 0.60, -1.6));

  vec3 comp = compound(uTemp);

  float t = 0.0;
  float hit = 0.0;
  float minD = 1e5;
  float tMin = 0.0;
  for (int i = 0; i < 32; i++) {
    float d = sdScene(ro + rd * t);
    if (d < minD) { minD = d; tMin = t; }
    if (d < 0.0) { hit = 1.0; break; }
    t += d;
    if (t > 5.0) break;
  }

  // Sisi ban melengkung keluar; dengan hit-test biner tepinya jadi tangga 1 px
  // di kotak 40 px. minD adalah jarak 3D terdekat sinar ke permukaan: di dalam
  // bentuk ia negatif (cov = 1), di luar ia tumbuh tepat satu pixel di sekitar
  // siluet. Pixel tepi yang meleset tetap diarsir, tapi di titik singgung
  // terdekat dan dengan alpha = cov — coverage betulan, bukan epsilon ditebak.
  float cov = hit > 0.5 ? 1.0 : aaCover(minD);

  vec4 outColor = vec4(0.0);

  if (hit > 0.5 || cov > 0.0) {
    vec3 pos = hit > 0.5 ? ro + rd * t : ro + rd * tMin;
    vec3 q = wheelSpace(pos);
    vec3 n = sdfNormal(pos, 0.0035);
    vec3 key = normalize(vec3(-0.45, 0.75, 0.60));
    vec3 v = -rd;

    float rr = length(q.xy);
    float rz = abs(q.z);
    float ang = atan(q.y, q.x);

    // Identifikasi bagian: Karet ban vs Pelek vs Rem
    float isRubber = smoothstep(0.49, 0.53, rr);
    float isRim = 1.0 - isRubber;

    vec3 col = vec3(0.0);

    if (isRubber > 0.1) {
      // Material karet matte F1
      float dif = max(dot(n, key), 0.0);
      float rimSpec = pow(1.0 - max(dot(n, v), 0.0), 3.0);

      // Strip compound Pirelli di dinding samping ban
      float sideStripe = smoothstep(0.68, 0.64, rr) * smoothstep(0.55, 0.59, rr)
                       * smoothstep(0.18, 0.25, rz);

      vec3 rubberBase = mix(CARBON * 1.6, comp * 1.1, sideStripe * 0.95);
      vec3 rubberCol = rubberBase * (0.35 + 0.85 * dif) + envAmbient(n) * 0.5;
      rubberCol += CREAM * rimSpec * 0.12;

      // Panas tapak ban saat load tinggi
      float treadHeat = clamp((uTemp - 65.0) / 30.0, 0.0, 1.0);
      rubberCol += comp * treadHeat * 0.40 * smoothstep(0.24, 0.0, rz) * uLoad;

      col = mix(col, rubberCol, isRubber);
    }

    if (isRim > 0.1) {
      // Pelek tempa BBS titanium & baut tengah
      float dif = max(dot(n, key), 0.0);
      float spec = pow(max(dot(n, normalize(key + v)), 0.0), 32.0);

      // 10 Ruji pelek tempa aero
      float spokeMask = smoothstep(0.25, 0.75, abs(sin(ang * 5.0)))
                      * smoothstep(0.50, 0.18, rr);
      float centerNut = smoothstep(0.12, 0.04, rr);
      float brakeGlow = smoothstep(0.38, 0.15, rr) * (1.0 - spokeMask)
                      * clamp((uTemp - 70.0) / 25.0, 0.0, 1.0);

      vec3 metalCol = mix(CARBON * 2.2, TITANIUM * 1.1, spokeMask * 0.85 + 0.15);
      metalCol = metalCol * (0.40 + 0.90 * dif) + CREAM * spec * 0.45;

      // Baut tengah merah anodized
      metalCol = mix(metalCol, ROSSO * 1.3, centerNut);
      // Pijar piringan rem saat overheat
      metalCol += vec3(1.0, 0.35, 0.05) * brakeGlow * 1.5;

      col = mix(col, metalCol, isRim);
    }

    outColor = vec4(finish(col, uv * uSize), cov);
  } else {
    // Halo lembut sesuai warna compound, hanya di luar pita AA
    float halo = exp(-minD * 8.5) * 0.10;
    outColor = vec4(comp * halo, halo);
  }

  cogl_color_out = outColor;
`;

export const tyre = {
  id: 'tyre',
  uniforms: [
    'uTime', 'uSize', 'uEnergy', 'uPulse', 'uTilt', 'uPixelRatio',
    'uSpin', 'uLoad', 'uTemp',
  ],
  declarations: DECLS + PRIMS + UNIFORMS + SCENE + LIGHTING,
  body: BODY,
};
