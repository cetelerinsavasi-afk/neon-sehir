// =============================================================================
// v239 — organik şehirde mekânların YENİ DIŞ CEPHELERİ (prototip v8 · buildings5 / buildGlassOffice).
// Oyunun mekân kurucusu (world/venues.js) kabuğu (duvarlar, kapı, çarpışma), iç mekânı ve oynanış parçalarını
// (ATM, stüdyo, spor üst katı…) yine kendisi kurar; burada sadece süsler çizilir: lot.skin = { shell, floor, deco }.
// ctx: { P (base, high, low[ön, sağ, arka, sol]), BW, BD, RZ, FZ (ön yüz z), DX (kapı x), LOWH, extH, w, d }
// Parça kuralı: ön cephe 0–LOWH → low[0], yanlar low[1] (+x) / low[3] (−x), arka low[2], LOWH üstü → high
// (içerideyken gizlenir), binadan ayrı zemin süsleri → base.
// =============================================================================
import * as THREE from 'three';
import { M } from '../kit.js';
import { buildVehicle } from '../vehicles.js';
import { glassMat, clearGlass } from './textures3.js';
import { glow, sign, colonnade, windowsRow, pointedArch } from './buildings5.js';

const PI = Math.PI;
const boxExt = (mat) => (kit, w, h, d, x, y, z) => kit.box(w, h, d, mat, x, y, z);
const paintExt = (key, tint) => (kit, w, h, d, x, y, z) => kit.wallBox(key, w, h, d, x, y, z, { tint });
// [a, b] aralığını kapı boşluğu [c0, c1] dışında kalan parçalara böler
const around = (a, b, c0, c1) => [[a, Math.min(b, c0)], [Math.max(a, c1), b]].filter(([p, q]) => q - p > 0.3);
// bina tabanında taş kaide şeritleri (zemini kaplamaz: içeride dize gelmesin) — önde kapı boşluğu
function plinth(c, h, mat, gap = 1.2) {
  const { P, BW, BD, RZ, FZ, DX } = c;
  P.base.box(BW + 0.3, h, 0.15, mat, 0, 0, RZ - BD / 2 - 0.08, { cast: false });
  for (const sx of [-1, 1]) P.base.box(0.15, h, BD + 0.3, mat, sx * (BW / 2 + 0.08), 0, RZ, { cast: false });
  around(-BW / 2 - 0.15, BW / 2 + 0.15, DX - gap, DX + gap).forEach(([a, b]) => P.base.box(b - a, h, 0.15, mat, (a + b) / 2, 0, FZ + 0.08, { cast: false }));
}

