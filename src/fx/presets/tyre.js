// noir-island — Ban 3D.
//
// Satu roda, bukan empat: slot di kartu telemetri hanya 40 px, dan empat roda
// sebesar itu berubah jadi empat titik yang tidak terbaca sebagai apa pun.
// Roda ini diputar oleh inti CPU yang paling sibuk — satu inti yang mentok
// itulah yang benar-benar menaikkan suhu paket, jadi itu yang perlu terlihat.
//
// Warnanya compound sungguhan: dingin biru, optimal hijau, panas merah —
// diambil dari suhu sensor, bukan dari hiasan.
//
// Putaran diintegrasikan di JS (Stage.onFrame), bukan di GLSL. Kalau sudut
// dihitung sebagai uTime * kecepatan, setiap kali kecepatannya berubah sudutnya
// melompat jauh karena uTime terus membesar; di rig itu terlihat sebagai roda
// yang berkedip ke posisi lain.

import {DECLS} from '../glsl/common.js';
import {PRIMS, LIGHTING} from '../glsl/sdf.js';

const UNIFORMS = `
uniform float uSpin;   // radian, diintegrasikan di JS
uniform float uLoad;   // 0..1 beban inti tersibuk
uniform float uTemp;   // derajat Celsius dari sensor (atau estimasi)
`;

const SCENE = `
// p (dunia) -> ruang roda. Urutannya kebalikan dari transformasi objek:
// roda diputar pada porosnya sendiri (z), lalu dimiringkan ke kamera. Kalau
// putarannya diterapkan setelah kemiringan, rodanya berguling keluar bidang,
// bukan berputar di tempat.
vec3 wheelSpace(vec3 p) {
  vec3 q = p;
  q.xz = rot2(-0.62) * q.xz;   // yaw: roda terlihat 3/4, bukan donat simetris
  q.yz = rot2(-0.34) * q.yz;   // camber: sedikit miring ke atas
  q.xy = rot2(uSpin) * q.xy;   // putaran pada poros
  return q;
}

float sdWheel(vec3 p) {
  vec3 q = wheelSpace(p);
  float R = 0.74;
  float r = 0.30;

  float ang = atan(q.y, q.x);
  float d = length(vec2(length(q.xy) - R, q.z)) - r;

  // Alur tapak melintang. Ini satu-satunya alasan putaran roda terlihat:
  // torus mulus yang berputar tidak mengubah satu piksel pun.
  float groove = smoothstep(0.25, 0.90, abs(sin(ang * 9.0 + q.z * 1.5)));
  d += groove * 0.032;

  // Pelek: piringan tipis di dalam ban.
  float hub = max(length(q.xy) - 0.47, abs(q.z) - 0.085);
  return min(d, hub);
}

float sdScene(vec3 p) {
  return sdWheel(p);
}

// Compound dari suhu nyata. Ambangnya sama dengan kelas CSS lama supaya angka
// di layar dan warna roda tidak pernah bercerita berbeda.
vec3 compound(float t) {
  vec3 cold = vec3(0.000, 0.706, 0.847);
  vec3 opt = vec3(0.000, 0.902, 0.463);
  if (t < 62.0)
    return mix(cold, opt, smoothstep(38.0, 58.0, t));
  return mix(opt, ROSSO, smoothstep(72.0, 95.0, t));
}
`;

const BODY = `
  // Origin tekstur offscreen ada di BAWAH: tanpa pembalikan ini rodanya
  // tergambar terbalik dan tapaknya muncul di sisi yang salah.
  vec2 uv = vec2(ICOORD.x, 1.0 - ICOORD.y);
  vec2 p = (uv - 0.5) * 2.0;

  vec3 ro = vec3(0.0, 0.0, 3.2);
  vec3 rd = normalize(vec3(p * 0.62, -1.6));

  float t = 0.0;
  float hit = 0.0;
  // minD dipakai sebagai halo: ban hitam di atas kartu hitam akan kehilangan
  // siluetnya tanpa ini.
  float minD = 1e5;
  for (int i = 0; i < 40; i++) {
    float d = sdScene(ro + rd * t);
    minD = min(minD, d);
    if (d < 0.0015) { hit = 1.0; break; }
    t += d * 0.90;
    if (t > 5.0) break;
  }

  vec3 comp = compound(uTemp);
  vec4 outColor = vec4(0.0);

  if (hit > 0.5) {
    vec3 pos = ro + rd * t;
    vec3 q = wheelSpace(pos);
    vec3 n = sdfNormal(pos, 0.004);
    vec3 key = normalize(vec3(-0.45, 0.72, 0.62));

    float dif = max(dot(n, key), 0.0);
    float rim = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);

    // Pita compound di dinding samping. Di ban sungguhan warnanya di sini,
    // bukan di telapak — jadi warnanya tetap terbaca walau roda berputar.
    float rr = length(q.xy);
    float band = smoothstep(0.68, 0.62, rr) * smoothstep(0.50, 0.55, rr)
               * smoothstep(0.09, 0.15, abs(q.z));
    vec3 base = mix(CARBON * 2.4, comp, band * 0.9);

    vec3 col = base * (0.32 + 0.88 * dif);
    col += CREAM * rim * 0.16;

    // Telapak memanas: glow tipis mengikuti beban dan suhu.
    float heat = clamp((uTemp - 68.0) / 28.0, 0.0, 1.0);
    col += comp * (0.10 + 0.30 * heat) * smoothstep(0.28, 0.0, abs(q.z)) * uLoad;
    col += comp * 0.25 * heat * rim;

    outColor = vec4(tonemap(col), 1.0);
  } else {
    float halo = exp(-minD * 9.0) * 0.12;
    outColor = vec4(comp * halo, halo);
  }

  cogl_color_out = outColor;
`;

export const tyre = {
  id: 'tyre',
  uniforms: [
    'uTime', 'uSize', 'uEnergy', 'uPulse', 'uTilt', 'uPixelRatio',
    'uSpin', 'uLoad', 'uTemp',
  ],
  declarations: DECLS + PRIMS + UNIFORMS + SCENE + LIGHTING,
  body: BODY,
};
