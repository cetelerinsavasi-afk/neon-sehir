// =============================================================================
// v6 — yeniden tasarlanan mekân binaları (sadece DIŞ görünüş; içleri yapılmaz): gazino, belediye, camii,
// karakol, internet kafe, spor salonu, stadyum. Tabelalar cephede (havada asılı tabela yok).
// Yerel eksen: parselin önü +z (giriş), sağ +x. Taban y = 0,14 (parsel döşemesi).
// =============================================================================
import * as THREE from 'three';
import { M } from '../kit.js';
import { glassMat, clearGlass } from './textures3.js';

const PI = Math.PI;
const Y = 0.14;
export const ROTORS = []; // döner kapılar (app.js döndürür)
export const glow = (c, k = 1.6) => M(c, 0.4, 0, { emissive: c, emissiveIntensity: k });
export const sign = (kit, key, text, h, x, y, z, ry, o = {}) => kit.sign(key, text, h, x, y, z, ry, { font: '900 110px Arial, sans-serif', light: false, ...o });
export function colonnade(kit, x0, x1, z, n, h, r, mat) {
  for (let i = 0; i < n; i++) {
    const x = x0 + ((x1 - x0) * i) / (n - 1);
    kit.cyl(r * 1.25, r * 1.3, 0.35, mat, x, Y, z, 16);
    kit.cyl(r * 0.92, r, h - 0.7, mat, x, Y + 0.35, z, 16);
    kit.box(r * 2.6, 0.35, r * 2.6, mat, x, Y + h - 0.35, z);
    kit.solid(x, z, r, r);
  }
}
export function windowsRow(kit, x0, x1, n, y, z, w, h, ry = 0, { arch = false, frame = '#f4efe6', tint = '#5f86a3' } = {}) {
  const gl = glassMat(tint), fr = M(frame, 0.6);
  for (let i = 0; i < n; i++) {
    const x = x0 + ((x1 - x0) * (i + 0.5)) / n;
    kit.box(w + 0.2, h + 0.2, 0.08, fr, x, y - 0.1, z, { ry, cast: false });
    kit.box(w, h, 0.1, gl, x, y, z, { ry, cast: false });
    if (arch) kit.mesh(new THREE.CylinderGeometry(w / 2 + 0.1, w / 2 + 0.1, 0.1, 16, 1, false, -PI / 2, PI), fr, x, y + h, z, 0, { rx: PI / 2, cast: false });
    kit.box(w + 0.4, 0.1, 0.25, fr, x, y - 0.2, z + 0.1, { ry, cast: false });
  }
}

