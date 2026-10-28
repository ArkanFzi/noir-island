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

// Scuderia Ferrari Luxury Palette
const vec3 ROSSO = vec3(0.855, 0.110, 0.080);        // Rosso Corsa vibrant
const vec3 ROSSO_DEEP = vec3(0.420, 0.040, 0.030);   // Deep basecoat undertone
const vec3 GIALLO = vec3(1.000, 0.820, 0.020);       // Modena Yellow
const vec3 CARBON = vec3(0.045, 0.045, 0.052);       // Matte prepreg carbon
const vec3 TITANIUM = vec3(0.680, 0.700, 0.730);     // Brushed titanium
const vec3 CREAM = vec3(0.965, 0.945, 0.910);        // Off-white highlight

// Fresnel Schlick approximation
vec3 fresnelSchlick(float cosTheta, vec3 F0) {
  return F0 + (1.0 - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

// Studio / Cockpit ambient lighting gradient (cool sky above, dark asphalt below)
vec3 envAmbient(vec3 n) {
  float up = n.y * 0.5 + 0.5;
  return mix(vec3(0.025, 0.025, 0.030), vec3(0.120, 0.140, 0.170), up);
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
  // ACES-like filmic tonemap curve for rich contrast and vibrant highlights
  const float a = 2.51;
  const float b = 0.03;
  const float c_coef = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((c * (a * c + b)) / (c * (c_coef * c + d) + e), 0.0, 1.0);
}
`;
