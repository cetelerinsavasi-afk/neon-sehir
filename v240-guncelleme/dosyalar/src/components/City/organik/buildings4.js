// =============================================================================
// v6 — prototipin kendi yapıları (2): tek tip gerçekçi konteyner, gerçekçi saksı, sade-modern müstakil ev,
// sensörlü sürgülü kapılı dükkân birimi, tek katlı beyaz tuğla atölye binası.
// Yerel eksen: parselin önü +z, sağ +x.
// =============================================================================
import * as THREE from 'three';
import { M } from '../kit.js';
import { glassMat, clearGlass, shrinkCanvas } from './textures3.js';

const PI = Math.PI;
export function rng(seed) {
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

// ============ KONTEYNER (20 ft: 6,06 × 2,44 × 2,59 m) — tek model, tek doku atlası, renk malzemeden ============
export const CONT = { L: 6.06, W: 2.44, H: 2.59 };
let CONT_TEX = null, CONT_GEO = null;
const CONT_MATS = new Map();
function containerAtlas() {
  if (CONT_TEX) return CONT_TEX;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d');
  const R = rng(9);
  // yan yüz (u 0–0,75, v 0,5–1 → tuvalin üst yarısı sol): dikey oluklar
  const side = (x0, y0, w, h, ribs) => {
    g.fillStyle = '#d8d8d8';
    g.fillRect(x0, y0, w, h);
    const rw = w / ribs;
    for (let i = 0; i < ribs; i++) {
      const x = x0 + i * rw;
      const gr = g.createLinearGradient(x, 0, x + rw, 0);
      gr.addColorStop(0, '#a9a9a9');
      gr.addColorStop(0.18, '#f2f2f2');
      gr.addColorStop(0.5, '#e2e2e2');
      gr.addColorStop(0.82, '#bdbdbd');
      gr.addColorStop(1, '#9a9a9a');
      g.fillStyle = gr;
      g.fillRect(x, y0 + 6, rw, h - 12);
    }
    // üst / alt kiriş
    g.fillStyle = '#8f8f8f';
    g.fillRect(x0, y0, w, 7);
    g.fillRect(x0, y0 + h - 9, w, 9);
    // kir, pas lekesi
    for (let i = 0; i < 26; i++) {
      const x = x0 + R() * w, y = y0 + R() * h, r = 6 + R() * 22;
      const gg = g.createRadialGradient(x, y, 0, x, y, r);
      gg.addColorStop(0, `rgba(${R() < 0.5 ? '120,70,40' : '60,55,50'},.18)`);
      gg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gg;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // akıntı izleri
    for (let i = 0; i < 18; i++) {
      g.fillStyle = 'rgba(70,60,50,.10)';
      g.fillRect(x0 + R() * w, y0 + 8, 1.5 + R() * 2, h * (0.2 + R() * 0.6));
    }
  };
  side(0, 0, 768, 256, 44);
  side(0, 256, 768, 256, 30); // üst yüz (daha geniş oluk)
  side(768, 256, 256, 256, 14); // ön (kapısız) uç
  // kapı ucu (u 0,75–1, v 0,5–1 → tuvalin sağ üstü): iki kanat + 4 kilit kolu + menteşe
  {
    const x0 = 768, y0 = 0, w = 256, h = 256;
    g.fillStyle = '#cfcfcf';
    g.fillRect(x0, y0, w, h);
    for (let i = 0; i < 2; i++) {
      const dx = x0 + 8 + i * (w / 2 - 4);
      g.fillStyle = '#dedede';
      g.fillRect(dx, y0 + 10, w / 2 - 12, h - 22);
      for (let k = 0; k < 5; k++) {
        g.fillStyle = k % 2 ? '#c9c9c9' : '#e8e8e8';
        g.fillRect(dx + 6, y0 + 16 + k * ((h - 34) / 5), w / 2 - 24, (h - 34) / 5 - 3);
      }
    }
    g.fillStyle = '#5a5a5a';
    for (const fx of [0.2, 0.38, 0.62, 0.8]) {
      g.fillRect(x0 + w * fx - 3, y0 + 8, 6, h - 18);
      g.fillRect(x0 + w * fx - 9, y0 + h * 0.55, 18, 8);
    }
    g.fillStyle = '#7a7a7a';
    g.fillRect(x0 + w / 2 - 2, y0 + 8, 4, h - 18);
  }
  const t = new THREE.CanvasTexture(shrinkCanvas(c, 0.5)); // v239: yarı boy (konteynerler küçük; bellek ¼)
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  CONT_TEX = t;
  return t;
}
function containerGeo() {
  if (CONT_GEO) return CONT_GEO;
  const g = new THREE.BoxGeometry(CONT.L, CONT.H, CONT.W);
  const uv = g.getAttribute('uv');
  // yüz sırası: +x (kapı), -x (ön uç), +y (üst), -y (alt), +z, -z (yanlar). Her yüz 4 köşe.
  const rect = [[0.75, 0.5, 1, 1], [0.75, 0, 1, 0.5], [0, 0, 0.75, 0.5], [0, 0, 0.75, 0.5], [0, 0.5, 0.75, 1], [0, 0.5, 0.75, 1]];
  for (let f = 0; f < 6; f++) {
    const [u0, v0, u1, v1] = rect[f];
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    }
  }
  CONT_GEO = g;
  return g;
}
export const CONT_COLORS = ['#1f4f8a', '#a8322a', '#2f6b3a', '#c9c7c0', '#d07a2a', '#5a3d2b', '#2a7f86', '#1f4f8a', '#a8322a'];
export function containerMat(col) {
  let m = CONT_MATS.get(col);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ map: containerAtlas(), color: col, roughness: 0.72, metalness: 0.25 });
    m.userData.shared = true;
    CONT_MATS.set(col, m);
  }
  return m;
}
// (x, y, z) taban merkezi, ry: uzun eksenin açısı (0 = +x)
export function container(parent, x, y, z, ry, col) {
  const m = new THREE.Mesh(containerGeo(), containerMat(col));
  m.position.set(x, y + CONT.H / 2, z);
  m.rotation.y = ry;
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

// ============ SAKSI: duvarlı kasa (toprak kenarın birkaç cm altında, titreme yok) + uzun yapraklı bitki + çiçekler ============
const PLANT = {};
function plantMats() {
  if (PLANT.box) return PLANT;
  PLANT.box = M('#9c8f7e', 0.85); // kumtaşı / beton kasa
  PLANT.rim = M('#c9bfae', 0.8);
  PLANT.soil = M('#3e2c20', 0.98);
  PLANT.leaf = [M('#3f7a34', 0.8, 0, { side: THREE.DoubleSide }), M('#4f8a3c', 0.8, 0, { side: THREE.DoubleSide }), M('#2f6328', 0.8, 0, { side: THREE.DoubleSide })];
  PLANT.flower = [M('#e8344a', 0.6), M('#f2c230', 0.6), M('#9a4ad0', 0.6), M('#ffffff', 0.6), M('#f07a2a', 0.6), M('#ff7ab0', 0.6)];
  // uzun sivri yaprak (eğik şerit)
  const lg = new THREE.PlaneGeometry(0.07, 0.42, 1, 3);
  lg.translate(0, 0.21, 0);
  const p = lg.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    p.setX(i, p.getX(i) * (1 - (y / 0.42) ** 2 * 0.9));
    p.setZ(i, (y / 0.42) ** 2 * 0.12);
  }
  lg.computeVertexNormals();
  PLANT.leafGeo = lg;
  // çiçek: 5 yapraklı düz taç + göbek
  const fg = new THREE.CircleGeometry(0.065, 5);
  fg.rotateX(-PI / 2);
  PLANT.flowerGeo = fg;
  PLANT.eyeGeo = new THREE.SphereGeometry(0.022, 6, 4);
  PLANT.eye = M('#f2c230', 0.6);
  PLANT.stemGeo = new THREE.CylinderGeometry(0.007, 0.009, 0.3, 4);
  return PLANT;
}
export function realPlanter(item, seed = 1) {
  const P = plantMats();
  item.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(item.matrixWorld).invert();
  const bb = new THREE.Box3().setFromObject(item).applyMatrix4(inv);
  let w = Math.max(0.5, bb.max.x - bb.min.x), d = Math.max(0.4, bb.max.z - bb.min.z);
  const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
  w = Math.min(w, 3.2);
  d = Math.min(d, 1.6);
  [...item.children].forEach((c) => item.remove(c));
  const R = rng(seed);
  const add = (geo, mat, x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, cast = true) => {
    const o = new THREE.Mesh(geo, mat);
    o.position.set(cx + x, y, cz + z);
    o.rotation.y = ry;
    o.scale.set(sx, sy, sz);
    o.castShadow = cast;
    o.receiveShadow = true;
    item.add(o);
    return o;
  };
  const H = 0.5, T = 0.08;
  // kasa: dört duvar + taban (içi boş), üstte ince kenar; toprak kenarın 5 cm altında
  add(new THREE.BoxGeometry(w, H, T), P.box, 0, H / 2, d / 2 - T / 2);
  add(new THREE.BoxGeometry(w, H, T), P.box, 0, H / 2, -d / 2 + T / 2);
  add(new THREE.BoxGeometry(T, H, d - 2 * T), P.box, w / 2 - T / 2, H / 2, 0);
  add(new THREE.BoxGeometry(T, H, d - 2 * T), P.box, -w / 2 + T / 2, H / 2, 0);
  add(new THREE.BoxGeometry(w + 0.04, 0.05, T + 0.04), P.rim, 0, H + 0.025, d / 2 - T / 2);
  add(new THREE.BoxGeometry(w + 0.04, 0.05, T + 0.04), P.rim, 0, H + 0.025, -d / 2 + T / 2);
  add(new THREE.BoxGeometry(T + 0.04, 0.05, d - 2 * T), P.rim, w / 2 - T / 2, H + 0.025, 0);
  add(new THREE.BoxGeometry(T + 0.04, 0.05, d - 2 * T), P.rim, -w / 2 + T / 2, H + 0.025, 0);
  add(new THREE.BoxGeometry(w - 2 * T, 0.04, d - 2 * T), P.soil, 0, H - 0.07, 0, 0, 1, 1, 1, false);
  // yapraklar: demet demet, dışa eğik uzun yapraklar
  const tufts = Math.max(3, Math.round(w * d * 9));
  for (let t = 0; t < tufts; t++) {
    const x = (R() - 0.5) * (w - 0.25), z = (R() - 0.5) * (d - 0.25);
    for (let k = 0; k < 6; k++) {
      const lf = add(P.leafGeo, P.leaf[(t + k) % 3], x, H - 0.06, z, (k / 6) * PI * 2 + R(), 0.9 + R() * 0.5, 0.8 + R() * 0.6, 1, false);
      lf.rotation.x = -0.35 - R() * 0.4;
      lf.rotation.order = 'YXZ';
    }
  }
  const fc = P.flower[Math.floor(R() * P.flower.length)], fc2 = P.flower[Math.floor(R() * P.flower.length)];
  const nf = Math.max(5, Math.round(w * d * 22));
  for (let i = 0; i < nf; i++) {
    const x = (R() - 0.5) * (w - 0.25), z = (R() - 0.5) * (d - 0.25);
    const y = H + 0.18 + R() * 0.14;
    add(P.stemGeo, P.leaf[0], x, y - 0.15, z, 0, 1, 1, 1, false);
    add(P.flowerGeo, R() < 0.7 ? fc : fc2, x, y, z, R() * 6, 1, 1, 1, false);
    add(P.eyeGeo, P.eye, x, y + 0.012, z, 0, 1, 1, 1, false);
  }
}

