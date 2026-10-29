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
//
// Preset ini TIDAK lagi di-raymarch. Ekstrusi 3D-nya mandek secara geometris,
// bukan kekurangan langkah: dengan TEBAL 0,075 dan BINA 0,030, inti padat baru
// bernilai negatif kalau d2 < -0,030 DAN |z| < 0,045. Pada kotak pill 26x34,
// 0,030 satuan dunia itu 0,53 piksel — hampir setiap piksel mendarat di bisel,
// berjalan t += d dengan d sekitar 0,0004, dan tidak pernah menembus permukaan.
// Hasilnya: 577 dari 884 piksel nyangkut di coverage tepat 0,5 (piringan kuningan)
// dan cuma 72 piksel yang benar-benar mengenai kuda. Budget langkah dinaikkan
// ke 96 pun jumlahnya tetap 72.
//
// Yang dipakai sekarang: alpha dari coverage analitik jarak bertanda, normal dari
// gradiennya. Satu lintasan kontur per piksel, hasilnya tidak bergantung pada
// waktu march, jadi tepi yang berkedip hilang bersama piringannya.

import {DECLS} from '../glsl/common.js';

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

// Kuda mengisi 0,70 dari tinggi slot. Bingkainya diatur dari sini, bukan dari
// ukuran kotak widget: pemetaan uv->p di BODY selalu merentangkan sumbu y ke
// penuh, jadi angka ini langsung jadi persentase tinggi pill yang ditempati.
// 0,84 membuat jejaknya 24x30 di dalam pill 34 px — menyentuh semua tepi dan
// terbaca lebih besar dari teks di sebelahnya.
const SKALA = 0.70;

const PTS = CAV.map(([x, y]) => [x * SKALA, y * SKALA]);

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

    // Jarak ke segmen sekaligus vektor dari segmen ke titik uji, ditelusuri
    // lewat select bebas cabang (mix + step) supaya rantai 106 segmen tetap
    // bisa di-ILP driver.
    jarak +=
      `  w = p - vec2(${f(ax)}, ${f(ay)});\n` +
      `  e = vec2(${f(ex)}, ${f(ey)});\n` +
      `  v = w - e * clamp(dot(w, e) * ${f(1 / ee)}, 0.0, 1.0);\n` +
      `  dd = length(v);\n` +
      `  m = step(dd, dm);\n` +
      `  dm = mix(dm, dd, m);\n` +
      `  nrm = mix(nrm, v, m);\n`;

    // Tepi yang hampir horizontal tidak pernah memotong sinar mendatar,
    // jadi tidak ikut dihitung dalam jumlah persilangan.
    if (Math.abs(ey) > 1e-3)
      paritas +=
        `  u = (p.y - ${f(ay)}) * ${f(1 / ey)};\n` +
        `  cnt += step(0.0, u) * (1.0 - step(1.0, u)) * step(p.x, ${f(ax)} + u * ${f(ex)});\n`;
  });

  return `
// Satu lintasan atas kontur, menghasilkan jarak bertanda DAN gradiennya:
//   .x   jarak bertanda ke tepi kontur, negatif di dalam bentuk
//   .yz  gradien jarak bertanda itu, panjang satuan, menunjuk ke arah
//        jarak bertambah (keluar bentuk)
// Gradiennya ikut diambil di sini, bukan lewat selisih tengah, karena tiap
// panggilan mengulang seluruh rantai segmen di atas.
vec4 horse2d(vec2 p) {
  vec2 w, e, v, nrm = vec2(0.0);
  float u, dd, dm = 1e5, cnt = 0.0, m;
${jarak}${paritas}
  // Paritas genap/ganjil jumlah persilangan = uji "di dalam" untuk poligon
  // sederhana tertutup, tanpa perlu tahu arah lintasan konturnya.
  float sgn = 1.0 - 2.0 * step(1.0, mod(cnt, 2.0));
  vec2 gr = nrm * sgn / max(length(nrm), 1e-4);
  return vec4(dm * sgn, gr.x, gr.y, 0.0);
}
`;
}

