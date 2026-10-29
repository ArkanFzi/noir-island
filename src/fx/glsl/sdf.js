// noir-island — primitif SDF untuk preset 3D.
//
// Dua bagian, dan urutannya penting saat dirangkai:
//   PRIMS    — murni matematika, tidak bergantung pada apa pun
//   LIGHTING — memanggil sdScene(), jadi HARUS ditempel setelah preset
//              mendefinisikan sdScene(). GLSL tidak punya forward declaration
//              yang bisa diandalkan di semua driver, jadi urutan ini bukan
//              gaya penulisan, tapi syarat kompilasi.

export const PRIMS = `
float sdSphere(vec3 p, float r) {
  return length(p) - r;
}

float sdBox(vec3 p, vec3 b) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}

float sdRoundBox(vec3 p, vec3 b, float r) {
  vec3 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}

float sdTorus(vec3 p, vec2 t) {
  vec2 q = vec2(length(p.xz) - t.x, p.y);
  return length(q) - t.y;
}

// Toroid balap dengan penampang oval/squarish (profil ban F1 Pirelli 18")
float sdTyreTorus(vec3 p, float R, vec2 rSize, float cornerR) {
  vec2 q = vec2(length(p.xy) - R, p.z);
  vec2 d = abs(q) - rSize + cornerR;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - cornerR;
}

float sdCappedCylinder(vec3 p, float h, float r) {
  vec2 d = abs(vec2(length(p.xy), p.z)) - vec2(r, h);
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0));
}

// Kapsul 2D: jarak ke segmen ab, dikurangi jari-jari.
float sdSeg2(vec2 p, vec2 a, vec2 b, float r) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
  return length(pa - ba * h) - r;
}

// Elips 2D: aproksimasi jarak untuk ukuran island.
float sdEll2(vec2 p, vec2 r) {
  float k = length(p / r);
  return (k - 1.0) * min(r.x, r.y);
}

// Siluet 2D yang diekstrusi standar
float sdExtrude(float d2d, float z, float h) {
  vec2 w = vec2(d2d, abs(z) - h);
  return min(max(w.x, w.y), 0.0) + length(max(w, 0.0));
}

// Ekstrusi dengan fillet/chamfer sudut (menghilangkan tampilan tajam cookie-cutter)
float sdRoundExtrude(float d2d, float z, float h, float r) {
  vec2 w = vec2(d2d + r, abs(z) - h + r);
  return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - r;
}
`;