// ---------------------------------------------------------------- GAZİNO (casino)
export function buildCasinoExt(kit, lot) {
  const { w, d } = lot;
  kit.floor('kaldirim', w, d, 0, 0, Y);
  const BW = w - 3, BD = d - 11, bz = -d / 2 + 1 + BD / 2, FZ = bz + BD / 2, H = 11;
  const black = M('#141418', 0.3, 0.5), gold = M('#c9a24a', 0.25, 0.85);
  kit.box(BW, H, BD, black, 0, Y, bz);
  kit.solid(0, bz, BW / 2, BD / 2);
  kit.blocker(BW, H, BD, 0, Y, bz);
  // cephe: koyu cam bantlar + altın dikey kanatlar
  for (let f = 0; f < 2; f++) kit.box(BW - 1, 3.2, 0.06, glassMat('#3a2f4a', 1.1), 0, Y + 4.6 + f * 3.4, FZ + 0.03, { cast: false });
  for (let x = -BW / 2 + 0.4; x <= BW / 2 - 0.39; x += 1.6) kit.box(0.22, H - 4.2, 0.5, gold, x, Y + 4.2, FZ + 0.25);
  kit.box(BW + 0.6, 0.6, BD + 0.6, gold, 0, Y + H, bz);
  // ışıklı pano (cephede): ampul çerçeveli NEON CASINO
  kit.box(BW * 0.7, 2.2, 0.3, M('#1a0f22', 0.4), 0, Y + 4.3 + 3.6, FZ + 0.65);
  sign(kit, 'cas_ad', 'NEON CASINO', 1.5, 0, Y + 4.3 + 4.7, FZ + 0.82, 0, { color: '#ffd76a', glow: '#ff9a2a', li: 7, ld: 14, light: true });
  const bulb = glow('#fff1b0', 2.2);
  for (let x = -BW * 0.35 + 0.2; x <= BW * 0.35; x += 0.5) for (const yy of [Y + 7.0, Y + 9.15]) kit.mesh(new THREE.SphereGeometry(0.07, 6, 5), bulb, x, yy, FZ + 0.82, 0, { cast: false });
  // giriş: geniş altın saçak, döner kapı izlenimi, kırmızı halı, kolonlar
  kit.box(10, 0.5, 5, gold, 0, Y + 3.8, FZ + 2.5);
  for (let x = -4.5; x <= 4.5; x += 1) kit.mesh(new THREE.SphereGeometry(0.09, 6, 5), bulb, x, Y + 3.78, FZ + 4.9, 0, { cast: false });
  for (const sx of [-1, 1]) {
    kit.cyl(0.25, 0.25, 3.8, gold, sx * 4.6, Y, FZ + 4.6, 16);
    kit.solid(sx * 4.6, FZ + 4.6, 0.25, 0.25);
  }
  kit.box(BW - 1, 3.6, 0.06, glassMat('#4a3a2a', 0.9), 0, Y + 0.1, FZ + 0.03, { cast: false });
  // döner kapı: altın taban + tavan davulu, iki yanda kavisli cam kabuk, ortada dönen 4 cam kanat
  {
    const z0 = FZ + 1.3, r = 1.55, h = 2.7;
    kit.cyl(r + 0.1, r + 0.1, 0.08, gold, 0, Y, z0, 32);
    kit.cyl(r + 0.15, r + 0.15, 0.45, gold, 0, Y + h, z0, 32);
    for (const s2 of [0, PI]) kit.mesh(new THREE.CylinderGeometry(r, r, h, 24, 1, true, s2 + PI / 2 - 0.85 + PI / 2, 1.7), glassMat('#b8c8d4', 0.7), 0, Y + h / 2, z0, 0, { cast: false });
    const rot = new THREE.Group();
    rot.position.set(0, Y, z0);
    rot.userData.keepLive = true;
    kit.add(rot);
    for (let k = 0; k < 4; k++) {
      const wing = new THREE.Group();
      wing.rotation.y = (k * PI) / 2;
      const gl = new THREE.Mesh(new THREE.BoxGeometry(r - 0.1, h - 0.1, 0.04), glassMat('#cfe0ec', 0.6));
      gl.position.set((r - 0.1) / 2, h / 2, 0);
      const fr = new THREE.Mesh(new THREE.BoxGeometry(0.06, h - 0.1, 0.07), gold);
      fr.position.set(r - 0.13, h / 2, 0);
      wing.add(gl, fr);
      rot.add(wing);
    }
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, h, 8), gold);
    axle.position.set(0, h / 2, 0);
    rot.add(axle);
    ROTORS.push(rot);
    for (const sx of [-1, 1]) kit.solid(sx * (r + 0.05), z0, 0.12, r * 0.7);
  }
  kit.floor('hali_bordo', 3, d / 2 - FZ - 0.2, 0, (FZ + d / 2) / 2, Y + 0.012);
  // vale kürsüsü + iki palmiye saksısı
  kit.box(0.8, 1.1, 0.5, gold, 3.4, Y, d / 2 - 2);
  for (const sx of [-1, 1]) kit.item('palm', sx * (BW / 2 - 1.5), d / 2 - 2, 0, 0, { y: Y });
}