const SCENE = `
const float BINA = 0.055;   // lebar bahu bisel; ~1 piksel pada kotak pill

// Dudukan miring tetap + goyangan sangat lambat. Amplitudo kecil sengaja:
// siluetnya tidak boleh berubah bentuk tiap frame, hanya sorotannya yang jalan.
vec2 tiltAngles() {
  return vec2(uTilt * 0.45 + sin(uTime * 0.23) * 0.07,
              0.15 + cos(uTime * 0.19) * 0.035);
}

// Bawa sebuah vektor ikut miring bersama pelatnya. Urutan rotasinya sama dengan
// warp() pada preset 3D lain: bidang xz dulu, baru yz.
vec3 tiltVec(vec3 n, vec2 a) {
  vec2 r = rot2(a.x) * n.xz;
  n.x = r.x;
  n.z = r.y;
  r = rot2(a.y) * n.yz;
  n.y = r.x;
  n.z = r.y;
  return n;
}
`;

const BODY = `
  vec2 uv = vec2(ICOORD.x, 1.0 - ICOORD.y);
  vec2 p = (uv - 0.5) * vec2(uSize.x / max(uSize.y, 1.0), 1.0) * 2.0;

  vec2 ang = tiltAngles();
  // Proyeksi ortografis: pelat yang miring menyusut searah cos kemiringannya.
  vec2 q = p * vec2(cos(ang.y), cos(ang.x));

  vec4 h = horse2d(q);
  float cov = clamp(0.5 - h.x / aaW(), 0.0, 1.0);
  if (cov <= 0.0) {
    cogl_color_out = vec4(0.0, 0.0, 0.0, 0.0);
    return;
  }

  // Seberapa dalam titik ini dari tepi kontur: yang datar di tengah adalah
  // badan kuda, yang menipis sampai nol adalah bahu bisel.
  float rata = clamp(-h.x / BINA, 0.0, 1.0);
  float bahu = 1.0 - rata;

  // Normal pelat ber-bisel: datar menghadap kamera di badan, miring ke luar di
  // sepanjang tepi. Arah kemiringannya dari gradien kontur, jadi garis terang
  // jatuh mengikuti siluet kuda apa pun lukannya.
  vec3 n = normalize(vec3(h.yz * (bahu * 0.90), rata + 0.18));
  n = tiltVec(n, ang);

  vec3 key = normalize(vec3(-0.35, 0.62, 0.72));
  vec3 vie = vec3(0.0, 0.0, 1.0);
  float dif = max(dot(n, key), 0.0);
  float spec = pow(max(dot(n, normalize(key + vie)), 0.0), 48.0);

  // Vandel perak-putih, bukan kuningan. Rujukan yang diberikan adalah kuda
  // nyaris putih di atas gelap — terukur RGB 224 pada 64% pikselnya — dan di
  // 26 px hue adalah satu-satunya identitas yang tersisa setelah bentuk.
  // Kuningan hilang total; tema Ferrari dititipkan pada gema merah tipis di
  // bahu, yang naik sedikit bersama beban CPU.
  vec3 logam = mix(TITANIUM, CREAM, 0.35 + 0.55 * rata);
  vec3 col = logam * (2.05 + 0.30 * dif);
  col += envAmbient(n) * (1.20 + 0.75 * rata);
  col += CREAM * spec * (1.20 + 2.60 * bahu);
  col += ROSSO * bahu * (0.22 + 0.35 * uEnergy);
  col += CREAM * uPulse * (0.22 + 1.20 * bahu);

  cogl_color_out = vec4(finish(col, uv * uSize), cov);
`;

export const cavallino = {
  id: 'cavallino',
  uniforms: ['uTime', 'uSize', 'uEnergy', 'uPulse', 'uTilt', 'uPixelRatio'],
  declarations: DECLS + contourGlsl() + SCENE,
  body: BODY,
};
