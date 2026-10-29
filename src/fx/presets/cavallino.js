// noir-island — Cavallino Rampante sebagai relief 3D.
//
// Siluetnya tidak lagi ditebak dari gumpalan elips seperti versi sebelumnya.
// Kontur diambil dari emblem monokrom asli, dipisah dari latar dengan Otsu
// pada crop cahaya, dilacak Moore-neighbor, lalu dirapikan Ramer-Douglas-
// Peucker sampai 106 titik. IoU lawan bitmap sumbernya 0,882 pada resolusi
// penuh dan 0,776 pada 40 px — yaitu ukuran slot pill.
//
// Yang digambar hanya kudanya: tidak ada perisai Scudetto, tidak ada strip
// tricolore, tidak ada wordmark.
//
// Rantai segmen dibangunkan menjadi GLSL lurus (contourGlsl), bukan loop atas
// uniform array: GLSL ES 1.00 cuma mengizinkan indeks array berupa constant-
// index-expression, dan unroller Mesa gampang menyerah pada loop 106 langkah.
// Tanpa loop, setiap evaluasi kontur bebas cabang dan bisa di-ILP driver.

import {DECLS} from '../glsl/common.js';
import {PRIMS, LIGHTING} from '../glsl/sdf.js';

// Kontur ternormalisasi: tinggi 2.0, pusat di (0,0), y ke atas.
const CAV = [
  [-0.7185, +0.0850],
  [-0.5367, +0.4369],
  [-0.4605, +0.4428],
  [-0.3080, +0.3313],
  [-0.0968, +0.5190],
  [-0.0323, +0.6715],
  [-0.2611, +0.6833],
  [-0.2141, +0.7184],
  [-0.2903, +0.7126],
  [-0.2963, +0.7595],
  [-0.2552, +0.8123],
  [-0.0558, +0.8944],
  [-0.1496, +0.9237],
  [-0.0910, +0.9296],
  [-0.1144, +0.9472],
  [+0.0087, +0.9355],
  [+0.0205, +1.0000],
  [+0.1788, +0.8885],
  [+0.2727, +0.8827],
  [+0.2023, +0.8475],
  [+0.3782, +0.7654],
  [+0.2023, +0.7947],
  [+0.3725, +0.6715],
  [+0.2610, +0.7067],
  [+0.3489, +0.6422],
  [+0.2023, +0.6715],
  [+0.3548, +0.5542],
  [+0.2081, +0.6011],
  [+0.3430, +0.4780],
  [+0.1964, +0.5308],
  [+0.3196, +0.4017],
  [+0.2257, +0.4486],
  [+0.2492, +0.4135],
  [+0.1964, +0.4193],
  [+0.3079, +0.3607],
  [+0.1964, +0.3724],
  [+0.2844, +0.3255],
  [+0.1436, +0.3431],
  [+0.2668, +0.2668],
  [+0.3254, +0.2786],
  [+0.2610, +0.2551],
  [+0.1436, +0.2962],
  [+0.2375, +0.2258],
  [+0.1671, +0.2434],
  [+0.2375, +0.1789],
  [+0.1084, +0.2434],
  [+0.0850, +0.1789],
  [+0.1612, +0.0381],
  [+0.3665, -0.1555],
  [+0.4076, -0.2552],
  [+0.5014, -0.2376],
  [+0.5718, -0.1496],
  [+0.5425, +0.1671],
  [+0.5836, +0.2844],
  [+0.6715, +0.3548],
  [+0.5895, +0.2375],
  [+0.5895, +0.1671],
  [+0.6950, +0.2844],
  [+0.6304, +0.0791],
  [+0.7185, +0.1730],
  [+0.6598, +0.0264],
  [+0.6598, -0.2024],
  [+0.5366, -0.3080],
  [+0.5484, -0.4604],
  [+0.4955, -0.3255],
  [+0.5073, -0.4253],
  [+0.4252, -0.5719],
  [+0.4721, -0.4077],
  [+0.4428, -0.3901],
  [+0.4252, -0.4722],
  [+0.4134, -0.3314],
  [+0.3548, -0.4604],
  [+0.1964, -0.6071],
  [+0.2257, -0.7478],
  [-0.0382, -1.0000],
  [-0.1203, -0.9707],
  [+0.1378, -0.7244],
  [+0.0557, -0.5191],
  [+0.1202, -0.2552],
  [+0.0322, -0.4428],
  [+0.0615, -0.6716],
  [-0.1496, -0.6364],
  [-0.3784, -0.6657],
  [-0.4194, -0.6364],
  [-0.3432, -0.5953],
  [-0.0147, -0.5953],
  [+0.0087, -0.5543],
  [-0.0851, -0.3607],
  [-0.0910, -0.2493],
  [+0.0381, -0.3197],
  [-0.1731, -0.1496],
  [-0.3080, +0.0205],
  [-0.5073, +0.1495],
  [-0.5425, +0.1378],
  [-0.5250, +0.0029],
  [-0.4428, -0.1203],
  [-0.4546, -0.2024],
  [-0.4957, -0.1965],
  [-0.5718, -0.0675],
  [-0.6070, +0.1847],
  [-0.5543, +0.2492],
  [-0.3901, +0.2199],
  [-0.4898, +0.3313],
  [-0.6188, +0.2023],
  [-0.6306, +0.0791],
  [-0.7185, +0.0322]
];