// ============ SADE-MODERN MÜSTAKİL EV (2 katlı) ============
// Düz çatı, beyaz sıva + ahşap kaplama vurgusu, antrasit doğrama, büyük camlar, üst katta konsol çıkma,
// metal-ahşap çıtalı bahçe çiti. Bahçe kapısı ↔ yaya yolu ↔ ev kapısı aynı hizada; garaj / otopark yolu ayrı.
export function buildModernHouse(kit, lot, seed) {
  const R = rng(seed * 17 + 3);
  const { w, d } = lot;
  const Y = 0.12;
  kit.floor('cim', w, d, 0, 0, Y);
  const white = M(pick(R, ['#f4f3ef', '#eceae4', '#f2f0ea', '#e4e2dc']), 0.85);
  const accent = pick(R, ['wood', 'wood', 'dark', 'stone']);
  const accM = accent === 'wood' ? M(pick(R, ['#9a6a42', '#8a5a36', '#a87a4e']), 0.75) : accent === 'dark' ? M('#3a3d42', 0.6) : M('#a39a8c', 0.85);
  const frame = M('#2e3134', 0.45, 0.4);
  const glass = glassMat('#6a8a9a');
  const carport = w >= 15;
  const bw = Math.min(w - (carport ? 5.8 : 2.6), 9 + R() * 2), bd = Math.min(d - 5.2, 8 + R() * 1.2);
  const bx0 = carport ? -w / 2 + 1.2 + bw / 2 : 0;
  const bz0 = -d / 2 + 1.0 + bd / 2;
  const FZ = bz0 + bd / 2;
  const FH = 3.0;
  // zemin kat
  kit.box(bw, FH, bd, white, bx0, Y, bz0);
  // üst kat: öne doğru 1,2 m konsol çıkma, yarısı ahşap / koyu kaplama
  const ub = bw * (0.75 + R() * 0.2), ux = bx0 + (R() < 0.5 ? -1 : 1) * (bw - ub) / 2;
  kit.box(ub, FH, bd + 1.2, white, ux, Y + FH, bz0 + 0.6);
  kit.box(ub * 0.45, FH - 0.02, 0.06, accM, ux + ub * 0.27, Y + FH, FZ + 1.25);
  kit.box(bw + 0.2, 0.25, bd + 0.2, M('#d9d7d0', 0.7), bx0, Y + FH - 0.05, bz0); // kat döşemesi çıkıntısı
  kit.box(ub + 0.3, 0.3, bd + 1.5, M('#d9d7d0', 0.7), ux, Y + FH * 2, bz0 + 0.6); // düz çatı saçağı
  kit.box(ub - 0.4, 0.6, bd + 0.6, M('#e8e6e0', 0.8), ux, Y + FH * 2 + 0.3, bz0 + 0.5); // çatı parapeti
  kit.solid(bx0, bz0, bw / 2, bd / 2);
  kit.blocker(bw, FH * 2, bd, bx0, Y, bz0);
  // büyük camlar (zemin: yere kadar sürme cam; üst: yatay bant pencere)
  const doorX = bx0 + (ux > bx0 ? -bw / 2 + 1.6 : bw / 2 - 1.6);
  const gx0 = bx0 - bw / 2 + 0.6, gx1 = doorX - 1.2;
  if (gx1 - gx0 > 1.5) {
    kit.box(gx1 - gx0, 2.3, 0.05, glass, (gx0 + gx1) / 2, Y + 0.3, FZ + 0.08, { cast: false });
    kit.box(gx1 - gx0 + 0.12, 0.08, 0.1, frame, (gx0 + gx1) / 2, Y + 2.62, FZ + 0.05, { cast: false });
    for (let x = gx0; x <= gx1 + 0.01; x += (gx1 - gx0) / Math.max(1, Math.round((gx1 - gx0) / 1.4))) kit.box(0.07, 2.32, 0.09, frame, x, Y + 0.3, FZ + 0.05, { cast: false });
  }
  const hx1 = ux + ub / 2 - 0.5, hx0 = ux - ub / 2 + (accent ? ub * 0.5 : 0.5);
  kit.box(hx1 - hx0 + 0.1, 1.42, 0.05, frame, (hx0 + hx1) / 2, Y + FH + 0.94, FZ + 1.26, { cast: false });
  kit.box(hx1 - hx0, 1.3, 0.05, glass, (hx0 + hx1) / 2, Y + FH + 1.0, FZ + 1.3, { cast: false }); // cephenin 10 cm önünde
  for (const side of [-1, 1]) kit.box(0.05, 1.2, 1.6, glass, bx0 + side * (bw / 2 + 0.06), Y + 1.0, bz0, { cast: false });
  for (const side of [-1, 1]) kit.box(0.05, 1.1, 2.0, glass, ux + side * (ub / 2 + 0.06), Y + FH + 1.1, bz0 - 0.5, { cast: false });
  // giriş: koyu kapı + ince saçak + duvar lambası + kapı numarası
  kit.box(1.2, 2.3, 0.1, M(pick(R, ['#2e3134', '#6a4a32', '#3a3d42']), 0.5), doorX, Y, FZ + 0.05);
  kit.box(0.05, 1.6, 0.06, M('#c9ced4', 0.3, 0.8), doorX + 0.42, Y + 0.6, FZ + 0.12, { cast: false });
  kit.box(1.9, 0.1, 1.2, frame, doorX, Y + 2.55, FZ + 0.6);
  kit.box(0.5, 0.15, 0.6, M('#c9c4b8', 0.8), doorX, Y, FZ + 0.6); // basamak
  // carport: ince kolonlu düz örtü + araç yolu (bahçe kapısından ayrı)
  let cx = null;
  if (carport) {
    cx = bx0 + bw / 2 + 0.3 + 2.4;
    const cz = FZ - 1.5;
    kit.box(4.8, 0.18, 6.2, M('#3a3d42', 0.5, 0.3), cx, Y + 2.6, cz);
    for (const sx of [-1, 1]) kit.box(0.12, 2.6, 0.12, frame, cx + sx * 2.25, Y, cz + 2.9);
    kit.solid(cx - 2.25, cz + 2.9, 0.1, 0.1);
    kit.solid(cx + 2.25, cz + 2.9, 0.1, 0.1);
    kit.floor('beton', 3.4, d / 2 - (cz - 3.1), cx, (cz - 3.1 + d / 2) / 2, Y + 0.015);
  }
  // yaya yolu: bahçe kapısından ev kapısına (aynı hizada, ince taş)
  kit.floor('kaldirim', 1.3, d / 2 - FZ - 0.3, doorX, (FZ + 0.3 + d / 2) / 2, Y + 0.012);
  // çit: ön tarafta metal + ahşap çıtalı (alçak), yan / arka yüksek çıtalı; çim bölme yok
  const post = M('#2e3134', 0.45, 0.5), slat = M(pick(R, ['#8a5a36', '#a87a4e', '#5a5d60']), 0.75);
  const fence = (ax, az, bx2, bz2, h = 1.1) => {
    const L = Math.hypot(bx2 - ax, bz2 - az);
    if (L < 0.3) return;
    const ry = Math.atan2(bx2 - ax, bz2 - az) + PI / 2;
    const mx = (ax + bx2) / 2, mz = (az + bz2) / 2;
    const n = Math.max(1, Math.round(L / 2.2));
    for (let i = 0; i <= n; i++) kit.box(0.08, h, 0.08, post, ax + ((bx2 - ax) * i) / n, Y, az + ((bz2 - az) * i) / n);
    for (let k = 0; k < Math.floor(h / 0.18); k++) kit.box(L, 0.1, 0.03, slat, mx, Y + 0.12 + k * 0.18, mz, { ry, cast: false });
    kit.solid(mx, mz, L / 2, 0.06, ry);
  };
  const fz = d / 2 - 0.15;
  const gaps = [[doorX - 0.8, doorX + 0.8]];
  if (cx != null) gaps.push([cx - 1.9, cx + 1.9]);
  gaps.sort((a, b) => a[0] - b[0]);
  let x0 = -w / 2 + 0.1;
  for (const [a, b] of gaps) {
    fence(x0, fz, a, fz, 0.95);
    x0 = b;
  }
  fence(x0, fz, w / 2 - 0.1, fz, 0.95);
  fence(-w / 2 + 0.1, -d / 2 + 0.15, w / 2 - 0.1, -d / 2 + 0.15, 1.6);
  for (const sx of [-1, 1]) fence(sx * (w / 2 - 0.1), -d / 2 + 0.15, sx * (w / 2 - 0.1), fz, 1.3);
  // bahçe: posta kutusu, saksı
  kit.box(0.35, 1.1, 0.3, M('#2e3134', 0.5, 0.4), doorX + 1.1, Y, fz - 0.35);
  kit.item('planter', doorX - 1.6, FZ + 1.2, 0, 0, { y: Y, solid: false });
}