// ---------------------------------------------------------------- BELEDİYE (neoklasik + saat kulesi)
export function buildBelediyeExt(kit, lot) {
  const { w, d } = lot;
  kit.floor('kaldirim', w, d, 0, 0, Y);
  const stone = M('#f2ead9', 0.8), stoneD = M('#e2d6bf', 0.85), roofM = M('#5d6670', 0.6, 0.3);
  const BW = w - 4, BD = d - 10, bz = -d / 2 + 1.5 + BD / 2, FZ = bz + BD / 2, H = 11;
  kit.wallBox('boya_beyaz', BW, H, BD, 0, Y, bz, { tint: '#fbf3e2' });
  kit.solid(0, bz, BW / 2, BD / 2);
  kit.blocker(BW, H, BD, 0, Y, bz);
  kit.box(BW + 0.4, 1.0, BD + 0.4, stoneD, 0, Y, bz); // kaide
  kit.box(BW + 0.8, 0.6, BD + 0.8, stoneD, 0, Y + H, bz); // korniş
  kit.box(BW + 0.2, 0.9, BD + 0.2, stone, 0, Y + H + 0.6, bz); // parapet
  // kanatlarda iki kat kemerli pencere
  for (const sx of [-1, 1]) {
    windowsRow(kit, sx * 5.2, sx * (BW / 2 - 0.6), 3, Y + 1.8, FZ + 0.06, 1.4, 2.6, 0);
    windowsRow(kit, sx * 5.2, sx * (BW / 2 - 0.6), 3, Y + 6.2, FZ + 0.06, 1.4, 2.3, 0);
  }
  // revak: 6 sütun + üçgen alınlık + yazı frizi
  const PZ = FZ + 3.2;
  kit.box(11.4, 0.5, 4.2, stoneD, 0, Y + 9.2, FZ + 2.0);
  colonnade(kit, -4.8, 4.8, PZ, 6, 9.2, 0.42, stone);
  const ped = new THREE.Shape();
  ped.moveTo(-6, 0);
  ped.lineTo(6, 0);
  ped.lineTo(0, 2.6);
  ped.closePath();
  const pg = new THREE.ExtrudeGeometry(ped, { depth: 4.2, bevelEnabled: false });
  pg.translate(0, 0, -4.2 / 2);
  kit.mesh(pg, stone, 0, Y + 9.7, FZ + 2.0);
  kit.box(11.6, 0.8, 0.1, stoneD, 0, Y + 8.4, PZ + 0.45);
  sign(kit, 'bld_ad', 'NEON ŞEHİR BELEDİYESİ', 0.5, 0, Y + 8.8, PZ + 0.52, 0, { color: '#5a4a2a' });
  // geniş merdiven
  for (let k = 0; k < 5; k++) kit.box(12 - k * 0.2, 0.2 * (k + 1), 1.0, stoneD, 0, Y, PZ + 4.0 - k * 0.8);
  kit.box(4, 3.4, 0.12, M('#5a3a24', 0.6), 0, Y + 1.0, FZ + 0.06); // ana kapı
  // saat kulesi (arka ortada yükselir)
  const tz = bz - 1;
  kit.wallBox('boya_beyaz', 5, 9, 5, 0, Y + H + 1.5, tz, { tint: '#fbf3e2' });
  kit.box(5.6, 0.5, 5.6, stoneD, 0, Y + H + 10.5, tz);
  for (const [dx, dz, ry] of [[0, 2.55, 0], [0, -2.55, PI], [2.55, 0, PI / 2], [-2.55, 0, -PI / 2]]) {
    const face = kit.mesh(new THREE.CircleGeometry(1.4, 32), M('#fbf8f0', 0.5), dx, Y + H + 7.6, tz + dz, ry, { cast: false });
    void face;
    kit.mesh(new THREE.RingGeometry(1.4, 1.6, 32), M('#3a3328', 0.5), dx * 1.002, Y + H + 7.6, tz + dz * 1.002, ry, { cast: false });
    for (const [l, a] of [[1.0, 0.6], [0.7, 2.2]]) {
      const hand = kit.box(0.08, l, 0.03, M('#1d1f24', 0.5), dx * 1.004, Y + H + 7.6, tz + dz * 1.004, { ry, center: true, cast: false });
      hand.geometry.translate(0, l / 2, 0);
      hand.rotation.set(0, ry, a);
    }
  }
  kit.mesh(new THREE.SphereGeometry(2.4, 24, 12, 0, PI * 2, 0, PI / 2), roofM, 0, Y + H + 11, tz);
  kit.cyl(0.05, 0.05, 2.2, M('#c9a24a', 0.3, 0.8), 0, Y + H + 13.3, tz, 6);
  // bayraklar
  for (const sx of [-1, 1]) kit.item('bayrak', sx * 8, d / 2 - 1.5, 0, 0, { y: Y });
}

