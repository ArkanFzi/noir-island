// noir-island — Gantry startlight Scuderia Ferrari 40 px.
//
// Bentuknya harus terbaca sebagai gantry, bukan lima titik merah: palang
// horizontal, dua tiang, dua kaki, dan rumah lampu yang menggantung di bawah
// palang. Lima lampu itu yang membuatnya dikenali; tiang dan kaki yang membuat
// siluetnya tidak melayang di tengah kotak.
//
// Urutan menyalanya tidak dihitung dari uTime. Stage sudah menspring uEnergy
// dari 0 ke 1 (tau 0.25 dtk), jadi tiap lampu cukup punya ambang sendiri:
// uEnergy melewati 0.10 → lampu 1, 0.82 → lampu 5. Efeknya lampu menyala satu
// per satu saat START ENGINE ditekan, dan padam terbalik saat kembali READY,
// tanpa satu baris timer tambahan.
//
// Semua jarak di ruang piksel seperti takometer, dengan k = min(uSize)/40
// supaya proporsi tetap kalau widget pernah dirender bukan di 40 px.

import {DECLS} from '../glsl/common.js';

const HELPERS = `
// uTime, uEnergy dan kawan-kawan sudah dideklarasikan DECLS; mendeklarasikan
// ulang di sini adalah error kompilasi, bukan sekadar peringatan.

// Rounded box 2D, hasil dalam piksel.
float sdBox2(vec2 p, vec2 b, float r) {
  vec2 d = abs(p) - b + r;
  return length(max(d, vec2(0.0))) + min(max(d.x, d.y), 0.0) - r;
}

// Logam gantry: gradien vertikal (bawah gelap, atas kena cahaya) plus satu
// nadir putih tipis di tepi atas. Brush halus ditambahkan lewat sinus supaya
// permukaannya bukan cat datar.
vec3 gantryMetal(vec2 p, float y0, float y1, float k) {
  float t = clamp((p.y - y0) / max(y1 - y0, 1e-4), 0.0, 1.0);
  vec3 c = TITANIUM * (0.30 + 0.46 * t);
  c += CREAM * 0.20 * smoothstep(0.84, 1.0, t);
  c *= 0.97 + 0.03 * sin(p.y * 2.1 / k);
  return c;
}

// Kaca lampu: merah pekat saat mati, merah menyala dengan napas pelan saat on.
vec3 gantryLamp(float on) {
  vec3 off = mix(CARBON * 1.4, ROSSO_DEEP * 0.85, 0.62);
  vec3 lit = ROSSO * (1.02 + 0.10 * sin(uTime * 3.1)) + CREAM * 0.18;
  return mix(off, lit, on);
}
`;

