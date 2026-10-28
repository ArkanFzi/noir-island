// noir-island — mobil F1 Scuderia untuk intro pill dan transisi kartu.
//
// Geometri F1 Ground-Effect Modern (SF-24 Concept):
//   - Nosecone menukik aerodinamis dengan sayap depan bertingkat
//   - Lengkung Halo 3D pelindung kokpit
//   - Downwash sidepod dengan undercut agresif dan sirip hiu penutup mesin
//   - Dual-lobe PBR car paint (Rosso Corsa basecoat + clearcoat lacquer)
//   - Pelek turbin tempa BBS dengan baut pengunci merah anodized
//   - Fillet chamfer 3D (sdRoundExtrude) untuk highlight tepi metalik halus

import {DECLS} from '../glsl/common.js';
import {PRIMS, LIGHTING} from '../glsl/sdf.js';

const F1 = `
// Siluet mobil balap F1 modern, hidung menghadap kiri.
float f1Body2(vec2 p) {
  float d = 1e5;

  // Hidung lancip menukik ke sayap depan (low-nose modern F1)
  d = min(d, sdSeg2(p, vec2(-2.28, -0.28), vec2(-1.35, 0.05), 0.090));
  // Monokok kokpit
  d = min(d, sdSeg2(p, vec2(-1.35, 0.05), vec2(-0.20, 0.15), 0.155));
  // Sidepod undercut aerodinamis
  d = min(d, sdSeg2(p, vec2(-0.15, -0.05), vec2(0.95, 0.03), 0.165));
  // Airbox atas
  d = min(d, sdEll2(p - vec2(0.18, 0.36), vec2(0.28, 0.18)));
  // Penutup mesin & sirip hiu (shark fin spine)
  d = min(d, sdSeg2(p, vec2(0.32, 0.22), vec2(1.48, 0.10), 0.130));
  d = min(d, sdSeg2(p, vec2(0.50, 0.34), vec2(1.35, 0.20), 0.025));

  // Lengkungan Halo kokpit
  d = min(d, sdSeg2(p, vec2(-0.25, 0.20), vec2(0.12, 0.35), 0.035));
  d = min(d, sdSeg2(p, vec2(0.12, 0.35), vec2(0.26, 0.22), 0.030));

  // Sayap belakang: pylon swan-neck + beam wing + main plane + DRS flap
  d = min(d, sdSeg2(p, vec2(1.55, 0.08), vec2(1.68, 0.54), 0.065));  // pylon
  d = min(d, sdSeg2(p, vec2(1.38, 0.58), vec2(2.15, 0.58), 0.055));  // main plane
  d = min(d, sdSeg2(p, vec2(1.42, 0.65), vec2(2.10, 0.65), 0.028));  // DRS flap
  d = min(d, sdEll2(p - vec2(2.14, 0.46), vec2(0.075, 0.21)));       // endplate belakang

  // Sayap depan: pylon + flap bertingkat + endplate aerodinamis
  d = min(d, sdSeg2(p, vec2(-1.85, -0.28), vec2(-1.85, -0.42), 0.050));
  d = min(d, sdSeg2(p, vec2(-2.28, -0.42), vec2(-1.45, -0.38), 0.065)); // main flap
  d = min(d, sdSeg2(p, vec2(-2.22, -0.34), vec2(-1.50, -0.30), 0.030)); // upper flap
  d = min(d, sdEll2(p - vec2(-2.28, -0.26), vec2(0.050, 0.16)));       // endplate depan

  return d;
}

// Roda F1 Pirelli 18"
float f1Wheel2(vec2 p) {
  return min(length(p - vec2(-1.22, -0.40)) - 0.425,
             length(p - vec2(1.15, -0.38)) - 0.465);
}
`;

const introScene = `
float introEase() {
  float k = clamp(uTime / 0.55, 0.0, 1.0);
  return 1.0 - pow(1.0 - k, 3.0);
}
`;

const driveScene = `
float driveBounce() {
  return sin(uTime * 14.0) * 0.008;
}
`;

const SCENE = `
vec3 carTilt(vec3 p) {
  vec3 q = p;
  q.yz = rot2(0.28) * q.yz;
  q.xz = rot2(0.08) * q.xz;
  return q;
}

vec2 carUV(vec3 p) {
  vec3 q = carTilt(p);
  return q.xy - vec2(__OFFX__, 0.126 + __OFFY__);
}

float sdScene(vec3 p) {
  vec3 q = carTilt(p);
  vec2 c = q.xy - vec2(__OFFX__, 0.126 + __OFFY__);
  // Round chamfer extrude: tepi menangkap kilau bodi mobil asli
  float body = sdRoundExtrude(f1Body2(c), q.z, 0.078, 0.014);
  float wheels = sdRoundExtrude(f1Wheel2(c), q.z, 0.145, 0.018);
  return min(body, wheels);
}

float wheelSpin() {
  return __SPIN__;
}
`;