// ---------------------------------------------------------------- CAMİİ (klasik Osmanlı, açık krem)
// Kare harim + sekizgen kasnak + ana kubbe, köşelerde ağırlık kuleleri, sivri kemerli pencereler (taş çerçeveli,
// duvardan birkaç cm önde → titreme yok), sütunlu 5 kubbeli son cemaat yeri, sivri kemerli taç kapı,
// iki şerefeli iki minare (kurşun külah + alem). Abdest yeri yok.
export function pointedArch(w, h) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h);
  s.quadraticCurveTo(w / 2, h + w * 0.55, 0, h + w * 0.75);
  s.quadraticCurveTo(-w / 2, h + w * 0.55, -w / 2, h);
  s.closePath();
  return new THREE.ShapeGeometry(s, 8);
}
export function buildCamiiExt(kit, lot) {
  const { w, d } = lot;
  kit.floor('kaldirim', w, d, 0, 0, Y); // önü kaldırım (çim değil)
  const CREAM = '#fbf3e2';
  const stone = M('#ece3d1', 0.8), stoneD = M('#d9ceb8', 0.85), lead = M('#8a96a2', 0.45, 0.55), gold = M('#d9a93c', 0.25, 0.9);
  const glassW = glassMat('#4f6a80', 0.9);
  // harim: oyundaki camii binasıyla birebir aynı ölçü ve yer (18,6 × 14,6 m, parsel merkezinin 5,2 m gerisi)
  const SW = 18.6, SD = 14.6, hz = -5.2, FZ = hz + SD / 2, WH = 8.5;
  const S = SD;
  kit.wallBox('boya_beyaz', SW, WH, SD, 0, Y, hz, { tint: CREAM });
  kit.solid(0, hz, SW / 2, SD / 2);
  kit.blocker(SW, WH, SD, 0, Y, hz);
  kit.box(SW + 0.3, 0.6, SD + 0.3, stoneD, 0, Y, hz); // kaide
  kit.box(SW + 0.5, 0.35, SD + 0.5, stoneD, 0, Y + WH, hz); // saçak silmesi
  // pencereler: dört cephe, iki sıra, sivri kemerli (çerçeve + cam, duvardan 3–5 cm önde)
  const win = (x, y, z, ry, ww, hh) => {
    const nx = Math.sin(ry), nz = Math.cos(ry);
    kit.mesh(pointedArch(ww + 0.3, hh + 0.15), stoneD, x + nx * 0.03, y - 0.15, z + nz * 0.03, ry, { cast: false });
    kit.mesh(pointedArch(ww, hh), glassW, x + nx * 0.05, y, z + nz * 0.05, ry, { cast: false });
    kit.box(ww + 0.35, 0.08, 0.2, stoneD, x + nx * 0.1, y - 0.2, z + nz * 0.1, { ry, cast: false });
  };
  for (const [ox, oz, ry, L] of [[0, SD / 2, 0, SW], [0, -SD / 2, PI, SW], [SW / 2, 0, PI / 2, SD], [-SW / 2, 0, -PI / 2, SD]]) {
    for (let i = 0; i < 4; i++) {
      const t = -L / 2 + 2.3 + i * ((L - 4.6) / 3);
      const x = ox + Math.cos(ry) * t, z = hz + oz - Math.sin(ry) * t;
      if (ry === 0 && Math.abs(t) < 2.5) continue; // taç kapının yeri
      win(x, Y + 1.5, z, ry, 1.0, 1.9);
      win(x, Y + 5.0, z, ry, 0.85, 1.4);
    }
  }
  // sekizgen geçiş + kasnak (16 küçük pencere) + ana kubbe + alem
  const KR = S * 0.38;
  kit.cyl(KR + 0.4, KR + 0.6, 1.2, stone, 0, Y + WH + 0.35, hz, 8);
  kit.cyl(KR, KR, 2.0, stone, 0, Y + WH + 1.55, hz, 32);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * PI * 2;
    const ry = -a + PI / 2;
    win(Math.cos(a) * (KR + 0.01), Y + WH + 1.85, hz + Math.sin(a) * (KR + 0.01), ry, 0.45, 0.8);
  }
  kit.box(0.01, 0.01, 0.01, stone, 0, 0, 0);
  const dome = kit.mesh(new THREE.SphereGeometry(KR + 0.1, 40, 18, 0, PI * 2, 0, PI / 2), lead, 0, Y + WH + 3.55, hz);
  dome.scale.y = 1.12;
  kit.cyl(0.12, 0.16, 1.0, gold, 0, Y + WH + 3.55 + (KR + 0.1) * 1.12, hz, 8);
  kit.mesh(new THREE.SphereGeometry(0.22, 12, 8), gold, 0, Y + WH + 4.75 + (KR + 0.1) * 1.12, hz);
  kit.mesh(new THREE.TorusGeometry(0.28, 0.05, 6, 16, PI * 1.3), gold, 0, Y + WH + 5.25 + (KR + 0.1) * 1.12, hz, 0, { cast: false });
  // ağırlık kuleleri (köşelerde sekizgen + küçük kubbe)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (SW / 2 - 0.8), z = hz + sz * (SD / 2 - 0.8);
    kit.cyl(0.75, 0.8, 1.8, stone, x, Y + WH + 0.35, z, 8);
    kit.mesh(new THREE.SphereGeometry(0.75, 12, 6, 0, PI * 2, 0, PI / 2), lead, x, Y + WH + 2.15, z);
    kit.cyl(0.03, 0.04, 0.6, gold, x, Y + WH + 2.85, z, 6);
  }
  // son cemaat yeri: düz damlı revak, 6 sütun, üstünde 5 küçük kubbe
  const RD0 = 4.6, rz = FZ + RD0 / 2;
  kit.box(SW, 0.5, RD0, stone, 0, Y + 4.6, rz);
  kit.box(SW + 0.2, 0.3, RD0 + 0.2, stoneD, 0, Y + 5.1, rz);
  colonnade(kit, -SW / 2 + 0.5, SW / 2 - 0.5, FZ + RD0 - 0.35, 6, 4.6, 0.28, stoneD);
  for (let i = 0; i < 5; i++) {
    const x = -SW / 2 + 0.5 + ((SW - 1.0) * (i + 0.5)) / 5;
    kit.cyl(1.25, 1.3, 0.45, stone, x, Y + 5.4, rz, 12);
    kit.mesh(new THREE.SphereGeometry(1.25, 16, 8, 0, PI * 2, 0, PI / 2), lead, x, Y + 5.85, rz);
  }
  // taç kapı: çıkıntılı çerçeve + sivri kemerli ahşap kapı
  kit.box(4.2, 7.2, 0.5, stoneD, 0, Y, FZ + 0.25);
  kit.mesh(pointedArch(2.0, 2.6), M('#5a3a24', 0.6), 0, Y + 0.1, FZ + 0.52, 0, { cast: false });
  kit.mesh(pointedArch(2.5, 3.0), M('#c9bca2', 0.85), 0, Y + 0.05, FZ + 0.51, 0, { cast: false });
  // minareler: önde iki köşe, kare kaide → 12 köşe gövde → iki şerefe → kurşun külah → alem
  for (const sx of [-1, 1]) {
    const mx = sx * (SW / 2 + 1.3), mz = FZ - 1.2;
    kit.box(2.4, 5, 2.4, stone, mx, Y, mz);
    kit.cyl(0.95, 1.2, 1.0, stoneD, mx, Y + 5, mz, 12);
    kit.cyl(0.78, 0.82, 18, stone, mx, Y + 6, mz, 12);
    for (const sh of [Y + 16, Y + 22]) {
      kit.cyl(1.3, 0.8, 0.7, stoneD, mx, sh, mz, 16); // şerefe altı (kademeli taş)
      kit.cyl(1.32, 1.32, 0.08, stoneD, mx, sh + 0.7, mz, 16);
      kit.cyl(1.3, 1.3, 0.85, M('#f6f1e6', 0.6), mx, sh + 0.78, mz, 16, { open: true }); // korkuluk
    }
    kit.cyl(0.66, 0.7, 3.0, stone, mx, Y + 24, mz, 12);
    kit.cyl(0.02, 0.8, 5.5, lead, mx, Y + 27, mz, 12);
    kit.cyl(0.035, 0.045, 1.1, gold, mx, Y + 32.5, mz, 6);
    kit.mesh(new THREE.SphereGeometry(0.14, 8, 6), gold, mx, Y + 33.5, mz);
    kit.solid(mx, mz, 1.2, 1.2);
  }
}