// ---------------------------------------------------------------- CAMİİ (klasik Osmanlı, açık krem)
const CREAM = '#fbf3e2';
function camiiDeco(c) {
  const { P, BW: SW, BD: SD, RZ: hz, FZ, DX, LOWH, extH: WH } = c;
  const stone = M('#ece3d1', 0.8);
  const stoneD = M('#d9ceb8', 0.85);
  const lead = M('#8a96a2', 0.45, 0.55);
  const gold = M('#d9a93c', 0.25, 0.9);
  const glassW = glassMat('#4f6a80', 0.9);
  const hi = P.high;
  plinth(c, 0.6, stoneD, 1.1);
  hi.box(SW + 0.5, 0.35, SD + 0.5, stoneD, 0, WH, hz); // saçak silmesi
  const win = (kit, x, y, z, ry, ww, hh) => {
    const nx = Math.sin(ry);
    const nz = Math.cos(ry);
    kit.mesh(pointedArch(ww + 0.3, hh + 0.15), stoneD, x + nx * 0.03, y - 0.15, z + nz * 0.03, ry, { cast: false });
    kit.mesh(pointedArch(ww, hh), glassW, x + nx * 0.05, y, z + nz * 0.05, ry, { cast: false });
    kit.box(ww + 0.35, 0.08, 0.2, stoneD, x + nx * 0.1, y - 0.2, z + nz * 0.1, { ry, cast: false });
  };
  // pencereler: dört cephe, iki sıra (alt sıra kendi duvarının parçasında, üst sıra yüksekte)
  [[0, SD / 2, 0, SW, 0], [0, -SD / 2, PI, SW, 2], [SW / 2, 0, PI / 2, SD, 1], [-SW / 2, 0, -PI / 2, SD, 3]].forEach(([ox, oz, ry, L, k]) => {
    for (let i = 0; i < 4; i++) {
      const t = -L / 2 + 2.3 + i * ((L - 4.6) / 3);
      const x = ox + Math.cos(ry) * t;
      const z = hz + oz - Math.sin(ry) * t;
      if (ry === 0 && Math.abs(x - DX) < 2.5) continue; // taç kapının yeri
      win(P.low[k], x, 1.5, z, ry, 1.0, 1.9);
      win(hi, x, Math.max(LOWH + 0.6, 5.0), z, ry, 0.85, 1.4);
    }
  });
  // sekizgen geçiş + kasnak (16 küçük pencere) + ana kubbe + alem
  const KR = SD * 0.38;
  hi.cyl(KR + 0.4, KR + 0.6, 1.2, stone, 0, WH + 0.35, hz, 8);
  hi.cyl(KR, KR, 2.0, stone, 0, WH + 1.55, hz, 32);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * PI * 2;
    win(hi, Math.cos(a) * (KR + 0.01), WH + 1.85, hz + Math.sin(a) * (KR + 0.01), -a + PI / 2, 0.45, 0.8);
  }
  const dome = hi.mesh(new THREE.SphereGeometry(KR + 0.1, 40, 18, 0, PI * 2, 0, PI / 2), lead, 0, WH + 3.55, hz);
  dome.scale.y = 1.12;
  const top = WH + 3.55 + (KR + 0.1) * 1.12;
  hi.cyl(0.12, 0.16, 1.0, gold, 0, top, hz, 8);
  hi.mesh(new THREE.SphereGeometry(0.22, 12, 8), gold, 0, top + 1.2, hz);
  hi.mesh(new THREE.TorusGeometry(0.28, 0.05, 6, 16, PI * 1.3), gold, 0, top + 1.7, hz, 0, { cast: false });
  // ağırlık kuleleri
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * (SW / 2 - 0.8);
      const z = hz + sz * (SD / 2 - 0.8);
      hi.cyl(0.75, 0.8, 1.8, stone, x, WH + 0.35, z, 8);
      hi.mesh(new THREE.SphereGeometry(0.75, 12, 6, 0, PI * 2, 0, PI / 2), lead, x, WH + 2.15, z);
      hi.cyl(0.03, 0.04, 0.6, gold, x, WH + 2.85, z, 6);
    }
  }
  // son cemaat yeri: düz damlı revak, 6 sütun (kapının önü açık), üstünde 5 küçük kubbe
  const RD0 = 4.6;
  const rz = FZ + RD0 / 2;
  hi.box(SW, 0.5, RD0, stone, 0, 4.6, rz);
  hi.box(SW + 0.2, 0.3, RD0 + 0.2, stoneD, 0, 5.1, rz);
  colonnade(P.low[0], -SW / 2 + 0.5, SW / 2 - 0.5, FZ + RD0 - 0.35, 6, 4.6, 0.28, stoneD);
  for (let i = 0; i < 5; i++) {
    const x = -SW / 2 + 0.5 + ((SW - 1.0) * (i + 0.5)) / 5;
    hi.cyl(1.25, 1.3, 0.45, stone, x, 5.4, rz, 12);
    hi.mesh(new THREE.SphereGeometry(1.25, 16, 8, 0, PI * 2, 0, PI / 2), lead, x, 5.85, rz);
  }
  // taç kapı: çıkıntılı taş çerçeve (kapı boşluğu açık) + kapının üstünde sivri kemer
  const f = P.low[0];
  for (const sx of [-1, 1]) f.box(1.1, 7.2, 0.5, stoneD, DX + sx * 1.6, 0, FZ + 0.25);
  f.box(2.2, 7.2 - 2.4, 0.5, stoneD, DX, 2.4, FZ + 0.25);
  f.mesh(pointedArch(1.9, 0.01), M('#8a7a62', 0.85), DX, 2.42, FZ + 0.51, 0, { cast: false });
  f.mesh(pointedArch(2.5, 0.6), M('#c9bca2', 0.85), DX, 2.35, FZ + 0.505, 0, { cast: false });
  // minareler: önde iki köşe, kare kaide → 12 köşe gövde → iki şerefe → kurşun külah → alem
  const b = P.base;
  for (const sx of [-1, 1]) {
    const mx = sx * (SW / 2 + 1.3);
    const mz = FZ - 1.2;
    b.box(2.4, 5, 2.4, stone, mx, 0, mz);
    b.cyl(0.95, 1.2, 1.0, stoneD, mx, 5, mz, 12);
    b.cyl(0.78, 0.82, 18, stone, mx, 6, mz, 12);
    for (const sh of [16, 22]) {
      b.cyl(1.3, 0.8, 0.7, stoneD, mx, sh, mz, 16);
      b.cyl(1.32, 1.32, 0.08, stoneD, mx, sh + 0.7, mz, 16);
      b.cyl(1.3, 1.3, 0.85, M('#f6f1e6', 0.6), mx, sh + 0.78, mz, 16, { open: true });
    }
    b.cyl(0.66, 0.7, 3.0, stone, mx, 24, mz, 12);
    b.cyl(0.02, 0.8, 5.5, lead, mx, 27, mz, 12);
    b.cyl(0.035, 0.045, 1.1, gold, mx, 32.5, mz, 6);
    b.mesh(new THREE.SphereGeometry(0.14, 8, 6), gold, mx, 33.5, mz);
    b.solid(mx, mz, 1.2, 1.2);
    b.blocker(2.4, 33, 2.4, mx, 0, mz);
  }
  b.light(DX, 4.2, FZ + 3, '#ffcf7a', 8, 14);
}