// Kuda mengisi 0.84 dari tinggi slot. Sisanya tempat fillet dan cahaya rim
// jatuh, kalau penuh sampai tepi, bahu relief terpotong oleh kotak widget.
const SKALA = 0.84;

const PTS = CAV.map(([x, y]) => [x * SKALA, y * SKALA]);
const BATAS_R = Math.max(...PTS.map(([x, y]) => Math.hypot(x, y)));

function contourGlsl() {
  const f = v => v.toFixed(4);
  let jarak = '';
  let paritas = '';

  PTS.forEach(([ax, ay], i) => {
    const [bx, by] = PTS[(i + 1) % PTS.length];
    const ex = bx - ax;
    const ey = by - ay;
    const ee = ex * ex + ey * ey;
    if (ee < 1e-8)
      return;

    jarak +=
      `  w = p - vec2(${f(ax)}, ${f(ay)});\n` +
      `  e = vec2(${f(ex)}, ${f(ey)});\n` +
      `  dm = min(dm, length(w - e * clamp(dot(w, e) * ${f(1 / ee)}, 0.0, 1.0)));\n`;

    // Tepi yang hampir horizontal tidak pernah memotong sinar mendatar,
    // jadi tidak ikut dihitung dalam jumlah persilangan.
    if (Math.abs(ey) > 1e-3)
      paritas +=
        `  u = (p.y - ${f(ay)}) * ${f(1 / ey)};\n` +
        `  cnt += step(0.0, u) * (1.0 - step(1.0, u)) * step(p.x, ${f(ax)} + u * ${f(ex)});\n`;
  });

  return `
// Jarak bertanda ke kontur Cavallino; negatif di dalam bentuk.
float horse2d(vec2 p) {
  vec2 w, e;
  float u, dm = 1e5, cnt = 0.0;
${jarak}${paritas}
  // Paritas genap/ganjil jumlah persilangan = uji "di dalam" untuk poligon
  // sederhana tertutup, tanpa perlu tahu arah lintasan konturnya.
  return dm * (1.0 - 2.0 * step(1.0, mod(cnt, 2.0)));
}
`;
}

const SCENE = `
const float TEBAL = 0.075;   // setengah tebal pelat
const float BINA = 0.030;    // radius bahu fillet

vec3 warp(vec3 p) {
  vec3 q = p;
  // Dudukan miring tetap + goyangan sangat lambat. Amplitudo kecil sengaja:
  // di 40 px, rotasi besar membuat siluet kuda berubah bentuk tiap frame dan
  // terbaca sebagai getaran, bukan sebagai objek 3D.
  q.xz = rot2(uTilt * 0.45 + sin(uTime * 0.23) * 0.07) * q.xz;
  q.yz = rot2(0.15 + cos(uTime * 0.19) * 0.035) * q.yz;
  return q;
}

float sdScene(vec3 p) {
  vec3 q = warp(p);
  // Dua batas bawah murahan: kontur muat dalam lingkaran BATAS_R dan pelat
  // muat dalam selubung |z| <= TEBAL. Max dari dua batas bawah tetap batas
  // bawah yang sah, jadi sinar yang lewat jauh dari siluet — atau sudah
  // menembus keluar pelat — tidak pernah menyentuh rantai 106 segmen.
  float b = max(length(q.xy) - ${BATAS_R.toFixed(4)}, abs(q.z) - TEBAL);
  if (b > 0.0)
    return b;
  return sdRoundExtrude(horse2d(q.xy), q.z, TEBAL, BINA);
}
`;

