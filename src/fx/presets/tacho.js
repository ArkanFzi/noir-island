// noir-island — Takometer analog Scuderia Ferrari 3D 40 px.
//
// Kenapa 2D SDF, bukan raymarch seperti ban: pada 40 px, satu putaran kamera
// raymarch hanya membuang waktu untuk detail yang tidak pernah terbaca. Yang
// menghasilkan kesan "benda" di ukuran ini adalah bezel yang punya bevel,
// jarum yang bergerak halus, dan zona merah yang menyala — semuanya bisa
// dihitung langsung di ruang piksel.
//
// Skala 270 derajat seperti takometer jalan raya Ferrari: mulai 225 derajat
// (kiri bawah), berakhir -45 derajat (kanan bawah), menyisakan celah di bawah
// untuk hub jarum.
//
// uRpm dihaluskan spring di Stage (naik 0.12 s, turun 0.35 s), jadi jarum
// melesat lalu turun pelan seperti mesin betulan, bukan mengikuti tick 500 ms
// sampel CPU. uHot membuat zona merah berkedip saat suhu menembus ambang.

import {DECLS} from '../glsl/common.js';

const UNIFORMS = `
uniform float uRpm;   // 0..1 beban CPU
uniform float uHot;   // 1.0 saat suhu menembus ambang throttle
`;

