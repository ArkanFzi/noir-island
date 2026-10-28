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

float sdTorus(vec3 p, vec2 t) {
  vec2 q = vec2(length(p.xz) - t.x, p.y);
  return length(q) - t.y;
}

// Kapsul 2D: jarak ke segmen ab, dikurangi jari-jari. Dipakai siluet yang
// diekstrusi (kuda, mobil) — bentuknya jauh lebih mudah dikendalikan daripada
// menyusunnya dari elipsoid 3D.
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

// Siluet 2D yang diekstrusi: dasar untuk logo. d2d dihitung di bidang xy,
// ketebalan di z.
float sdExtrude(float d2d, float z, float h) {
  vec2 w = vec2(d2d, abs(z) - h);
  return min(max(w.x, w.y), 0.0) + length(max(w, 0.0));
}
`;

export const LIGHTING = `
// Normal dari turunan tengah; 4 sampel cukup untuk permukaan halus di ukuran
// island (<= 200 px).
vec3 sdfNormal(vec3 p, float e) {
  return normalize(vec3(
    sdScene(p + vec3(e, 0.0, 0.0)) - sdScene(p - vec3(e, 0.0, 0.0)),
    sdScene(p + vec3(0.0, e, 0.0)) - sdScene(p - vec3(0.0, e, 0.0)),
    sdScene(p + vec3(0.0, 0.0, e)) - sdScene(p - vec3(0.0, 0.0, e))));
}

// Bayangan lunak: satu tap panjang, bukan loop kedua yang mahal, supaya biaya
// frame tetap di bawah anggaran 3 ms.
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