const BODY = `
  vec2 uv = vec2(ICOORD.x, 1.0 - ICOORD.y);
  vec2 px = uv * uSize;
  vec2 c = uSize * 0.5;
  vec2 q = px - c;
  float k = min(uSize.x, uSize.y) / 40.0;
  float aa = 0.5 * k;

  // ---------------------------------------------------------------- geometri
  // +y ke atas (konvensi yang sama dengan takometer: 225 deg = kiri bawah).
  // Palang di puncak, kaki mendarat di dasar kotak.
  vec2 barC = vec2(0.0, 16.0 * k);
  vec2 barB = vec2(16.0 * k, 2.0 * k);
  float dBar = sdBox2(q - barC, barB, 1.1 * k);

  vec2 postB = vec2(1.15 * k, 14.5 * k);
  float dPostL = sdBox2(q + vec2(15.0 * k, 0.5 * k), postB, 0.8 * k);
  float dPostR = sdBox2(q - vec2(15.0 * k, -0.5 * k), postB, 0.8 * k);

  vec2 baseB = vec2(3.3 * k, 1.3 * k);
  float dBaseL = sdBox2(q + vec2(15.0 * k, 15.3 * k), baseB, 0.9 * k);
  float dBaseR = sdBox2(q - vec2(15.0 * k, -15.3 * k), baseB, 0.9 * k);

  vec2 houseC = vec2(0.0, 9.8 * k);
  vec2 houseB = vec2(14.2 * k, 4.2 * k);
  float dHouse = sdBox2(q - houseC, houseB, 1.4 * k);

  float covBar = clamp(aa - dBar, 0.0, 1.0);
  float covPostL = clamp(aa - dPostL, 0.0, 1.0);
  float covPostR = clamp(aa - dPostR, 0.0, 1.0);
  float covBaseL = clamp(aa - dBaseL, 0.0, 1.0);
  float covBaseR = clamp(aa - dBaseR, 0.0, 1.0);
  float covHouse = clamp(aa - dHouse, 0.0, 1.0);

  // ------------------------------------------------------------- komposisi
  vec3 col = vec3(0.0);

  // Tiang di belakang palang, kakinya lebih gelap lagi supaya massa gantry
  // mendarat di lantai, bukan mengambang. Tiang sengaja lebih gelap dari
  // palang: merah lampu harus jadi satu-satunya titik terang.
  vec3 postCol = gantryMetal(q, -15.0 * k, 14.0 * k, k) * 0.58;
  col = mix(col, postCol, max(covPostL, covPostR));

  vec3 baseCol = TITANIUM * 0.22 + CARBON * 0.55;
  col = mix(col, baseCol, max(covBaseL, covBaseR));

  // Palang dengan garis rosso tipis di sisi bawah: satu-satunya warna badan.
  vec3 barCol = gantryMetal(q, 14.0 * k, 18.0 * k, k);
  float accent = (1.0 - smoothstep(0.0, 0.45 * k, abs(q.y - 14.45 * k)))
    * (1.0 - step(15.2 * k, abs(q.x)));
  barCol = mix(barCol, ROSSO * 1.05, accent * 0.88);
  col = mix(col, barCol, covBar);

  // Rumah lampu: karbon yang sedikit lebih terang dari latar kartu. Tanpa ini
  // lima lampu tampak menempel langsung ke palang, tanpa massa di belakangnya.
  float houseT = clamp((q.y - (houseC.y - houseB.y)) / (2.0 * houseB.y), 0.0, 1.0);
  vec3 houseCol = CARBON * (1.15 + 0.30 * houseT) + TITANIUM * 0.055;
  col = mix(col, houseCol, covHouse);

  float mask = max(max(covBar, covHouse),
    max(max(covPostL, covPostR), max(covBaseL, covBaseR)));

  // --------------------------------------------------------------- lampu
  for (int i = 0; i < 5; i++) {
    float idx = float(i);
    vec2 lc = vec2(mix(-12.0, 12.0, idx / 4.0) * k, houseC.y);
    vec2 lp = q - lc;

    float rl = length(lp);
    float dL = rl - 2.25 * k;
    float covL = clamp(aa - dL, 0.0, 1.0);

    // Ambang per lampu: rentang 0.10..0.82 sepanjang ramp spring uEnergy.
    float th = mix(0.10, 0.82, idx / 4.0);
    float on = smoothstep(th, th + 0.10, uEnergy);

    // Bezel titanium tipis di tepi kaca.
    float dRing = abs(rl - 2.78 * k) - 0.42 * k;
    float covRing = clamp(aa - dRing, 0.0, 1.0);
    col = mix(col, TITANIUM * 0.55, covRing * 0.90);

    // Halo hanya saat menyala, jadi lampu mati benar-benar gelap. Radiusnya
    // di bawah setengah pitch (3px), kalau tidak lima halo menyatu jadi satu
    // pita merah dan lampunya berhenti terbaca sebagai lima unit.
    float halo = clamp(aa - (rl - 3.8 * k), 0.0, 1.0);
    col += ROSSO * halo * on * 0.20;

    col = mix(col, gantryLamp(on), covL);

    // Specular kiri-atas: kaca melengkung, bukan cakram datar.
    float dD = length(lp - vec2(-0.72, 0.82) * k) - 0.62 * k;
    col = mix(col, CREAM,
      clamp(aa - dD, 0.0, 1.0) * (0.18 + 0.52 * on));

    mask = max(mask, max(covL, max(covRing, halo * on)));
  }

  cogl_color_out = vec4(finish(col, px), mask);
`;

export const gantry = {
  id: 'gantry',
  uniforms: [
    'uTime', 'uSize', 'uEnergy', 'uPulse', 'uTilt', 'uPixelRatio',
  ],
  declarations: DECLS + HELPERS,
  body: BODY,
};
