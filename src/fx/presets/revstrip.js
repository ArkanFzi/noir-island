// noir-island — Rev Strip Shift Lights 3D Scuderia Ferrari.
//
// 15 LED Presisi F1 Ferrari Steering Wheel:
//   - 5 Hijau (Low/Mid Rev) -> 5 Merah (Power Band) -> 5 Biru Elektrik (Shift Point)
//   - Bezel serat karbon berkedalaman (recessed housing)
//   - Lensa kristal polikarbonat dengan micro-reflector dan inti emisi tinggi
//   - Efek flash sinkron saat CPU throttle / RPM puncak

import {DECLS} from '../glsl/common.js';

const SDF = `
// Kotak membulat 2D dengan radius sudut presisi
float sdBox2(vec2 p, vec2 b, float r) {
  vec2 d = abs(p) - b + r;
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - r;
}
`;

const UNIFORMS = `
uniform float uRpm;    // 0..1 beban inti
uniform float uHot;    // 1.0 saat suhu menembus ambang throttle
`;

const BODY = `
  vec2 uv = vec2(ICOORD.x, 1.0 - ICOORD.y);
  vec2 px = uv * uSize;

  const int COUNT = 15;
  const float PAD_X = 5.0;
  const float PAD_Y = 4.0;
  const float GAP = 2.5;
  const float RADIUS = 1.8;

  float segW = max((uSize.x - PAD_X * 2.0 - GAP * float(COUNT - 1)) / float(COUNT), 1.0);
  float segH = max(uSize.y - PAD_Y * 2.0, 1.0);
  float cy = uSize.y * 0.5;

  float lit = clamp(uRpm, 0.0, 1.0) * float(COUNT);

  // Kedip shift point saat mendekati 100% atau saat CPU panas
  float isShiftPoint = smoothstep(13.8, 15.0, lit);
  float flashCycle = 0.5 + 0.5 * sin(uTime * 32.0);
  float blinkAmt = mix(1.0, 0.35 + 0.65 * flashCycle, max(isShiftPoint, smoothstep(0.4, 0.8, uHot)));

  // Bezel housing serat karbon luar
  float dHouse = sdBox2(px - vec2(uSize.x * 0.5, cy), vec2(uSize.x * 0.5 - 1.0, uSize.y * 0.5 - 1.0), 3.0);
  float houseMask = smoothstep(0.8, -0.8, dHouse);
  float houseInner = smoothstep(-1.5, 0.0, dHouse);

  vec3 acc = mix(CARBON * 0.8, CARBON * 1.5, houseInner) * houseMask;
  float alpha = houseMask * 0.55;

  for (int i = 0; i < COUNT; i++) {
    float fi = float(i);
    float cx = PAD_X + segW * 0.5 + fi * (segW + GAP);
    vec2 q = px - vec2(cx, cy);
    float d = sdBox2(q, vec2(segW * 0.5, segH * 0.5), RADIUS);

    float cov = smoothstep(0.8, -0.8, d);

    // Tata warna resmi F1 Ferrari (SF-24 steering wheel):
    // 5 Hijau -> 5 Merah -> 5 Biru Elektrik
    vec3 base = fi < 5.0
      ? vec3(0.000, 0.950, 0.420)     // Hijau F1
      : (fi < 10.0
         ? ROSSO                       // Merah Scuderia
         : vec3(0.200, 0.550, 1.000)); // Biru Elektrik Shift Point

    float on = clamp(lit - fi, 0.0, 1.0);

    // Di shift limit, semua LED yang menyala ikut berkedip cepat
    if (fi >= 10.0 || isShiftPoint > 0.5)
      on *= blinkAmt;

    // Lensa kristal: inti terang + bezel reflektor internal
    float core = smoothstep(segH * 0.35, 0.0, length(q));
    float rimBevel = smoothstep(-RADIUS - 1.0, -0.2, d);
    float glow = exp(-max(d, 0.0) * 1.4) * 0.35;

    vec3 unlit = mix(CARBON * 1.8, base, 0.08);
    vec3 litCol = base * (0.50 + 0.90 * rimBevel) + CREAM * core * 0.65;
    vec3 c = mix(unlit, litCol, on);
    c += base * glow * (0.15 + 0.85 * on);

    acc += c * cov;
    alpha += cov * (0.65 + 0.35 * on);
  }

  alpha = clamp(alpha, 0.0, 1.0);
  vec3 col = acc / max(alpha, 1e-4);

  cogl_color_out = vec4(col, alpha);
`;

export const revstrip = {
  id: 'revstrip',
  uniforms: [
    'uTime', 'uSize', 'uEnergy', 'uPulse', 'uTilt', 'uPixelRatio',
    'uRpm', 'uHot',
  ],
  declarations: DECLS + SDF + UNIFORMS,
  body: BODY,
};