const BODY = `
  vec2 uv = vec2(ICOORD.x, 1.0 - ICOORD.y);
  vec2 px = uv * uSize;
  vec2 c = uSize * 0.5;
  vec2 q = px - c;

  // Semua jarak di bawah dalam piksel, jadi AA-nya clamp(0.5 - d): satu piksel
  // penuh. aaCover() tidak dipakai karena fungsi itu bekerja di satuan dunia.
  const float PI = 3.14159265;
  const float A0 = 2.35619449;      // 225 deg — awal skala
  const float SWEEP = 4.71238898;   // 270 deg — lebar skala

  float R = min(uSize.x, uSize.y) * 0.5 - 0.75;
  float r = length(q);
  float ang = atan(q.y, q.x);

  // Posisi 0..1 sepanjang skala, searah jarum jam dari A0. Nilai di atas 1
  // berarti berada di celah bawah dial.
  float a01 = mod(A0 - ang, 2.0 * PI) / SWEEP;

  // ---------------------------------------------------------------- geometri
  float cov = clamp(0.5 - (r - R), 0.0, 1.0);            // cakram penuh
  float rFace = R - 2.8;
  float covFace = clamp(0.5 - (r - rFace), 0.0, 1.0);
  float covBez = clamp(0.5 - max(r - R, rFace - r), 0.0, 1.0);

  // ---------------------------------------------------------------- material
  vec2 qn = q / max(r, 1e-4);
  float sheen = clamp(dot(qn, normalize(vec2(-0.55, 0.83))), 0.0, 1.0);

  // Muka dial karbon: hampir hitam, dengan pantulan lama dari kiri atas supaya
  // permukaannya terbaca melengkung, bukan lingkaran datar.
  vec3 face = CARBON * (1.05 + 0.60 * pow(sheen, 3.0));
  face += ROSSO_DEEP * 0.85 * smoothstep(0.55, 1.0, r / max(rFace, 1e-3));

  // Bezel titanium: gradien sudut + satu specular sempit di posisi jam 11.
  vec3 bez = TITANIUM * (0.40 + 0.50 * (0.5 + 0.5 * cos(ang - 2.30)));
  bez += CREAM * pow(clamp(cos(ang - 2.15), 0.0, 1.0), 14.0) * 0.45;
  bez *= 0.88;

  // ------------------------------------------------------------------ jarum
  float tRpm = clamp(uRpm, 0.0, 1.0);
  float na = A0 - tRpm * SWEEP;
  vec2 nd = vec2(cos(na), sin(na));
  vec2 lp = vec2(dot(q, nd), dot(q, vec2(-nd.y, nd.x)));
  float rOut = R - 6.4;
  float along = clamp(lp.x, 2.4, rOut);
  // Lebar mengecil ke ujung: pangkal 1.05 px, ujung 0.55 px.
  float wNeedle = mix(1.05, 0.55, smoothstep(2.4, rOut, lp.x));
  float dNeedle = length(vec2(lp.x - along, lp.y)) - wNeedle;
  float covNeedle = clamp(0.5 - dNeedle, 0.0, 1.0);

  // ------------------------------------------------------------------- tick
  float arcMajor = SWEEP * R / 9.0;

  float f9 = a01 * 9.0;
  float k9 = floor(f9 + 0.5);
  float inMajor = (k9 >= 0.0 && k9 <= 9.0) ? 1.0 : 0.0;
  float dArcM = abs(f9 - k9) * arcMajor - 0.55;
  float dRadM = max((R - 7.6) - r, r - (R - 4.2));
  float covMajor = clamp(0.5 - max(dArcM, dRadM), 0.0, 1.0) * inMajor;

  float f18 = a01 * 18.0;
  float k18 = floor(f18 + 0.5);
  float inMinor = (k18 >= 0.0 && k18 <= 18.0) ? 1.0 : 0.0;
  float dArcM2 = abs(f18 - k18) * (arcMajor * 0.5) - 0.30;
  float dRadM2 = max((R - 6.2) - r, r - (R - 4.2));
  float covMinor = clamp(0.5 - max(dArcM2, dRadM2), 0.0, 1.0) * inMinor;

  // ------------------------------------------------------------- zona merah
  const float T_RED = 0.80;
  float dRadRed = max((R - 7.6) - r, r - (R - 4.2));
  float aIn = (a01 - T_RED) * SWEEP * R;   // px setelah awal zona merah
  float aOut = (1.0 - a01) * SWEEP * R;    // px sebelum akhir skala
  float covRed = clamp(0.5 - max(dRadRed, -min(aIn, aOut)), 0.0, 1.0);

  // ------------------------------------------------------------------ warna
  float hot = clamp(uHot, 0.0, 1.0);
  float blink = 0.5 + 0.5 * sin(uTime * 26.0);
  vec3 redCol = ROSSO * (0.85 + 0.55 * hot * blink);

  // Tick di dalam zona merah ikut merah: satu skala, bukan dua bahan.
  vec3 tickCol = mix(CREAM * 0.82, ROSSO, smoothstep(7.2, 7.6, k9));
  vec3 needleCol = mix(CREAM, ROSSO, smoothstep(0.80, 0.96, tRpm));
  needleCol *= 0.90 + 0.35 * smoothstep(0.0, rOut, lp.x);

  vec3 hubCol = TITANIUM * (0.72 + 0.45 * sheen) + CARBON * 0.25;
  vec3 dotCol = ROSSO * 1.10;

  // --------------------------------------------------------------- komposisi
  // Artist's algorithm: lapisan belakang lebih dulu, tiap mix memakai coverage
  // yang sudah anti-aliased, jadi tepi tick dan jarum tetap satu piksel.
  vec3 col = vec3(0.0);
  col = mix(col, face, covFace);
  col = mix(col, bez, covBez);
  col = mix(col, redCol, covRed * 0.95);
  col = mix(col, tickCol, covMinor * 0.90);
  col = mix(col, tickCol, covMajor);
  col = mix(col, needleCol, covNeedle);
  col = mix(col, hubCol, clamp(0.5 - (r - 2.7), 0.0, 1.0));
  col = mix(col, dotCol, clamp(0.5 - (r - 1.1), 0.0, 1.0));

  cogl_color_out = vec4(finish(col, px), cov);
`;

export const tacho = {
  id: 'tacho',
  uniforms: [
    'uTime', 'uSize', 'uEnergy', 'uPulse', 'uTilt', 'uPixelRatio',
    'uRpm', 'uHot',
  ],
  declarations: DECLS + UNIFORMS,
  body: BODY,
};
