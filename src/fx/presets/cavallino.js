// noir-island — Cavallino 3D.
//
// Bentuk kuda disusun dari primitif 2D (elips + kapsul), bukan dari gambar atau
// model: satu berkas GLSL, nol aset, nol masalah lisensi. Siluetnya diekstrusi
// jadi benda padat, lalu di-raycast seperti preset lain.
//
// Preset ini sengaja TIDAK memakai logo resmi Scuderia. Untuk repo privat itu
// tidak masalah, tapi begitu repo dibuka, aset merek dagang akan jadi masalah —
// dan bentuk yang digambar sendiri tidak pernah punya masalah itu.

import {DECLS} from '../glsl/common.js';
import {PRIMS, LIGHTING} from '../glsl/sdf.js';

const HORSE = `
// Kapsul 2D: jarak ke segmen ab, dikurangi jari-jari.
float sdSeg2(vec2 p, vec2 a, vec2 b, float r) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
  return length(pa - ba * h) - r;
}

// Elips 2D: aproksimasi jarak yang cukup akurat untuk ukuran island.
float sdEll2(vec2 p, vec2 r) {
  float k = length(p / r);
  return (k - 1.0) * min(r.x, r.y);
}

// Siluet kuda dalam bidang xy, +y ke atas. Bounding box kasar
// x -0.54..0.64, y -0.34..0.78; semua bagian di-unikan dengan min(), jadi tidak
// ada sambungan yang terlihat setelah diekstrusi.
//
// Proporsi yang dipakai: tinggi badan 0.40, kaki yang terlihat 0.24. Kaki yang
// lebih panjang dari itu (percobaan pertama) membuat kuda terbaca seperti
// laba-laba di ukuran 96 px.
float horse2(vec2 p) {
  float d = 1e5;

  d = min(d, sdEll2(p - vec2(-0.18, 0.10), vec2(0.19, 0.20)));   // pinggul
  d = min(d, sdEll2(p - vec2(0.00, 0.12), vec2(0.26, 0.17)));    // badan
  d = min(d, sdEll2(p - vec2(0.20, 0.16), vec2(0.15, 0.16)));    // dada
  d = min(d, sdSeg2(p, vec2(0.22, 0.26), vec2(0.32, 0.46), 0.105)); // leher
  d = min(d, sdEll2(p - vec2(0.38, 0.55), vec2(0.115, 0.125)));  // kepala
  d = min(d, sdSeg2(p, vec2(0.44, 0.50), vec2(0.58, 0.46), 0.058)); // moncong
  d = min(d, sdSeg2(p, vec2(0.34, 0.63), vec2(0.31, 0.73), 0.026)); // telinga
  d = min(d, sdSeg2(p, vec2(0.20, 0.36), vec2(0.28, 0.54), 0.045)); // surai
  d = min(d, sdSeg2(p, vec2(-0.32, 0.20), vec2(-0.50, 0.02), 0.050)); // ekor
  d = min(d, sdSeg2(p, vec2(-0.50, 0.02), vec2(-0.56, -0.16), 0.035));

  // Kaki belakang menapak; kaki depan terangkat ke depan. Empat kaki lurus
  // membuat siluet ini terbaca sebagai meja, bukan kuda.
  d = min(d, sdSeg2(p, vec2(-0.24, 0.04), vec2(-0.31, -0.34), 0.055));
  d = min(d, sdSeg2(p, vec2(-0.14, 0.04), vec2(-0.09, -0.34), 0.047));
  d = min(d, sdSeg2(p, vec2(0.16, 0.04), vec2(0.34, -0.10), 0.050));
  d = min(d, sdSeg2(p, vec2(0.34, -0.10), vec2(0.42, -0.24), 0.038));
  d = min(d, sdSeg2(p, vec2(0.08, 0.04), vec2(0.05, -0.32), 0.046));

  return d;
}
`;

const SCENE = `
vec3 warp(vec3 p) {
  vec3 q = p;
  // Osilasi, bukan putaran penuh: pada putaran 360 derajat siluet kuda menipis
  // jadi garis dua kali setiap detik dan terbaca sebagai kedipan. Ayunan +-26
  // derajat selalu memperlihatkan bentuknya.
  q.xz = rot2(sin(uTime * 0.6) * 0.45) * q.xz;
  q.y += sin(uTime * 0.9) * 0.02;
  // Sedikit condong ke arah kamera supaya siluetnya terbaca, bukan menipis.
  q.yz = rot2(0.14 + uTilt * 0.30) * q.yz;
  return q;
}

float sdScene(vec3 p) {
  vec3 q = warp(p);
  // Bentuk digambar di q.xy = horse + shift, jadi untuk memusatkan siluet shift
  // harus MINUS pusat geometrinya (0.06, 0.21). Percobaan pertama memakai tanda
  // plus dan hasilnya kuda menempel ke pojok atas-kanan.
  return sdExtrude(horse2(q.xy + vec2(0.02, 0.18)), q.z, 0.10);
}
`;

export const cavallino = {
  id: 'cavallino',
  uniforms: ['uTime', 'uSize', 'uEnergy', 'uPulse', 'uTilt', 'uPixelRatio'],
  declarations: DECLS + PRIMS + HORSE + SCENE + LIGHTING,
  body: `
  // ICOORD berasal dari tekstur offscreen, dan di Clutter origin tekstur ada di
  // BAWAH. Tanpa pembalikan ini seluruh scene tampil terbalik vertikal — di rig
  // terlihat sebagai kuda dengan empat kaki menunjuk ke atas.
  vec2 uv = vec2(ICOORD.x, 1.0 - ICOORD.y);
  vec2 p = (uv - 0.5) * vec2(uSize.x / max(uSize.y, 1.0), 1.0) * 2.0;
  vec3 ro = vec3(0.0, 0.0, 3.0);
  vec3 rd = normalize(vec3(p * 0.51, -1.7));

  float t = 0.0;
  float hit = 0.0;
  // Jarak terdekat sepanjang berkas dipakai sebagai halo: tanpa itu siluet
  // merah di atas wallpaper gelap menghilang.
  float minD = 1e5;
  for (int i = 0; i < 56; i++) {
    float d = sdScene(ro + rd * t);
    minD = min(minD, d);
    if (d < 0.0015) { hit = 1.0; break; }
    t += d * 0.85;
    if (t > 5.0) break;
  }

  vec4 outColor = vec4(0.0);
  if (hit > 0.5) {
    vec3 pos = ro + rd * t;
    vec3 n = sdfNormal(pos, 0.0015);
    vec3 key = normalize(vec3(-0.45, 0.70, 0.75));

    float dif = max(dot(n, key), 0.0);
    float rim = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);
    float sh = softShadow(pos + n * 0.008, key);
    float ao = ambientOcclusion(pos, n);

    // Enamel: warna dasar Rosso Corsa, kilau sempit dari key light.
    vec3 h = normalize(key - rd);
    float spec = pow(max(dot(n, h), 0.0), 48.0);

    vec3 col = ROSSO * (0.28 + 0.90 * dif * sh) * ao;
    col += CREAM * spec * 0.45;
    col += CREAM * rim * (0.30 + 0.55 * uPulse);
    col += ROSSO * 0.30 * uEnergy * rim;

    outColor = vec4(tonemap(col), 1.0);
  } else {
    // Halo lembut di sekitar siluet. Alpha ikut turun bersama jarak, jadi
    // tidak ada kotak yang terlihat di latar transparan.
    float halo = exp(-minD * 7.0) * (0.10 + 0.25 * uPulse);
    outColor = vec4(ROSSO * halo, halo);
  }

  cogl_color_out = outColor;
`,
};
