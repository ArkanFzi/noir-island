// noir-island — mobil F1 untuk intro pill dan untuk transisi kartu.
//
// Bukan logo tim: siluetnya disusun dari primitif 2D (kapsul + elips) lalu
// diekstrusi, sama seperti kuda — satu berkas GLSL, nol aset, nol masalah merek.
//
// Dua pemakaian, satu geometri:
//   f1intro — 62x26 di slot jam pill. Mobil meluncur masuk dari kiri, parkir,
//             lalu jam kembali.
//   f1drive — 120x44, melintas di dalam kartu saat transisi antar-menu.
//             Ukurannya lebih besar dan roda berputar cepat; karena hanya
//             terlihat ~0,4 dtk sambil bergerak, yang dibaca mata memang
//             siluet + roda, bukan detail.
//
// Animasi seluruhnya fungsi dari uTime — Stage mereset uTime setiap kali
// objek ini dimunculkan, jadi keduanya selalu mulai dari nol tanpa state di JS.

import {DECLS} from '../glsl/common.js';
import {PRIMS, LIGHTING} from '../glsl/sdf.js';

const F1 = `
// Siluet mobil, hidung di kiri. Bounding box x -2.28..2.21, y -0.84..0.59.
// Semua bagian di-unikan dengan min(): setelah diekstrusi tidak ada sambungan
// yang terlihat.
float f1Body2(vec2 p) {
  float d = 1e5;
  // Hidung menurun ke arah sayap depan. Versi pertama memakai hidung mendatar
  // dan hasilnya terbaca sebagai papan, bukan moncong.
  d = min(d, sdSeg2(p, vec2(-2.05, -0.22), vec2(-1.40, 0.06), 0.105));
  d = min(d, sdSeg2(p, vec2(-1.40, 0.06), vec2(0.45, 0.18), 0.180));     // monokok
  d = min(d, sdSeg2(p, vec2(-0.10, -0.02), vec2(0.92, 0.04), 0.170));    // sidepod
  d = min(d, sdEll2(p - vec2(0.18, 0.36), vec2(0.30, 0.20)));            // airbox
  d = min(d, sdSeg2(p, vec2(0.34, 0.22), vec2(1.40, 0.10), 0.140));      // penutup mesin
  // Pylon: tanpa penghubung, sayap belakang mengambang dan siluetnya terbaca
  // sebagai dua benda terpisah. Versi pertama memakai 0.050 dan di layar
  // tinggal satu piksel — pylon-nya sekarang lebih tebal dari sayapnya.
  d = min(d, sdSeg2(p, vec2(1.60, 0.10), vec2(1.60, 0.54), 0.075));
  d = min(d, sdSeg2(p, vec2(1.38, 0.58), vec2(2.12, 0.58), 0.055));      // sayap belakang
  d = min(d, sdEll2(p - vec2(2.12, 0.44), vec2(0.080, 0.20)));           // endplate
  // Sayap depan dinaikkan sampai menyentuh ujung hidung. Sebelumnya jarak
  // 0.135 membuatnya terbaca sebagai tongkat hitam yang lepas dari mobil.
  d = min(d, sdSeg2(p, vec2(-1.80, -0.28), vec2(-1.80, -0.40), 0.055));  // pylon depan
  d = min(d, sdSeg2(p, vec2(-2.22, -0.40), vec2(-1.48, -0.38), 0.070));  // sayap depan
  d = min(d, sdEll2(p - vec2(-2.22, -0.28), vec2(0.055, 0.15)));         // endplate depan
  return d;
}

// Roda dipisah dari bodi karena harus lebih tebal: di ukuran 20 px, satu-
// satunya cara roda terbaca sebagai roda adalah tepinya menangkap cahaya
// sendiri, bukan menyatu dengan bodi.
float f1Wheel2(vec2 p) {
  return min(length(p - vec2(-1.20, -0.40)) - 0.42,
             length(p - vec2(1.12, -0.38)) - 0.46);
}
`;