// ---------------------------------------------------------------- GAZİNO (siyah gövde, altın kanatlar)
function casinoDeco(c) {
  const { P, BW, BD, RZ: bz, FZ, DX, LOWH, extH: H, w, d } = c;
  const gold = M('#c9a24a', 0.25, 0.85);
  const hi = P.high;
  const f = P.low[0];
  // cephe: koyu cam bantlar + altın dikey kanatlar (zemin katı kanatsız: giriş açık)
  for (let k = 0; k < 2; k++) hi.box(BW - 1, 3.2, 0.06, glassMat('#3a2f4a', 1.1), 0, 4.6 + k * 3.4, FZ + 0.03, { cast: false });
  for (let x = -BW / 2 + 0.4; x <= BW / 2 - 0.39; x += 1.6) hi.box(0.22, H - 4.2, 0.5, gold, x, 4.2, FZ + 0.25);
  hi.box(BW + 0.6, 0.6, BD + 0.6, gold, 0, H, bz);
  // ışıklı pano: ampul çerçeveli NEON CASINO
  hi.box(BW * 0.7, 2.2, 0.3, M('#1a0f22', 0.4), 0, 7.9, FZ + 0.65);
  sign(hi, 'cas_ad', 'NEON CASINO', 1.5, 0, 9.0, FZ + 0.82, 0, { color: '#ffd76a', glow: '#ff9a2a', li: 7, ld: 14, light: true });
  const bulb = glow('#fff1b0', 2.2);
  for (let x = -BW * 0.35 + 0.2; x <= BW * 0.35; x += 0.5) for (const yy of [7.0, 9.15]) hi.mesh(new THREE.SphereGeometry(0.07, 6, 5), bulb, x, yy, FZ + 0.82, 0, { cast: false });
  // zemin kat: koyu cam vitrin (kapı boşluğu açık) + kapı çevresinde altın çerçeve
  around(-BW / 2 + 0.5, BW / 2 - 0.5, DX - 1.25, DX + 1.25).forEach(([a, b]) => f.box(b - a, LOWH - 0.1, 0.06, glassMat('#4a3a2a', 0.9), (a + b) / 2, 0.1, FZ + 0.03, { cast: false }));
  for (const sx of [-1, 1]) f.box(0.25, 2.7, 0.2, gold, DX + sx * 1.12, 0, FZ + 0.1);
  f.box(2.5, 0.25, 0.2, gold, DX, 2.45, FZ + 0.1);
  // giriş: geniş altın saçak (ampullü), iki altın kolon
  f.box(10, 0.5, 5, gold, DX, 3.8, FZ + 2.5);
  for (let x = -4.5; x <= 4.5; x += 1) f.mesh(new THREE.SphereGeometry(0.09, 6, 5), bulb, DX + x, 3.78, FZ + 4.9, 0, { cast: false });
  for (const sx of [-1, 1]) {
    f.cyl(0.25, 0.25, 3.8, gold, DX + sx * 4.6, 0, FZ + 4.6, 16);
    P.base.solid(DX + sx * 4.6, FZ + 4.6, 0.25, 0.25);
  }
  P.base.item('stanchion', DX - 1.8, FZ + 2.6, 2, 0);
  P.base.item('stanchion', DX + 1.8, FZ + 2.6, 2, 0);
  // vale kürsüsü + iki palmiye
  P.base.box(0.8, 1.1, 0.5, gold, DX + 3.4, 0, Math.min(d / 2 - 2, FZ + 6));
  P.base.solid(DX + 3.4, Math.min(d / 2 - 2, FZ + 6), 0.4, 0.25);
  for (const sx of [-1, 1]) P.base.item('palm', sx * Math.min(BW / 2 - 1.5, w / 2 - 2), Math.min(d / 2 - 2, FZ + 7), 0, 0);
  P.base.pool(DX, FZ + 2.4, '#ffcf5a', 12, 0.16, 0.5);
  P.base.light(DX, 3.4, FZ + 2.5, '#ffd99a', 8, 14);
}

