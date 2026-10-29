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

// Scuderia Ferrari palette.
//
// Rosso Corsa itu Pantone 185 C (#E4002B, hue ~349 deg) — crimson dengan kanal
// hijau nyaris nol. Nilai lama (0.855, 0.110, 0.080) = #DA1C14, hue ~3 deg:
// Pantone 485 C, merah yang condong ke oranye. Dibanting ke G=0 supaya tonemap
// tidak mengubahnya jadi karat: kurva per-kanal mendesaturasi merah jenuh lebih
// dulu daripada kanal lain, dan kanal hijau 0.11 cukup untuk itu.
const vec3 ROSSO = vec3(0.894, 0.000, 0.169);        // #E4002B — bodywork
const vec3 ROSSO_SF25 = vec3(0.784, 0.063, 0.180);   // #C8102E — panel matte
const vec3 ROSSO_DEEP = vec3(0.380, 0.000, 0.020);   // undertone basecoat
const vec3 GIALLO = vec3(1.000, 0.914, 0.000);       // Giallo Modena #FFE900
const vec3 CARBON = vec3(0.045, 0.045, 0.052);       // Matte prepreg carbon
const vec3 TITANIUM = vec3(0.680, 0.700, 0.730);     // Brushed titanium
const vec3 CREAM = vec3(0.965, 0.945, 0.910);        // Off-white highlight
const vec3 OTTONE = vec3(0.804, 0.616, 0.235);       // Kuningan relief

// Lebar satu pixel dalam satuan dunia. 'p' direntangkan 2.0 sepanjang sumbu y
// (lihat pemetaan uv->p di tiap preset), jadi ini konstanta — bukan fwidth(),
// yang tidak aman di GLSL ES 1.00 dan karenanya diguard oleh blur-my-shell
// (render/shader/antialiasing.js). Preset tidak boleh mengasumsikan turunan
// layar tersedia di shell ini.
float aaW() {
  return 2.0 / max(uSize.y, 1.0);
}

// Coverage tepi: menggantikan hit-test biner 'd < epsilon' yang membuat semua
// objek bertangga. 0.5-geser supaya garis transisi ada di tengah tepinya.
float aaCover(float d) {
  return clamp(0.5 - d / aaW(), 0.0, 1.0);
}

// Dither statis 1/255. Gradien logam di kotak 40 px tanpa dither berpita, dan
// pitanya ikut bergerak saat objek berputar.
float dither(vec2 co) {
  return (hash13(vec3(co, 1.0)) - 0.5) * (2.0 / 255.0);
}


// Fresnel Schlick approximation
vec3 fresnelSchlick(float cosTheta, vec3 F0) {
  return F0 + (1.0 - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

// Lingkungan studio fotografi: dinding gelap, lantai merah Pantone yang
// memantul, satu softbox sempit di atas. Logam membaca bentuknya dari
// pantulan lingkungan, bukan dari lobe Blinn-Phong bundar — campurkan ini
// sebagai warna solid (bukan vec3(0)) supaya titanium kuningan punya gradien
// panjang yang bisa dibaca di 40 px.
vec3 envAmbient(vec3 n) {
  float up = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 col = mix(vec3(0.052, 0.020, 0.024), vec3(0.022, 0.024, 0.030), up);
  // Softbox: pita sempit condong ke arah kunci, bukan kubah lebar.
  float strip = smoothstep(0.30, 0.92, n.y) * smoothstep(0.55, 0.95, n.z);
  col += CREAM * strip * 0.42;
  // Isian lemah dari berlawanan supaya bayangan tidak menutup jadi hitam.
  float fill = smoothstep(-0.20, 0.70, dot(n, normalize(vec3(0.60, -0.25, 0.55))));
  col += vec3(0.070, 0.078, 0.092) * fill;
  return col;
}

// Dual-specular lobe luxury car paint BRDF
vec3 carPaintBRDF(vec3 n, vec3 v, vec3 l, vec3 baseColor, float clearcoatRoughness) {
  vec3 h = normalize(l + v);
  float nDotL = max(dot(n, l), 0.0);
  float nDotH = max(dot(n, h), 0.0);
  float vDotH = max(dot(v, h), 0.0);

  // Basecoat diffuse with metallic undertone
  vec3 diffuse = mix(baseColor * 0.40, baseColor, nDotL);

  // Clearcoat specular with Fresnel (F0 = 0.04 for dielectric lacquer)
  vec3 F = fresnelSchlick(vDotH, vec3(0.04));
  float shininess = mix(128.0, 32.0, clearcoatRoughness);
  float spec = pow(nDotH, shininess) * (shininess + 2.0) / 8.0;

  // Secondary metallic sparkle / broad highlight
  float broad = pow(nDotH, 16.0) * 0.25;

  return diffuse * nDotL + (F * spec + baseColor * broad) * nDotL;
}

vec3 tonemap(vec3 c) {
  // Kurva hanya pada luminance, chroma dibiarkan lewat. ACES per-kanal yang
  // lama menekan kanal hijau merah jenuh jauh lebih keras daripada kanal
  // birunya, jadi ROSSO (0.894,0,0.169) keluar sebagai karat oranye. Di objek
  // 40 px hue adalah satu-satunya identitas yang tersisa.
  vec3 s = max(vec3(0.0), c);
  float lum = dot(s, vec3(0.2126, 0.7152, 0.0722));
  float y = (lum * (2.51 * lum + 0.03)) / (lum * (2.43 * lum + 0.59) + 0.14);
  float k = lum > 1e-4 ? y / lum : 0.0;
  vec3 outc = s * k;
  // Desaturasi dibatasi pada daerah yang benar-benar over-exposed; di
  // bawahnya hue merah tetap merah.
  return mix(outc, vec3(dot(outc, vec3(0.2126, 0.7152, 0.0722))),
             smoothstep(0.85, 1.0, y) * 0.5);
}

// Pintu keluar tiap preset: tonemap lalu dither. Tanpa dither, gradien logam
// yang lambat di atas 40 px kuantisasi jadi pita 1-2 levels yang ikut bergerak
// saat relief miring — jauh lebih kelihatan daripada banding diam.
vec3 finish(vec3 c, vec2 co) {
  return clamp(tonemap(c) + dither(co), 0.0, 1.0);
}
`;