const introScene = `
// Hidung masuk dari kiri lalu berhenti. Ease-out kubik, bukan linear: mobil
// yang melambat terbaca sebagai mengerem, yang linear terbaca sebagai geser.
float introEase() {
  // 0,55 dtk, bukan 0,75: island butuh ~0,5 dtk untuk bangun, jadi geser yang
  // terlalu panjang membuat mobil baru parkir tepat saat intro berakhir.
  float k = clamp(uTime / 0.55, 0.0, 1.0);
  return 1.0 - pow(1.0 - k, 3.0);
}
`;

const driveScene = `
// Di mode drive mobil tidak pernah masuk sendiri: yang menggerakkannya adalah
// translation_x aktor di island.js. Jadi offset-nya nol, ditambah sedikit
// pantulan supaya tidak terbaca sebagai stiker yang digeser.
float driveBounce() {
  return sin(uTime * 11.0) * 0.010;
}
`;

const SCENE = `
vec3 carTilt(vec3 p) {
  vec3 q = p;
  // Sedikit dilihat dari atas. Tanpa ini siluetnya terbaca sebagai stiker.
  q.yz = rot2(0.30) * q.yz;
  q.xz = rot2(0.10) * q.xz;
  return q;
}

// Pusat siluet ada di y = -0.126, jadi pergeserannya +0.126 supaya mobil
// benar-benar di tengah kotak, bukan menempel ke bawah.
vec2 carUV(vec3 p) {
  vec3 q = carTilt(p);
  return q.xy - vec2(__OFFX__, 0.126 + __OFFY__);
}

float sdScene(vec3 p) {
  vec3 q = carTilt(p);
  vec2 c = q.xy - vec2(__OFFX__, 0.126 + __OFFY__);
  float body = sdExtrude(f1Body2(c), q.z, 0.085);
  float wheels = sdExtrude(f1Wheel2(c), q.z, 0.155);
  return min(body, wheels);
}

float wheelSpin() {
  return __SPIN__;
}
`;