// ---------------------------------------------------------------- BELEDİYE (neoklasik + saat kulesi)
function belediyeDeco(c) {
  const { P, BW, BD, RZ: bz, FZ, DX, LOWH, extH: H, w, d } = c;
  const stone = M('#f2ead9', 0.8);
  const stoneD = M('#e2d6bf', 0.85);
  const roofM = M('#5d6670', 0.6, 0.3);
  const hi = P.high;
  plinth(c, 1.0, stoneD, 1.1);
  hi.box(BW + 0.8, 0.6, BD + 0.8, stoneD, 0, H, bz); // korniş
  hi.box(BW + 0.2, 0.9, BD + 0.2, stone, 0, H + 0.6, bz); // parapet
  // kanatlarda iki kat pencere (önde), yanlarda tek sıra
  for (const sx of [-1, 1]) {
    windowsRow(P.low[0], sx * 5.2, sx * (BW / 2 - 0.6), 3, 1.8, FZ + 0.06, 1.4, 2.6, 0);
    windowsRow(hi, sx * 5.2, sx * (BW / 2 - 0.6), 3, Math.max(6.2, LOWH + 1.2), FZ + 0.06, 1.4, 2.3, 0);
  }
  // revak: 6 sütun (kapının önü açık) + üçgen alınlık + yazı frizi. Revak zemini 30 cm, önünde 3 basamak
  const pz = FZ + 2.2;
  const stone2 = stoneD;
  P.base.box(12, 0.3, 4.4, stone2, 0, 0, pz - 0.2);
  [-5.6, -3.6, -1.6, 1.6, 3.6, 5.6].forEach((x) => {
    P.low[0].cyl(0.42 * 1.25, 0.42 * 1.3, 0.35, stone, x, 0.3, pz + 1.4, 16);
    P.low[0].cyl(0.42 * 0.92, 0.42, 8.1 - 0.7, stone, x, 0.65, pz + 1.4, 16);
    P.low[0].box(0.42 * 2.6, 0.35, 0.42 * 2.6, stone, x, 8.05, pz + 1.4);
    P.base.solid(x, pz + 1.4, 0.45, 0.45);
  });
  hi.box(12.4, 0.9, 4.6, stoneD, 0, 8.4, pz - 0.2);
  const ped = new THREE.Shape();
  ped.moveTo(-6.4, 0);
  ped.lineTo(6.4, 0);
  ped.lineTo(0, 2.6);
  ped.closePath();
  hi.mesh(new THREE.ExtrudeGeometry(ped, { depth: 4.6, bevelEnabled: false }), stone, 0, 9.3, pz - 2.5);
  hi.box(11.6, 0.8, 0.1, stoneD, 0, 8.45, pz + 2.12);
  sign(hi, 'bld_ad', 'NEON ŞEHİR BELEDİYESİ', 0.5, 0, 8.85, pz + 2.18, 0, { color: '#5a4a2a' });
  for (let i = 0; i < 3; i++) P.base.box(12 - i * 0.3, 0.1 * (3 - i), 0.5, stone2, 0, 0, pz + 2.25 + i * 0.5, { cast: false });
  // revak zemini + basamaklar yürüme yüksekliği (ayak taşa gömülmesin)
  P.base.height(0, pz + 1, 6.6, (lx, lz0) => {
    const z = pz + 1 + lz0;
    if (z < FZ) return null;
    const ax = Math.abs(lx);
    let y = 0;
    if (ax <= 6 && z <= pz + 2.0) y = 0.3;
    for (let i = 0; i < 3; i++) {
      const z0 = pz + 2.0 + i * 0.5;
      if (ax <= (12 - i * 0.3) / 2 && z >= z0 && z <= z0 + 0.5) y = Math.max(y, 0.1 * (3 - i));
    }
    return y > 0.14 ? y : null;
  });
  // saat kulesi (arka ortada yükselir): beyaz gövde, dört kadran, kurşun kubbe
  const tz = bz - 1;
  hi.wallBox('boya_beyaz', 5, 9, 5, 0, H + 1.5, tz, { tint: CREAM });
  hi.box(5.6, 0.5, 5.6, stoneD, 0, H + 10.5, tz);
  for (const [dx, dz, ry] of [[0, 2.55, 0], [0, -2.55, PI], [2.55, 0, PI / 2], [-2.55, 0, -PI / 2]]) {
    hi.mesh(new THREE.CircleGeometry(1.4, 32), M('#fbf8f0', 0.5), dx, H + 7.6, tz + dz, ry, { cast: false });
    hi.mesh(new THREE.RingGeometry(1.4, 1.6, 32), M('#3a3328', 0.5), dx * 1.002, H + 7.6, tz + dz * 1.002, ry, { cast: false });
    for (const [l, a] of [[1.0, 0.6], [0.7, 2.2]]) {
      const hand = hi.box(0.08, l, 0.03, M('#1d1f24', 0.5), dx * 1.004, H + 7.6, tz + dz * 1.004, { ry, center: true, cast: false });
      hand.geometry.translate(0, l / 2, 0);
      hand.rotation.set(0, ry, a);
    }
  }
  hi.mesh(new THREE.SphereGeometry(2.4, 24, 12, 0, PI * 2, 0, PI / 2), roofM, 0, H + 11, tz);
  hi.cyl(0.05, 0.05, 2.2, M('#c9a24a', 0.3, 0.8), 0, H + 13.3, tz, 6);
  // meydan: basamaklardan kaldırıma beyaz mermer yol (altın şeritli), bayraklar
  const zs = pz + 3.5;
  const ze = d / 2 - 0.15;
  if (ze - zs > 1.2) {
    const zm = (zs + ze) / 2;
    const walk = P.base.floor('mermer_beyaz', 6.4, ze - zs, 0, zm, 0.148, { offset: true });
    walk.renderOrder = 1;
    const gold = M('#c9a23a', 0.35, 0.6);
    for (const sx of [-1, 1]) P.base.box(0.14, 0.012, ze - zs, gold, sx * 3.27, 0.146, zm, { cast: false });
  }
  for (const sx of [-1, 1]) P.base.item('bayrak', sx * 8, Math.min(d / 2 - 1.5, pz + 4.5), 0, 0);
  P.base.item('streetlamp', -w / 2 + 1, d / 2 - 1.2, 0);
  P.base.item('streetlamp', w / 2 - 1, d / 2 - 1.2, 4);
  P.base.light(DX, 6, pz + 3, '#ffe3ae', 8, 16);
}

