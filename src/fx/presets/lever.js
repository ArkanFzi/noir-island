// noir-island — Tuas persneling H-pattern, preset pertama bergradien analitik.
//
// Yang diuji objek ini bukan bentuknya, tapi jalurnya: normal permukaan
// datang dari turunan fungsi jarak itu sendiri (blok GRAD di glsl/sdf.js),
// bukan dari empat panggilan sdScene seperti sdfNormal(). Satu evaluasi per
// pixel yang kena objek, dan tidak ada epsilon yang harus dipilih — di kotak
// 40 px, epsilon normal yang salah membuat logam berbercak.
//
// Antialiasing tepinya juga jalur baru: fwidth() atas jarak terdekat sinar.
// Mesin shader shell ini ternyata kompiler desktop GL (GL_ES tidak terdefinisi,
// dibuktikan dengan #error), jadi turunan layar tersedia dan lebar pixel tidak
// perlu ditebak dari uSize lagi seperti di aaCover().
//
// Proporsi angka di bawah tidak dibuat di sini: cerminan CPU shader ini
// (march + gradien + coverage) dipakai untuk memastikan bentuknya terbaca di
// 40 px sebelum satu baris GLSL dijalankan — bola 10 px, batang 4 px, dasar
// 14 px, tinggi total 32 px dari 40.

import {DECLS} from '../glsl/common.js';
import {GRAD} from '../glsl/sdf.js';

// Angka disisipkan apa adanya ke GLSL, jadi semuanya ditulis dengan titik
// desimal: JS `1` menjadi `1` di GLSL dan integer di posisi float adalah error.
// Titik putar tuas: seluruh lengan miring mengelilingi ini, pelat konsol tidak.
const PIVOT_Y = -0.72;
const KN_Y = 1.20;      // bola tuas
const KN_R = 0.30;
const SH_Y = 0.55;      // batang: setengah tinggi = 0.55, jadi pangkalnya di 0
const SH_R = 0.115;
const BT_Y = 0.12;      // karet boot
const BT_R = 0.27;
const BT_RT = 0.13;
const PL_Y = -0.80;     // pelat konsol, dimiringkan supaya read sebagai elips
const PL_R = 0.38;
const PL_H = 0.05;
const PL_TILT = -0.70;
const K_ARM = 0.12;
const K_BOOT = 0.10;

const SCENE = `
// Sudut miring. uTilt adalah kanal yang disediakan Stage (di-smooth dengan
// tau 0.40 dan belum pernah diisi pemanggil hari ini — ia disiapkan untuk
// posisi gerbang, kalau nanti diputuskan tuasnya memang jadi penunjuk gigi).
// Sementara itu beban CPU yang menggerakkan tuas: satu-satunya nilai yang
// sudah nyata berubah tiap detik, dan geometri yang cuma tegak lurus tidak
// menguji jalur rotasi gradien sama sekali.
float leverAngle() {
  return uTilt + (uEnergy - 0.35) * 0.55;
}

// Bahan ditulis setiap kali sdgScene dievaluasi, jadi nilainya hanya berarti
// untuk panggilan yang BARU dipakai. Keduanya dibaca tepat setelah evaluasi
// yang sama yang hasilnya dipakai sebagai permukaan — selama urutan itu dijaga,
// tidak ada state silang antar pixel karena GLSL menjalankan satu pixel per
// invocasi.
float noirMat;
float noirRim;

// Tuas dalam ruang lokal: (0,0,0) = titik putar, +y = tuas tegak.
vec3 leverSpace(vec3 p) {
  vec3 q = p - vec3(0.0, ${PIVOT_Y}, 0.0);
  q.xy = rot2(leverAngle()) * q.xy;
  return q;
}

// Gradien ikut dibawa kembali ke ruang layar. Rotasi adalah transformasi
// orthogonal, jadi turunan terhadap posisi ikut dibalik dengan transpose-nya
// (rot2(-a)) dan panjangnya tetap satuan. Bidang back-rotate harus sama dengan
// bidang leverSpace(): tuas miring di (x,y), jadi gradien diputar di (x,y).
vec4 toScreen(vec4 g, float a) {
  vec4 r = g;
  r.xy = rot2(-a) * g.xy;
  return r;
}

vec4 plateOf(vec3 p) {
  vec3 q = p - vec3(0.0, ${PL_Y}, 0.02);
  q.yz = rot2(${PL_TILT}) * q.yz;
  vec4 w = sdgCappedCyl(q, ${PL_H}, ${PL_R});
  vec4 r = w;
  r.yz = rot2(${-PL_TILT}) * w.yz;
  noirRim = smoothstep(${PL_R} * 0.82, ${PL_R}, length(q.xz));
  return r;
}

vec4 sdgScene(vec3 p) {
  vec3 q = leverSpace(p);

  vec4 shaft = sdgCappedCyl(q - vec3(0.0, ${SH_Y}, 0.0), ${SH_Y}, ${SH_R});
  vec4 knob = sdgSphere(q, vec3(0.0, ${KN_Y}, 0.0), ${KN_R});
  vec4 boot = sdgTorus(q - vec3(0.0, ${BT_Y}, 0.0), ${BT_R}, ${BT_RT});

  float dn = min(min(shaft.x, knob.x), boot.x);
  noirMat = dn == knob.x ? 1.0 : (dn == shaft.x ? 2.0 : 3.0);

  vec4 arm = toScreen(sminG(sminG(shaft, knob, ${K_ARM}), boot, ${K_BOOT}),
                      leverAngle());
  vec4 pl = plateOf(p);

  // Karet ke logam menyatu (boot memang dibungkus batang), pelat ke semuanya
  // tegas: kedua bahan bertemu di sebuah garis, bukan di sebuah lereng.
  if (pl.x < arm.x) {
    noirMat = 4.0;
    return pl;
  }
  noirRim = 0.0;
  return arm;
}
`;

