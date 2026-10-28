// noir-island — Cavallino Medallion 3D Scuderia Ferrari.
//
// Desain Medali Relief Otomotif Mewah:
//   - Perisai Scudetto beveled dengan bingkai titanium brushed
//   - Relief pahatan Kuda Jingkrak (Cavallino) timbul di atas pelat enamel
//   - Sudut miring 3D perspektif halus (bukan ayunan bandul kasar)
//   - Material PBR dual-specular: titanium rim, gloss lacquer, dan ambient occlusion

import {DECLS} from '../glsl/common.js';
import {PRIMS, LIGHTING} from '../glsl/sdf.js';

const SHIELD = `
// Bentuk perisai Scudetto Ferrari klasik
float sdShield2(vec2 p) {
  vec2 q = p;
  q.x = abs(q.x);

  // Bagian atas melengkung sedikit
  float top = q.y - 0.72 - (0.60 - q.x) * 0.08;

  // Sisi samping vertikal lalu melengkung ke titik bawah lancip
  float side = q.x - 0.52;
  float bottomArc = length(q - vec2(0.0, 0.10)) - 0.78;

  float d = max(top, max(side, bottomArc));
  return d;
}

// Siluet Kuda Jingkrak atletis proporsional
float horse2(vec2 p) {
  float d = 1e5;

  // Badan & dada atletis
  d = min(d, sdEll2(p - vec2(-0.16, 0.06), vec2(0.18, 0.19)));
  d = min(d, sdEll2(p - vec2(0.02, 0.10), vec2(0.24, 0.16)));
  d = min(d, sdEll2(p - vec2(0.20, 0.16), vec2(0.15, 0.15)));

  // Leher melengkung gagah ke atas
  d = min(d, sdSeg2(p, vec2(0.20, 0.22), vec2(0.30, 0.46), 0.095));
  d = min(d, sdEll2(p - vec2(0.36, 0.54), vec2(0.105, 0.120)));
  d = min(d, sdSeg2(p, vec2(0.42, 0.50), vec2(0.56, 0.46), 0.052)); // moncong
  d = min(d, sdSeg2(p, vec2(0.32, 0.62), vec2(0.29, 0.71), 0.022)); // telinga
  d = min(d, sdSeg2(p, vec2(0.18, 0.35), vec2(0.26, 0.52), 0.040)); // surai

  // Ekor mengibaskan ke belakang
  d = min(d, sdSeg2(p, vec2(-0.30, 0.18), vec2(-0.48, 0.02), 0.045));
  d = min(d, sdSeg2(p, vec2(-0.48, 0.02), vec2(-0.52, -0.18), 0.030));

  // Kaki belakang menapak kuat
  d = min(d, sdSeg2(p, vec2(-0.22, 0.02), vec2(-0.29, -0.34), 0.050));
  d = min(d, sdSeg2(p, vec2(-0.12, 0.02), vec2(-0.08, -0.34), 0.042));

  // Kaki depan terangkat gagah (prancing)
  d = min(d, sdSeg2(p, vec2(0.16, 0.02), vec2(0.35, -0.10), 0.045));
  d = min(d, sdSeg2(p, vec2(0.35, -0.10), vec2(0.44, -0.22), 0.035));
  d = min(d, sdSeg2(p, vec2(0.08, 0.02), vec2(0.06, -0.30), 0.042));

  return d;
}
`;

const SCENE = `
vec3 warp(vec3 p) {
  vec3 q = p;
  // Gerakan presisi mikro: rotasi halus bernafas pelan
  float breathe = sin(uTime * 0.5) * 0.12;
  q.xz = rot2(breathe + uTilt * 0.25) * q.xz;
  q.yz = rot2(0.16 + cos(uTime * 0.4) * 0.06) * q.yz;
  q.y += sin(uTime * 0.8) * 0.015;
  return q;
}

float sdScene(vec3 p) {
  vec3 q = warp(p);

  // 1. Pelat perisai Scudetto dasar
  float plate = sdRoundExtrude(sdShield2(q.xy * 1.3), q.z + 0.04, 0.06, 0.02);

  // 2. Bingkai beveled perisai luar
  float rim = abs(sdShield2(q.xy * 1.3)) - 0.04;
  float rimExtrude = sdRoundExtrude(rim, q.z + 0.02, 0.08, 0.02);

  // 3. Relief Kuda Jingkrak timbul di permukaan perisai
  vec2 hp = (q.xy + vec2(0.01, 0.08)) * 1.6;
  float horse = sdRoundExtrude(horse2(hp), q.z - 0.06, 0.05, 0.018);

  return min(min(plate, rimExtrude), horse);
}
`;

