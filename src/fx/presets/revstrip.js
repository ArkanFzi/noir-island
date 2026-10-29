// noir-island — Rev Strip Shift Lights 3D Scuderia Ferrari.
//
// 15 LED pada strip rotasi, tata warna progresif seperti takometer jalan raya
// Ferrari (bukan biru elektrik — itu bukan warna Scuderia):
//   6 hijau -> 4 amber -> 3 merah -> 2 putih sebagai batas limit
//   - Bezel serat karbon recessed
//   - Lensa polikarbonat dengan inti emisi tinggi dan glow buangan
//   - Semua transisi datang dari uRpm yang sudah diperhalus spring di Stage,
//     jadi tidak ada lompatan saat CPU tick 500 ms mengganti nilai

import {DECLS} from '../glsl/common.js';

const SDF = `
// Kotak membulat 2D dengan radius sudut presisi
float sdBox2(vec2 p, vec2 b, float r) {
  vec2 d = abs(p) - b + r;
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - r;
}
`;

const UNIFORMS = `
uniform float uRpm;    // 0..1 beban inti
uniform float uHot;    // 1.0 saat suhu menembus ambang throttle
`;

const BODY = `
  vec2 uv = vec2(ICOORD.x, 1.0 - ICOORD.y);
  vec2 px = uv * uSize;

  const int COUNT = 15;
  const float PAD_X = 4.0;
  const float PAD_Y = 2.0;
  const float GAP = 2.0;
  const float RADIUS = 1.2;

  float segW = max((uSize.x - PAD_X * 2.0 - GAP * float(COUNT - 1)) / float(COUNT), 1.0);
  float segH = max(uSize.y - PAD_Y * 2.0, 1.0);
  float cy = uSize.y * 0.5;

  float lit = clamp(uRpm, 0.0, 1.0) * float(COUNT);

  // Kedip shift point saat mendekati 100% atau saat CPU panas
  float isShiftPoint = smoothstep(13.8, 15.0, lit);
  float flashCycle = 0.5 + 0.5 * sin(uTime * 32.0);
  float blinkAmt = mix(1.0, 0.35 + 0.65 * flashCycle, max(isShiftPoint, smoothstep(0.4, 0.8, uHot)));

  // Bezel housing serat karbon luar. Semua tepi di shader ini bekerja di
  // ruang pixel (bukan dunia -1..1), jadi lebar AA-nya satu pixel, bukan
  // aaCover() yang mengasumsikan satuan dunia.
  float dHouse = sdBox2(px - vec2(uSize.x * 0.5, cy), vec2(uSize.x * 0.5 - 1.0, uSize.y * 0.5 - 1.0), 3.0);
  float houseMask = clamp(0.5 - dHouse, 0.0, 1.0);
  float houseInner = smoothstep(-1.5, 0.0, dHouse);

  vec3 acc = mix(CARBON * 0.8, CARBON * 1.5, houseInner) * houseMask;
  float alpha = houseMask * 0.55;

  for (int i = 0; i < COUNT; i++) {
    float fi = float(i);
    float cx = PAD_X + segW * 0.5 + fi * (segW + GAP);
    vec2 q = px - vec2(cx, cy);
    float d = sdBox2(q, vec2(segW * 0.5, segH * 0.5), RADIUS);

    float cov = clamp(0.5 - d, 0.0, 1.0);

    // Progresif seperti takometer jalan raya: hijau sampai 6, amber sampai 10,
    // merah sampai 13, lalu dua LED terakhir putih = batas limit. Hue-nya
    // disimpan di ruang warna yang sama supaya strip terbaca satu objek, bukan
    // lima belas lampu terpisah.
    vec3 base = fi < 6.0
      ? vec3(0.000, 0.780, 0.300)   // Hijau
      : (fi < 10.0
         ? vec3(1.000, 0.560, 0.020) // Amber
         : (fi < 13.0
            ? ROSSO                   // Merah Scuderia
            : vec3(1.000, 0.960, 0.900))); // Putih limit

    float on = clamp(lit - fi, 0.0, 1.0);

    // Di shift limit, semua LED yang menyala ikut berkedip cepat
    if (fi >= 13.0 || isShiftPoint > 0.5)
      on *= blinkAmt;

    // Lensa kristal: inti terang + bezel reflektor internal
    float core = smoothstep(segH * 0.35, 0.0, length(q));
    float rimBevel = smoothstep(-RADIUS - 1.0, -0.2, d);
    float glow = exp(-max(d, 0.0) * 1.4) * 0.35;

    vec3 unlit = mix(CARBON * 1.8, base, 0.08);
    vec3 litCol = base * (0.50 + 0.90 * rimBevel) + CREAM * core * 0.65;
    vec3 c = mix(unlit, litCol, on);
    c += base * glow * (0.15 + 0.85 * on);

    acc += c * cov;
    alpha += cov * (0.65 + 0.35 * on);
  }

  alpha = clamp(alpha, 0.0, 1.0);
  vec3 col = acc / max(alpha, 1e-4);

  // Glow radial di lensa kecil cepat sekali berpita di 8 bit; dither 2/255
  // hanya boleh menambah di dalam bentuk, jangan di latar transparan.
  col += dither(px) * alpha;

  cogl_color_out = vec4(col, alpha);
`;

export const revstrip = {
  id: 'revstrip',
  uniforms: [
    'uTime', 'uSize', 'uEnergy', 'uPulse', 'uTilt', 'uPixelRatio',
    'uRpm', 'uHot',
  ],
  declarations: DECLS + SDF + UNIFORMS,
  body: BODY,
};