// ============ SENSÖRLÜ SÜRGÜLÜ KAPI (iki yana açılır) — app.js yaklaşınca açar ============
export const SLIDERS = [];
function slidingDoor(kit, x, y, z, w = 2.0, h = 2.4) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.userData.keepLive = true; // birleştirilmesin (canlı)
  kit.add(g);
  const frame = M('#b9bec4', 0.35, 0.8);
  const gm = clearGlass();
  const leaf = (sx) => {
    const l = new THREE.Group();
    const p = new THREE.Mesh(new THREE.BoxGeometry(w / 2, h, 0.04), gm);
    p.position.set(0, h / 2, 0);
    l.add(p);
    for (const [fw, fh, fx, fy] of [[w / 2, 0.08, 0, h - 0.04], [w / 2, 0.08, 0, 0.04], [0.06, h, w / 4 - 0.03, h / 2], [0.06, h, -w / 4 + 0.03, h / 2]]) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, 0.06), frame);
      f.position.set(fx, fy, 0);
      l.add(f);
    }
    l.position.x = (sx * w) / 4;
    g.add(l);
    return l;
  };
  const L = leaf(-1), Rr = leaf(1);
  const top = new THREE.Mesh(new THREE.BoxGeometry(w * 2 + 0.2, 0.3, 0.25), frame);
  top.position.set(0, h + 0.15, -0.05);
  g.add(top);
  const sensor = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.08, 0.1), M('#14161b', 0.4, 0, { emissive: '#19e8ff', emissiveIntensity: 0.6 }));
  sensor.position.set(0, h + 0.02, 0.12);
  g.add(sensor);
  SLIDERS.push({ g, L, R: Rr, w, open: 0 });
  return g;
}

