// noir-island — Rev Strip 3D.
//
// 15 LED kotak berbevel, 8 hijau / 4 kuning / 3 merah, menyala dari kiri ke
// kanan mengikuti beban CPU. Bukan raymarch: strip ini hidup di layar selebar
// ~196 px, dan SDF 2D dalam ruang piksel memberi tepi yang jauh lebih tajam
// daripada volume yang di-raycast pada resolusi itu — sekaligus jauh lebih
// murah, karena strip ini ikut menyala selama kartu telemetri terbuka.
//
// Warna zona tidak boleh jadi satu-satunya pembeda: mata butuh posisi. Karena
// itu urutannya tetap hijau -> kuning -> merah dari kiri, seperti shift light
// di setir.
//
// Output memakai straight alpha (vec4(col, a)), bukan premultiplied: pipeline
// di Stage.set_blend mengalikan SRC_COLOR dengan SRC_COLOR[A]. Kalau alpha
// sudah dikalikan di sini, tepi LED jadi dua kali lebih gelap dan stripnya
// terlihat seperti garis kusam.

import {DECLS} from '../glsl/common.js';

const SDF = `
// Kotak membulat 2D. r adalah radius sudut dalam piksel.
float sdBox2(vec2 p, vec2 b, float r) {
  vec2 d = abs(p) - b + r;
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - r;
}
`;

const UNIFORMS = `
// uRpm  : 0..1 beban (bukan rpm sungguhan — mesin tidak punya takometer).
// uHot  : 1.0 saat suhu paket CPU menembus ambang throttle.
uniform float uRpm;
uniform float uHot;
`;

const BODY = `
  // Tekstur offscreen Clutter punya origin di BAWAH. Tanpa pembalikan ini
  // stripnya tergambar terbalik dan sudut bevel muncul di sisi yang salah.
  vec2 uv = vec2(ICOORD.x, 1.0 - ICOORD.y);
  vec2 px = uv * uSize;

  const int COUNT = 15;
  const float PAD = 4.0;      // jarak tepi kiri/kanan
  const float GAP = 2.0;      // celah antar LED
  const float PAD_Y = 5.0;
  const float RADIUS = 1.6;

  // Dihitung dari uSize, bukan ditulis mati: strip yang sama harus tetap pas
  // kalau nanti lebarnya diubah, tanpa ada angka ajaib yang tertinggal.
  float segW = max((uSize.x - PAD * 2.0 - GAP * float(COUNT - 1)) / float(COUNT), 1.0);
  float segH = max(uSize.y - PAD_Y * 2.0, 1.0);
  float cy = uSize.y * 0.5;

  float lit = clamp(uRpm, 0.0, 1.0) * float(COUNT);

  // Kedip hanya di zona merah dan hanya saat panas. Kalau seluruh strip
  // berkedip, yang terbaca bukan "hati-hati" melainkan "efeknya rusak".
  float blink = 0.45 + 0.55 * (0.5 + 0.5 * sin(uTime * 22.0));
  float hot = smoothstep(0.35, 0.75, uHot);
  float blinkAmt = mix(1.0, blink, hot);

  vec3 acc = vec3(0.0);
  float alpha = 0.0;

  for (int i = 0; i < COUNT; i++) {
    float fi = float(i);
    float cx = PAD + segW * 0.5 + fi * (segW + GAP);
    vec2 q = px - vec2(cx, cy);
    float d = sdBox2(q, vec2(segW * 0.5, segH * 0.5), RADIUS);

    // Coverage 1 px, cukup untuk tepi yang tidak bergerigi di HiDPI.
    float cov = smoothstep(0.8, -0.8, d);

    vec3 base = fi < 8.0
      ? vec3(0.000, 0.902, 0.463)   // hijau
      : (fi < 12.0 ? vec3(0.996, 0.827, 0.000) : ROSSO);

    // LED terakhir menyala sebagian mengikuti sisa pecahan: strip terbaca
    // kontinu, bukan melompat satu kotak setiap beberapa persen.
    float on = clamp(lit - fi, 0.0, 1.0);
    if (fi > 11.0)
      on *= blinkAmt;

    // Bevel: sisi dalam lebih gelap, bibir atas lebih terang. Inilah yang
    // membuatnya terbaca sebagai kotak fisik, bukan potongan warna datar.
    float lip = smoothstep(-RADIUS - 1.2, -0.2, d);
    float glow = exp(-max(d, 0.0) * 1.2) * 0.30;

    vec3 unlit = mix(CARBON * 1.4, base, 0.10);
    vec3 litCol = base * (0.42 + 1.10 * lip);
    vec3 c = mix(unlit, litCol, on);
    c += base * glow * (0.20 + 0.80 * on);

    // Segmen tidak saling menimpa, jadi penjumlahan berbobot ini sama dengan
    // komposit "over" biasa — dan hasilnya tetap straight alpha.
    acc += c * cov;
    alpha += cov;
  }

  alpha = clamp(alpha, 0.0, 1.0);
  vec3 col = acc / max(alpha, 1e-4);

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
