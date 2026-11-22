// noir-island — Sayap belakang DRS Scuderia Ferrari 3D 40 px.
//
// Yang harus terbaca di kotak 40 px bukan detail serat karbon, tapi siluet:
// dua endplate merah, satu bidang utama, satu flap yang membuka, dan pilon
// yang menopangnya. Karena itu kameranya 3/4 dari atas — tampak depan murni
// hanya menghasilkan persegi panjang yang tidak terbaca sebagai sayap.
//
// Flap berputar di engsel trailing edge bidang utama. Sudutnya dipetakan dari
// uEnergy (beban CPU): makin tinggi beban, makin datar flap — posisi DRS
// terbuka. uEnergy sudah dihaluskan spring di Stage, jadi geraknya tidak
// mengikuti tick 500 ms.
//
// Normal memakai sdfNormal() tetrahedron seperti ban, bukan gradien analitik
// seperti tuas: bentuk ini gabungan kotak membulat yang bertemu tegas, dan
// empat sampel sudah cukup untuk siluet sekecil ini.

import {DECLS} from '../glsl/common.js';
import {PRIMS, LIGHTING} from '../glsl/sdf.js';

const SPAN = 0.92;        // setengah rentang sayap
const CHORD = 0.36;       // panjang chord bidang utama
const PLATE_HX = 0.026;   // setengah tebal endplate

const SCENE = `
// 0 = tertutup (downforce penuh), 1 = terbuka (flap datar).
float drsOpen() {
  return smoothstep(0.35, 0.95, clamp(uEnergy, 0.0, 1.0));
}

// Engsel flap ada di trailing edge bidang utama.
float flapAngle() {
  return mix(0.42, 0.02, drsOpen());
}

// Ruang lokal sayap: x = rentang, y = atas, z = chord (ke belakang).
// Dua rotasi: sedikit ke kanan (3/4) dan sedikit dari atas supaya chord punya
// proyeksi vertikal — tanpa itu sayap jadi garis tipis di tengah kotak.
vec3 wingSpace(vec3 p) {
  vec3 q = p;
  q.xz = rot2(-0.52) * q.xz;
  q.yz = rot2(-0.40) * q.yz;
  return q;
}

float sdWing(vec3 p) {
  vec3 q = wingSpace(p);

  // Bidang utama
  float dMain = sdRoundBox(q, vec3(${SPAN}, 0.026, ${CHORD} * 0.5), 0.020);

  // Flap: diputar mengelilingi engsel di tepi belakang bidang utama
  vec3 fq = q - vec3(0.0, 0.030, ${CHORD} * 0.5);
  fq.yz = rot2(flapAngle()) * fq.yz;
  float dFlap = sdRoundBox(fq - vec3(0.0, 0.0, ${CHORD} * 0.30),
                           vec3(${SPAN} * 0.96, 0.022, ${CHORD} * 0.30), 0.018);

  // Endplate kiri/kanan, sedikit lebih tinggi dari chord supaya siluetnya
  // terbaca sebagai pelat tegak, bukan tebal sayap.
  float dPlateL = sdRoundBox(q - vec3(-${SPAN}, 0.020, 0.0),
                             vec3(${PLATE_HX}, 0.205, ${CHORD} * 0.62), 0.020);
  float dPlateR = sdRoundBox(q - vec3( ${SPAN}, 0.020, 0.0),
                             vec3(${PLATE_HX}, 0.205, ${CHORD} * 0.62), 0.020);

  // Aktuator DRS di tengah bidang utama
  float dAct = sdRoundBox(q - vec3(0.0, 0.075, -0.02),
                          vec3(0.105, 0.045, 0.055), 0.018);

  // Pilon + dudukan: memberi massa vertikal, tanpa ini sayap melayang di
  // tengah kotak dan tidak terbaca sebagai satu unit.
  float dPylon = sdRoundBox(q - vec3(0.0, -0.40, 0.045),
                            vec3(0.055, 0.255, 0.075), 0.028);
  float dBase = sdRoundBox(q - vec3(0.0, -0.675, 0.045),
                           vec3(0.155, 0.032, 0.115), 0.022);

  float d = min(min(dMain, dFlap), min(dPlateL, dPlateR));
  d = min(d, min(dAct, min(dPylon, dBase)));
  return d;
}

float sdScene(vec3 p) {
  return sdWing(p);
}
`;

