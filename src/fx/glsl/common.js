// noir-island — header GLSL bersama untuk semua preset 3D.
//
// Kontrak yang dipakai di sini BUKAN tebakan: nama `cogl_tex_coord_in`,
// `cogl_color_out`, dan sampler `uTexture` adalah yang benar-benar disediakan
// Shell.GLSLEffect (Clutter 14) saat snippet dipasang di hook FRAGMENT. Hal
// yang sama dipakai Burn-My-Windows di GNOME 45-51, jadi jalur ini sudah
// terbukti di Wayland.
//
// Preset hanya menyumbang `declarations` (uniform + fungsi) dan `body` (isi
// void main(), tanpa kurung kurawal pembungkus).

export const DECLS = `
uniform sampler2D uTexture;
uniform vec2 uSize;
uniform float uTime;
uniform float uEnergy;
uniform float uPulse;
uniform float uTilt;
uniform float uPixelRatio;

#define ICOORD vec2(cogl_tex_coord_in[0])

mat2 rot2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

// Hash tanpa tekstur: cukup untuk noise 3D yang dipakai blister ban.
float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash13(i);
  float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash13(i + vec3(1.0, 1.0, 1.0));
  return mix(mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
             mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y), f.z);
}

// Rosso Corsa dalam ruang linear-ish. Semua preset memakai warna ini supaya
// island tidak pernah keluar dari palet Scuderia.
const vec3 ROSSO = vec3(0.855, 0.161, 0.110);
const vec3 CARBON = vec3(0.055, 0.055, 0.062);
const vec3 CREAM = vec3(0.965, 0.945, 0.910);

vec3 tonemap(vec3 c) {
  // Reinhard sederhana: menjaga highlight LED tetap berwarna, bukan putih.
  return c / (c + vec3(0.85));
}
`;