// ---------------------------------------------------------------- KARAKOL (modern polis merkezi)
export function buildKarakolExt(kit, lot) {
  const { w, d } = lot;
  kit.floor('kaldirim', w, d, 0, 0, Y);
  const white = M('#eef0f2', 0.6), navy = M('#1d2f5a', 0.45, 0.3), frame = M('#2e3134', 0.4, 0.5);
  const BW = w - 3, BD = d - 9, bz = -d / 2 + 1 + BD / 2, FZ = bz + BD / 2, H = 8;
  kit.box(BW, H, BD, white, 0, Y, bz);
  kit.solid(0, bz, BW / 2, BD / 2);
  kit.blocker(BW, H, BD, 0, Y, bz);
  // lacivert kaplama bandı + mavi-kırmızı ışık şeridi
  kit.box(BW + 0.1, 1.3, BD + 0.1, navy, 0, Y + H - 1.3, bz);
  kit.box(BW + 0.12, 0.12, BD + 0.12, glow('#2b7fff', 1.5), 0, Y + H - 1.45, bz);
  kit.box(BW * 0.5 + 0.12, 0.12, 0.05, glow('#ff2a3a', 1.5), -BW / 4, Y + H - 1.45, FZ + 0.08);
  sign(kit, 'krk_ad', 'POLİS', 0.95, 0, Y + H - 0.62, FZ + 0.08, 0, { color: '#ffffff' });
  sign(kit, 'krk_ad2', 'NEON ŞEHİR KARAKOLU', 0.34, 0, Y + 2.95, FZ + 1.62, 0, { color: '#ffffff', bg: '#1d2f5a', opaque: true });
  // bant pencereler
  for (const yy of [Y + 1.2, Y + 4.4]) {
    kit.box(BW - 1.2, 1.6, 0.06, glassMat('#5f86a3'), 0, yy, FZ + 0.03, { cast: false });
    for (let x = -BW / 2 + 0.6; x <= BW / 2 - 0.59; x += 1.8) kit.box(0.07, 1.62, 0.08, frame, x, yy, FZ + 0.05, { cast: false });
  }
  // giriş saçağı + amblem
  kit.box(7, 0.3, 3.2, navy, 0, Y + 3.2, FZ + 1.6);
  for (const sx of [-1, 1]) kit.box(0.2, 3.2, 0.2, frame, sx * 3.2, Y, FZ + 3.0);
  kit.cyl(0.8, 0.8, 0.1, M('#d9a93c', 0.3, 0.8), BW / 2 - 1.5, Y + H - 3.3, FZ + 0.1, 24, { cast: false }).rotation.x = PI / 2;
  kit.box(3, 2.5, 0.08, glassMat('#4d6a80'), 0, Y, FZ + 0.05, { cast: false });
  // bayraklar, güvenlik babaları, otopark çizgileri
  for (const sx of [-1, 1]) kit.item('bayrak', sx * (BW / 2 - 0.5), d / 2 - 1.3, 0, 0, { y: Y });
  for (let x = -BW / 2 + 1; x < BW / 2; x += 1.6) if (Math.abs(x) > 2.2) {
    kit.cyl(0.12, 0.12, 0.9, M('#3a3d44', 0.5, 0.4), x, Y, d / 2 - 0.5, 10);
    kit.solid(x, d / 2 - 0.5, 0.12, 0.12);
  }
  for (let i = 0; i < 5; i++) kit.box(0.12, 0.02, 4.6, M('#f1ede2', 0.7), -BW / 2 + 1.2 + i * 2.8, Y + 0.01, FZ + 5.5, { cast: false });
}