// ---------------------------------------------------------------- KARAKOL (modern polis merkezi)
function karakolDeco(c) {
  const { P, BW, BD, RZ: bz, FZ, DX, LOWH, extH: H, d } = c;
  const navy = M('#1d2f5a', 0.45, 0.3);
  const frame = M('#2e3134', 0.4, 0.5);
  const hi = P.high;
  const f = P.low[0];
  // lacivert kaplama bandı + mavi-kırmızı ışık şeridi
  hi.box(BW + 0.1, 1.3, BD + 0.1, navy, 0, H - 1.3, bz);
  hi.box(BW + 0.12, 0.12, BD + 0.12, glow('#2b7fff', 1.5), 0, H - 1.45, bz);
  hi.box(BW * 0.5 + 0.12, 0.12, 0.05, glow('#ff2a3a', 1.5), -BW / 4, H - 1.45, FZ + 0.08);
  hi.box(BW + 0.3, 0.25, BD + 0.3, M('#d5d9de', 0.6), 0, H, bz);
  sign(hi, 'krk_ad', 'POLİS', 0.95, 0, H - 0.62, FZ + 0.08, 0, { color: '#ffffff' });
  // bant pencereler: önde iki sıra (alt sıra kapıda açık), yanlarda iki sıra
  const band = (kit, a, b, y, z) => {
    kit.box(b - a, 1.6, 0.06, glassMat('#5f86a3'), (a + b) / 2, y, z, { cast: false });
    for (let x = a; x <= b + 0.01; x += 1.8) kit.box(0.07, 1.62, 0.08, frame, x, y, z + 0.02, { cast: false });
  };
  around(-BW / 2 + 0.6, BW / 2 - 0.6, DX - 1.6, DX + 1.6).forEach(([a, b]) => band(f, a, b, 1.2, FZ + 0.03));
  band(hi, -BW / 2 + 0.6, BW / 2 - 0.6, Math.max(4.4, LOWH + 0.5), FZ + 0.03);
  for (const [k, sx] of [[1, 1], [3, -1]]) {
    for (const [kit, y] of [[P.low[k], 1.2], [hi, Math.max(4.4, LOWH + 0.5)]]) {
      const g = kit.box(BD - 1.2, 1.6, 0.06, glassMat('#5f86a3'), sx * (BW / 2 + 0.03), y, bz, { ry: PI / 2, cast: false });
      void g;
    }
  }
  // giriş saçağı (kapının üstünde) + iki ayak + tabela, amblem
  f.box(7, 0.3, 3.2, navy, DX, 3.2, FZ + 1.6);
  for (const sx of [-1, 1]) {
    f.box(0.2, 3.2, 0.2, frame, DX + sx * 3.2, 0, FZ + 3.0);
    P.base.solid(DX + sx * 3.2, FZ + 3.0, 0.12, 0.12);
  }
  sign(f, 'krk_ad2', 'NEON ŞEHİR KARAKOLU', 0.34, DX, 3.35, FZ + 3.22, 0, { color: '#ffffff', bg: '#1d2f5a', opaque: true });
  hi.cyl(0.8, 0.8, 0.1, M('#d9a93c', 0.3, 0.8), -BW / 2 + 1.5, H - 3.3, FZ + 0.1, 24, { cast: false }).rotation.x = PI / 2;
  // bayraklar, otopark çizgileri, polis arabaları (oyundaki polis aracı modeli)
  for (const sx of [-1, 1]) P.base.item('bayrak', sx * (BW / 2 - 0.5), d / 2 - 1.3, 0, 0);
  const pz = Math.min(d / 2 - 3.2, FZ + 5.5);
  for (let i = 0; i < 4; i++) P.base.box(0.12, 0.02, 4.6, M('#f1ede2', 0.7), -BW / 2 + 1.2 + i * 2.8, 0.15, pz, { cast: false });
  for (const x of [-BW / 2 + 2.6, -BW / 2 + 5.4]) {
    const pv = buildVehicle(14);
    pv.root.position.set(x, 0.14, pz);
    pv.root.traverse((o) => o.isMesh && (o.castShadow = true));
    P.base.add(pv.root);
    P.base.solid(x, pz, (pv.halfW || 1) + 0.1, (pv.len || 4.5) / 2);
  }
  P.base.pool(DX, FZ + 2, '#3b6bff', 10, 0.16, 0.5);
}