const BODY = `
  vec2 uv = vec2(ICOORD.x, 1.0 - ICOORD.y);
  vec2 p = (uv - 0.5) * 2.0;

  vec3 ro = vec3(0.0, 0.0, 3.2);
  vec3 rd = normalize(vec3(p * 0.58, -1.6));

  float t = 0.0;
  float hit = 0.0;
  float minD = 1e5;
  float tMin = 0.0;
  for (int i = 0; i < 48; i++) {
    float d = sdScene(ro + rd * t);
    if (d < minD) { minD = d; tMin = t; }
    if (d < 0.0) { hit = 1.0; break; }
    t += d;
    if (t > 5.0) break;
  }

  // Sama dengan ban: crackle 1 px di tepi siluet ditutup coverage dari jarak
  // terdekat sinar, bukan epsilon yang ditebak.
  float cov = hit > 0.5 ? 1.0 : aaCover(minD);

  vec4 outColor = vec4(0.0);

  if (hit > 0.5 || cov > 0.0) {
    vec3 pos = hit > 0.5 ? ro + rd * t : ro + rd * tMin;
    vec3 q = wingSpace(pos);
    vec3 n = sdfNormal(pos, 0.0035);
    vec3 v = -rd;
    vec3 key = normalize(vec3(-0.45, 0.75, 0.60));
    vec3 fill = normalize(vec3(0.70, 0.10, 0.55));

    float dif = max(dot(n, key), 0.0);
    float dfl = max(dot(n, fill), 0.0);
    float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
    vec3 amb = envAmbient(n);

    // Klasifikasi bahan dari posisi lokal, bukan dari state sdScene: normal
    // memanggil sdScene empat kali, jadi penanda global akan tertimpa.
    float isPlate = smoothstep(${SPAN} * 0.88, ${SPAN} * 0.94, abs(q.x));
    float isLower = smoothstep(-0.18, -0.30, q.y);

    vec3 col = vec3(0.0);

    // Karbon prepreg: lobe lebar, tanpa refleksi tajam.
    vec3 carbon = CARBON * (0.32 + 0.78 * dif + 0.14 * dfl) + amb * 0.26;
    carbon += CREAM * rim * 0.14;

    // Endplate merah: cat mobil dengan clearcoat, satu-satunya warna di sini.
    vec3 plate = carPaintBRDF(n, v, key, ROSSO, 0.12) + amb * 0.50;
    plate += CREAM * rim * 0.30;

    // Pilon dan dudukan titanium: dibedakan dari karbon supaya kakinya tidak
    // menyatu jadi satu bongkahan hitam di bawah sayap.
    vec3 metal = TITANIUM * (0.16 + 0.55 * dif + 0.20 * dfl) + amb * 0.45;
    metal += CREAM * pow(max(dot(n, normalize(key + v)), 0.0), 40.0) * 0.80;

    col = mix(carbon, plate, isPlate);
    col = mix(col, metal, isLower * (1.0 - isPlate));

    // Flap yang membuka memantulkan garis merah tipis dari endplate.
    col += ROSSO * drsOpen() * 0.22 * smoothstep(0.35, 0.95, rim);

    outColor = vec4(finish(col, uv * uSize), cov);
  }

  cogl_color_out = outColor;
`;

export const drs = {
  id: 'drs',
  uniforms: [
    'uTime', 'uSize', 'uEnergy', 'uPulse', 'uTilt', 'uPixelRatio',
  ],
  declarations: DECLS + PRIMS + SCENE + LIGHTING,
  body: BODY,
};