// ---------------------------------------------------------------- İNTERNET KAFE (modern, neon, içi görünen)
export function buildNetKafeExt(kit, lot) {
  const { w, d } = lot;
  kit.floor('kaldirim', w, d, 0, 0, Y);
  const dark = M('#1b1d24', 0.5, 0.3), frame = M('#2a2d33', 0.4, 0.5);
  const BW = w - 3, BD = d - 6, bz = -d / 2 + 1 + BD / 2, FZ = bz + BD / 2, H = 7.6;
  const SD = 8; // vitrin arkası (içi görünür)
  kit.box(BW, H, BD - SD, dark, 0, Y, bz - SD / 2);
  for (const sx of [-1, 1]) kit.box(0.3, H, SD, dark, sx * (BW / 2 - 0.15), Y, FZ - SD / 2);
  kit.box(BW, 1.4, SD, dark, 0, Y + H - 1.4, FZ - SD / 2);
  kit.box(BW, 0.12, SD, M('#2a2d33', 0.5), 0, Y + 3.6, FZ - SD / 2); // ara kat döşemesi
  kit.solid(0, bz, BW / 2, BD / 2);
  kit.blocker(BW, H, BD, 0, Y, bz);
  // iki katlı cam cephe + mor / turkuaz neon çizgiler
  kit.box(BW - 0.6, H - 1.6, 0.05, clearGlass(), 0, Y + 0.1, FZ + 0.03, { cast: false }); // içi görünür
  for (let x = -BW / 2 + 0.3; x <= BW / 2 - 0.29; x += 2.2) kit.box(0.08, H - 1.5, 0.1, frame, x, Y + 0.1, FZ + 0.06, { cast: false });
  kit.box(BW + 0.1, 0.1, 0.12, glow('#b04aff', 2), 0, Y + H - 1.45, FZ + 0.08);
  kit.box(BW + 0.1, 0.1, 0.12, glow('#19e8ff', 2), 0, Y + 3.66, FZ + 0.08);
  for (const sx of [-1, 1]) kit.box(0.1, H, 0.12, glow(sx < 0 ? '#b04aff' : '#19e8ff', 2), sx * (BW / 2 + 0.02), Y, FZ + 0.08);
  sign(kit, 'nk_ad', 'NEON NET CAFE', 0.85, 0, Y + H - 0.7, FZ + 0.1, 0, { color: '#e9f6ff', glow: '#b04aff', li: 6, ld: 12, light: true });
  // içerisi: oyun bilgisayarı sıraları (parlayan ekranlar) — iki katta
  const desk = M('#14161b', 0.4, 0.4), scr = glow('#4fd2ff', 1.2), chair = M('#c8141e', 0.6);
  for (const fy of [Y, Y + 3.72]) {
    for (let row = 0; row < 2; row++) for (let x = -BW / 2 + 1.6; x < BW / 2 - 1; x += 1.6) {
      const z = FZ - 2.2 - row * 3;
      kit.box(1.4, 0.75, 0.7, desk, x, fy, z, { cast: false });
      kit.box(0.9, 0.5, 0.05, scr, x, fy + 0.95, z - 0.2, { cast: false });
      kit.box(0.5, 1.0, 0.5, chair, x, fy, z + 0.75, { cast: false });
    }
    kit.box(BW - 1, 0.04, 0.4, glow('#ffffff', 0.8), 0, fy + 3.3, FZ - SD / 2, { cast: false });
  }
  kit.light(0, Y + 3, FZ - 3, '#9fd8ff', 5, 12);
  kit.box(2.2, 2.6, 0.08, glassMat('#9fc3d6', 0.8), 0, Y, FZ + 0.05, { cast: false });
  kit.box(5, 0.25, 2.2, dark, 0, Y + 2.9, FZ + 1.1);
}