// ---------------------------------------------------------------- İNTERNET KAFE (koyu gövde, iki kat cam cephe, neon)
function netkafeDeco(c) {
  const { P, BW, BD, RZ: bz, FZ, DX, LOWH, extH: H } = c;
  const dark = M('#1b1d24', 0.5, 0.3);
  const frame = M('#2a2d33', 0.4, 0.5);
  const hi = P.high;
  // yanlar ve arka koyu kaplama (cam kabuğun dışına)
  cladSides(c, dark);
  hi.box(BW + 0.2, 1.4, BD + 0.2, dark, 0, H - 1.4, bz);
  hi.box(BW + 0.3, 0.3, BD + 0.3, M('#14161b', 0.5), 0, H, bz);
  // üst kat: cam cephe arkasında oyun bilgisayarları (parlayan ekranlar) — sadece görüntü
  hi.box(BW - 0.4, 0.12, 4.2, M('#2a2d33', 0.5), 0, LOWH, FZ - 2.3);
  hi.box(BW - 0.4, H - 1.4 - LOWH, 0.1, dark, 0, LOWH, FZ - 4.4);
  hi.box(BW - 0.6, H - 1.5 - LOWH, 0.05, clearGlass(), 0, LOWH, FZ + 0.03, { cast: false });
  const desk = M('#14161b', 0.4, 0.4);
  const scr = glow('#4fd2ff', 1.2);
  const chair = M('#c8141e', 0.6);
  const fy = LOWH + 0.12;
  for (let x = -BW / 2 + 1.6; x < BW / 2 - 1; x += 1.6) {
    const z = FZ - 3.2;
    hi.box(1.4, 0.75, 0.7, desk, x, fy, z, { cast: false });
    hi.box(0.9, 0.5, 0.05, scr, x, fy + 0.95, z + 0.2, { ry: PI, cast: false });
    hi.box(0.5, 1.0, 0.5, chair, x, fy, z + 0.75, { cast: false });
  }
  hi.box(BW - 1, 0.04, 0.4, glow('#ffffff', 0.8), 0, H - 1.5, FZ - 2.4, { cast: false });
  for (let x = -BW / 2 + 0.3; x <= BW / 2 - 0.29; x += 2.2) hi.box(0.08, H - 1.5 - LOWH, 0.1, frame, x, LOWH, FZ + 0.06, { cast: false });
  // neon çizgiler + tabela
  hi.box(BW + 0.1, 0.1, 0.12, glow('#b04aff', 2), 0, H - 1.45, FZ + 0.12);
  hi.box(BW + 0.1, 0.1, 0.12, glow('#19e8ff', 2), 0, LOWH + 0.06, FZ + 0.12);
  for (const sx of [-1, 1]) P.low[0].box(0.1, H, 0.12, glow(sx < 0 ? '#b04aff' : '#19e8ff', 2), sx * (BW / 2 + 0.08), 0, FZ + 0.1);
  sign(hi, 'nk_ad', 'NEON NET CAFE', 0.85, 0, H - 0.7, FZ + 0.12, 0, { color: '#e9f6ff', glow: '#b04aff', li: 6, ld: 12, light: true });
  // kapı saçağı
  P.low[0].box(5, 0.25, 2.2, dark, DX, 2.9, FZ + 1.1);
  P.base.pool(DX, FZ + 1.5, '#b04aff', 12, 0.17, 0.5);
}
// cam kabuğun yanlarını ve arkasını opak panelle kapat (alt kısım ilgili duvarın parçasında, üstü yüksekte)
function cladSides(c, mat) {
  const { P, BW, BD, RZ: bz, LOWH, extH: H } = c;
  const o = 0.12;
  P.low[2].box(BW + 2 * o, LOWH, 0.1, mat, 0, 0, bz - BD / 2 - o);
  P.high.box(BW + 2 * o, H - LOWH, 0.1, mat, 0, LOWH, bz - BD / 2 - o);
  for (const [k, sx] of [[1, 1], [3, -1]]) {
    P.low[k].box(0.1, LOWH, BD + 2 * o, mat, sx * (BW / 2 + o), 0, bz);
    P.high.box(0.1, H - LOWH, BD + 2 * o, mat, sx * (BW / 2 + o), LOWH, bz);
  }
}