function makePreset({id, drive}) {
  const offX = drive ? '0.0' : 'mix(-4.2, 0.10, introEase())';
  const offY = drive ? 'driveBounce()' : '0.0';
  const spin = drive ? 'uTime * 36.0' : 'uTime * (8.0 + 18.0 * (1.0 - introEase()))';

  const scene = SCENE
    .replaceAll('__OFFX__', offX)
    .replaceAll('__OFFY__', offY)
    .replaceAll('__SPIN__', spin);

  const BODY = `
  vec2 uv = vec2(ICOORD.x, 1.0 - ICOORD.y);
  vec2 p = (uv - 0.5) * vec2(uSize.x / max(uSize.y, 1.0), 1.0) * 2.0;

  vec3 ro = vec3(0.0, 0.0, 3.2);
  vec3 rd = normalize(vec3(p * 0.50, -1.6));

  float t = 0.0;
  float hit = 0.0;
  float minD = 1e5;
  for (int i = 0; i < ${drive ? 42 : 50}; i++) {
    float d = sdScene(ro + rd * t);
    minD = min(minD, d);
    if (d < 0.0012) { hit = 1.0; break; }
    t += d * 0.85;
    if (t > 5.0) break;
  }

  vec4 outColor = vec4(0.0);
  if (hit > 0.5) {
    vec3 pos = ro + rd * t;
    vec2 c = carUV(pos);
    vec3 n = sdfNormal(pos, 0.0035);
    vec3 key = normalize(vec3(-0.40, 0.75, 0.65));
    vec3 v = -rd;

    // Mask komponen
    float dWheel = f1Wheel2(c);
    float wheelMask = smoothstep(0.010, -0.010, dWheel);

    float dWing = min(sdSeg2(c, vec2(-2.28, -0.42), vec2(-1.45, -0.38), 0.065),
                      sdSeg2(c, vec2(1.38, 0.58), vec2(2.15, 0.58), 0.055));
    float wingMask = smoothstep(0.012, -0.012, dWing);

    // Halo & Kokpit
    float dHalo = min(sdSeg2(c, vec2(-0.25, 0.20), vec2(0.12, 0.35), 0.035),
                      sdSeg2(c, vec2(0.12, 0.35), vec2(0.26, 0.22), 0.030));
    float haloMask = smoothstep(0.012, -0.012, dHalo);

    float cockpit = sdEll2(c - vec2(0.28, 0.28), vec2(0.18, 0.11));
    float cockMask = smoothstep(0.02, -0.02, cockpit) * (1.0 - wheelMask);

    // PBR Dual-lobe Car Paint untuk bodi Rosso Corsa
    vec3 bodyCol = carPaintBRDF(n, v, key, ROSSO, 0.12);
    bodyCol += envAmbient(n) * ROSSO_DEEP * 1.4;

    // Serat karbon untuk sayap, lantai diffuser, dan halo
    vec3 carbonCol = mix(CARBON, CARBON * 1.8, max(dot(n, key), 0.0));
    carbonCol += envAmbient(n) * 0.6;

    vec3 col = mix(bodyCol, carbonCol, clamp(wingMask + haloMask * 0.7, 0.0, 1.0));

    // Ruang kokpit gelap + aksen helm pengemudi kuning Modena
    if (cockMask > 0.5) {
      vec3 interior = CARBON * 0.6;
      float helmet = length(c - vec2(0.22, 0.26)) - 0.045;
      interior = mix(interior, GIALLO, smoothstep(0.01, -0.01, helmet));
      col = mix(col, interior, cockMask);
    }

    // Roda: Pelek turbin BBS aero cover + baut tengah merah anodized
    if (wheelMask > 0.5) {
      vec2 wc = length(c - vec2(-1.22, -0.40)) < length(c - vec2(1.15, -0.38))
        ? vec2(-1.22, -0.40) : vec2(1.15, -0.38);
      float rw = wc.x < 0.0 ? 0.425 : 0.465;
      float rr = length(c - wc);
      float ang = atan(c.y - wc.y, c.x - wc.x) + wheelSpin();

      // Dinding ban karet matte
      vec3 tyreRubber = mix(CARBON * 0.8, CARBON * 1.6, max(dot(n, key), 0.0));

      // Bibir pelek metalik
      float rimLip = smoothstep(0.025, 0.0, abs(rr - rw * 0.62));
      // Sirip turbin aero fin (10 bilah berputar)
      float fins = smoothstep(0.25, 0.75, abs(sin(ang * 5.0)))
                 * smoothstep(rw * 0.60, rw * 0.26, rr);
      // Center-lock nut merah Scuderia
      float nut = smoothstep(0.065, 0.015, rr);

      vec3 rimCol = mix(CARBON * 1.5, TITANIUM, fins * 0.75 + rimLip * 0.85);
      rimCol = mix(rimCol, ROSSO * 1.2, nut);

      col = mix(tyreRubber, rimCol, clamp(rimLip + fins + nut, 0.0, 1.0));
    }

    // Tepi halus antialiased
    outColor = vec4(tonemap(col), 1.0);
  } else {
    ${drive
    ? `// Bayangan kontak lembut di lantai kartu
    float sh = sdEll2(p - vec2(0.0, -0.66), vec2(1.65, 0.090));
    float sa = smoothstep(0.12, -0.12, sh) * 0.35;
    outColor = vec4(0.0, 0.0, 0.0, sa);`
    : `float halo = exp(-minD * 8.0) * 0.08;
    outColor = vec4(ROSSO * halo, halo);`}
  }

  cogl_color_out = outColor;
`;

  return {
    id,
    uniforms: ['uTime', 'uSize', 'uEnergy', 'uPulse', 'uTilt', 'uPixelRatio'],
    declarations: DECLS + PRIMS + F1
      + (drive ? driveScene : introScene) + scene + LIGHTING,
    body: BODY,
  };
}

export const f1intro = makePreset({id: 'f1intro', drive: false});
export const f1drive = makePreset({id: 'f1drive', drive: true});