// ---------------------------------------------------------------- SPOR SALONU (modern gym, cam cephe, aletler görünür)
export function buildSporExt(kit, lot) {
  const { w, d } = lot;
  kit.floor('kaldirim', w, d, 0, 0, Y);
  const panel = M('#3a3d42', 0.5, 0.4), orange = M('#ff6a1a', 0.5), frame = M('#1d1f24', 0.4, 0.5);
  const BW = w - 3, BD = d - 6, bz = -d / 2 + 1 + BD / 2, FZ = bz + BD / 2, H = 8.2, SD = 9;
  kit.box(BW, H, BD - SD, panel, 0, Y, bz - SD / 2);
  for (const sx of [-1, 1]) kit.box(0.3, H, SD, panel, sx * (BW / 2 - 0.15), Y, FZ - SD / 2);
  kit.box(BW, 1.2, SD, panel, 0, Y + H - 1.2, FZ - SD / 2);
  kit.solid(0, bz, BW / 2, BD / 2);
  kit.blocker(BW, H, BD, 0, Y, bz);
  // yüksek cam cephe (çift kat), turuncu çerçeve vurgusu, metal kanatlar
  kit.box(BW - 0.6, H - 1.3, 0.05, clearGlass(), 0, Y + 0.1, FZ + 0.03, { cast: false }); // içi görünür
  for (let x = -BW / 2 + 0.3; x <= BW / 2 - 0.29; x += 1.8) kit.box(0.1, H - 1.2, 0.12, frame, x, Y + 0.1, FZ + 0.06, { cast: false });
  kit.box(BW + 0.2, 0.4, 0.3, orange, 0, Y + H - 1.2, FZ + 0.12);
  for (const sx of [-1, 1]) kit.box(0.4, H, 0.3, orange, sx * (BW / 2 + 0.05), Y, FZ + 0.1);
  sign(kit, 'gym_ad', 'NEON GYM', 0.8, -BW / 4, Y + H - 0.55, FZ + 0.12, 0, { color: '#ffffff' });
  sign(kit, 'gym_ad2', 'SPOR SALONU · 7/24', 0.36, BW / 4, Y + H - 0.55, FZ + 0.12, 0, { color: '#ffd8c0' });
  // içerisi: koşu bantları (öne bakar), ağırlık sehpaları, dambıl rafı, ışık bantları
  const blk = M('#1d1f24', 0.4, 0.5), steel = M('#c9ced4', 0.3, 0.8);
  for (let x = -BW / 2 + 1.5; x < BW / 2 - 1; x += 1.7) {
    kit.box(0.8, 0.25, 1.9, blk, x, Y, FZ - 1.8, { cast: false });
    kit.box(0.7, 1.2, 0.08, steel, x, Y + 0.25, FZ - 2.7, { cast: false });
    kit.box(0.5, 0.35, 0.06, glow('#4fd2ff', 1), x, Y + 1.3, FZ - 2.72, { cast: false });
  }
  for (let x = -BW / 2 + 2.5; x < BW / 2 - 2; x += 3.5) {
    kit.box(0.4, 0.5, 1.6, blk, x, Y, FZ - 5.2, { cast: false });
    kit.box(2.0, 0.05, 0.05, steel, x, Y + 1.3, FZ - 5.0, { cast: false });
    for (const sx of [-1, 1]) kit.cyl(0.3, 0.3, 0.08, blk, x + sx * 0.9, Y + 1.3, FZ - 5.0, 14).rotation.z = PI / 2;
  }
  kit.box(BW - 2, 0.9, 0.5, blk, 0, Y, FZ - SD + 0.6, { cast: false });
  for (let k = 0; k < 3; k++) kit.box(BW - 1.5, 0.04, 0.3, glow('#ffffff', 0.8), 0, Y + H - 1.35, FZ - 1.5 - k * 2.6, { cast: false });
  kit.light(0, Y + 5, FZ - 4, '#ffffff', 5, 12);
  kit.box(2.2, 2.6, 0.08, glassMat('#9fc3d6', 0.8), 0, Y, FZ + 0.05, { cast: false });
}