// ---------------------------------------------------------------- SPOR SALONU (koyu panel, yüksek cam cephe, turuncu çerçeve)
function sporDeco(c) {
  const { P, BW, BD, RZ: bz, FZ, LOWH, extH: H } = c;
  const panel = M('#3a3d42', 0.5, 0.4);
  const orange = M('#ff6a1a', 0.5);
  const hi = P.high;
  cladSides(c, panel);
  hi.box(BW + 0.6, 0.6, BD + 0.6, M('#1a1d24', 0.5, 0.3), 0, H, bz);
  // turuncu çerçeve: üst kuşak + iki yan ayak
  hi.box(BW + 0.4, 0.5, 0.3, orange, 0, H - 1.0, FZ + 0.14);
  for (const sx of [-1, 1]) P.low[0].box(0.45, H + 0.6, 0.35, orange, sx * (BW / 2 + 0.1), 0, FZ + 0.1);
  hi.box(BW + 0.52, 0.08, 0.08, glow('#5ad8ff', 2.4), 0, LOWH + 0.4, FZ + 0.27, { cast: false });
  sign(hi, 'gym_ad', 'NEON GYM', 0.8, -BW / 4, H - 0.45, FZ + 0.32, 0, { color: '#ffffff', glow: '#ff6a1a', li: 6, ld: 12, light: true });
  sign(hi, 'gym_ad2', 'SPOR SALONU · 7/24', 0.36, BW / 4, H - 0.45, FZ + 0.32, 0, { color: '#ffd8c0' });
  sign(hi, 'spor_kat2', '2. KAT · HAVUZ & SPA', 0.45, BW / 4, LOWH + 1.0, FZ + 0.2, 0, { color: '#06202a', bg: '#5ad8ff', light: false });
  for (let i = 0; i < 3; i++) hi.box(5, 0.06, 0.4, glow('#e9fbff', 2.5), -6 + i * 6, H - 0.1, bz, { cast: false });
  P.base.pool(0, FZ + 1.5, '#ff9a5a', 14, 0.17, 0.4);
}

// ---------------------------------------------------------------- CAM OFİS KULESİ (banka / haber ajansı)
// Lobi oyundaki oda (kabuk), üstünde kat kat cam bantlı kule; çatısında durulabilir.
function officeDeco(c, { name, sub, color, floors, extra, seed }) {
  const { P, BW, BD, RZ: bz, FZ, DX, LOWH, extH: GH, d } = c;
  const FH = 3.6;
  const H = GH + floors * FH;
  const tints = ['#5f86a3', '#6a8fa0', '#557a92'];
  const glass = glassMat(tints[seed % 3], 1.1);
  const spand = M(['#2a2f36', '#3a4048', '#262b31'][seed % 3], 0.4, 0.5);
  const mul = M(['#c9ced4', '#9aa2ab', '#2a2d33'][(seed + 1) % 3], 0.3, 0.8);
  const hi = P.high;
  const BWd = BW;
  const BDd = BD;
  // gövde (koyu çekirdek) + çatısında durulur
  hi.box(BWd - 0.3, H - GH, BDd - 0.3, spand, 0, GH, bz, { receive: false });
  const tb = hi.blocker(BWd, H - GH, BDd, 0, GH, bz);
  tb.userData.roofOk = true;
  const faces = [[0, FZ, BWd, 0], [0, bz - BDd / 2, BWd, PI], [BWd / 2, bz, BDd, PI / 2], [-BWd / 2, bz, BDd, -PI / 2]];
  faces.forEach(([x, z, L, ry]) => {
    for (let k = 0; k < floors; k++) {
      const y = GH + k * FH;
      hi.box(L, FH - 0.55, 0.06, glass, x, y + 0.45, z, { ry, cast: false });
      hi.box(L + 0.02, 0.5, 0.08, spand, x, y - 0.05, z, { ry, cast: false });
    }
    const n = Math.round(L / 1.5);
    for (let i = 0; i <= n; i++) {
      const t = -L / 2 + (L / n) * i;
      const px = x + Math.cos(ry) * t;
      const pz = z - Math.sin(ry) * t;
      hi.box(0.08, H - GH, 0.14, mul, px + Math.sin(ry) * 0.05, GH, pz + Math.cos(ry) * 0.05, { ry, cast: false });
    }
  });
  // lobi: yüksek cam (alt kısım kapıda açık) + kayıtlar
  if (!c.vitrine) around(-BWd / 2 + 0.1, BWd / 2 - 0.1, DX - 1.35, DX + 1.35).forEach(([a, b]) => P.low[0].box(b - a, LOWH - 0.2, 0.06, glassMat('#7fa3b8', 0.9), (a + b) / 2, 0.1, FZ + 0.02, { cast: false }));
  hi.box(BWd - 0.2, GH - LOWH, 0.06, glassMat('#7fa3b8', 0.9), 0, LOWH, FZ + 0.02, { cast: false });
  for (let i = 0; i <= 8; i++) {
    const x = -BWd / 2 + 0.1 + (BWd - 0.2) * (i / 8);
    if (Math.abs(x - DX) < 1.5) continue;
    P.low[0].box(0.1, GH - 0.3, 0.12, mul, x, 0.1, FZ + 0.06, { cast: false });
  }
  // giriş saçağı (kapının üstünde) + tabela
  const cx = Math.max(-BWd / 2 + 4, Math.min(BWd / 2 - 4, DX));
  P.low[0].box(8, 0.3, 3.2, M('#e6e8ea', 0.4, 0.3), cx, 3.8, FZ + 1.6);
  for (const sx of [-1, 1]) {
    P.low[0].cyl(0.09, 0.09, 3.8, mul, cx + sx * 3.8, 0, FZ + 3.0, 10);
    P.base.solid(cx + sx * 3.8, FZ + 3.0, 0.1, 0.1);
  }
  P.low[0].sign(`ofis_${name}`, name, 0.75, cx, 4.35, FZ + 3.22, 0, { color: '#ffffff', bg: color, font: '900 110px Arial, sans-serif', light: false, opaque: true });
  if (sub) P.low[0].sign(`ofis_${name}_s`, sub, 0.32, cx, 3.55, FZ + 3.22, 0, { color: '#ffffff', font: '700 90px Arial, sans-serif', light: false });
  // çatı: taç + teknik oda + ışıklı ad
  const roofY = H;
  hi.box(BWd + 0.3, 0.9, BDd + 0.3, M('#d9dde2', 0.4, 0.4), 0, roofY, bz);
  hi.box(BWd * 0.5, 2.2, BDd * 0.45, spand, -BWd * 0.15, roofY + 0.9, bz - BDd * 0.1);
  hi.sign(`ofis_${name}_top`, name, 1.5, 0, roofY + 2.0, FZ + 0.25, 0, { color: '#ffffff', font: '900 120px Arial, sans-serif', glow: color, li: 6, ld: 14 });
  if (extra === 'ekran') {
    // haber ajansı: cephede büyük LED ekran + uydu çanakları + anten
    hi.box(BWd * 0.62, 4.2, 0.25, M('#0d0f12', 0.3), BWd * 0.12, GH + FH * 1.2, FZ + 0.2);
    hi.sign('haber_ekran', 'SON DAKİKA · NEON HABER 24', 0.7, BWd * 0.12, GH + FH * 1.2 + 2.1, FZ + 0.34, 0, { color: '#ffffff', bg: '#c8141e', font: '900 100px Arial, sans-serif', light: false, opaque: true });
    hi.sign('haber_ekran2', 'CANLI', 0.9, BWd * 0.12 - BWd * 0.2, GH + FH * 1.2 + 1.0, FZ + 0.34, 0, { color: '#ffffff', bg: '#c8141e', font: '900 110px Arial, sans-serif', light: false, opaque: true });
    hi.cyl(0.06, 0.1, 9, M('#c9ced4', 0.3, 0.8), BWd * 0.3, roofY + 0.9, bz, 8);
    hi.mesh(new THREE.SphereGeometry(0.2, 8, 6), glow('#ff2a3a', 3), BWd * 0.3, roofY + 10, bz, 0, { cast: false });
    for (const [dx, dz] of [[-BWd * 0.3, bz + 1], [-BWd * 0.3 + 2.4, bz + 1.2]]) {
      const dish = hi.mesh(new THREE.SphereGeometry(1.0, 16, 8, 0, PI * 2, 0, PI / 2.6), M('#f2f2f0', 0.4), dx, roofY + 1.6, dz, 0);
      dish.rotation.x = -1.1;
    }
  }
  P.base.item('planter', -BWd / 2 + 0.8, Math.min(d / 2 - 0.8, FZ + 6), 0);
  P.base.item('planter', BWd / 2 - 0.8, Math.min(d / 2 - 0.8, FZ + 6), 0);
  P.base.pool(DX, FZ + 2.2, color === '#c8141e' ? '#38d1ff' : '#5ad8ff', 10, 0.16, 0.45);
  P.base.light(DX, 4, FZ + 3, '#bfefff', 8, 14);
}