const BODY = `
  vec2 uv = vec2(ICOORD.x, 1.0 - ICOORD.y);
  vec2 p = (uv - 0.5) * vec2(uSize.x / max(uSize.y, 1.0), 1.0) * 2.0;

  // Nyaris ortografis: setengah sudut 12,5 derajat. Perspektif lebar membuat
  // kuda terlihat melebar di tengah dan menyempit di ujung — di bawah 40 px
  // itu hilang jadi satu gumpalan. Jarak kameranya yang mengatur bingkai:
  // kontur setinggi 2,0 (setengahnya 0,84 setelah SKALA) harus muat penuh di
  // slot paling sempit, dan 4,4 memberi bidang tampak separuh tinggi 0,96.
  vec3 ro = vec3(0.0, 0.0, 4.4);
  vec3 rd = normalize(vec3(p * 0.42, -1.9));

  float t = 0.0;
  float hit = 0.0;
  float minD = 1e5;
  for (int i = 0; i < 24; i++) {
    float d = sdScene(ro + rd * t);
    if (d < minD) minD = d;
    if (d < 0.0) { hit = 1.0; break; }
    t += d;
    if (t > 6.0) break;
  }

  float cov = hit > 0.5 ? 1.0 : aaCover(minD);
  if (cov <= 0.0) {
    cogl_color_out = vec4(0.0, 0.0, 0.0, 0.0);
    return;
  }

  vec3 col;
  if (hit > 0.5) {
    vec3 pos = ro + rd * t;
    vec3 q = warp(pos);
    vec3 n = sdfNormal(pos, 0.004);
    vec3 key = normalize(vec3(-0.35, 0.62, 0.72));
    vec3 v = -rd;

    float dif = max(dot(n, key), 0.0);
    float spec = pow(max(dot(n, normalize(key + v)), 0.0), 56.0);
    float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);

    // Seberapa dalam titik ini dari tepi kontur: yang datar di tengah adalah
    // badan kuda, yang menipis sampai nol adalah bahu fillet. Dipisahkan dari
    // jarak 2D, bukan dari normal, supaya garis terang jatuh tepat mengikuti
    // siluet kuda apa pun kemiringan dudukan.
    float d2 = horse2d(q.xy);
    float rata = clamp(-d2 / BINA, 0.0, 1.0);
    float bahu = 1.0 - rata;

    // Relief Perunggu titanium: bagian datar perak dingin, bahu fillet lebih
    // kuning dan lebih tajam — begitu cahaya studio menyapu, tepinya yang
    // membentuk kudanya.
    vec3 logam = mix(OTTONE, TITANIUM, 0.30 + 0.60 * rata);
    col = logam * (0.20 + 0.85 * dif);
    col += envAmbient(n) * (0.45 + 0.55 * rata);
    col += CREAM * spec * (0.50 + 1.20 * bahu);
    col += mix(OTTONE, CREAM, 0.5) * fres * (0.20 + 0.60 * uEnergy);
    col += CREAM * uPulse * (0.15 + 0.85 * bahu);
  } else {
    // Pita AA di luar siluet: tidak ada permukaan di sana, jadi diisi bahu
    // bercahaya yang pudar. Tepi kuda tetap terbaca satu garis terang tanpa
    // marches kedua.
    col = OTTONE * (0.30 + 0.45 * uEnergy) + CREAM * uPulse * 0.25;
  }

  cogl_color_out = vec4(finish(col, uv * uSize), cov);
`;

export const cavallino = {
  id: 'cavallino',
  uniforms: ['uTime', 'uSize', 'uEnergy', 'uPulse', 'uTilt', 'uPixelRatio'],
  declarations: DECLS + PRIMS + contourGlsl() + SCENE + LIGHTING,
  body: BODY,
};