export const cavallino = {
  id: 'cavallino',
  uniforms: ['uTime', 'uSize', 'uEnergy', 'uPulse', 'uTilt', 'uPixelRatio'],
  declarations: DECLS + PRIMS + SHIELD + SCENE + LIGHTING,
  body: `
  vec2 uv = vec2(ICOORD.x, 1.0 - ICOORD.y);
  vec2 p = (uv - 0.5) * vec2(uSize.x / max(uSize.y, 1.0), 1.0) * 2.0;
  vec3 ro = vec3(0.0, 0.0, 3.0);
  vec3 rd = normalize(vec3(p * 0.50, -1.7));

  float t = 0.0;
  float hit = 0.0;
  float minD = 1e5;
  for (int i = 0; i < 54; i++) {
    float d = sdScene(ro + rd * t);
    minD = min(minD, d);
    if (d < 0.0012) { hit = 1.0; break; }
    t += d * 0.85;
    if (t > 5.0) break;
  }

  vec4 outColor = vec4(0.0);
  if (hit > 0.5) {
    vec3 pos = ro + rd * t;
    vec3 q = warp(pos);
    vec3 n = sdfNormal(pos, 0.002);
    vec3 key = normalize(vec3(-0.45, 0.75, 0.70));
    vec3 v = -rd;

    float dif = max(dot(n, key), 0.0);
    float spec = pow(max(dot(n, normalize(key + v)), 0.0), 40.0);
    float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
    float ao = ambientOcclusion(pos, n);

    // Bedakan komponen: Kuda vs Bingkai Rim vs Pelat Dalam
    vec2 hp = (q.xy + vec2(0.01, 0.08)) * 1.6;
    float dHorse = horse2(hp);
    float isHorse = smoothstep(0.02, -0.02, dHorse) * step(0.01, q.z);

    float dShieldRim = abs(sdShield2(q.xy * 1.3)) - 0.045;
    float isRim = smoothstep(0.02, -0.02, dShieldRim);

    vec3 col = vec3(0.0);

    if (isHorse > 0.5) {
      // Kuda: Logam mulia Titanium cerah dengan kilau tajam
      vec3 metalBase = TITANIUM * 1.25;
      col = metalBase * (0.35 + 0.95 * dif) + CREAM * spec * 0.85;
      col += envAmbient(n) * 0.7;
      col += CREAM * rim * 0.35;
    } else if (isRim > 0.5) {
      // Bingkai perisai: Titanium brushed beraksen emas Modena
      vec3 rimBase = mix(TITANIUM, GIALLO, 0.35);
      col = rimBase * (0.30 + 0.90 * dif) + CREAM * spec * 0.65;
      col += envAmbient(n) * 0.5;
    } else {
      // Pelat dasar perisai: Piano Black Lacquer / Carbon Enamel
      vec3 plateBase = CARBON * 1.2;
      col = plateBase * (0.25 + 0.75 * dif) + CREAM * spec * 0.30;
      col += envAmbient(n) * 0.3;
      // Garis aksen tricolore sangat halus di puncak
      if (q.y * 1.3 > 0.55) {
        float tx = (q.x * 1.3 + 0.35) / 0.70;
        vec3 triCol = tx < 0.33 ? vec3(0.0, 0.85, 0.3) : (tx < 0.66 ? vec3(0.95) : ROSSO);
        col = mix(col, triCol * 0.8, 0.65);
      }
    }

    col *= ao;
    outColor = vec4(tonemap(col), 1.0);
  } else {
    // Bayangan jatuh lembut di belakang medali
    float shadow = exp(-minD * 9.0) * 0.12;
    outColor = vec4(0.0, 0.0, 0.0, shadow);
  }

  cogl_color_out = outColor;
`,
};
