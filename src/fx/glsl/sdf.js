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