// ============ DÜKKÂN BİRİMİ: cam vitrin + ortada sürgülü kapı + aydınlık iç mekân (türüne göre eşya) ============
const SHOP_INT = {
  berber: (k, w, d, y) => {
    for (let i = 0; i < 3; i++) {
      const x = -w / 2 + 1.2 + i * ((w - 2.4) / 2);
      k.box(0.7, 1.0, 0.7, M('#1d1f24', 0.4, 0.3), x, y, -d + 1.2);
      k.box(0.9, 1.2, 0.05, glassMat('#cfe6f5', 0.9), x, y + 1.2, -d + 0.35);
    }
  },
  giyim: (k, w, d, y) => {
    for (const z of [-d + 1.2, -d / 2]) {
      k.box(w - 2, 0.04, 0.04, M('#c9ced4', 0.3, 0.8), 0, y + 1.6, z);
      for (let x = -w / 2 + 1.3; x < w / 2 - 1; x += 0.28) k.box(0.22, 0.9, 0.05, M(['#2a4f8a', '#c8141e', '#f2efe8', '#2a2d33', '#d07a2a'][Math.floor((x + 9) * 3) % 5], 0.9), x, y + 0.7, z);
    }
  },
  petshop: (k, w, d, y) => {
    for (let i = 0; i < 3; i++) k.box(1.4, 0.8, 0.6, glassMat('#5ab8d8', 0.6), -w / 2 + 1.4 + i * 1.8, y + 0.8, -d + 0.5);
    k.box(w - 2, 0.8, 0.5, M('#c8a46a', 0.8), 0, y, -d / 2);
  },
  ozel: (k, w, d, y) => {
    for (let i = 0; i < 3; i++) k.box(1.0, 1.0, 0.6, glassMat('#e0e8f0', 0.7), -w / 2 + 1.4 + i * 1.7, y, -d / 2);
  },
  kostum: (k, w, d, y) => {
    for (let i = 0; i < 3; i++) {
      const x = -w / 2 + 1.4 + i * 1.6;
      k.cyl(0.18, 0.22, 1.1, M(['#7a2ad0', '#c8141e', '#1d8a4a'][i], 0.7), x, y + 0.2, -d / 2 - 0.5, 10);
      k.mesh(new THREE.SphereGeometry(0.13, 10, 8), M('#e8d8c8', 0.6), x, y + 1.45, -d / 2 - 0.5);
    }
  },
  aksesuar: (k, w, d, y) => {
    k.box(w - 2, 1.0, 0.6, glassMat('#e0e8f0', 0.7), 0, y, -d / 2);
    for (let x = -w / 2 + 1.4; x < w / 2 - 1; x += 0.6) k.box(0.25, 0.25, 0.25, M('#d9a93c', 0.3, 0.7), x, y + 1.6, -d + 0.4);
  },
  resim: (k, w, d, y) => {
    for (let i = 0; i < 3; i++) {
      const x = -w / 2 + 1.5 + i * ((w - 3) / 2);
      k.box(0.06, 1.6, 0.06, M('#8a5a36', 0.7), x, y, -d / 2);
      k.box(0.9, 0.7, 0.04, M(['#f2c230', '#2a7fd0', '#e8344a'][i], 0.8), x, y + 1.0, -d / 2 + 0.08);
    }
    for (let i = 0; i < 4; i++) k.box(1.0, 0.8, 0.04, M(['#d9a93c', '#2f6b3a', '#7a2ad0', '#c8551e'][i], 0.8), -w / 2 + 1.2 + i * ((w - 2.4) / 3), y + 1.3, -d + 0.2);
  },
  muzik: (k, w, d, y) => {
    // akustik paneller + davul seti + gitar
    for (let x = -w / 2 + 0.8; x < w / 2 - 0.6; x += 0.9) k.box(0.8, 0.8, 0.08, M(x % 1.8 > 0.9 ? '#2a2d33' : '#c8141e', 0.95), x, y + 1.2, -d + 0.2);
    for (const [dx, r] of [[0, 0.32], [0.6, 0.22], [-0.6, 0.22]]) k.cyl(r, r, 0.35, M('#e8e8e8', 0.4), dx, y + 0.35, -d / 2, 14);
    k.box(0.35, 1.0, 0.08, M('#a8322a', 0.5), w / 2 - 1.4, y + 0.3, -d / 2);
  },
};
// x: birimin ortası (yerel), FZ: vitrin hattı, w: genişlik, d: derinlik (içeri), y: zemin, sign: [ad, yazı rengi, zemin]
export function shopUnit(kit, { x, FZ, w, d = 6, y = 0.14, H = 3.4, sign, kind }) {
  const frame = M('#b9bec4', 0.35, 0.8);
  const glass = clearGlass(); // v7: içi görünür (saydam vitrin camı)
  // iç mekân: zemin, tavan, arka duvar, tavan ışıkları
  kit.floor('parke_mese', w - 0.2, d - 0.2, x, FZ - d / 2, y + 0.02);
  kit.box(w - 0.1, 0.1, d, M('#f4f2ee', 0.8), x, y + H - 0.1, FZ - d / 2);
  kit.box(w - 0.1, H, 0.12, M('#efe9de', 0.9), x, y, FZ - d + 0.06);
  for (const s of [-1, 1]) kit.box(0.12, H, d, M('#efe9de', 0.9), x + s * (w / 2 - 0.06), y, FZ - d / 2);
  for (let k = 0; k < 2; k++) kit.box(w * 0.6, 0.04, 0.5, M('#ffffff', 0.3, 0, { emissive: '#fff6e0', emissiveIntensity: 1.4 }), x, y + H - 0.17, FZ - d * (0.3 + k * 0.4), { cast: false });
  kit.light(x, y + H - 0.4, FZ - d / 2, '#fff2d8', 4, 8);
  // eşyalar (türüne göre)
  const g = new THREE.Group();
  g.position.set(x, 0, FZ);
  kit.add(g);
  const sub = { box: (...a) => { const [bw, bh, bd, m, bx2, by, bz, o] = a; return kit.box(bw, bh, bd, m, x + bx2, by, FZ + bz, o); }, cyl: (rt, rb, h, m, cx, cy, cz, seg) => kit.cyl(rt, rb, h, m, x + cx, cy, FZ + cz, seg), mesh: (geo, m, mx, my, mz) => kit.mesh(geo, m, x + mx, my, FZ + mz) };
  (SHOP_INT[kind] || SHOP_INT.ozel)(sub, w, d, y);
  kit.box(1.6, 1.0, 0.6, M('#3a3d44', 0.5), x + w / 2 - 1.4, y, FZ - 1.6); // kasa
  // vitrin: kapının iki yanı cam, ince alüminyum kayıtlar
  const dw = 2.0;
  const side = (a, b) => {
    if (b - a < 0.2) return;
    kit.box(b - a, H - 0.5, 0.05, glass, (a + b) / 2, y + 0.15, FZ, { cast: false });
    const n = Math.max(1, Math.round((b - a) / 1.5));
    for (let i = 0; i <= n; i++) kit.box(0.07, H - 0.5, 0.09, frame, a + ((b - a) * i) / n, y + 0.15, FZ + 0.02, { cast: false });
    kit.solid((a + b) / 2, FZ, (b - a) / 2, 0.06);
  };
  side(x - w / 2, x - dw);
  side(x + dw, x + w / 2);
  kit.box(w, 0.15, 0.12, frame, x, y, FZ + 0.02); // eşik
  kit.box(w, 0.5, 0.1, frame, x, y + H - 0.35, FZ + 0.02); // vitrin üst kaydı
  slidingDoor(kit, x, y + 0.15, FZ + 0.05, dw, H - 0.85);
  // tabela
  const [nm, fg, bg] = sign;
  kit.box(w - 0.4, 0.75, 0.16, M(bg, 0.5), x, y + H + 0.05, FZ + 0.1);
  kit.sign(`dkn_${nm}_${bg}`, nm, nm.length > 12 ? 0.34 : 0.46, x, y + H + 0.42, FZ + 0.19, 0, { color: fg, font: '900 110px Arial, sans-serif', light: false });
  kit.solid(x - w / 2 + 0.06, FZ - d / 2, 0.08, d / 2);
  kit.solid(x + w / 2 - 0.06, FZ - d / 2, 0.08, d / 2);
  kit.solid(x, FZ - d + 0.06, w / 2, 0.08);
}