// ---------------------------------------------------------------- STADYUM DIŞ KABUĞU
// İçerisi oyunun kendi stadyumu (tribünler, saha, çatı). Bu kabuk onun dış duvarının hemen dışına sarılır:
// taş kaide, beyaz dikey kanatlar + aralarında koyu delikli paneller, LED bandı, üstte çıkma saçak, 4 kapı
// (oyunun tünelleriyle hizalı, eksenlerde 7 m açıklık; kapı üstündeki NEON ARENA levhasına kanat denk gelmez).
export function buildStadiumShell(kit, lot) {
  const RX = 34.4, RZ = 28.2, H = 16.2, GH = 3.6; // GH: kapı açıklığının yarı genişliği
  const white = M('#f2f4f6', 0.4, 0.2), panel = M('#3a4048', 0.55, 0.35), stone = M('#8d8a84', 0.85), steel = M('#2a2d33', 0.4, 0.5);
  const n = 132;
  const per = (2 * PI * Math.sqrt((RX * RX + RZ * RZ) / 2)) / n;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    const x = ca * RX, z = sa * RZ;
    const tang = Math.atan2(-RX * sa, RZ * ca) + PI / 2;
    const gate = Math.abs(x) < GH + 0.4 || Math.abs(z) < GH + 0.4;
    if (gate) {
      // kapı açıklığının üstü: koyu lento + LED
      kit.box(per + 0.06, H - 6.2, 0.4, panel, x, Y + 6.2, z, { ry: tang });
      continue;
    }
    kit.box(per + 0.06, 1.4 + 3, 0.7, stone, x, Y - 3, z, { ry: tang }); // kaide (eğimli yanda zemine kadar)
    kit.box(per + 0.06, H - 1.4, 0.3, panel, x, Y + 1.4, z, { ry: tang }); // koyu panel
    kit.solid(x, z, per / 2 + 0.05, 0.35, tang);
    if (i % 2 === 0) kit.box(0.35, H + 0.6 + 3, 1.1, white, x * 1.012, Y - 3, z * 1.012, { ry: tang }); // dikey kanat (zemine oturur)
  }
  // yatay bantlar: LED + üst saçak (çıkma)
  const ring = (rx, rz, h, mat, y) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rx, rx, h, 132, 1, true), mat);
    m.scale.set(1, 1, rz / rx);
    m.position.set(0, y, 0);
    kit.add(m);
    return m;
  };
  ring(RX + 0.75, RZ + 0.75, 0.9, glow('#19e8ff', 1.4), Y + 11.2);
  ring(RX + 0.8, RZ + 0.8, 0.25, white, Y + 4.4);
  const cap = new THREE.Mesh(new THREE.RingGeometry(RX - 1.2, RX + 2.2, 132, 1), white);
  cap.rotation.x = -PI / 2;
  cap.scale.set(1, RZ / RX, 1);
  cap.position.set(0, Y + H + 0.6, 0);
  cap.castShadow = true;
  kit.add(cap);
  const capU = cap.clone();
  capU.rotation.x = PI / 2;
  capU.position.y = Y + H + 0.58;
  capU.material = M('#d9dde2', 0.5);
  kit.add(capU);
  ring(RX + 2.2, RZ + 2.2, 0.6, white, Y + H + 0.3);
  // kapılar: çelik çerçeve + lentoda NEON ARENA levhası (kanatların önünde, okunur)
  for (const [x, z, ry] of [[0, RZ, 0], [0, -RZ, PI], [RX, 0, PI / 2], [-RX, 0, -PI / 2]]) {
    const ox = Math.sin(ry), oz = Math.cos(ry);
    const lx = Math.cos(ry), lz = -Math.sin(ry);
    for (const s2 of [-1, 1]) kit.box(0.5, 6.2 + 3, 0.9, steel, x + lx * s2 * GH + ox * 0.4, Y - 3, z + lz * s2 * GH + oz * 0.4, { ry });
    kit.box(GH * 2 + 1.4, 1.3, 0.5, steel, x + ox * 0.6, Y + 6.0, z + oz * 0.6, { ry });
    sign(kit, `arena_${x}_${z}`, 'NEON ARENA', 0.85, x + ox * 0.9, Y + 6.65, z + oz * 0.9, ry, { color: '#19e8ff', glow: '#19e8ff', li: 4, ld: 10, light: true });
  }
}
