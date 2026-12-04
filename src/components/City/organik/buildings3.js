// =============================================================================
// v4 — prototipin kendi yapıları (oyunun dosyaları değişmez): gerçekçi apartmanlar, büyük benzinlik pisti,
// çardaklı küçük park, stadyum merdiveni. Kit API'si (kutu / eşya / tabela / katı) oyunun kit.js'inden.
// Yerel eksen: parselin önü +z (yola bakan cephe), sağ +x.
// =============================================================================
import * as THREE from 'three';
import { M } from '../kit.js';
import { glassMat } from './textures3.js';
import { shopUnit } from './buildings4.js';

const PI = Math.PI;
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (R, a) => a[Math.floor(R() * a.length) % a.length];

// --- APARTMAN ------------------------------------------------------------------------------------
// Her bina tohumdan farklı: sıva rengi (pastel, birbirine yakın ama aynı değil), doğrama rengi (beyaz / antrasit /
// ahşap), balkon tipi (metal / cam / beton parapet), çatı (düz teras ya da kiremit beşik), zemin kat kaplaması,
// bazı pencerelerde panjur / perde, köşe cumbası. Pencereler gerçek cam (gökyüzünü ve güneşi yansıtır).
const PLASTER = ['#efe6d6', '#e8d8bf', '#f3ead9', '#dcc8a8', '#e9d3c3', '#d9dcd2', '#efe0c4', '#e4d2b4', '#d7c6b6', '#f1ece3', '#e6dccb', '#dfd5c2', '#ecdccf', '#d4d0c4'];
const SHOPS = [
  ['ECZANE', '#ffffff', '#1d8a4a'], ['MARKET', '#ffffff', '#c8141e'], ['FIRIN', '#5a2c12', '#f2c46b'], ['BERBER', '#ffffff', '#1d4f9a'],
  ['KUAFÖR', '#ffffff', '#a8318a'], ['DÖNER', '#ffffff', '#c8551e'], ['BÜFE', '#1d1f24', '#ffd23f'], ['OPTİK', '#ffffff', '#2a3f5c'],
  ['TERZİ', '#ffffff', '#3a3d44'], ['KIRTASİYE', '#ffffff', '#2f7fbf'], ['EMLAK', '#ffffff', '#1f5c4a'], ['PASTANE', '#5a1a24', '#ffd6e0'],
];
// oyunun dükkân anahtarları → tabela adı / renkleri (mağaza binaları)
const SHOP_NAMES = {
  berber: ['BERBER', '#ffffff', '#1d4f9a'], giyim: ['GİYİM', '#ffffff', '#2a2d33'], petshop: ['PETSHOP', '#ffffff', '#2f8a4a'],
  ozel: ['ÖZEL AKSESUAR', '#14161b', '#ffd23f'], kostum: ['KOSTÜM', '#ffffff', '#7a2ad0'], aksesuar: ['TAKI · ŞAPKA', '#ffffff', '#c2562a'],
  resim: ['RESİM ATÖLYESİ', '#ffffff', '#7a2ad0'], muzik: ['MÜZİK STÜDYOSU', '#ffffff', '#c8141e'],
};
const AWN = ['#7a1f2b', '#1d4f9a', '#2f6b3a', '#8a5a1d', '#3a3d44', '#a8318a', '#c2562a'];
const GEO = new Map();
const box = (w, h, d) => {
  const k = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}`;
  let g = GEO.get(k);
  if (!g) GEO.set(k, (g = new THREE.BoxGeometry(w, h, d)));
  return g;
};
function bx(kit, w, h, d, mat, x, y, z, ry = 0, cast = true) {
  return kit.mesh(box(w, h, d), mat, x, y + h / 2, z, ry, { cast, receive: true });
}

export function buildApartment(kit, lot, seed, { floors = 5, shops = true, dist = 'merkez', shopList = null } = {}) {
  const R = rng(seed * 104729 + 7);
  const { w, d } = lot;
  kit.floor('kaldirim', w, d, 0, 0, 0.14);
  const Y0 = 0.14;
  const BWd = Math.max(8, w - 1.6), BDd = Math.max(7, d - 2.4);
  const bz = -d / 2 + 0.8 + BDd / 2;
  const FZ = bz + BDd / 2; // ön cephe
  const GH = shops || shopList ? 4.2 : 3.4;
  const FH = 2.95 + R() * 0.2;
  const H = GH + floors * FH;
  const col = pick(R, PLASTER);
  // --- çeşitlilik parametreleri ---
  const frameC = pick(R, ['#ffffff', '#ffffff', '#f2eee6', '#3a3d42', '#6b4a32']);
  const tiled = R() < 0.4; // kiremit beşik çatı
  const balcT = pick(R, ['metal', 'cam', 'beton', 'metal']);
  const shutters = R() < 0.3 ? pick(R, ['#3f5f3a', '#6b4a32', '#8c3a2a', '#e8e4da']) : null;
  const groundT = pick(R, ['tas', 'seramik', 'sıva']);
  const bay = R() < 0.3 && BWd > 13; // köşe cumbası
  const trimM = M(pick(R, ['#ffffff', '#f4efe6', '#e6e0d4', '#d9d2c4']), 0.7);
  const SD = 6.2; // dükkânlı binada zemin kat önü açık (dükkânların içi)
  if (shopList) {
    kit.wallBox('boya_beyaz', BWd, H - GH, BDd, 0, Y0 + GH, bz, { tint: col });
    kit.wallBox('boya_beyaz', BWd, GH, BDd - SD, 0, Y0, bz - SD / 2, { tint: col });
    kit.solid(0, bz - SD / 2, BWd / 2, (BDd - SD) / 2);
  } else {
    kit.wallBox('boya_beyaz', BWd, H, BDd, 0, Y0, bz, { tint: col });
    kit.solid(0, bz, BWd / 2, BDd / 2);
  }
  kit.blocker(BWd, H, BDd, 0, Y0, bz);
  // zemin kat kaplaması
  const gMat = groundT === 'tas' ? M(pick(R, ['#8d8478', '#9a9388', '#7d7a74', '#a39a8c']), 0.85) : groundT === 'seramik' ? M(pick(R, ['#5e6266', '#3f4346', '#8a7a68']), 0.35, 0.1) : M(col, 0.9);
  if (!shopList) bx(kit, BWd + 0.08, GH, 0.06, gMat, 0, Y0, FZ + 0.03);
  for (const sx of [-1, 1]) bx(kit, 0.06, GH, BDd + 0.08, gMat, sx * (BWd / 2 + 0.03), Y0, bz);
  // kat silmeleri + saçak
  for (let f = 0; f <= floors; f++) {
    const y = Y0 + GH + f * FH - 0.12;
    const top = f === floors;
    const th = top ? (tiled ? 0.25 : 0.42) : R() < 0.15 ? 0.06 : 0.16;
    const pr = top ? (tiled ? 0.55 : 0.35) : 0.1;
    bx(kit, BWd + pr * 2, th, BDd + pr * 2, trimM, 0, y, bz, 0, top);
  }
  const roofY = Y0 + H + 0.3;
  if (tiled) {
    // kiremit beşik çatı (sırt bina boyunca) + baca
    const rh = Math.min(3.2, BDd * 0.32);
    const shape = new THREE.Shape();
    shape.moveTo(-BDd / 2 - 0.6, 0);
    shape.lineTo(BDd / 2 + 0.6, 0);
    shape.lineTo(0, rh);
    shape.closePath();
    const rg = new THREE.ExtrudeGeometry(shape, { depth: BWd + 1.0, bevelEnabled: false });
    rg.translate(0, 0, -(BWd + 1.0) / 2);
    const roof = kit.mesh(rg, M(pick(R, ['#9c3e24', '#8a3420', '#a34a2c', '#6e4a3a']), 0.8), 0, roofY - 0.25, bz, PI / 2);
    roof.castShadow = true;
    bx(kit, 0.7, rh + 0.8, 0.7, M(col, 0.9), BWd / 4, roofY - 0.2, bz - BDd / 5);
  } else {
    bx(kit, BWd - 0.2, 0.05, BDd - 0.2, M('#7b7d80', 0.95), 0, roofY - 0.25, bz, 0, false);
    for (const [w2, d2, x2, z2] of [[BWd + 0.7, 0.25, 0, bz + BDd / 2 + 0.22], [BWd + 0.7, 0.25, 0, bz - BDd / 2 - 0.22], [0.25, BDd + 0.7, BWd / 2 + 0.22, bz], [0.25, BDd + 0.7, -BWd / 2 - 0.22, bz]]) bx(kit, w2, 0.7, d2, trimM, x2, roofY - 0.3, z2);
    const sx = (R() - 0.5) * (BWd - 5);
    kit.wallBox('boya_beyaz', 3.2, 2.6, 3.4, sx, roofY - 0.25, bz - BDd / 4, { tint: col });
    const nTank = 1 + Math.floor(R() * 3);
    for (let i = 0; i < nTank; i++) {
      const tx = -BWd / 2 + 2 + R() * (BWd - 4), tz = bz + (R() - 0.2) * (BDd / 2 - 1.5);
      kit.cyl(0.55, 0.55, 1.5, M('#e8e8e4', 0.5, 0.3), tx, roofY - 0.25, tz, 12, { cast: true }).rotation.z = PI / 2;
      const pan = bx(kit, 1.9, 0.06, 1.1, M('#1f2a3a', 0.25, 0.5), tx, roofY + 0.35, tz + 1.3, 0, false);
      pan.rotation.x = -0.6;
    }
  }
  if (R() < 0.5) kit.cyl(0.03, 0.03, 3.2, M('#9aa0a8', 0.4, 0.7), BWd / 2 - 1.2, roofY - 0.25, bz - BDd / 2 + 1.2, 6);
  // pencereler — gerçek cam + doğrama + denizlik; bazılarında panjur / perde
  const glass = glassMat(pick(R, ['#6f8fa6', '#6a8a9a', '#7a93a8']));
  const frame = M(frameC, 0.55), sill = M('#d6d0c4', 0.8);
  const curtain = M(pick(R, ['#efe6d2', '#e8dcc4', '#d9d0c0', '#f2ece2']), 0.9);
  const winW = 1.2 + R() * 0.25, winH = 1.4 + R() * 0.15;
  const nCol = Math.max(2, Math.floor((BWd - 1) / (2.5 + R() * 0.5)));
  const span = BWd - 1.6;
  const balcCols = new Set();
  for (let c = 0; c < nCol; c++) if (R() < 0.45) balcCols.add(c);
  const rail = M(pick(R, ['#3a3d44', '#2a2d33', '#d7dbe0']), 0.4, 0.6);
  const window = (x, y, z, ry, wW = winW, wH = winH, nx = 0, nz = 1) => {
    const ox = nx * 0.04, oz = nz * 0.04;
    bx(kit, wW + 0.16, wH + 0.16, 0.06, frame, x + ox, y - 0.08, z + oz, ry, false);
    bx(kit, wW - 0.06, wH - 0.06, 0.07, glass, x + ox * 1.5, y - 0.03, z + oz * 1.5, ry, false);
    bx(kit, 0.06, wH - 0.06, 0.085, frame, x + ox * 1.7, y - 0.03, z + oz * 1.7, ry, false); // orta kayıt
    bx(kit, wW - 0.06, 0.05, 0.085, frame, x + ox * 1.7, y + wH * 0.25, z + oz * 1.7, ry, false); // vasistas kaydı
    bx(kit, wW + 0.36, 0.07, 0.24, sill, x + nx * 0.12, y - 0.16, z + nz * 0.12, ry, false);
    const rr = R();
    if (rr < 0.28) bx(kit, wW * 0.42, wH - 0.2, 0.02, curtain, x - nz * wW * 0.25 + ox * 0.5, y + 0.02, z + nx * wW * 0.25 + oz * 0.5, ry, false); // perde (camın arkasında)
    if (shutters && rr > 0.55) for (const s2 of [-1, 1]) bx(kit, wW * 0.5, wH + 0.1, 0.05, M(shutters, 0.7), x + (s2 * (wW * 0.75)) * (nz !== 0 ? 1 : 0) + ox, y - 0.1, z + (s2 * (wW * 0.75)) * (nx !== 0 ? 1 : 0) + oz, ry, false);
  };
  for (let f = 0; f < floors; f++) {
    const yb = Y0 + GH + f * FH + 0.85;
    for (let c = 0; c < nCol; c++) {
      const x = -span / 2 + (span / (nCol - 1 || 1)) * c;
      const balc = balcCols.has(c) && (f % 2 === 0 || R() < 0.5) && !(f === 0 && (shops || shopList)); // tabelanın önüne balkon gelmesin
      if (balc) {
        const yf = Y0 + GH + f * FH;
        window(x, yf + 0.12, FZ, 0, 1.5, 2.25);
        bx(kit, 2.4, 0.16, 1.15, trimM, x, yf - 0.06, FZ + 0.58);
        if (balcT === 'beton') {
          bx(kit, 2.4, 0.95, 0.12, M(col, 0.9), x, yf + 0.1, FZ + 1.1);
          for (const sx of [-1, 1]) bx(kit, 0.12, 0.95, 1.1, M(col, 0.9), x + sx * 1.14, yf + 0.1, FZ + 0.58);
        } else if (balcT === 'cam') {
          bx(kit, 2.36, 0.95, 0.03, glassMat('#9fc3d6', 0.8), x, yf + 0.1, FZ + 1.12, 0, false);
          bx(kit, 2.4, 0.05, 0.06, rail, x, yf + 1.05, FZ + 1.12, 0, false);
        } else {
          bx(kit, 2.4, 0.06, 0.06, rail, x, yf + 1.0, FZ + 1.12, 0, false);
          for (const sx of [-1, 1]) bx(kit, 0.06, 0.06, 1.1, rail, x + sx * 1.17, yf + 1.0, FZ + 0.58, 0, false);
          for (let k = 0; k < 9; k++) bx(kit, 0.03, 0.95, 0.03, rail, x - 1.1 + k * 0.275, yf + 0.1, FZ + 1.12, 0, false);
        }
        if (R() < 0.35) bx(kit, 0.8, 0.55, 0.3, M('#e9e9e6', 0.5), x + 0.7, yf + 0.1, FZ + 0.75);
      } else window(x, yb, FZ, 0);
      window(x, yb, bz - BDd / 2, PI, winW, winH, 0, -1);
    }
    for (const sx of [-1, 1]) for (const zz of [bz - BDd / 4, bz + BDd / 4]) window(sx * BWd / 2, yb, zz, sx * PI / 2, 0.95, 1.3, sx, 0);
  }
  // köşe cumbası (çıkma): sağ ön köşede, 1. kattan itibaren
  if (bay && floors >= 3) {
    const cx = BWd / 2 - 1.6, h2 = (floors - 1) * FH;
    kit.wallBox('boya_beyaz', 3.0, h2, 0.9, cx, Y0 + GH + FH * 0.5, FZ + 0.45, { tint: col });
    for (let f = 1; f < floors; f++) bx(kit, 2.2, 1.4, 0.05, glass, cx, Y0 + GH + f * FH + 0.75, FZ + 0.93, 0, false);
  }
  // zemin kat: dükkânlar + apartman kapısı
  const door = (x) => {
    bx(kit, 1.7, 2.5, 0.12, M(pick(R, ['#3a2a1e', '#2a2d33', '#5a3a24']), 0.6), x, Y0, FZ + 0.06);
    bx(kit, 1.3, 2.1, 0.13, glassMat('#5a7488'), x, Y0 + 0.2, FZ + 0.08, 0, false);
    bx(kit, 2.4, 0.12, 1.2, trimM, x, Y0 + 2.75, FZ + 0.6);
    kit.sign(`apno_${seed}`, `No: ${1 + (seed % 97)}`, 0.22, x + 1.2, Y0 + 2.2, FZ + 0.09, 0, { color: '#ffffff', bg: '#1d4f9a', font: '700 80px Arial, sans-serif', light: false, opaque: true });
  };
  const units = [];
  if (shopList) {
    const n = shopList.length;
    const uw = (BWd - 0.6) / n - 0.5;
    shopList.forEach((k, i) => units.push([-BWd / 2 + 0.3 + (BWd - 0.6) / n * (i + 0.5), uw, SHOP_NAMES[k] || [k.toUpperCase(), '#ffffff', '#3a3d44']]));
  } else if (shops) {
    const nShop = BWd > 16 ? 2 : 1;
    door(nShop === 2 ? 0 : BWd / 2 - 1.6);
    (nShop === 2 ? [[-BWd / 4 - 0.6, BWd / 2 - 2.6], [BWd / 4 + 0.6, BWd / 2 - 2.6]] : [[-1.4, BWd - 4.6]]).forEach(([ux, uw]) => units.push([ux, uw, SHOPS[Math.floor(R() * SHOPS.length)]]));
  } else door(0);
  if (shopList) {
    // v6: açık dükkânlar — cam vitrin, sensörlü sürgülü kapı, aydınlık iç mekân
    units.forEach(([ux, uw, sg], i) => shopUnit(kit, { x: ux, FZ, w: uw + 0.4, d: SD - 0.2, y: Y0, H: GH - 0.3, sign: sg, kind: shopList[i] }));
    // apartman kapısı: yan cephede
    bx(kit, 0.12, 2.5, 1.7, M('#3a2a1e', 0.6), BWd / 2 + 0.06, Y0, bz - BDd / 4);
    units.length = 0;
  }
  units.forEach(([ux, uw, [nm, fg, bg]]) => {
    bx(kit, uw, 2.7, 0.08, glassMat('#4d6a80'), ux, Y0 + 0.35, FZ + 0.07, 0, false);
    const alu = M('#b9bec4', 0.35, 0.8);
    const nm2 = Math.max(1, Math.round(uw / 1.6));
    for (let k = 0; k <= nm2; k++) bx(kit, 0.07, 2.7, 0.1, alu, ux - uw / 2 + k * (uw / nm2), Y0 + 0.35, FZ + 0.09, 0, false);
    bx(kit, uw, 0.35, 0.12, M('#5a5650', 0.8), ux, Y0, FZ + 0.08);
    bx(kit, uw, 0.72, 0.14, M(bg, 0.5), ux, Y0 + 3.15, FZ + 0.1);
    kit.sign(`dk_${nm}_${bg}`, nm, nm.length > 10 ? 0.36 : 0.48, ux, Y0 + 3.51, FZ + 0.19, 0, { color: fg, font: '900 110px Arial, sans-serif', light: false });
    const aw = bx(kit, uw - 0.3, 0.06, 1.3, M(bg, 0.85), ux, Y0 + 2.95, FZ + 0.72, 0, true); // tente tabelayla aynı renk
    aw.rotation.x = 0.28;
  });
  if (R() < 0.5) kit.item('planter', BWd / 2 - 0.8, FZ + 1.0, 0, 0, { y: Y0, solid: false });
  void dist;
}

// --- CAMLI OFİS BİNASI (banka, haber ajansı, sanat merkezi): giydirme cephe, dikey kayıtlar, kat bantları,
// cam lobi + saçak, çatıda taç ve logo. opts: { name, sub, color, floors, extra: 'atm' | 'ekran' | 'sanat', shops }
export function buildGlassOffice(kit, lot, seed, { name = 'OFİS', sub = '', color = '#1d4f9a', floors = 7, extra = null, shops = null } = {}) {
  const R = rng(seed * 7 + 3);
  const { w, d } = lot;
  const Y0 = 0.14;
  kit.floor('kaldirim', w, d, 0, 0, Y0);
  const BWd = w - 2.4, BDd = d - 3.6;
  const bz = -d / 2 + 0.9 + BDd / 2, FZ = bz + BDd / 2;
  const GH = 5.0, FH = 3.6, H = GH + floors * FH;
  const glass = glassMat(pick(R, ['#5f86a3', '#6a8fa0', '#557a92']), 1.1);
  const spand = M(pick(R, ['#2a2f36', '#3a4048', '#262b31']), 0.4, 0.5);
  const mul = M(pick(R, ['#c9ced4', '#9aa2ab', '#2a2d33']), 0.3, 0.8);
  // gövde (koyu çekirdek) + cam cephe
  kit.box(BWd - 0.3, H, BDd - 0.3, spand, 0, Y0, bz);
  kit.solid(0, bz, BWd / 2, BDd / 2);
  kit.blocker(BWd, H, BDd, 0, Y0, bz);
  const faces = [[0, FZ, BWd, 0], [0, bz - BDd / 2, BWd, PI], [BWd / 2, bz, BDd, PI / 2], [-BWd / 2, bz, BDd, -PI / 2]];
  faces.forEach(([x, z, L, ry]) => {
    // kat kat cam bantlar + aralarında koyu döşeme bantları
    for (let f = 0; f < floors; f++) {
      const y = Y0 + GH + f * FH;
      kit.box(L, FH - 0.55, 0.06, glass, x, y + 0.45, z, { ry, cast: false });
      kit.box(L + 0.02, 0.5, 0.08, spand, x, y - 0.05, z, { ry, cast: false });
    }
    // dikey alüminyum kayıtlar (1,5 m)
    const n = Math.round(L / 1.5);
    for (let i = 0; i <= n; i++) {
      const t = -L / 2 + (L / n) * i;
      const px = x + Math.cos(ry) * t, pz = z - Math.sin(ry) * t;
      kit.box(0.08, H - GH, 0.14, mul, px + Math.sin(ry) * 0.05, Y0 + GH, pz + Math.cos(ry) * 0.05, { ry, cast: false });
    }
  });
  // zemin kat: yüksek cam lobi, giriş saçağı
  kit.box(BWd - 0.2, GH - 0.3, 0.06, glassMat('#7fa3b8', 0.9), 0, Y0 + 0.1, FZ + 0.02, { cast: false });
  for (let i = 0; i <= 8; i++) kit.box(0.1, GH - 0.3, 0.12, mul, -BWd / 2 + 0.1 + (BWd - 0.2) * (i / 8), Y0 + 0.1, FZ + 0.06, { cast: false });
  kit.box(8, 0.3, 3.2, M('#e6e8ea', 0.4, 0.3), 0, Y0 + 3.8, FZ + 1.6);
  for (const sx of [-1, 1]) kit.cyl(0.09, 0.09, 3.8, mul, sx * 3.8, Y0, FZ + 3.0, 10);
  kit.box(2.2, 2.6, 0.08, M('#1d1f24', 0.4), 0, Y0, FZ + 0.08);
  kit.box(1.9, 2.4, 0.09, glassMat('#4d6a80'), 0, Y0 + 0.05, FZ + 0.1, { cast: false });
  kit.sign(`ofis_${name}`, name, 0.75, 0, Y0 + 4.35, FZ + 3.22, 0, { color: '#ffffff', bg: color, font: '900 110px Arial, sans-serif', light: false, opaque: true });
  if (sub) kit.sign(`ofis_${name}_s`, sub, 0.32, 0, Y0 + 3.55, FZ + 3.22, 0, { color: '#ffffff', font: '700 90px Arial, sans-serif', light: false });
  // çatı: taç + logo + teknik
  const roofY = Y0 + H;
  kit.box(BWd + 0.3, 0.9, BDd + 0.3, M('#d9dde2', 0.4, 0.4), 0, roofY, bz);
  kit.box(BWd * 0.5, 2.2, BDd * 0.45, spand, -BWd * 0.15, roofY + 0.9, bz - BDd * 0.1);
  kit.sign(`ofis_${name}_top`, name, 1.5, 0, roofY + 2.0, FZ + 0.25, 0, { color: '#ffffff', font: '900 120px Arial, sans-serif', glow: color, li: 6, ld: 14 });
  if (extra === 'ekran') {
    // haber ajansı: cephede büyük LED ekran + uydu çanakları + anten
    kit.box(BWd * 0.62, 4.2, 0.25, M('#0d0f12', 0.3), BWd * 0.12, Y0 + GH + FH * 1.2, FZ + 0.2);
    kit.sign(`haber_ekran`, 'SON DAKİKA · NEON HABER 24', 0.7, BWd * 0.12, Y0 + GH + FH * 1.2 + 2.1, FZ + 0.34, 0, { color: '#ffffff', bg: '#c8141e', font: '900 100px Arial, sans-serif', light: false, opaque: true });
    kit.sign(`haber_ekran2`, 'CANLI', 0.9, BWd * 0.12 - BWd * 0.2, Y0 + GH + FH * 1.2 + 1.0, FZ + 0.34, 0, { color: '#ffffff', bg: '#c8141e', font: '900 110px Arial, sans-serif', light: false, opaque: true });
    kit.cyl(0.06, 0.1, 9, M('#c9ced4', 0.3, 0.8), BWd * 0.3, roofY + 0.9, bz, 8);
    for (const [dx, dz] of [[-BWd * 0.3, bz + 1], [-BWd * 0.3 + 2.4, bz + 1.2]]) {
      const dish = kit.mesh(new THREE.SphereGeometry(1.0, 16, 8, 0, PI * 2, 0, PI / 2.6), M('#f2f2f0', 0.4), dx, roofY + 1.6, dz, 0);
      dish.rotation.x = -1.1;
    }
  } else if (extra === 'atm') {
    // banka: cephede 2 ATM + kayar kapı üstünde logo
    for (const sx of [-1, 1]) {
      const ax = sx * (BWd / 2 - 1.8);
      kit.box(1.1, 2.3, 0.4, M('#2a2f36', 0.4, 0.5), ax, Y0, FZ + 0.25);
      kit.box(0.6, 0.45, 0.05, M('#19e8ff', 0.3, 0, { emissive: '#19e8ff', emissiveIntensity: 0.8 }), ax, Y0 + 1.35, FZ + 0.47);
      kit.sign(`atm_${sx}`, 'ATM', 0.28, ax, Y0 + 2.05, FZ + 0.47, 0, { color: '#ffffff', bg: color, font: '900 90px Arial, sans-serif', light: false, opaque: true });
    }
  }
  if (shops) {
    // sanat merkezi: zemin katta iki atölye vitrini (tabelalı)
    shops.forEach((k, i) => {
      const [nm, fg, bg] = SHOP_NAMES[k] || [k, '#fff', '#333'];
      const ux = (i ? 1 : -1) * BWd / 4;
      kit.box(BWd / 2 - 1.6, 0.7, 0.16, M(bg, 0.5), ux, Y0 + 2.9, FZ + 0.12);
      kit.sign(`sm_${k}`, nm, 0.4, ux, Y0 + 3.25, FZ + 0.22, 0, { color: fg, font: '900 100px Arial, sans-serif', light: false });
    });
  }
  // önde iki çiçeklik + bank
  for (const sx of [-1, 1]) kit.item('planter', sx * (BWd / 2 - 0.8), FZ + 2.2, 0, 0, { y: Y0, solid: false });
}

// --- ÇARDAK (yuvarlak, 8 köşeli, ahşap) ---------------------------------------------------------------
export function buildGazebo(kit, x, z, r = 2.6, y = 0.14) {
  const wood = M('#8a5a36', 0.75), dark = M('#5a3a24', 0.8), roof = M('#7a2f22', 0.7);
  // taban (yükseltilmiş ahşap platform)
  kit.cyl(r + 0.3, r + 0.35, 0.3, M('#9c948a', 0.85), x, y, z, 8);
  kit.cyl(r + 0.15, r + 0.15, 0.06, wood, x, y + 0.3, z, 8, { cast: false });
  // dikmeler
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2 + PI / 8;
    kit.cyl(0.08, 0.09, 2.5, dark, x + Math.cos(a) * r, y + 0.36, z + Math.sin(a) * r, 8);
    kit.solid(x + Math.cos(a) * r, z + Math.sin(a) * r, 0.1, 0.1);
  }
  // halka kiriş + korkuluk (girişte açık)
  kit.cyl(r + 0.1, r + 0.1, 0.18, wood, x, y + 2.75, z, 8, { open: true });
  for (let i = 0; i < 8; i++) {
    if (i === 0) continue; // giriş açıklığı
    const a0 = (i / 8) * PI * 2 + PI / 8, a1 = ((i + 1) / 8) * PI * 2 + PI / 8;
    const mx = x + (Math.cos(a0) + Math.cos(a1)) * r / 2, mz = z + (Math.sin(a0) + Math.sin(a1)) * r / 2;
    const L = 2 * r * Math.sin(PI / 8);
    const ry = -((a0 + a1) / 2) + PI / 2;
    kit.box(L, 0.08, 0.08, wood, mx, y + 1.25, mz, { ry });
    kit.box(L, 0.42, 0.08, dark, mx, y + 0.36, mz, { ry });
    // v239: korkuluk geçilmez (girişte açık) — eskiden tahtaların içinden geçiliyordu
    kit.solid(mx, mz, L / 2, 0.12, ry);
    // içte oturma bankı — oturulur (her bankta bir kişi), yüz çardağın ortasına dönük
    const bxp = x + (Math.cos(a0) + Math.cos(a1)) * (r - 0.35) / 2, bzp = z + (Math.sin(a0) + Math.sin(a1)) * (r - 0.35) / 2;
    kit.box(L * 0.85, 0.08, 0.45, wood, bxp, y + 0.75, bzp, { ry });
    kit.box(L * 0.85, 0.42, 0.08, dark, bxp, y + 0.36, bzp, { ry, cast: false });
    kit.seats.push({ o: kit.group, x: bxp, y: y + 0.82, z: bzp, yaw: Math.atan2(x - bxp, z - bzp) || 1e-4 });
  }
  // v239: ahşap taban yürüme yüksekliği (ayak tabana gömülmesin) + orta masa engel
  const top = y + 0.36;
  const rr = r + 0.3;
  kit.height(x, z, rr + 0.2, (lx, lz) => (lx * lx + lz * lz <= rr * rr ? top : null));
  kit.solid(x, z, 0.55, 0.55);
  // orta masa
  kit.cyl(0.6, 0.6, 0.06, wood, x, y + 1.05, z, 16);
  kit.cyl(0.07, 0.1, 0.7, dark, x, y + 0.36, z, 8);
  // çatı: sekizgen konik kiremit + tepe süsü
  const cone = kit.mesh(new THREE.ConeGeometry(r + 0.75, 1.7, 8, 1), roof, x, y + 3.7, z, PI / 8);
  cone.castShadow = true;
  kit.cyl(0.05, 0.12, 0.6, M('#c9a24a', 0.4, 0.6), x, y + 4.5, z, 8);
  kit.light(x, y + 2.6, z, '#ffd9a0', 3, 7);
}

// --- KÜÇÜK PARK (belediyenin yanı): çim, taş yollar, iki çardak, banklar, lambalar, çiçeklikler ---------------
export function buildParklet(kit, lot) {
  const { w, d } = lot;
  const Y = 0.14;
  kit.floor('cim', w, d, 0, 0, Y);
  // çevre: alçak metal çit (çim bölme yok; önde ve yanlarda giriş açıklıkları)
  const post = M('#2e3134', 0.45, 0.5), rail = M('#3d4a40', 0.45, 0.6);
  const hw = w / 2 - 0.3, hd = d / 2 - 0.3;
  for (const [ax, az, bx2, bz2] of [[-hw, -hd, hw, -hd], [-hw, -hd, -hw, -1.2], [-hw, 1.2, -hw, hd], [hw, -hd, hw, -1.2], [hw, 1.2, hw, hd], [-hw, hd, -1.4, hd], [1.4, hd, hw, hd]]) {
    const L = Math.hypot(bx2 - ax, bz2 - az);
    const ry = Math.atan2(bx2 - ax, bz2 - az) + PI / 2;
    const n = Math.max(1, Math.round(L / 2));
    for (let i = 0; i <= n; i++) kit.box(0.07, 0.95, 0.07, post, ax + ((bx2 - ax) * i) / n, Y, az + ((bz2 - az) * i) / n);
    for (const yy of [0.3, 0.85]) kit.box(L, 0.05, 0.05, rail, (ax + bx2) / 2, Y + yy, (az + bz2) / 2, { ry, cast: false });
    for (let i = 0; i < Math.floor(L / 0.15); i++) {
      const t = (i + 0.5) / Math.floor(L / 0.15);
      kit.box(0.02, 0.55, 0.02, rail, ax + (bx2 - ax) * t, Y + 0.3, az + (bz2 - az) * t, { cast: false });
    }
  }
  // taş yollar: önden ortaya + iki çardağa
  kit.floor('kaldirim', 2.4, d, 0, 0, Y + 0.01);
  kit.floor('kaldirim', w - 1.2, 1.8, 0, 0, Y + 0.012);
  const gx = Math.min(5.6, w / 4 + 0.4);
  buildGazebo(kit, -gx, 0, Math.min(2.5, d / 2 - 1.6), Y);
  buildGazebo(kit, gx, 0, Math.min(2.5, d / 2 - 1.6), Y);
  // banklar, lambalar, çiçeklikler, çöp kutusu
  for (const sx of [-1, 1]) {
    const o = kit.item('parkbench', sx * 1.9, d / 2 - 2.0, 0, 0, { y: Y });
    if (o) o.rotation.y = sx < 0 ? PI / 2 : -PI / 2;
    kit.item('streetlamp', sx * 1.6, -d / 2 + 1.2, 0, 0, { y: Y });
    kit.item('planter', sx * (w / 2 - 1.3), d / 2 - 1.3, 0, 0, { y: Y, solid: false });
    kit.item('planter', sx * (w / 2 - 1.3), -d / 2 + 1.3, 0, 0, { y: Y, solid: false });
  }
  kit.item('copkutusu', 1.6, d / 2 - 0.9, 0, 0, { y: Y });
  // araç giremesin (yaya girer): park alanı arabalara engel
  kit.ellipse(0, 0, w / 2 - 0.4, d / 2 - 0.4, { car: true });
}

// --- BÜYÜK BENZİNLİK PİSTİ -------------------------------------------------------------------------
// Market binası oyunun yapıcısından (buildBenzinlikVenue). Onun küçük kanopisi / pompaları kaldırılır; yerine:
// iki sıra pompa adası (3 + 3 ada, her ada 2 pompa, iki yandan dolum), büyük kanopi, tek yönlü şeritler
// (batı ağzından GİRİŞ → doğu ağzından ÇIKIŞ), fiyat totemi, hava-su noktası, oto yıkama.
export function stripBenzinlik(root) {
  const victims = [];
  root.traverse((o) => {
    const k = o.userData?.itemKey;
    if (k === 'canopy' || k === 'pump' || k === 'pricesign' || k === 'cone' || k === 'airpump') victims.push(o);
  });
  victims.forEach((o) => o.parent && o.parent.remove(o));
  return victims;
}
export const BZ = { rows: [6.6, 11.9], islands: [-11, 0, 11], laneW: 3.6 };
export function buildForecourt(kit, lot) {
  const { w, d } = lot;
  const Y = 0.15;
  const front = d / 2;
  // pist zemini: koyu asfalt (marketin önünden ön kenara)
  kit.floor('asfalt', w - 0.6, front - 2.4, 0, (front + 2.4) / 2, Y);
  const white = M('#f1ede2', 0.7), yel = M('#ffd23f', 0.6), red = M('#d8262d', 0.55), green = M('#1d9a4a', 0.5);
  // market önü yaya şeridi (yükseltilmiş, bordürlü)
  kit.box(20, 0.15, 1.4, M('#bdb6aa', 0.85), 0, Y, 2.9);
  // pompa adaları
  const islands = [];
  BZ.rows.forEach((z) => BZ.islands.forEach((x) => {
    islands.push([x, z]);
    kit.box(6.4, 0.18, 1.3, M('#cfc9bd', 0.85), x, Y, z);
    for (const sx of [-1, 1]) {
      kit.box(0.5, 0.2, 1.32, yel, x + sx * 3.0, Y, z);
      kit.box(0.5, 0.21, 0.3, M('#1d1f24', 0.6), x + sx * 3.0, Y, z);
    }
    for (const px of [-1.7, 1.7]) {
      // pompa: gövde + ekran + tabanca hortumları (iki yüzlü)
      kit.box(0.75, 1.7, 0.55, M('#f4f4f2', 0.5), x + px, Y + 0.18, z);
      kit.box(0.77, 0.32, 0.57, green, x + px, Y + 1.56, z);
      for (const sz of [-1, 1]) {
        kit.box(0.42, 0.3, 0.02, M('#101418', 0.2, 0.3), x + px, Y + 1.05, z + sz * 0.29, { cast: false });
        kit.box(0.1, 0.32, 0.1, M('#1d1f24', 0.6), x + px - 0.22, Y + 0.55, z + sz * 0.31);
        kit.box(0.1, 0.32, 0.1, red, x + px + 0.22, Y + 0.55, z + sz * 0.31);
      }
      kit.solid(x + px, z, 0.4, 0.3);
    }
    // kanopi dikmesi (adanın ortasında) + çöp kutusu / su kovası
    kit.box(0.45, 5.0, 0.45, M('#eef0f2', 0.45), x, Y + 0.18, z);
    kit.solid(x, z, 0.25, 0.25);
    kit.box(0.35, 0.7, 0.35, M('#2a6a3a', 0.6), x + 2.55, Y + 0.18, z);
  }));
  // kanopi: geniş çatı, beyaz alt yüz, yeşil-kırmızı alın bandı, alt yüzde aydınlatma panelleri
  const cz = (BZ.rows[0] + BZ.rows[1]) / 2, cw = 31, cd = 11.6, cy = Y + 5.2;
  kit.box(cw, 0.75, cd, M('#f7f7f5', 0.6), 0, cy, cz);
  kit.box(cw + 0.12, 0.42, cd + 0.12, green, 0, cy + 0.38, cz);
  kit.box(cw + 0.14, 0.12, cd + 0.14, red, 0, cy + 0.22, cz);
  for (let ix = -3; ix <= 3; ix++) for (const iz of [-1, 1]) {
    kit.box(1.6, 0.04, 0.9, M('#ffffff', 0.3, 0, { emissive: '#fffbe8', emissiveIntensity: 1.6 }), ix * 4.3, cy - 0.04, cz + iz * 2.6, { cast: false });
  }
  kit.sign('bz_kanopi_on', 'NEON PETROL', 0.5, 0, cy + 0.38, cz + cd / 2 + 0.08, 0, { color: '#ffffff', font: '900 110px Arial, sans-serif', glow: '#3ad07a', li: 5, ld: 12 });
  kit.sign('bz_kanopi_yan1', 'NEON PETROL', 0.45, -cw / 2 - 0.08, cy + 0.38, cz, -PI / 2, { color: '#ffffff', font: '900 110px Arial, sans-serif', light: false });
  kit.sign('bz_kanopi_yan2', 'NEON PETROL', 0.45, cw / 2 + 0.08, cy + 0.38, cz, PI / 2, { color: '#ffffff', font: '900 110px Arial, sans-serif', light: false });
  for (const x of [-11, 0, 11]) kit.light(x, cy - 0.6, cz, '#f2fff6', 7, 14);
  // şerit işaretleri: tek yön okları (batı → doğu), dur çizgileri, ağızlarda GİRİŞ / ÇIKIŞ yazıları
  const arrow = (x, z) => {
    kit.box(2.2, 0.02, 0.22, white, x, Y + 0.01, z, { cast: false });
    for (const s of [-1, 1]) kit.box(0.9, 0.02, 0.2, white, x + 0.85, Y + 0.012, z + s * 0.3, { cast: false, ry: s * 0.75 });
  };
  for (const z of [4.65, 9.25, 14.3]) for (const x of [-17.5, 5.5, 17]) if (!(z > 14 && Math.abs(x) > 15)) arrow(x, z);
  for (const [z0, z1] of [[3.7, 5.9], [7.4, 11.1], [12.7, 15.6]]) for (const x of [-15, 15]) kit.box(0.14, 0.02, z1 - z0, white, x, Y + 0.01, (z0 + z1) / 2, { cast: false });
  const tag = (txt, x) => kit.sign(`bz_yer_${txt}`, txt, 0.9, x, Y + 0.03, front - 2.6, 0, { color: '#ffffff', font: '900 110px Arial, sans-serif', light: false, opaque: false });
  const gi = tag('GİRİŞ', -17.5), ci = tag('ÇIKIŞ', 17.5);
  [gi, ci].forEach((o) => {
    o.rotation.set(-PI / 2, 0, 0);
  });
  // fiyat totemi (ön doğu köşesi, çıkış ağzının yanında)
  {
    const tx = w / 2 - 1.2, tz = front - 1.6;
    kit.box(1.5, 6.8, 0.5, M('#14161b', 0.5, 0.3), tx, Y, tz);
    kit.box(1.56, 1.1, 0.56, green, tx, Y + 5.7, tz);
    kit.sign('bz_totem', 'NEON', 0.6, tx, Y + 6.25, tz + 0.29, 0, { color: '#ffffff', font: '900 120px Arial, sans-serif', light: false });
    [['BENZİN', '52.40'], ['DİZEL', '54.10'], ['LPG', '26.90']].forEach(([a, b], i) => {
      kit.sign(`bz_f_${a}`, a, 0.22, tx, Y + 5.05 - i * 0.9, tz + 0.27, 0, { color: '#ffffff', font: '800 90px Arial, sans-serif', light: false });
      kit.sign(`bz_p_${a}`, b, 0.42, tx, Y + 4.7 - i * 0.9, tz + 0.27, 0, { color: '#ffb000', font: '900 110px "Courier New", monospace', light: false });
    });
    kit.solid(tx, tz, 0.8, 0.3);
  }
  // hava-su noktası (marketin batısında, şeridin dışında)
  {
    const x = -w / 2 + 2.2, z = 0.4;
    kit.box(0.6, 1.4, 0.45, M('#1d4f9a', 0.5), x, Y, z);
    kit.box(0.5, 0.3, 0.02, M('#ffffff', 0.4), x, Y + 1.05, z + 0.24, { cast: false });
    kit.sign('bz_hava', 'HAVA · SU', 0.26, x, Y + 1.7, z + 0.24, 0, { color: '#ffffff', bg: '#1d4f9a', font: '900 90px Arial, sans-serif', light: false, opaque: true });
    kit.solid(x, z, 0.35, 0.3);
  }
  // oto yıkama (marketin doğusunda, açık ağızlı bölme)
  {
    const x = w / 2 - 5.2, z = -6.5, ww = 6, dd = 9, hh = 4.6;
    const wm = M('#e8ecf0', 0.5), bl = M('#1d6fd0', 0.5);
    kit.box(0.35, hh, dd, wm, x - ww / 2, Y, z);
    kit.box(0.35, hh, dd, wm, x + ww / 2, Y, z);
    kit.box(ww + 0.35, 0.5, dd, wm, x, Y + hh, z);
    kit.box(ww, hh, 0.3, wm, x, Y, z - dd / 2);
    kit.box(ww + 0.4, 0.8, 0.2, bl, x, Y + hh - 0.4, z + dd / 2 + 0.1);
    kit.sign('bz_yikama', 'OTO YIKAMA', 0.5, x, Y + hh - 0.4, z + dd / 2 + 0.22, 0, { color: '#ffffff', font: '900 100px Arial, sans-serif', light: false });
    // tüylü renkli yıkama fırçaları (iki dikey yan fırça + üstte yatay fırça taşıyıcısı)
    for (const sx of [-1, 1]) {
      carWashBrush(kit, x + sx * 1.75, Y + 0.05, z - 1, 3.0, 0.85);
      kit.solid(x + sx * (ww / 2), z, 0.2, dd / 2);
    }
    {
      const top = carWashBrush(kit, x, Y + hh - 1.0, z + 1.6, ww - 1.4, 0.55);
      top.rotation.z = -PI / 2; // yerel +y → +x (bölme boyunca)
      top.position.set(x - (ww - 1.4) / 2 - 0.25, Y + hh - 1.1, z + 1.6);
      kit.box(ww - 0.2, 0.25, 0.25, M('#3a3d44', 0.4, 0.6), x, Y + hh - 0.6, z + 1.6);
    }
    kit.solid(x, z - dd / 2, ww / 2, 0.2);
  }
  // marketin önünde 3 park yeri (batı tarafı)
  for (let i = 0; i < 4; i++) kit.box(0.12, 0.02, 4.6, white, -w / 2 + 3.6 + i * 2.7, Y + 0.01, -4.8, { cast: false });
  void islands;
}

// --- MERDİVEN: kaldırımdan yüksekteki bir kapıya (stadyum) -----------------------------------------------
// (x, z): alt basamağın dış kenarının ortası; dx,dz: yukarı yön; width: genişlik; y0 → y1 yükseklik
export function buildStairs(group, mat, rail, { x, z, dx, dz, width, y0, y1, run = 0.42 }) {
  const rise = y1 - y0;
  const n = Math.max(2, Math.round(rise / 0.17));
  const rh = rise / n;
  const rx = -dz, rz = dx;
  const yaw = Math.atan2(dx, dz);
  const steps = [];
  for (let k = 0; k < n; k++) {
    const t0 = k * run;
    const top = y0 + rh * (k + 1);
    const h = top - (y0 - 0.6);
    const g = new THREE.BoxGeometry(width, h, run * (n - k) + 0.02);
    const m = new THREE.Mesh(g, mat);
    const cxk = x + dx * (t0 + (run * (n - k)) / 2), czk = z + dz * (t0 + (run * (n - k)) / 2);
    m.position.set(cxk, y0 - 0.6 + h / 2, czk);
    m.rotation.y = yaw;
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    steps.push({ x: x + dx * (t0 + run / 2), z: z + dz * (t0 + run / 2), top, along: t0 });
  }
  // yan korkuluklar
  const L = run * n;
  for (const s of [-1, 1]) {
    const ox = rx * s * (width / 2 - 0.1), oz = rz * s * (width / 2 - 0.1);
    // dikmeler basamağın üstüne oturur (her basamakta bir), tırabzan + ara lama
    for (let k = 0; k < n; k += Math.max(1, Math.round(n / 5))) {
      const t = k * run + run / 2;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.0, 8), rail);
      p.position.set(x + dx * t + ox, y0 + rh * (k + 1) + 0.5, z + dz * t + oz);
      p.castShadow = true;
      group.add(p);
    }
    const pe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.0, 8), rail);
    pe.position.set(x + dx * (L - run / 2) + ox, y1 + 0.5, z + dz * (L - run / 2) + oz);
    group.add(pe);
    for (const [hy, th] of [[1.0, 0.07], [0.5, 0.035]]) {
      const hr = new THREE.Mesh(new THREE.BoxGeometry(th, th, Math.hypot(L, rise) + 0.1), rail);
      hr.position.set(x + dx * (L / 2) + ox, y0 + rh + (rise - rh) / 2 + hy, z + dz * (L / 2) + oz);
      hr.rotation.order = 'YXZ';
      hr.rotation.y = yaw;
      hr.rotation.x = -Math.atan2(rise, L);
      hr.castShadow = true;
      group.add(hr);
    }
  }
  return { n, rh, run, L, steps, x, z, dx, dz, width, y0, y1 };
}

// --- MÜSTAKİL EV (oyuncunun evine benzer: krem sıva, koyu ahşap beşik çatı, baca, beyaz doğrama, ahşap çit) ---------
// 2 katlı. Bahçe kapısı ↔ taş yol ↔ ev kapısı aynı hizada (giriş yolu kapıdan bağımsız değil). Garaj varsa araç
// yolu garajın tam önünden. Her ev tohumdan farklı: duvar tonu, çatı rengi, balkon, sundurma, panjur, garaj.
const HOUSE_WALL = ['#efe3c8', '#ead9bd', '#f2e8d4', '#e6d6bf', '#efe0cc', '#e3dccb', '#f0e6cf'];
const HOUSE_ROOF = ['#3b2a26', '#4a2f26', '#5a3328', '#2f2a28', '#6e3a28', '#7a3a24'];
export function buildHouse2(kit, lot, seed) {
  const R = rng(seed * 31 + 5);
  const { w, d } = lot;
  const Y = 0.12;
  kit.floor('cim', w, d, 0, 0, Y);
  const wallC = pick(R, HOUSE_WALL), roofC = pick(R, HOUSE_ROOF);
  const garage = w >= 15 && R() < 0.6;
  const bw = Math.min(w - (garage ? 6.2 : 3), 9 + R() * 2.5), bd = Math.min(d - 5, 7.5 + R() * 1.5);
  const bx0 = garage ? -w / 2 + 1.2 + bw / 2 : (R() - 0.5) * Math.max(0, w - bw - 3) * 0.5;
  const bz0 = -d / 2 + 1.0 + bd / 2;
  const FZ = bz0 + bd / 2;
  const FH = 2.9, H = FH * 2;
  kit.wallBox('boya_krem', bw, H, bd, bx0, Y, bz0, { tint: wallC });
  kit.solid(bx0, bz0, bw / 2, bd / 2);
  kit.blocker(bw, H, bd, bx0, Y, bz0);
  // taş kaide + kat silmesi
  kit.box(bw + 0.1, 0.45, bd + 0.1, M('#9a9184', 0.85), bx0, Y, bz0);
  kit.box(bw + 0.2, 0.14, bd + 0.2, M('#f4f0e8', 0.7), bx0, Y + FH - 0.07, bz0);
  // beşik çatı (sırt bina boyunca), saçak taşkın
  const rh = 2.2 + R() * 0.6;
  const shape = new THREE.Shape();
  shape.moveTo(-bd / 2 - 0.7, 0);
  shape.lineTo(bd / 2 + 0.7, 0);
  shape.lineTo(0, rh);
  shape.closePath();
  const rg = new THREE.ExtrudeGeometry(shape, { depth: bw + 1.0, bevelEnabled: false });
  rg.translate(0, 0, -(bw + 1.0) / 2);
  kit.mesh(rg, M(roofC, 0.75), bx0, Y + H, bz0, PI / 2).castShadow = true;
  // alın üçgenleri (duvar renginde) — çatının iki ucu
  const gab = new THREE.ShapeGeometry((() => { const sh = new THREE.Shape(); sh.moveTo(-bd / 2, 0); sh.lineTo(bd / 2, 0); sh.lineTo(0, rh - 0.45); sh.closePath(); return sh; })());
  for (const sx of [-1, 1]) kit.mesh(gab, M(wallC, 0.9), bx0 + sx * (bw / 2 + 0.01), Y + H, bz0, sx * PI / 2);
  kit.box(0.7, rh + 1.4, 0.7, M(pick(R, ['#8a5a44', '#a0705a', wallC]), 0.8), bx0 + bw / 2 - 1.4, Y + H, bz0 - bd / 5);
  // kapı (ön cephe ortası, ya da hafif yana) + sundurma
  const doorX = bx0 + (R() < 0.5 ? 0 : (R() < 0.5 ? -1 : 1) * Math.min(2, bw / 2 - 1.4));
  kit.box(1.15, 2.2, 0.1, M(pick(R, ['#6a4a32', '#5a3a24', '#3a2a1e']), 0.6), doorX, Y + 0.45, FZ + 0.05);
  kit.box(2.4, 0.14, 1.4, M('#f4f0e8', 0.7), doorX, Y + 2.85, FZ + 0.7);
  for (const sx of [-1, 1]) kit.cyl(0.06, 0.06, 2.4, M('#f4f0e8', 0.6), doorX + sx * 1.05, Y + 0.45, FZ + 1.3, 8);
  kit.box(2.2, 0.45, 1.6, M('#b9b2a6', 0.85), doorX, Y, FZ + 0.8); // basamak
  // pencereler (cam + beyaz doğrama + panjur)
  const glass = glassMat('#6f8fa6');
  const frame = M('#ffffff', 0.55);
  const shut = R() < 0.55 ? M(pick(R, ['#3f5f3a', '#6b4a32', '#2f4f6a', '#8c3a2a']), 0.7) : null;
  const win = (x, y, z, ry, ww = 1.1, hh = 1.35) => {
    const nx = Math.sin(ry), nz = Math.cos(ry);
    kit.box(ww + 0.16, hh + 0.16, 0.06, frame, x + nx * 0.03, y, z + nz * 0.03, { ry, cast: false });
    kit.box(ww - 0.06, hh - 0.06, 0.07, glass, x + nx * 0.05, y + 0.05, z + nz * 0.05, { ry, cast: false });
    kit.box(0.05, hh - 0.06, 0.08, frame, x + nx * 0.06, y + 0.05, z + nz * 0.06, { ry, cast: false });
    kit.box(ww + 0.3, 0.07, 0.22, M('#e6e0d4', 0.8), x + nx * 0.1, y - 0.07, z + nz * 0.1, { ry, cast: false });
    if (shut) for (const s2 of [-1, 1]) kit.box(ww * 0.5, hh + 0.05, 0.05, shut, x + Math.cos(ry) * s2 * ww * 0.78 + nx * 0.05, y, z - Math.sin(ry) * s2 * ww * 0.78 + nz * 0.05, { ry, cast: false });
  };
  const cols = Math.max(2, Math.floor(bw / 2.6));
  for (let f = 0; f < 2; f++) {
    const y = Y + 0.95 + f * FH;
    for (let c = 0; c < cols; c++) {
      const x = bx0 - bw / 2 + (bw / cols) * (c + 0.5);
      if (f === 0 && Math.abs(x - doorX) < 1.3) continue;
      win(x, y, FZ, 0);
      win(x, y, bz0 - bd / 2, PI);
    }
    for (const sx of [-1, 1]) win(bx0 + sx * bw / 2, y, bz0, sx * PI / 2, 1.0, 1.25);
  }
  // üst katta balkon (bazılarında)
  if (R() < 0.6) {
    const bxp = bx0 + (doorX - bx0) * 0.3;
    kit.box(3.2, 0.15, 1.2, M('#f4f0e8', 0.7), bxp, Y + FH - 0.05, FZ + 0.6);
    kit.box(3.2, 0.05, 0.05, M('#3a2a1e', 0.6), bxp, Y + FH + 1.0, FZ + 1.18, { cast: false });
    for (let k = 0; k <= 10; k++) kit.box(0.05, 0.95, 0.05, M('#6a4a32', 0.6), bxp - 1.55 + k * 0.31, Y + FH + 0.1, FZ + 1.18, { cast: false });
  }
  // garaj (krem, koyu çatı, kepenk) — araç yolu tam önünde
  let gx = null;
  if (garage) {
    gx = bx0 + bw / 2 + 0.4 + 2.2;
    const gz = bz0 + bd / 2 - 3.2;
    kit.wallBox('boya_krem', 4.4, 2.9, 6.4, gx, Y, gz, { tint: wallC });
    kit.box(4.8, 0.22, 6.8, M(roofC, 0.75), gx, Y + 2.9, gz);
    kit.box(3.6, 2.3, 0.06, M('#d9d6cf', 0.6, 0.2), gx, Y, gz + 3.22);
    for (let k = 0; k < 9; k++) kit.box(3.6, 0.03, 0.07, M('#b9b6ae', 0.6), gx, Y + 0.2 + k * 0.25, gz + 3.24, { cast: false });
    kit.solid(gx, gz, 2.2, 3.2);
    kit.floor('beton', 3.8, d / 2 - (gz + 3.2), gx, (gz + 3.2 + d / 2) / 2, Y + 0.015);
  }
  // taş yol: bahçe kapısından ev kapısına (aynı hizada)
  kit.floor('kaldirim', 1.6, d / 2 - (FZ + 1.6), doorX, (FZ + 1.6 + d / 2) / 2, Y + 0.012);
  // ahşap çit + bahçe kapısı (kapı hizasında açıklık), garaj önünde açıklık
  const fence = M(pick(R, ['#8a6a4a', '#7a5a3c', '#f2efe8']), 0.8);
  const fz = d / 2 - 0.2;
  const gaps = [[doorX - 0.9, doorX + 0.9]];
  if (gx != null) gaps.push([gx - 2.0, gx + 2.0]);
  gaps.sort((a, b) => a[0] - b[0]);
  let x0 = -w / 2;
  const run = (a, b, z, along = true) => {
    if (b - a < 0.3) return;
    if (along) {
      kit.box(b - a, 0.08, 0.06, fence, (a + b) / 2, Y + 0.85, z, { cast: false });
      kit.box(b - a, 0.08, 0.06, fence, (a + b) / 2, Y + 0.4, z, { cast: false });
      for (let x = a + 0.1; x < b; x += 0.22) kit.box(0.09, 1.0, 0.04, fence, x, Y, z, { cast: false });
      kit.solid((a + b) / 2, z, (b - a) / 2, 0.08);
    }
  };
  for (const [a, b] of gaps) {
    run(x0, a, fz);
    x0 = b;
  }
  run(x0, w / 2, fz);
  // yan + arka çit (alçak çalı)
  const hedge = M('#3f6b34', 0.9);
  kit.box(w - 0.2, 0.9, 0.5, hedge, 0, Y, -d / 2 + 0.3);
  for (const sx of [-1, 1]) kit.box(0.5, 0.9, d - 0.8, hedge, sx * (w / 2 - 0.3), Y, 0.1);
  kit.solid(0, -d / 2 + 0.3, w / 2, 0.25);
  for (const sx of [-1, 1]) kit.solid(sx * (w / 2 - 0.3), 0.1, 0.25, d / 2 - 0.4);
  // bahçe: çiçeklik + posta kutusu
  kit.item('planter', doorX + 1.6, FZ + 2.0, 0, 0, { y: Y, solid: false });
  kit.box(0.35, 1.1, 0.3, M('#c8141e', 0.6), doorX + 1.3, Y, fz - 0.4);
  return { doorX, gx };
}

// --- PİKNİK ALANI (denize dönük): çim, ahşap piknik masaları, mangallar, banklar denize bakar, büyük ağaçlar gölge,
// batı kenarında seyir korkuluğu. seaDir: yerel koordinatta denize doğru birim yön [x, z]
export function buildPicnic(kit, lot, seaDir) {
  const { w, d } = lot;
  const Y = 0.12;
  kit.floor('cim', w, d, 0, 0, Y);
  const [sx, sz] = seaDir;
  const ry = Math.atan2(sx, sz); // denize bakan yön
  const wood = M('#8a5a36', 0.75), dark = M('#5a3a24', 0.8);
  // seyir korkuluğu (deniz tarafı kenar)
  const ex = sx * (w / 2 - 0.4), ez = sz * (d / 2 - 0.4);
  const along = Math.abs(sx) > Math.abs(sz) ? d - 1 : w - 1;
  for (let t = -along / 2; t <= along / 2; t += 2) {
    const px = ex + (Math.abs(sx) > Math.abs(sz) ? 0 : t), pz = ez + (Math.abs(sx) > Math.abs(sz) ? t : 0);
    kit.item('korkuluk', px, pz, Math.abs(sx) > Math.abs(sz) ? 2 : 0, 0, { y: Y, solid: false });
  }
  // denize bakan banklar (korkuluğun önünde)
  for (const t of [-0.3, 0, 0.3]) {
    const px = sx * (w / 2 - 2.0) + (Math.abs(sx) > Math.abs(sz) ? 0 : t * w), pz = sz * (d / 2 - 2.0) + (Math.abs(sx) > Math.abs(sz) ? t * d : 0);
    const o = kit.item('parkbench', px, pz, 0, 0, { y: Y });
    if (o) o.rotation.y = ry + PI;
  }
  // piknik masaları (masa + iki bank) ve mangallar
  const tables = [[-0.22, -0.18], [0.2, -0.2], [-0.2, 0.22], [0.18, 0.18]];
  tables.forEach(([u, v], i) => {
    const x = u * w - sx * 2.5, z = v * d - sz * 2.5;
    const g = new THREE.Group();
    g.position.set(x, Y, z);
    g.rotation.y = ry;
    kit.add(g);
    const add = (geo, m, px, py, pz) => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(px, py, pz);
      o.castShadow = true;
      o.receiveShadow = true;
      g.add(o);
    };
    add(new THREE.BoxGeometry(2.0, 0.08, 0.9), wood, 0, 0.76, 0);
    for (const s2 of [-1, 1]) {
      add(new THREE.BoxGeometry(2.0, 0.06, 0.3), wood, 0, 0.45, s2 * 0.75);
      add(new THREE.BoxGeometry(0.08, 0.74, 1.8), dark, s2 * 0.8, 0.38, 0);
    }
    kit.solid(x, z, 1.0, 0.9, ry);
    // v239: piknik bankları oturulur (bank başına iki kişi, yüz masaya dönük)
    for (const s2 of [-1, 1]) for (const bx of [-0.5, 0.5]) kit.seats.push({ o: g, x: bx, y: 0.5, z: s2 * 0.75, yaw: s2 > 0 ? PI : 1e-4 });
    if (i % 2 === 0) {
      // mangal: tuğla ayak + taş tabla + çelik ızgara kutusu (köz parıltısı) + ızgara telleri + baca
      const mx = x + Math.cos(ry) * 2.2, mz = z - Math.sin(ry) * 2.2;
      const mg = new THREE.Group();
      mg.position.set(mx, Y, mz);
      mg.rotation.y = ry;
      kit.add(mg);
      const put = (geo, m, px, py, pz) => {
        const o = new THREE.Mesh(geo, m);
        o.position.set(px, py, pz);
        o.castShadow = true;
        o.receiveShadow = true;
        mg.add(o);
        return o;
      };
      const brick = M('#9a4a32', 0.9), slab = M('#b9b2a6', 0.85), steel = M('#2a2a2c', 0.45, 0.7);
      for (const sx2 of [-0.48, 0.48]) put(new THREE.BoxGeometry(0.24, 0.72, 0.62), brick, sx2, 0.36, 0);
      put(new THREE.BoxGeometry(1.3, 0.08, 0.72), slab, 0, 0.76, 0);
      put(new THREE.BoxGeometry(0.8, 0.22, 0.48), steel, 0, 0.91, 0);
      put(new THREE.BoxGeometry(0.74, 0.02, 0.42), M('#ff6a1a', 0.6, 0, { emissive: '#ff4a0a', emissiveIntensity: 0.7 }), 0, 0.95, 0);
      for (let k = 0; k < 9; k++) put(new THREE.BoxGeometry(0.012, 0.012, 0.46), M('#9aa0a8', 0.3, 0.8), -0.36 + k * 0.09, 1.03, 0);
      put(new THREE.BoxGeometry(0.82, 0.02, 0.02), M('#9aa0a8', 0.3, 0.8), 0, 1.03, -0.23);
      put(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 8), steel, 0.32, 1.3, -0.2);
      kit.solid(mx, mz, 0.65, 0.36, ry);
    }
  });
  kit.item('copkutusu', -sx * (w / 2 - 1.2) + (Math.abs(sx) > Math.abs(sz) ? 0 : w / 2 - 1.2), -sz * (d / 2 - 1.2) + (Math.abs(sx) > Math.abs(sz) ? d / 2 - 1.2 : 0), 0, 0, { y: Y });
  kit.sign('piknik_tabela', 'PİKNİK ALANI', 0.45, -sx * (w / 2 - 0.6), Y + 1.6, -sz * (d / 2 - 0.6), ry + PI, { color: '#ffffff', bg: '#2f6b3a', font: '900 100px Arial, sans-serif', light: false, opaque: true });
  kit.box(0.1, 1.6, 0.1, dark, -sx * (w / 2 - 0.6) - Math.cos(ry) * 1.3, Y, -sz * (d / 2 - 0.6) + Math.sin(ry) * 1.3);
}

// --- OTO YIKAMA FIRÇASI: gerçekteki gibi tüylü, renkli şeritler (dikey dönen silindir) ---------------------------
export function carWashBrush(kit, x, y, z, h = 2.8, r = 0.62) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  kit.add(g);
  const bands = ['#1e6fe0', '#e8242d', '#ffd23f', '#1e6fe0', '#2fb24a', '#e8242d', '#1e6fe0', '#ffd23f'];
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, h + 0.4, 8), M('#b9bec4', 0.3, 0.8));
  core.position.y = h / 2 + 0.2;
  g.add(core);
  const nB = 11, per = 32;
  const geo = new THREE.BoxGeometry(0.03, h / nB * 0.95, r);
  geo.translate(0, 0, r / 2 + 0.08);
  const R = rng(Math.round(x * 13 + z * 7));
  for (let b = 0; b < nB; b++) {
    const mat = M(bands[b % bands.length], 0.95);
    for (let i = 0; i < per; i++) {
      const o = new THREE.Mesh(geo, mat);
      o.position.y = 0.25 + (b + 0.5) * (h / nB);
      o.rotation.y = (i / per) * PI * 2 + b * 0.13 + R() * 0.08;
      o.rotation.x = (R() - 0.5) * 0.35; // sarkık, tüylü dağınıklık
      o.scale.z = 0.8 + R() * 0.35;
      o.castShadow = false;
      g.add(o);
    }
  }
  // üst göbek + taşıyıcı
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 12), M('#3a3d44', 0.4, 0.6));
  cap.position.y = h + 0.45;
  g.add(cap);
  return g;
}