const BODY = `
  vec2 uv = vec2(ICOORD.x, 1.0 - ICOORD.y);
  vec2 p = (uv - 0.5) * 2.0;

  vec3 ro = vec3(0.0, 0.0, 3.2);
  vec3 rd = normalize(vec3(p * 0.60, -1.6));

  float t = 0.0;
  float tMin = 0.0;
  float md = 1e5;
  for (int i = 0; i < 48; i++) {
    float d = sdgScene(ro + rd * t).x;
    if (d < md) {
      md = d;
      tMin = t;
    }
    if (d < 0.0)
      break;
    t += d;
    if (t > 5.0)
      break;
  }

  // Lebar satu pixel diukur dari jarak terdekat sinar itu sendiri, jadi ia ikut
  // perspektif: tepi yang miring menjauhi kamera punya transisi lebih lebar
  // daripada tepi yang tegak lurus, dan itu justru yang benar. aaCover() yang
  // lama menebak 2/uSize.y dan membuat semua sisi datar sama tebal.
  float px = max(fwidth(md), 1e-5);
  float cov = clamp(0.5 - md / px, 0.0, 1.0);

  vec4 outColor = vec4(0.0);

  if (cov > 0.0) {
    // Satu evaluasi untuk normal + bahan. Padanan hematnya ada di sini:
    // sdfNormal() butuh empat panggilan sdScene untuk hasil yang sama.
    vec4 g = sdgScene(ro + rd * tMin);
    vec3 n = g.yzw;
    vec3 v = -rd;
    vec3 key = normalize(vec3(-0.45, 0.75, 0.60));
    vec3 fill = normalize(vec3(0.70, 0.10, 0.55));

    float dif = max(dot(n, key), 0.0);
    float dfl = max(dot(n, fill), 0.0);
    float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
    vec3 amb = envAmbient(n);
    vec3 col = vec3(0.0);

    if (noirMat < 1.5) {
      // Bola tuas: lapisan merah + clearcoat, bagian yang paling membaca
      // kurva cat mobil di objek sekecil ini.
      col = carPaintBRDF(n, v, key, ROSSO, 0.10) + amb * 0.55;
      col += CREAM * rim * 0.35;
      col += ROSSO * 0.30 * clamp(uEnergy + uPulse, 0.0, 1.0);
    } else if (noirMat < 2.5) {
      // Batang titanium gosok: lobe sempit satu, refleksi lingkungan lebar.
      vec3 F = fresnelSchlick(max(dot(n, v), 0.0), TITANIUM * 0.55);
      col = TITANIUM * (0.20 + 0.52 * dif + 0.20 * dfl) + amb * 0.50;
      col += F * pow(max(dot(n, normalize(key + v)), 0.0), 48.0) * 1.10;
    } else if (noirMat < 3.5) {
      // Karet boot: matte, spekularnya cuma sisa minyak di permukaan.
      col = CARBON * (0.32 + 0.70 * dif + 0.12 * dfl) + amb * 0.22;
      col += CREAM * rim * 0.10;
    } else {
      // Pelat konsol: karbon prepreg, bibir kuningan di tepi luarnya.
      col = CARBON * (0.30 + 0.60 * dif + 0.14 * dfl) + amb * 0.30;
      col = mix(col, OTTONE * (0.45 + 0.85 * dif), noirRim);
    }

    outColor = vec4(finish(col, uv * uSize), cov);
  }

  cogl_color_out = outColor;
`;

export const lever = {
  id: 'lever',
  uniforms: ['uSize', 'uEnergy', 'uPulse', 'uTilt'],
  declarations: DECLS + GRAD + SCENE,
  body: BODY,
};