function makePreset({id, drive}) {
  const offX = drive ? '0.0' : 'mix(-4.2, 0.10, introEase())';
  const offY = drive ? 'driveBounce()' : '0.0';
  const spin = drive ? 'uTime * 34.0' : 'uTime * (7.0 + 16.0 * (1.0 - introEase()))';
  // replaceAll, bukan replace: __OFFX__/__OFFY__ muncul dua kali (carUV dan
  // sdScene). Dengan replace biasa kemunculan kedua tertinggal dan shader gagal
  // dikompilasi — rig sempat mencatat "`__OFFX__' undeclared".
  const scene = SCENE
    .replaceAll('__OFFX__', offX)
    .replaceAll('__OFFY__', offY)
    .replaceAll('__SPIN__', spin);

  const BODY = `
  // Origin tekstur offscreen ada di BAWAH: tanpa pembalikan ini mobilnya
  // tergambar roda di atas.
  vec2 uv = vec2(ICOORD.x, 1.0 - ICOORD.y);
  vec2 p = (uv - 0.5) * vec2(uSize.x / max(uSize.y, 1.0), 1.0) * 2.0;

  vec3 ro = vec3(0.0, 0.0, 3.2);
  vec3 rd = normalize(vec3(p * 0.50, -1.6));

  float t = 0.0;
  float hit = 0.0;
  float minD = 1e5;
  for (int i = 0; i < ${drive ? 40 : 48}; i++) {
    float d = sdScene(ro + rd * t);
    minD = min(minD, d);
    if (d < 0.0015) { hit = 1.0; break; }
    t += d * 0.85;
    if (t > 5.0) break;
  }

  vec4 outColor = vec4(0.0);
  if (hit > 0.5) {
    vec3 pos = ro + rd * t;
    vec2 c = carUV(pos);
    vec3 n = sdfNormal(pos, 0.004);
    vec3 key = normalize(vec3(-0.35, 0.72, 0.70));

    float dif = max(dot(n, key), 0.0);
    float rim = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);

    // Karbon untuk roda dan kedua sayap: dua bagian itu yang membuat siluetnya
    // terbaca sebagai mobil F1, bukan sebagai mobil biasa.
    float dWheel = f1Wheel2(c);
    float wheelMask = smoothstep(0.012, -0.012, dWheel);
    float dWing = min(sdSeg2(c, vec2(-2.22, -0.40), vec2(-1.48, -0.38), 0.070),
                      sdSeg2(c, vec2(1.38, 0.58), vec2(2.12, 0.58), 0.055));
    float wingMask = smoothstep(0.012, -0.012, dWing);

    vec3 base = mix(ROSSO, CARBON * 1.4, clamp(wheelMask + wingMask, 0.0, 1.0));

    // Ambient 0.55, bukan 0.42: di dalam kartu yang latarnya hitam, rosso
    // dengan ambient rendah terbaca cokelat. Rim ikut dinaikkan supaya tepi
    // bodi tetap terpisah dari latar.
    vec3 col = base * (0.55 + 1.05 * dif);
    col += CREAM * rim * 0.28;

    // Kokpit: satu bercak gelap di atas monokok. Tanpa ini bodi terbaca
    // sebagai balok merah tanpa arah.
    float cockpit = sdEll2(c - vec2(0.30, 0.30), vec2(0.16, 0.10));
    col *= mix(1.0, 0.30, smoothstep(0.02, -0.02, cockpit) * (1.0 - wheelMask));

    // Roda: ban hampir hitam, lalu cincin pelek tipis dan lima lengan DI DALAM
    // cincin itu. Percobaan pertama mewarnai seluruh roda terang dan hasilnya
    // terbaca sebagai gear, bukan sebagai ban.
    if (wheelMask > 0.5) {
      vec2 wc = length(c - vec2(-1.20, -0.40)) < length(c - vec2(1.12, -0.38))
        ? vec2(-1.20, -0.40) : vec2(1.12, -0.38);
      float rw = wc.x < 0.0 ? 0.42 : 0.46;
      float rr = length(c - wc);
      float ang = atan(c.y - wc.y, c.x - wc.x) + wheelSpin();
      float ring = smoothstep(0.030, 0.0, abs(rr - rw * 0.58));
      float spokes = smoothstep(0.20, 0.80, abs(sin(ang * 2.5)))
        * smoothstep(rw * 0.56, rw * 0.28, rr);
      float hub = smoothstep(0.055, 0.015, rr);
      col = mix(col, CREAM * 0.62,
        clamp(ring * 0.85 + spokes * 0.55 + hub * 0.50, 0.0, 1.0));
    }

    outColor = vec4(tonemap(col), 1.0);
  } else {
    ${drive
    ? `// Bayangan kontak tipis di bawah mobil: tanpa ini mobil melayang di atas
    // kartu. Bukan halo merah — di dalam kartu glow terbaca sebagai noise.
    float sh = sdEll2(p - vec2(0.0, -0.66), vec2(1.55, 0.085));
    float sa = smoothstep(0.10, -0.10, sh) * 0.30;
    outColor = vec4(0.0, 0.0, 0.0, sa);`
    : `float halo = exp(-minD * 9.0) * 0.10;
    outColor = vec4(ROSSO * halo, halo);`}
  }

  cogl_color_out = outColor;
`;

  return {
    id,
    uniforms: ['uTime', 'uSize', 'uEnergy', 'uPulse', 'uTilt', 'uPixelRatio'],
    declarations: DECLS + PRIMS + F1
      + (drive ? driveScene : introScene) + scene + LIGHTING,
    body: BODY,
  };
}

export const f1intro = makePreset({id: 'f1intro', drive: false});
export const f1drive = makePreset({id: 'f1drive', drive: true});