// ============ TEK KATLI BEYAZ TUĞLA ATÖLYE BİNASI (resim atölyesi + müzik stüdyosu) ============
export function buildStudioBlock(kit, lot, shops, names) {
  const { w, d } = lot;
  const Y = 0.14;
  kit.floor('kaldirim', w, d, 0, 0, Y);
  const BWd = w - 2, BDd = d - 4;
  const bz = -d / 2 + 1 + BDd / 2, FZ = bz + BDd / 2;
  const H = 4.6;
  // arka kısım (atölyelerin arkası) + iki yan duvar + ara duvar + çatı — beyaz tuğla (doku ölçekli)
  const sd = 7; // dükkân derinliği
  kit.wallBox('tugla_beyaz', BWd, H, BDd - sd, 0, Y, bz - sd / 2);
  for (const sx of [-1, 1]) kit.wallBox('tugla_beyaz', 0.4, H, sd, sx * (BWd / 2 - 0.2), Y, FZ - sd / 2);
  kit.wallBox('tugla_beyaz', 0.4, H, sd, 0, Y, FZ - sd / 2);
  kit.wallBox('tugla_beyaz', BWd, H - 3.7, 0.4, 0, Y + 3.7, FZ - 0.2); // vitrin üstü tuğla bant
  kit.box(BWd + 0.4, 0.35, BDd + 0.4, M('#e9e6df', 0.8), 0, Y + H, bz);
  kit.box(BWd + 0.4, 0.5, 0.3, M('#f4f2ee', 0.8), 0, Y + H + 0.3, FZ + 0.05);
  kit.solid(0, bz - sd / 2, BWd / 2, (BDd - sd) / 2);
  kit.blocker(BWd, H, BDd, 0, Y, bz);
  const uw = BWd / shops.length;
  shops.forEach((k, i) => {
    const x = -BWd / 2 + uw * (i + 0.5);
    shopUnit(kit, { x, FZ, w: uw - 0.5, d: sd - 0.3, y: Y, H: 3.6, sign: names[k], kind: k });
  });
  for (const sx of [-1, 1]) kit.item('planter', sx * (BWd / 2 - 0.6), FZ + 1.3, 0, 0, { y: Y, solid: false });
}