// ---------------------------------------------------------------- tablo
export const VENUE_SKINS = {
  camii: { floor: 'kaldirim', shell: { ext: paintExt('boya_beyaz', CREAM), extH: 8.5 }, deco: camiiDeco },
  casino: { floor: 'kaldirim', shell: { ext: boxExt(M('#141418', 0.3, 0.5)), extH: 11 }, deco: casinoDeco },
  belediye: { floor: 'kaldirim', shell: { ext: paintExt('boya_beyaz', CREAM), extH: 11 }, deco: belediyeDeco },
  karakol: { floor: 'kaldirim', shell: { ext: boxExt(M('#eef0f2', 0.6)), extH: 8 }, deco: karakolDeco },
  netkafe: { shell: { extH: 7.6 }, deco: netkafeDeco },
  spor: { floor: 'kaldirim', deco: (c) => sporDeco({ ...c, extH: 8.6 }) },
  banka: { floor: 'kaldirim', shell: { ext: boxExt(M('#2a2f36', 0.4, 0.5)), extH: 5 }, deco: (c) => officeDeco(c, { name: 'NEON BANK', sub: 'BANKA · ATM 7/24', color: '#1d4f9a', floors: 7, seed: 0 }) },
  haber: { floor: 'kaldirim', shell: { ext: boxExt(M('#262b31', 0.4, 0.5)), extH: 5 }, deco: (c) => officeDeco({ ...c, vitrine: true }, { name: 'NEON HABER', sub: 'HABER AJANSI', color: '#c8141e', floors: 8, extra: 'ekran', seed: 2 }) },
};