// Primitif bergradien. Kontrak: `.x` jarak Euclidean, `.yzw` gradien satuan —
// sudah dinormalisasi, jadi pemanggil boleh langsung memakai `.yzw` sebagai
// normal tanpa panggilan kedua. Nama mengikuti konvensi `sdg*`.
//
// Ini yang membedakan jalur dari sdfNormal(): normal datang dari turunan
// analitik fungsi jaraknya sendiri (1 evaluasi), bukan dari empat sampel
// tetrahedron (4 evaluasi) — dan tidak ada epsilon yang harus dipilih, yang
// di objek 40 px itu berarti normal berubah drastis kalau step-nya kebesaran.
//
// Valid untuk translasi dan rotasi saja. Penskalaan non-uniform membuat kedua
// bagian vec4 salah sekaligus (jarak bukan lagi fungsi jarak, gradiennya bukan
// satuan), dan tidak ada cara mendeteksi itu dari dalam fungsi.
export const GRAD = `
vec4 sdgSphere(vec3 p, vec3 c, float r) {
  vec3 d = p - c;
  float l = max(length(d), 1e-6);
  return vec4(l - r, d / l);
}

// Silinder tegak sepanjang sumbu y, tutup datar, berpusat di titik asal.
// Gradiennya diturunkan per wilayah dari bentuk aslinya
//   d = min(max(dr,dy),0) + length(max(dr,dy,0))
// dengan dr = |p.xz| - r dan dy = |p.y| - h. Di luar sudut (salah satu
// komponen <= 0) turunannya murni salah satu komponen; di kuadran luar kedua
// suku ikut dengan bobot panjangnya sendiri.
vec4 sdgCappedCyl(vec3 p, float h, float r) {
  vec2 rad = p.xz;
  float rl = max(length(rad), 1e-6);
  // Arah radial ditulis dari p, bukan dari rad: rad adalah vec2 dan swizzle .z
  // tidak ada di atasnya (kompiler menolaknya, cerminan Python tidak).
  vec3 gRad = vec3(p.x, 0.0, p.z) / rl;
  float dr = rl - r;
  float dy = abs(p.y) - h;
  vec3 gY = vec3(0.0, p.y >= 0.0 ? 1.0 : -1.0, 0.0);
  vec3 g;
  if (dr > 0.0 && dy > 0.0)
    g = (gRad * dr + gY * dy) / max(length(vec2(dr, dy)), 1e-6);
  else if (dr > dy)
    g = gRad;
  else
    g = gY;
  return vec4(min(max(dr, dy), 0.0) + length(max(vec2(dr, dy), 0.0)), g);
}

// Torus dengan sumbu putar y. q.x bergantung pada |p.xz|, q.y pada p.y, dan
// kedua arah itu orthogonal, jadi hasil campurannya sudah satuan.
vec4 sdgTorus(vec3 p, float R, float rt) {
  vec2 q = vec2(length(p.xz) - R, p.y);
  float ql = max(length(q), 1e-6);
  vec2 u = q / ql;
  float rl = max(length(p.xz), 1e-6);
  vec3 g = vec3(p.x, 0.0, p.z) / rl * u.x + vec3(0.0, u.y, 0.0);
  return vec4(ql - rt, g);
}

// Smooth minimum polinom (derajat dua) dengan gradiennya.
//
// Campuran gradien "mix(gB, gA, h)" sering disebut aproksimasi order-pertama.
// Untuk bentuk polinom ini bukan aproksimasi: diturunkan lengkap, suku tambahan
// -nya adalah (A - B - k + 2kh), dan karena h = 0.5 + 0.5(B-A)/k maka suku itu
// persis nol di seluruh pita halus. Jadi gradien hasilnya eksak, kecuali di
// luar pita tempat h ter-clamp dan fungsi memang salah satu inputnya.
vec4 sminG(vec4 a, vec4 b, float k) {
  float h = clamp(0.5 + 0.5 * (b.x - a.x) / max(k, 1e-5), 0.0, 1.0);
  vec3 gm = mix(b.yzw, a.yzw, h);
  float gl = length(gm);
  // Dua normal yang bertepatan arah (mis. titik di dalam sumbu silinder, tempat
  // suku radial gradiennya nol) bisa saling membatalkan. normalize() atas vektor
  // nol adalah 0/0 = NaN, dan satu NaN cukup untuk merusak satu pixel permanen.
  // Salah satu input sudah satuan, jadi jatuh ke salah satunya lebih murah dari
  // menjaga dua jalur.
  return vec4(mix(b.x, a.x, h) - k * h * (1.0 - h), gl > 1e-4 ? gm / gl : b.yzw);
}

// min keras untuk bahan yang memang bertemu tegas (logam ke karet tidak
// pernah menyatu, dan mencampur gradiennya di situ justru merusak garis).
vec4 minG(vec4 a, vec4 b) {
  return b.x < a.x ? b : a;
}
`;

export const LIGHTING = `
// Normal dari turunan, jalur tetrahedron: 4 panggilan sdScene, bukan 6 seperti
// turunan tengah per-sumbu (komentar lama menyebut 4 sampel tapi kodenya 6).
// Keempat arah membentuk tetrahedron beraturan dan jumlahnya nol, jadi suku
// konstan sdScene terbuang sendiri. Ini tempat termurah memangkas biaya shader
// karena sdScene tiap preset berisi belasan primitive.
vec3 sdfNormal(vec3 p, float e) {
  const vec2 k = vec2(1.0, -1.0) * 0.577358;
  vec3 d1 = k.xyy;
  vec3 d2 = k.yyx;
  vec3 d3 = k.yxy;
  vec3 d4 = k.xxx;
  return normalize(d1 * sdScene(p + d1 * e) +
                   d2 * sdScene(p + d2 * e) +
                   d3 * sdScene(p + d3 * e) +
                   d4 * sdScene(p + d4 * e));
}

// Bayangan lunak satu tap panjang
float softShadow(vec3 ro, vec3 rd) {
  float res = 1.0;
  float t = 0.02;
  for (int i = 0; i < 16; i++) {
    float h = sdScene(ro + rd * t);
    res = min(res, 10.0 * h / t);
    t += clamp(h, 0.02, 0.25);
    if (res < 0.02 || t > 2.5) break;
  }
  return clamp(res, 0.0, 1.0);
}

float ambientOcclusion(vec3 p, vec3 n) {
  float occ = 0.0;
  float sca = 1.0;
  for (int i = 0; i < 4; i++) {
    float h = 0.02 + 0.12 * float(i);
    occ += (h - sdScene(p + n * h)) * sca;
    sca *= 0.75;
  }
  return clamp(1.0 - 1.6 * occ, 0.0, 1.0);
}
`;
