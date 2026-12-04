// =============================================================================
// GİRİLEBİLİR MEKÂNLAR — Camii, Banka, Karakol, Belediye
// Dış cephe oyundaki binalarla aynı karakterde; gövde, oyundaki 3D mekân odasını
// (venueLayouts.js: 18 × 14 m, duvar 3,4 m) içine alacak kadar genişletildi.
// İç: oyundaki mekânla birebir — aynı duvar/zemin dokusu, aynı eşyalar aynı
// yerlerde, aynı NPC'ler ve istasyonlar. Kapı oyundaki gibi ön duvarda x = 5.
// Parçalar: base (hep görünür), low[4] (0–3,6 m duvarlar: ön/sağ/arka/sol),
// high (3,6 m üstü: üst kat, çatı, kubbe, kule — içerideyken gizlenir), int (iç).
// =============================================================================
import * as THREE from 'three';
import { Kit, M, glowMat, canvasTex, GLASS, basicGlow, roundRect } from '../kit.js';
import { tower } from '../buildings.js';
import { buildVehicle } from '../vehicles.js';
import { gameVenue, NEW_VENUES, BELEDIYE_HALL } from './layouts.js';
import './newItems.js';
import * as J from '../jobBuildings.js';
import { makeCoach } from './otogar.js';
import { buildHouseFloors, HOUSE_EXT_H } from './houseFloors.js'; // v196
import { bulbs } from './pazar.js'; // v219: restoran ampul zinciri
import { surfaceTexture, wallDef, floorDef } from '../../HouseScreen/houseTextures.js';
import { CATALOG_MAP } from '../../HouseScreen/houseCatalog.js'; // v221

const PI = Math.PI;
export const ROOM = { W: 18, D: 14, H: 3.4 };
const ROOM0 = { ...ROOM }; // v221: varsayılan oda (belediye kendi ölçüsünü kurar, finish geri alır)
const T = 0.3; // dış duvar kalınlığı
let LOWH = 3.6;
export const DOOR = { x: 5, w: 1.9, h: 2.4 };
// kapı eşyasının açıklığı [genişlik, yükseklik] — duvar boşluğu kapıyla birebir (üstünde/yanında boşluk kalmaz)
const DOOR_SIZE = { garagedoor: [2.8, 2.55], door_cam: [1.1, 2.25], door_cift: [1.9, 2.3], door_doner: [2.3, 2.35], door_market: [1.9, 2.3], door_metal: [1.05, 2.2], door_salon: [1.4, 2.3], door_hastane: [1.9, 2.3], door_beyaz: [1.0, 2.15], door_ahsap: [1.1, 2.25] };
let RX = 0; // oda merkezinin parsel içindeki x kayması (ev, liman)
// dış kapı: oyundaki açılır kapı eşyaları (yaklaşınca açılır, arkası karanlık boşluk)
let RZ = -5.2; // oda merkezi (parsel yerel z) → ön duvar z = 1.8 · v221: belediyede farklı (finish geri alır)
const RZ0 = RZ;

function archWindow(kit, x, y, z, w, h, ry, color = '#ffcf7a', inten = 1.6) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(-w / 2, h - w / 2);
  s.absarc(0, h - w / 2, w / 2, PI, 0, true);
  s.lineTo(w / 2, 0);
  s.closePath();
  return kit.mesh(new THREE.ShapeGeometry(s, 12), glowMat(color, inten), x, y, z, ry, { cast: false });
}

// --- ortak kabuk ---------------------------------------------------------------------
// ext: (kit, w, h, d, x, y, z) → dış duvar kutusu çizer
// vitrin: ön duvar kapının iki yanında cam (dükkânlar) — sokaktan içerisi görünür
// v196: noCeil (tavan yok), noHigh (üst kütle yok), ownWalls (dış duvar + iç yüzleri kendisi çizer — 3 katlı ev)
function shell(parts, { ext, extH, venue, doorKey, vitrine = false, ceil = '#1a1b20', noCeil = false, noHigh = false, ownWalls = false, windows = null }) {
  if (ownWalls) ext = () => {};
  const base = parts.base;
  const [DW, DH] = DOOR_SIZE[doorKey] || [1.9, 2.3];
  // oda kayması: kabuk + iç gruplar birlikte kayar
  [...parts.low, parts.high].forEach((k) => (k.group.position.x = RX));
  const W = ROOM.W;
  const D = ROOM.D;
  const z0 = RZ - D / 2;
  const z1 = RZ + D / 2;
  const [front, right, back, left] = parts.low;
  const hi = parts.high;
  ext(back, W + 2 * T, LOWH, T, 0, 0, z0 - T / 2);
  ext(left, T, LOWH, D + 2 * T, -W / 2 - T / 2, 0, RZ);
  ext(right, T, LOWH, D + 2 * T, W / 2 + T / 2, 0, RZ);
  const dl = DOOR.x - DW / 2;
  const dr = DOOR.x + DW / 2;
  const fz = z1 + T / 2;
  const glassM = new THREE.MeshStandardMaterial({ color: '#cfe8f5', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  const glassSpans = [];
  parts.vitrine = Boolean(vitrine); // v158: camlı cephe → içerisi uzaktan da görünür
  if (vitrine) {
    // ön: köşe ayakları + kapı yan ayakları + cam (0,55–2,9 m) + alt parapet + üst kuşak
    const PW = 0.6;
    const L0 = -W / 2 - T;
    const R0 = W / 2 + T;
    const piers = [[L0, L0 + PW], [dl - 0.35, dl], [dr, dr + 0.35], [R0 - PW, R0]];
    piers.forEach(([a, b]) => ext(front, b - a, LOWH, T, (a + b) / 2, 0, fz));
    [[L0 + PW, dl - 0.35], [dr + 0.35, R0 - PW]].forEach(([a, b]) => {
      ext(front, b - a, 0.55, T, (a + b) / 2, 0, fz);
      ext(front, b - a, LOWH - 2.9, T, (a + b) / 2, 2.9, fz);
      const g = front.mesh(new THREE.PlaneGeometry(b - a, 2.35), glassM, (a + b) / 2, 0.55 + 2.35 / 2, fz, 0, { cast: false, receive: false });
      g.renderOrder = 5;
      // ince kayıtlar
      for (let x = a + 2; x < b - 0.5; x += 2) front.box(0.06, 2.35, 0.08, M('#3a3d42', 0.4, 0.6), x, 0.55, fz);
      glassSpans.push([a, b]);
    });
    ext(front, DW, LOWH - DH, T, DOOR.x, DH, fz);
  } else if (windows?.length) {
    // v196: gerçek pencereler (0,55–2,9 m cam) — dışarıdan içerisi görünür (bar, silahçı)
    const L0 = -W / 2 - T;
    const R0 = W / 2 + T;
    const holes = [[dl, dr], ...windows].sort((p, q) => p[0] - q[0]);
    let cur = L0;
    holes.forEach(([a, b]) => {
      if (a > cur) ext(front, a - cur, LOWH, T, (cur + a) / 2, 0, fz);
      cur = Math.max(cur, b);
    });
    if (cur < R0) ext(front, R0 - cur, LOWH, T, (cur + R0) / 2, 0, fz);
    windows.forEach(([a, b]) => {
      ext(front, b - a, 0.55, T, (a + b) / 2, 0, fz);
      ext(front, b - a, LOWH - 2.9, T, (a + b) / 2, 2.9, fz);
      const g = front.mesh(new THREE.PlaneGeometry(b - a, 2.35), glassM, (a + b) / 2, 0.55 + 2.35 / 2, fz, 0, { cast: false, receive: false });
      g.renderOrder = 5;
      glassSpans.push([a, b]);
    });
    ext(front, DW, LOWH - DH, T, DOOR.x, DH, fz);
    parts.vitrine = true; // içerisi uzaktan da çizilir
  } else {
    ext(front, dl + W / 2 + T, LOWH, T, (-W / 2 - T + dl) / 2, 0, fz);
    ext(front, W / 2 + T - dr, LOWH, T, (dr + W / 2 + T) / 2, 0, fz);
    ext(front, DW, LOWH - DH, T, DOOR.x, DH, fz);
  }
  // dış kapı: oyundaki açılır kapı (yaklaşınca açılır). Arkası boş — açılınca içerisi görünür.
  const door = front.item(doorKey, DOOR.x, z1 + T + 0.005, 0, 0, { solid: false, y: 0.02 });
  door?.traverse((o) => {
    if (o.userData.doorVoid) o.visible = false;
  });
  parts.doors.push(door);
  // dışarıdan kamera binanın içine girmesin
  base.blocker(W + 2 * T, extH, D + 2 * T, RX, 0, RZ).userData.venueShell = true;
  if (!noHigh) ext(hi, W + 2 * T, extH - LOWH, D + 2 * T, 0, LOWH, RZ);
  // çarpışma: kapı boşluğu açık. v157.1: çarpışma boşluğu kapıdan 0,35 m geniş (her yanda) —
  // dar kapıdan girmek çok zordu; görünen kapı/duvar aynı
  const cdl = dl - 0.35;
  const cdr = dr + 0.35;
  base.solid(RX, z0 - T / 2, W / 2 + T, T / 2 + 0.05);
  base.solid(RX - W / 2 - T / 2, RZ, T / 2 + 0.05, D / 2 + T);
  base.solid(RX + W / 2 + T / 2, RZ, T / 2 + 0.05, D / 2 + T);
  base.solid(RX + (-W / 2 - T + cdl) / 2, fz, (cdl + W / 2 + T) / 2, T / 2 + 0.05);
  base.solid(RX + (cdr + W / 2 + T) / 2, fz, (W / 2 + T - cdr) / 2, T / 2 + 0.05);
  // İÇ — oyundaki oda
  const inner = parts.int;
  inner.group.position.set(RX, 0, RZ);
  const f = floorDef(venue.floor);
  const fm = new THREE.MeshStandardMaterial({ map: surfaceTexture(f, W / f.rep, D / f.rep), roughness: f.rough ?? 0.5, metalness: 0.05 });
  inner.mesh(new THREE.PlaneGeometry(W, D), fm, 0, 0.16, 0, 0, { cast: false, rx: -PI / 2 }).receiveShadow = true;
  // kapı eşiği (duvar kalınlığında zemin)
  inner.mesh(new THREE.PlaneGeometry(DW, T + 0.1), fm, DOOR.x, 0.161, D / 2 + T / 2, 0, { cast: false, rx: -PI / 2 });
  const w = wallDef(venue.wall);
  const wm = (len, h = ROOM.H) => new THREE.MeshStandardMaterial({ map: w.mural ? surfaceTexture(w, len / (ROOM.H * 2), h / ROOM.H) : surfaceTexture(w, len / w.rep, h / w.rep), roughness: w.rough ?? 0.9 });
  const wallPlane = (k, len, h, x, y, z, ry) => {
    if (ownWalls) return null;
    const o = new THREE.Mesh(new THREE.PlaneGeometry(len, h), wm(len, h));
    o.position.set(x, y, z);
    o.rotation.y = ry;
    o.receiveShadow = true;
    parts.lowInner[k].add(o);
    return o;
  };
  const Y0 = 0.16;
  wallPlane(2, W, ROOM.H, 0, ROOM.H / 2 + Y0, -D / 2 + 0.01, 0);
  wallPlane(1, D, ROOM.H, W / 2 - 0.01, ROOM.H / 2 + Y0, 0, -PI / 2);
  wallPlane(3, D, ROOM.H, -W / 2 + 0.01, ROOM.H / 2 + Y0, 0, PI / 2);
  // ön iç yüz: kapı ve vitrin camları boş
  const fzIn = D / 2 - 0.01;
  const solidSpans = [];
  let cur = -W / 2;
  const holes = [[dl, dr], ...glassSpans.map(([a, b]) => [Math.max(-W / 2, a), Math.min(W / 2, b)])].sort((p, q) => p[0] - q[0]);
  holes.forEach(([a, b]) => {
    if (a > cur) solidSpans.push([cur, a]);
    cur = Math.max(cur, b);
  });
  if (cur < W / 2) solidSpans.push([cur, W / 2]);
  solidSpans.forEach(([a, b]) => wallPlane(0, b - a, ROOM.H, (a + b) / 2, ROOM.H / 2 + Y0, fzIn, PI));
  wallPlane(0, DW, ROOM.H - DH, DOOR.x, DH + (ROOM.H - DH) / 2 + Y0, fzIn, PI);
  glassSpans.forEach(([a0, b0]) => {
    const a = Math.max(-W / 2, a0);
    const b = Math.min(W / 2, b0);
    wallPlane(0, b - a, 0.55 - Y0, (a + b) / 2, (0.55 + Y0) / 2, fzIn, PI);
    wallPlane(0, b - a, ROOM.H + Y0 - 2.9, (a + b) / 2, (2.9 + ROOM.H + Y0) / 2, fzIn, PI);
  });
  // tavan + kök duvarlar
  if (!noCeil) inner.mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: ceil, roughness: 0.9 }), 0, ROOM.H + Y0, 0, 0, { cast: false, rx: PI / 2 });
  const STUB = 0.45;
  parts.stubs = [0, 1, 2, 3].map(() => {
    const g = new THREE.Group();
    g.visible = false;
    inner.group.add(g);
    return g;
  });
  const stubP = (k, a, b, x0, z, ry, horiz) => {
    const len = b - a;
    const sg = new THREE.PlaneGeometry(len, STUB);
    const o = new THREE.Mesh(sg, wm(len, STUB));
    const c = (a + b) / 2;
    o.position.set(horiz ? c : x0, STUB / 2 + Y0, horiz ? z : c);
    o.rotation.y = ry;
    parts.stubs[k].add(o);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(len + 0.3, 0.06, 0.3), M('#23242a', 0.8));
    cap.position.set(o.position.x - Math.sin(ry) * 0.15, STUB + Y0 + 0.03, o.position.z - Math.cos(ry) * 0.15);
    cap.rotation.y = ry;
    parts.stubs[k].add(cap);
  };
  [[-W / 2, dl], [dr, W / 2]].forEach(([a, b]) => stubP(0, a, b, 0, D / 2 - 0.01, PI, true));
  stubP(1, -D / 2, D / 2, W / 2 - 0.01, 0, -PI / 2, false);
  stubP(2, -W / 2, W / 2, 0, -D / 2 + 0.01, 0, true);
  stubP(3, -D / 2, D / 2, -W / 2 + 0.01, 0, PI / 2, false);
  const trim = M('#141416', 0.5);
  [[2, W, 0, -D / 2 + 0.03, 0], [1, D, W / 2 - 0.03, 0, PI / 2], [3, D, -W / 2 + 0.03, 0, PI / 2]].forEach(([k, len, x, z, ry]) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(len, 0.12, 0.04), trim);
    b.position.set(x, 0.22, z);
    b.rotation.y = ry;
    parts.lowInner[k].add(b);
  });
  venue.items.forEach((d) => {
    const isDoor = d.k.startsWith('door') || d.k === 'doordeco';
    if (isDoor) return; // gerçek kapı var — içte ayrı kapı yok
    const o = inner.item(d.k, d.x, d.z, d.r || 0, d.c || 0, { solid: true, y: Y0 + (CATALOG_MAP[d.k]?.ceil ? ROOM.H - 3.4 : 0), dyn: true }); // v221: tavan eşyası yüksek tavanda da tavanda
    if (!o) return;
    const k = Math.abs(d.z - D / 2) < 0.05 ? 0 : Math.abs(d.x - W / 2) < 0.05 ? 1 : Math.abs(d.z + D / 2) < 0.05 ? 2 : Math.abs(d.x + W / 2) < 0.05 ? 3 : -1;
    if (k >= 0) parts.lowInner[k].add(o);
  });
  inner.light(0, 3.2, -2, '#fff1d6', 6, 14);
  inner.light(-5, 3.2, 2, '#fff1d6', 4.5, 11);
  inner.light(5, 3.2, 2, '#fff1d6', 4.5, 11);
}

// üst katlar (dükkânın üstünde apartman / ofis): oyundaki kule cephesi, zemin katı boş

function newParts(name) {
  const root = new THREE.Group();
  root.name = name;
  const mk = (n) => {
    const k = new Kit(`${name}_${n}`);
    root.add(k.group);
    return k;
  };
  const parts = { doors: [], root, base: mk('base'), high: mk('high'), int: mk('int'), low: [mk('on'), mk('sag'), mk('arka'), mk('sol')] };
  parts.lowInner = [0, 1, 2, 3].map(() => {
    const g = new THREE.Group();
    parts.int.group.add(g);
    return g;
  });
  return parts;
}
const wallExt = (key, tint) => (kit, w, h, d, x, y, z) => kit.wallBox(key, w, h, d, x, y, z, { tint });
const colExt = (mat) => (kit, w, h, d, x, y, z) => kit.box(w, h, d, mat, x, y, z);
const FZ = RZ + ROOM.D / 2 + T; // dış ön yüz z

// =============================================================================
export function buildCamiiVenue(lot) {
  DOOR.x = 0; // kapı ortada (iç yerleşim buna göre kaydırıldı)
  const P = newParts('camii');
  const { w, d } = lot;
  const venue = gameVenue('camii');
  P.base.floor(skinFloor(lot, 'mermer_beyaz'), w, d, 0, 0);
  const lead = M('#7f8ea3', 0.35, 0.55);
  const gold = M('#d9a93c', 0.25, 1);
  const stone = M('#d8cdb6', 0.7);
  const extH = lot.skin?.shell?.extH ?? 7.4;
  shell(P, skinOpt(lot, { ext: wallExt('mermer_duvar'), extH, venue, doorKey: 'door_cift', ceil: '#f6f4ee' }));
  if (lot.skin) {
    skinDeco(P, lot, { extH });
    return finish(P, 'camii', venue, { x: DOOR.x, z: FZ + 1.2 });
  }
  const bw = ROOM.W + 2 * T;
  const bd = ROOM.D + 2 * T;
  const bz = RZ;
  const hi = P.high;
  hi.box(bw + 0.5, 0.45, bd + 0.5, stone, 0, extH, bz);
  // kemerli pencereler: alt sıra (alçak duvarlarda), üst sıra (yüksekte)
  for (const side of [-1, 1]) {
    const k = side > 0 ? P.low[1] : P.low[3];
    for (let i = 0; i < 5; i++) {
      const zz = bz - bd / 2 + 1.8 + i * 2.75;
      archWindow(k, side * (bw / 2 + 0.02), 1.0, zz, 1.1, 2.3, side * PI / 2);
      archWindow(hi, side * (bw / 2 + 0.02), 4.5, zz, 0.8, 1.6, side * PI / 2, '#ffd99a', 1.2);
    }
  }
  for (let i = 0; i < 6; i++) archWindow(hi, -7.5 + i * 3, 4.5, FZ + 0.02, 0.8, 1.6, 0, '#ffd99a', 1.2);
  // kasnak + ana kubbe (gövde büyüdü → kubbe de)
  hi.cyl(5.2, 5.4, 1.8, stone, 0, extH + 0.4, bz, 36);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * PI * 2;
    archWindow(hi, Math.sin(a) * 5.32, extH + 0.6, bz + Math.cos(a) * 5.32, 0.5, 1.1, a, '#ffe2a8', 1.6);
  }
  const dome = hi.mesh(new THREE.SphereGeometry(5.5, 40, 20, 0, PI * 2, 0, PI / 2), lead, 0, extH + 2.2, bz);
  dome.scale.y = 0.92;
  hi.cyl(0.09, 0.13, 1.5, gold, 0, extH + 7.2, bz, 8);
  hi.mesh(new THREE.SphereGeometry(0.24, 12, 10), gold, 0, extH + 8.0, bz);
  // v219: yarım kubbeler ana kubbeye yaslandı ve dışa bakıyor
  for (const [px, pz, ry] of [[0, bz + 4.2, 0], [0, bz - 4.2, PI], [5.3, bz, PI / 2], [-5.3, bz, -PI / 2]]) {
    const hd = hi.mesh(new THREE.SphereGeometry(3.0, 24, 12, -PI / 2, PI, 0, PI / 2), lead, px, extH + 0.3, pz, ry + PI / 2);
    hd.scale.y = 0.85;
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      hi.cyl(1.1, 1.1, 0.8, stone, sx * 7.0, extH + 0.3, bz + sz * 5.2, 16);
      hi.mesh(new THREE.SphereGeometry(1.1, 16, 8, 0, PI * 2, 0, PI / 2), lead, sx * 7.0, extH + 1.1, bz + sz * 5.2);
    }
  }
  // son cemaat yeri (revak) — sütunlar kapı (x=5) önünü açık bırakır
  const pz = FZ + 1.6;
  hi.box(bw, 0.4, 3.2, stone, 0, 4.6, pz);
  for (let i = 0; i < 6; i++) hi.mesh(new THREE.SphereGeometry(1.1, 16, 8, 0, PI * 2, 0, PI / 2), lead, -7.5 + i * 3, 5.0, pz);
  [-8.9, -6.0, -3.1, 3.1, 6.0, 8.9].forEach((px) => {
    P.low[0].cyl(0.24, 0.28, 4.6, M('#efe8da', 0.4), px, 0, pz + 1.3, 14);
    P.base.solid(px, pz + 1.3, 0.3, 0.3);
  });
  for (let i = 0; i < 5; i++) {
    const x = -7.5 + i * 3;
    if (Math.abs(x - DOOR.x) < 2) continue;
    archWindow(P.low[0], x, 0.2, FZ + 0.03, 1.4, 3.0, 0, '#ffcf7a', 0.9);
  }
  // minareler
  const mins = [[-w / 2 + 1.4, -d / 2 + 1.4], [w / 2 - 1.4, -d / 2 + 1.4], [-w / 2 + 1.4, pz + 2.6], [w / 2 - 1.4, pz + 2.6]];
  mins.forEach(([mx, mz], n) => {
    const H = n < 2 ? 23 : 20;
    const b = P.base;
    b.box(1.5, 2.2, 1.5, stone, mx, 0, mz);
    b.cyl(0.5, 0.58, H, M('#ece5d5', 0.5), mx, 2.2, mz, 16);
    for (const sh of [H * 0.62, H * 0.86]) {
      b.cyl(0.85, 0.6, 0.35, stone, mx, 2.2 + sh, mz, 16);
      b.mesh(new THREE.TorusGeometry(0.8, 0.05, 6, 24), glowMat('#ffd27a', 3), mx, 2.2 + sh + 0.45, mz, 0, { rx: PI / 2, cast: false });
    }
    b.mesh(new THREE.ConeGeometry(0.62, 3.2, 16), lead, mx, 2.2 + H + 1.6, mz);
    b.cyl(0.04, 0.05, 0.9, gold, mx, 2.2 + H + 3.1, mz, 6);
    b.solid(mx, mz, 0.8, 0.8);
    b.light(mx, 2.2 + H * 0.86, mz, '#ffd27a', 5, 9);
  });
  P.base.item('plantb', -4.2, pz + 2.6);
  P.base.item('plantb', 4.2, pz + 2.6);
  for (const sx of [-1, 1]) P.base.pool(sx * bw / 2, FZ + 0.5, '#ffbf5a', 7, 0.16, 0.6);
  P.base.light(DOOR.x, 4.4, FZ + 3, '#ffcf7a', 9, 16);
  return finish(P, 'camii', venue, { x: DOOR.x, z: FZ + 1.2 });
}

// =============================================================================
export function buildBankaVenue(lot) {
  DOOR.x = 5;
  const P = newParts('banka');
  const { w, d } = lot;
  const venue = gameVenue('banka');
  P.base.floor(skinFloor(lot, 'mermer_beyaz'), w, d, 0, 0);
  const extH = lot.skin?.shell?.extH ?? 6;
  shell(P, skinOpt(lot, { ext: wallExt('mermer_duvar'), extH, venue, doorKey: 'door_doner' }));
  if (lot.skin) {
    skinDeco(P, lot, { extH });
    bankaAtms(P);
    return finish(P, 'banka', venue, { x: DOOR.x, z: FZ + 1.2 });
  }
  const bw = ROOM.W + 2 * T;
  const bd = ROOM.D + 2 * T;
  const H = 46;
  // lobi önü: cam paneller + mermer pilastırlar (kapı x=5 açık)
  const glass = glowMat('#e7f6ff', 0.9);
  [[-8.4, -0.5], [0.5, 3.7]].forEach(([a, b]) => P.low[0].mesh(new THREE.PlaneGeometry(b - a, 2.8), glass, (a + b) / 2, 1.6, FZ + 0.02, 0, { cast: false }));
  P.low[0].mesh(new THREE.PlaneGeometry(2.4, 2.8), glass, 7.75, 1.6, FZ + 0.02, 0, { cast: false });
  P.high.mesh(new THREE.PlaneGeometry(bw - 2, 1.6), glass, 0, 4.4, FZ + 0.02, 0, { cast: false });
  [-9.1, -4.5, 0, 3.6, 6.4, 9.1].forEach((x) => P.low[0].box(0.5, extH, 0.5, M('#f2efe8', 0.35), x, 0, FZ + 0.25));
  // cam kule (lobinin üstünde) — sadece görüntü; katı kutusu kaldırılır
  tower(P.high, { w: bw - 1.2, d: bd - 1.2, h: H, x: 0, z: RZ, style: 'glass_cyan', crown: '#2bd2f5', seed: 3, base: { h: extH } });
  P.high.solids.length = 0;
  P.high.blockers.length = 0;
  // v228: kulenin çatısında durulabilsin (eskiden kutusu yoktu → çatıya inilince lobiye düşülüyordu)
  const tb = P.high.blocker(bw - 1.2, H - extH, bd - 1.2, 0, extH, RZ);
  tb.userData.roofOk = true;
  // kulenin içi dolu koyu gövdesi zeminden başlıyor → lobi (oyundaki oda) onun içinde kalmasın
  P.high.group.children.filter((o) => o.isMesh && Math.abs(o.position.y - H / 2) < 0.05).forEach((o) => o.removeFromParent());
  P.high.box(bw - 1.3, H - extH, bd - 1.3, M('#121319', 0.9), 0, extH, RZ, { receive: false });
  for (let i = 0; i < 8; i++) {
    const fx = -bw / 2 + 0.8 + i * ((bw - 1.6) / 7);
    P.high.box(0.18, H - extH, 0.5, M('#2b3c4a', 0.3, 0.8), fx, extH, FZ - 0.55, { cast: false });
  }
  P.high.sign('banka', 'BANKA', 3.2, 1.2, H - 4.5, FZ - 0.3, 0, { color: '#e9fdff', glow: '#19e8ff', font: '900 130px Arial, sans-serif', li: 10, ld: 18 });
  const logo = canvasTex('bankalogo', 256, 256, (g, W) => {
    g.strokeStyle = '#19e8ff';
    g.lineWidth = 16;
    g.shadowColor = '#19e8ff';
    g.shadowBlur = 24;
    g.beginPath();
    g.arc(W / 2, W / 2, 90, 0, PI * 2);
    g.stroke();
    g.font = '900 120px Arial';
    g.fillStyle = '#e9fdff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('₺', W / 2, W / 2 + 6);
  }, { repeat: false });
  P.high.mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: logo, transparent: true, toneMapped: false, depthWrite: false }), -4.6, H - 4.5, FZ - 0.3, 0, { cast: false });
  P.high.sign('bankalobi', 'PARARA BANK', 0.75, 0, 5.4, FZ + 0.06, 0, { color: '#ffffff', glow: '#5ad8ff', font: '800 100px Arial, sans-serif', li: 5, ld: 9 });
  bankaAtms(P);
  P.base.item('planter', -w / 2 + 1.2, d / 2 - 0.8, 0);
  P.base.item('planter', w / 2 - 1.2, d / 2 - 0.8, 0);
  P.base.item('streetlamp', -w / 2 + 0.8, FZ + 2.5, 0);
  P.base.item('streetlamp', w / 2 - 0.8, FZ + 2.5, 4);
  P.base.pool(DOOR.x, FZ + 2.5, '#5ad8ff', 9, 0.16, 0.45);
  P.base.light(DOOR.x, 4, FZ + 3, '#bfefff', 8, 14);
  return finish(P, 'banka', venue, { x: DOOR.x, z: FZ + 1.2 });
}

// dış ATM'ler (kullanılabilir) + kapıya giden ipli koridor — oyunun ve organik cephenin ortak parçası
function bankaAtms(P) {
  P.base.item('atm', -3.0, FZ + 0.35, 0, 0);
  P.base.item('atm', -6.0, FZ + 0.35, 0, 0);
  // v157.4: dış ATM'ler kullanılabilir (yaklaşınca 🏧 ATM düğmesi)
  P.base.zone({ x: -3.0, z: FZ + 1.1, r: 1.3, kind: 'atm', title: '🏧 ATM' });
  P.base.zone({ x: -6.0, z: FZ + 1.1, r: 1.3, kind: 'atm', title: '🏧 ATM' });
  // v221: kırmızı ipli bariyerler kapıya giden koridor gibi (cepheye dik) — eskiden cepheye paralel, kapının önünü kesiyordu
  for (const z of [FZ + 1.25, FZ + 2.45]) for (const sx of [-1, 1]) P.base.item('stanchion', DOOR.x + sx * 1.45, z, 2, 0);
}

// =============================================================================
export function buildKarakolVenue(lot) {
  DOOR.x = 5;
  const P = newParts('karakol');
  const { w, d } = lot;
  const venue = gameVenue('karakol');
  P.base.floor(skinFloor(lot, 'asfalt'), w, d, 0, 0);
  const extH = lot.skin?.shell?.extH ?? 8;
  shell(P, skinOpt(lot, { ext: wallExt('beton_duvar', '#b9c3d6'), extH, venue, doorKey: 'door_market' }));
  if (lot.skin) {
    skinDeco(P, lot, { extH });
    return finish(P, 'karakol', venue, { x: DOOR.x, z: FZ + 1.3 });
  }
  const bw = ROOM.W + 2 * T;
  const bd = ROOM.D + 2 * T;
  P.high.box(bw + 0.1, 0.5, bd + 0.1, M('#1a2a6c', 0.5), 0, LOWH, RZ);
  for (let f = 0; f < 2; f++) {
    for (let i = 0; i < 6; i++) {
      const x = -bw / 2 + 1.8 + i * 3.0;
      if (f === 0 && Math.abs(x - DOOR.x) < 2) continue;
      (f ? P.high : P.low[0]).mesh(new THREE.PlaneGeometry(1.6, 1.6), glowMat(i % 2 ? '#9cc4ff' : '#cfe2ff', 0.9), x, 1.6 + f * 3.8 + 0.4, FZ + 0.02, 0, { cast: false });
    }
  }
  P.high.box(bw + 0.4, 0.35, bd + 0.4, M('#2a3140', 0.6), 0, extH, RZ);
  const gm = glowMat('#3b6bff', 3);
  P.high.box(bw + 0.5, 0.12, 0.12, gm, 0, extH + 0.4, FZ + 0.2, { cast: false });
  P.high.box(0.12, 0.12, bd + 0.5, gm, bw / 2 + 0.2, extH + 0.4, RZ, { cast: false });
  P.high.box(0.12, 0.12, bd + 0.5, gm, -bw / 2 - 0.2, extH + 0.4, RZ, { cast: false });
  P.high.sign('polis', 'POLİS', 1.5, -2, 6.2, FZ + 0.06, 0, { color: '#ffffff', glow: '#3b6bff', font: '900 130px Arial, sans-serif', li: 9, ld: 14 });
  P.high.sign('karakol', 'NEON KARAKOLU', 0.55, -2, 4.95, FZ + 0.06, 0, { color: '#dfe8ff', glow: '#3b6bff', font: '800 100px Arial, sans-serif', light: false });
  P.low[0].box(5, 0.25, 2.2, M('#1b2232', 0.5, 0.3), DOOR.x, 3.2, FZ + 1.1);
  P.base.item('bayrak', 1.6, FZ + 2.4, 0, 0);
  P.base.item('bayrak', 8.4, FZ + 2.4, 0, 0);
  for (let i = 0; i < 4; i++) P.base.box(0.12, 0.02, 4.8, M('#e8e8e8', 0.6), -9 + i * 3, 0.14, d / 2 - 3.2, { cast: false });
  // v157.4: karakolun önünde polis arabaları (oyundaki polis aracı modeli)
  for (const x of [-7.5, -4.5]) {
    const pv = buildVehicle(14);
    pv.root.position.set(x, 0.14, d / 2 - 3.2);
    pv.root.traverse((o) => o.isMesh && (o.castShadow = true));
    P.base.add(pv.root);
    P.base.solid(x, d / 2 - 3.2, (pv.halfW || 1) + 0.1, (pv.len || 4.5) / 2);
  }
  P.base.pool(DOOR.x, FZ + 2, '#3b6bff', 10, 0.16, 0.5);
  P.base.item('streetlamp', w / 2 - 1, d / 2 - 1.5, 4);
  return finish(P, 'karakol', venue, { x: DOOR.x, z: FZ + 1.3 });
}

// =============================================================================
export function buildBelediyeVenue(lot) {
  DOOR.x = 0; // kapı ortada, revakın tam karşısında
  // v221: iç mekân dış cepheye göre küçüktü → oda 26 × 19 m, tavan 4,6 m (ferah salon)
  Object.assign(ROOM, { W: 26, D: 19, H: 4.6 });
  RZ = -4;
  LOWH = ROOM.H + 0.2;
  const FZ = RZ + ROOM.D / 2 + T; // bu binanın ön yüzü (modül sabiti varsayılan odaya göre)
  const P = newParts('belediye');
  const { w, d } = lot;
  const venue = BELEDIYE_HALL;
  P.base.floor(skinFloor(lot, 'kaldirim'), w, d, 0, 0);
  const stone = M('#ddd5c4', 0.75);
  const stone2 = M('#c9c0ad', 0.8);
  const extH = lot.skin?.shell?.extH ?? 9.5;
  shell(P, skinOpt(lot, { ext: colExt(stone), extH, venue, doorKey: 'door_cift' }));
  if (lot.skin) {
    skinDeco(P, lot, { extH });
    for (const [lx, lz] of [[-8, -4], [8, -4], [-8, 5], [8, 5], [0, 2]]) P.int.light(lx, ROOM.H - 0.3, lz, '#fff1d6', 4.5, 12);
    return finish(P, 'belediye', venue, { x: DOOR.x, z: FZ + 1.3 });
  }
  const bw = ROOM.W + 2 * T;
  const bd = ROOM.D + 2 * T;
  const bz = RZ;
  P.high.box(bw + 0.6, 0.5, bd + 0.6, stone2, 0, extH, bz);
  P.high.box(bw - 1, 0.8, bd - 1, stone, 0, extH + 0.5, bz);
  // subasman: sadece duvarların dışında (eskiden tüm tabanı kaplıyordu → içeride zemin dize geliyordu)
  P.base.box(bw + 0.4, 0.5, 0.2, stone2, 0, 0, bz - bd / 2 - 0.1);
  for (const sx of [-1, 1]) P.base.box(0.2, 0.5, bd + 0.4, stone2, sx * (bw / 2 + 0.1), 0, bz);
  for (const [a, b] of [[-bw / 2 - 0.2, DOOR.x - 1], [DOOR.x + 1, bw / 2 + 0.2]]) P.base.box(b - a, 0.5, 0.2, stone2, (a + b) / 2, 0, bz + bd / 2 + 0.1);
  const nWin = Math.floor((bw - 2.8) / 2.45) + 1;
  const wx0 = -((nWin - 1) * 2.45) / 2;
  for (const f of [0, 1]) {
    for (let i = 0; i < nWin; i++) {
      const x = wx0 + i * 2.45;
      if (f === 0 && Math.abs(x - DOOR.x) < 1.9) continue;
      if (Math.abs(x) < 2.4 && f === 1) continue;
      archWindow(f ? P.high : P.low[0], x, 1.0 + f * (LOWH + 0.4), FZ + 0.02, 1.0, f ? 2.2 : 2.8, 0, '#ffe3ae', 1.1);
    }
  }
  const nSide = Math.floor((bd - 2.4) / 2.8);
  for (const side of [-1, 1]) for (let i = 0; i < nSide; i++) archWindow(side > 0 ? P.low[1] : P.low[3], side * (bw / 2 + 0.02), 1.0, bz - bd / 2 + 1.8 + i * 2.8, 1.0, 2.8, side * PI / 2, '#ffe3ae', 1.1);
  // revak: sütunlar + alınlık (ortada; kapı sağ revak aralığında)
  const pz = FZ + 2.2;
  P.base.box(12, 0.3, 4.4, stone2, 0, 0, pz - 0.2);
  for (let i = 0; i < 6; i++) {
    const x = [-6, -4, -2, 2, 4, 6][i];
    P.low[0].cyl(0.36, 0.42, 8.1, M('#f1ece2', 0.45), x, 0.3, pz + 1.4, 18);
    P.base.solid(x, pz + 1.4, 0.42, 0.42);
  }
  P.high.box(12.4, 0.9, 4.6, stone2, 0, 8.4, pz - 0.2);
  const tri = new THREE.Shape();
  tri.moveTo(-6.4, 0);
  tri.lineTo(6.4, 0);
  tri.lineTo(0, 2.8);
  tri.closePath();
  P.high.mesh(new THREE.ExtrudeGeometry(tri, { depth: 4.6, bevelEnabled: false }), stone, 0, 9.3, pz - 2.5);
  P.high.item('belediyeamblem', 0, pz + 2.12, 0, 0, { solid: false, y: 7.2, scale: 1 });
  for (let i = 0; i < 3; i++) P.base.box(12 - i * 0.3, 0.1 * (3 - i), 0.5, stone2, 0, 0, pz + 2.25 + i * 0.5, { cast: false });
  // v237: revak zemini (30 cm) + basamaklar yürüme yüksekliği olarak da kayıtlı — eskiden sadece görüntüydü,
  // yürüme zemini parsel kaldırımında (0,13) kalıyordu → belediye kapısının önünde ayaklar taşa gömülüyordu
  const wideSteps = w - bw > 4;
  P.base.height(0, pz + 1, Math.hypot(Math.max(6.5, w / 2), 5), (lx, lz0) => {
    const z = pz + 1 + lz0;
    if (z < FZ) return null; // bina içi: oda zemini
    const ax = Math.abs(lx);
    let y = 0;
    if (ax <= 6 && z <= pz + 2.0) y = 0.3;
    for (let i = 0; i < 3; i++) {
      const z0 = pz + 2.0 + i * 0.5;
      if (ax <= (12 - i * 0.3) / 2 && z >= z0 && z <= z0 + 0.5) y = Math.max(y, 0.1 * (3 - i));
      const z1 = pz + 2.3 + i * 0.6;
      if (wideSteps && ax <= (w - 4 - i * 0.6) / 2 && z >= z1 && z <= z1 + 0.6) y = Math.max(y, 0.1 * (3 - i));
    }
    return y > 0.14 ? y : null;
  });
  // saat kulesi
  const cz = bz - 1;
  P.high.box(4.2, 8, 4.2, stone, 0, extH + 1.3, cz);
  P.high.box(4.8, 0.5, 4.8, stone2, 0, extH + 9.3, cz);
  const clock = canvasTex('saat', 256, 256, (g, W) => {
    g.fillStyle = '#fff4d8';
    g.beginPath();
    g.arc(W / 2, W / 2, 118, 0, PI * 2);
    g.fill();
    g.strokeStyle = '#2a2a2a';
    g.lineWidth = 8;
    g.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * PI * 2;
      g.fillStyle = '#222';
      g.fillRect(W / 2 + Math.sin(a) * 96 - 4, W / 2 - Math.cos(a) * 96 - 10, 8, 20);
    }
    g.lineCap = 'round';
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(W / 2, W / 2);
    g.lineTo(W / 2 + 50, W / 2 - 30);
    g.stroke();
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(W / 2, W / 2);
    g.lineTo(W / 2 - 12, W / 2 - 86);
    g.stroke();
  }, { repeat: false });
  const cm = new THREE.MeshStandardMaterial({ map: clock, emissive: '#fff1c8', emissiveMap: clock, emissiveIntensity: 0.9 });
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2;
    P.high.mesh(new THREE.CircleGeometry(1.4, 32), cm, Math.sin(a) * 2.13, extH + 6.9, cz + Math.cos(a) * 2.13, a, { cast: false });
  }
  P.high.cyl(1.6, 1.9, 1.6, stone, 0, extH + 9.8, cz, 20);
  const dm = P.high.mesh(new THREE.SphereGeometry(1.7, 24, 12, 0, PI * 2, 0, PI / 2), M('#6f7f95', 0.4, 0.5), 0, extH + 11.4, cz);
  dm.scale.y = 1.2;
  P.high.cyl(0.05, 0.05, 1.6, M('#d9a93c', 0.25, 1), 0, extH + 13.3, cz, 6);
  P.high.sign('belediye', 'NEON ŞEHİR BELEDİYESİ', 0.6, 0, 7.9, pz + 2.3, 0, { color: '#3a2f1d', bg: '#e9dfc8', font: '800 100px Georgia, serif', light: false });
  P.base.item('bayrak', -7.5, FZ + 3.2, 0, 0);
  P.base.item('bayrak', 8.6, FZ + 3.2, 0, 0);
  // v238 — MEYDAN: parselin tamamı düz gri kaldırımdı. Basamaklardan kaldırıma beyaz mermer tören yolu
  // (altın şeritli, ortada amblem halkası), iki yanda kırmızı-beyaz çiçekli taş saksılar, parsel kenarında
  // koyu taş bordür. Hepsi zeminle aynı hizada (en çok 1 cm) → yürüme / araç zemini değişmez; saksılar engel.
  {
    const zs = pz + (w - bw > 4 ? 4.1 : 3.5); // basamakların bittiği yer
    const ze = d / 2 - 0.15;
    if (ze - zs > 1.2) {
      const zm = (zs + ze) / 2;
      const walk = P.base.floor('mermer_beyaz', 6.4, ze - zs, 0, zm, 0.148, { offset: true });
      walk.renderOrder = 1;
      const gold = M('#c9a23a', 0.35, 0.6);
      for (const sx of [-1, 1]) P.base.box(0.14, 0.012, ze - zs, gold, sx * 3.27, 0.146, zm, { cast: false });
      const ring = P.base.mesh(new THREE.RingGeometry(0.9, 1.15, 40), gold, 0, 0.152, zm, 0, { cast: false, rx: -PI / 2 });
      ring.renderOrder = 2;
    }
    // parsel kenarı: koyu taş bordür (0,5 m)
    const dark = M('#8d8576', 0.85);
    P.base.box(w - 0.2, 0.012, 0.5, dark, 0, 0.146, d / 2 - 0.35, { cast: false });
    // çiçekli saksılar (otobüs durağı sağ önde: x 3,5…6,5 · z 13,5…15,5 → saksılar dışında)
    const soil = M('#4a3322', 0.95);
    const leaf = M('#2f6b34', 0.8);
    const red = M('#d32f2f', 0.6);
    const white = M('#f3f0e8', 0.6);
    const pzz = Math.min(d / 2 - 2.6, pz + 5.4);
    for (const sx of [-1, 1]) {
      const cx = sx * 10.6;
      P.base.box(5.2, 0.46, 1.1, stone2, cx, 0, pzz);
      P.base.box(4.9, 0.04, 0.85, soil, cx, 0.44, pzz, { cast: false });
      P.base.solid(cx, pzz, 2.6, 0.55);
      for (let i = 0; i < 9; i++) {
        const fx = cx - 2.1 + i * 0.525;
        P.base.box(0.34, 0.22, 0.5, leaf, fx, 0.46, pzz, { cast: false });
        P.base.box(0.2, 0.12, 0.2, i % 2 ? white : red, fx, 0.66, pzz - 0.1, { cast: false });
        P.base.box(0.18, 0.1, 0.18, i % 2 ? red : white, fx + 0.1, 0.64, pzz + 0.14, { cast: false });
      }
    }
  }
  P.base.item('streetlamp', -w / 2 + 1, d / 2 - 1.2, 0);
  P.base.item('streetlamp', w / 2 - 1, d / 2 - 1.2, 4);
  P.base.light(0, 6, pz + 3, '#ffe3ae', 8, 16);
  // v221: geniş salonun avizeleri / ışıkları (shell'in 3 ışığı 18 × 14 odaya göre)
  for (const [lx, lz] of [[-8, -4], [8, -4], [-8, 5], [8, 5], [0, 2]]) P.int.light(lx, ROOM.H - 0.3, lz, '#fff1d6', 4.5, 12);
  // v219: geniş parselde iki yan kanat + arka kütle (revak önü merdiven) — v221: salon büyüdü, kanat sadece yer kalırsa
  if (w - bw > 4) {
    const ex = w / 2 - 0.6;
    const z0 = bz - bd / 2 - 1.2;
    const z1 = FZ;
    const H = 12.9;
    for (const sd of [-1, 1]) {
      const a = (bw / 2) * sd;
      const b = sd * ex;
      const mx = (a + b) / 2;
      const ww = Math.abs(b - a);
      P.base.box(ww, H, z1 - z0, stone, mx, 0, (z0 + z1) / 2);
      P.base.box(ww + 0.4, 0.5, z1 - z0 + 0.4, stone2, mx, H, (z0 + z1) / 2);
      P.base.box(ww + 0.3, 0.5, 0.2, stone2, mx, 0, z1 + 0.1);
      P.base.solid(mx, (z0 + z1) / 2, ww / 2, (z1 - z0) / 2);
      P.base.blocker(ww, H, z1 - z0, mx, 0, (z0 + z1) / 2);
      for (let f = 0; f < 3; f++) for (let k = 0; k < 2; k++) archWindow(P.base, mx + (k - 0.5) * (ww / 2), 1 + f * 3.9, z1 + 0.02, 0.9, 2.1, 0, '#ffe3ae', 1.1);
      for (let f = 0; f < 3; f++) for (let k = 0; k < 6; k++) archWindow(P.base, b + sd * 0.02, 1 + f * 3.9, z0 + 1.6 + k * ((z1 - z0 - 3.2) / 5), 0.9, 2.1, (sd * PI) / 2, '#ffe3ae', 1.1);
      P.base.box(0.8, H, 0.8, stone2, b - sd * 0.4, 0, z1 - 0.3);
    }
    const zb = -d / 2 + 0.6;
    if (z0 - zb > 0.5) {
      P.base.box(bw, H, z0 - zb, stone, 0, 0, (zb + z0) / 2);
      P.base.solid(0, (zb + z0) / 2, bw / 2, (z0 - zb) / 2);
    }
    P.high.box(bw, 3.4, bd, stone, 0, 10, bz);
    P.high.box(bw + 0.6, 0.45, bd + 0.6, stone2, 0, 13.4, bz);
    for (let i = 0; i < 8; i++) {
      const x = -bw / 2 + 1.4 + i * 2.45;
      if (Math.abs(x) >= 2.4) archWindow(P.high, x, 10.5, FZ + 0.02, 0.9, 2, 0, '#ffe3ae', 1.1);
    }
    for (let i = 0; i < 3; i++) P.base.box(w - 4 - i * 0.6, 0.1 * (3 - i), 0.6, stone2, 0, 0, pz + 2.6 + i * 0.6, { cast: false });
  }
  return finish(P, 'belediye', venue, { x: DOOR.x, z: FZ + 1.3 });
}

// v219 — LA MAREA RESTORAN (lüks): antrasit cephe, altın kornişler, bordo tente, ampul zinciri. Prototipten aktarıldı.
export function buildRestoranVenue(e) {
  DOOR.x = 0;
  let t = newParts(`restoran`),
    { w: n, d: r } = e,
    gold = M(`#d4af37`, 0.25, 0.9),
    dk = M(`#141418`, 0.45, 0.4),
    bord = M(`#5a0f1a`, 0.7);
  t.base.floor(`kaldirim`, n, r, 0, 0);
  t.base.floor(`parke_ceviz`, n - 2, r / 2 - FRONT - 0.6, 0, (FRONT + r / 2) / 2, 0.16);
  let H = 7.4;
  shell(t, { ext: wallExt(`boya_antrasit`), extH: H, venue: NEW_VENUES.restoran, doorKey: `door_klasik`, vitrine: !0, ceil: `#2a1d16` });
  t.high.box(BW + 0.7, 0.5, BD + 0.7, dk, 0, H, RZ);
  t.high.box(BW + 0.78, 0.08, BD + 0.78, gold, 0, H + 0.5, RZ);
  t.high.box(BW + 0.2, 0.12, 0.12, gold, 0, 3.66, FRONT + 0.2);
  for (let i = 0; i < 4; i++) {
    let x = -6.3 + i * 4.2;
    t.high.mesh(new THREE.PlaneGeometry(2.6, 1.9), glowMat(`#ffd9a0`, 1.1), x, 5.5, FRONT + 0.02, 0, { cast: !1 });
    t.high.box(2.9, 0.1, 0.12, gold, x, 4.48, FRONT + 0.08);
    t.high.box(2.9, 0.1, 0.12, gold, x, 6.5, FRONT + 0.08);
  }
  for (let sx of [-1, 1]) {
    t.low[0].box(0.34, H, 0.34, gold, sx * (BW / 2 + 0.05), 0, FRONT + 0.12);
  }
  t.low[0].box(BW, 0.18, 1.5, bord, 0, 3.72, FRONT + 0.8);
  t.low[0].box(BW, 0.06, 0.06, gold, 0, 3.72, FRONT + 1.55);
  t.low[0].box(4.6, 0.24, 3, dk, 0, 3.0, FRONT + 1.5);
  t.low[0].box(4.7, 0.08, 0.08, gold, 0, 3.2, FRONT + 3);
  t.low[0].mesh(new THREE.PlaneGeometry(4.2, 2.6), glowMat(`#ffd9a0`, 1.5), 0, 2.99, FRONT + 1.5, 0, { cast: !1, rx: Math.PI / 2 });
  for (let sx of [-1, 1]) {
    t.low[0].cyl(0.07, 0.07, 3, gold, sx * 2.15, 0, FRONT + 2.85, 10);
    t.base.solid(sx * 2.15, FRONT + 2.85, 0.1, 0.1);
    t.low[0].box(0.3, 0.48, 0.3, dk, sx * 1.5, 1.85, FRONT + 0.36);
    t.low[0].mesh(new THREE.PlaneGeometry(0.22, 0.36), glowMat(`#ffd27a`, 2.4), sx * 1.5, 2.09, FRONT + 0.52, 0, { cast: !1 });
  }
  t.high.sign(`lm_ad`, `LA MAREA`, 1.6, 0, 5.5, FRONT + 0.1, 0, { color: `#f7e7b4`, glow: `#d4af37`, font: `italic 900 130px Georgia, serif`, li: 8, ld: 16 });
  t.high.sign(`lm_ad2`, `RISTORANTE · DENİZ ÜRÜNLERİ`, 0.36, 0, 4.18, FRONT + 0.1, 0, {
    color: `#d4af37`,
    bg: `#141418`,
    font: `700 90px Georgia, serif`,
    light: !1,
  });
  t.low[0].sign(`lm_kapi`, `· LA MAREA ·`, 0.26, 0, 3.25, FRONT + 3.03, 0, { color: `#d4af37`, bg: `#141418`, font: `italic 800 90px Georgia, serif`, light: !1 });
  t.base.item(`rugrunner`, 0, FRONT + 2.4, 0, 0, { solid: !1, y: 0.02 });
  t.base.item(`rugrunner`, 0, FRONT + 5.6, 0, 0, { solid: !1, y: 0.02 });
  // v220: kırmızı ipli bariyerler yolun iki yanında, ip yola paralel (eskiden ip yola dik / yan duruyordu)
  for (let z of [FRONT + 1.6, FRONT + 2.8, FRONT + 4.0, FRONT + 5.2]) for (let sx of [-1, 1]) t.base.item(`stanchion`, sx * 1.35, z, 2, 0);
  for (let sx of [-1, 1])
    for (let z of [FRONT + 3.4, FRONT + 7.6]) {
      t.base.item(`cafetable`, sx * 4.4, z, 0, 1);
      t.base.item(`cafetable`, sx * 7.8, z, 0, 1);
    }
  for (let sx of [-1, 1]) for (let z of [FRONT + 5.5]) t.base.item(`umbrella`, sx * 6.1, z, 0, 0, { solid: !1 });
  const P = [
    [-9.3, FRONT + 1.2],
    [-9.3, r / 2 - 1.1],
    [9.3, FRONT + 1.2],
    [9.3, r / 2 - 1.1],
    [-2.6, r / 2 - 1.1],
    [2.6, r / 2 - 1.1],
  ];
  P.forEach(([x, z]) => {
    t.base.box(0.1, 3.9, 0.1, dk, x, 0, z);
    t.base.solid(x, z, 0.08, 0.08);
  });
  bulbs(t.base, [-9.3, FRONT + 1.2], [-9.3, r / 2 - 1.1], 3.9);
  bulbs(t.base, [9.3, FRONT + 1.2], [9.3, r / 2 - 1.1], 3.9);
  bulbs(t.base, [-9.3, r / 2 - 1.1], [-2.6, r / 2 - 1.1], 3.9);
  bulbs(t.base, [2.6, r / 2 - 1.1], [9.3, r / 2 - 1.1], 3.9);
  bulbs(t.base, [-9.3, FRONT + 1.2], [-2.6, r / 2 - 1.1], 3.9);
  bulbs(t.base, [9.3, FRONT + 1.2], [2.6, r / 2 - 1.1], 3.9);
  t.base.item(`car_classic`, 11.5, FRONT + 6.4, 4, 4);
  t.base.npcs.push({
    outer: !1,
    x: 2.4,
    z: FRONT + 3.6,
    name: `Kapı Görevlisi Emre`,
    av: { clothing: `tuxedo`, clothColor: `#0d0d0d`, pantsColor: `#0d0d0d`, neckAcc: `bow`, hat: `none` },
    lines: [`İyi akşamlar, rezervasyonunuz var mı?`, `Buyurun, kapı açık.`, `Arabanızı vale alsın mı?`],
  });
  t.base.pool(0, FRONT + 4.5, `#ffd9a0`, 16, 0.17, 0.42);
  t.base.light(0, 3.2, FRONT + 3.5, `#ffd9a0`, 8, 14);
  t.base.light(-6, 3.2, FRONT + 6, `#ffd9a0`, 6, 12);
  t.base.light(6, 3.2, FRONT + 6, `#ffd9a0`, 6, 12);
  terraceRail(t, r, 2.2);
  return finish(t, `restoran`, NEW_VENUES.restoran, { x: 0, z: FRONT + 1.3 });
}

function finish(P, type, venue, door) {
  // içerisi ve kırpılan parçalar birleştirilmesin (görünürlükleri değişecek)
  [P.int, ...P.low].forEach((k) => k.group.traverse((o) => (o.userData.dyn = true)));
  const rx = RX;
  RX = 0;
  const room = { cx: rx, cz: RZ, hw: ROOM.W / 2, hd: ROOM.D / 2, h: ROOM.H };
  // v221: özel ölçülü oda (belediye) sonrakileri etkilemesin
  Object.assign(ROOM, ROOM0);
  RZ = RZ0;
  LOWH = 3.6;
  return { ...P, type, venue, door: { x: door.x + rx, z: door.z }, doorX: DOOR.x, kits: [P.base, P.high, P.int, ...P.low], room };
}

// v239 — organik şehir: prototipin yeni dış cephesi (lot.skin = { shell?, floor?, deco(ctx) }).
// Kabuk (duvarlar, kapı, çarpışma, kamera engeli), iç mekân ve oynanış parçaları oyundaki gibi kalır;
// sadece süsler (cephe, çatı, kule, tabela) değişir. Parça kuralı: ön cephe 0–LOWH → low[0], yanlar low[1]/[3],
// arka low[2], LOWH üstü → high, binadan ayrı zemin süsleri → base.
function skinOpt(lot, o) {
  return lot.skin?.shell ? { ...o, ...lot.skin.shell } : o;
}
function skinDeco(P, lot, extra = {}) {
  const BWs = ROOM.W + 2 * T;
  const BDs = ROOM.D + 2 * T;
  lot.skin.deco({ P, BW: BWs, BD: BDs, RZ, FZ: RZ + ROOM.D / 2 + T, DX: DOOR.x, LOWH, T, w: lot.w, d: lot.d, ...extra });
}
const skinFloor = (lot, key) => lot.skin?.floor || key;

// =============================================================================
// DİĞER MEKÂNLAR — DIŞ GÖRÜNÜŞ OYUNDAKİ BİNALARIN AYNISI (buildings.js / areas.js /
// jobBuildings.js); sadece gövde oyundaki odayı (18 × 14 m) alacak kadar büyüdü,
// içi boş ve kapı gerçek. Kapı yerleri oyundakiyle aynı tutuldu.
// =============================================================================
const BW = ROOM.W + 2 * T;
const BD = ROOM.D + 2 * T;
const FRONT = FZ; // ön yüz
// ön cepheye yapışık parça: kapı aralığına denk gelmesin
const offDoor = (x, half, pad = 0.2) => Math.abs(x - DOOR.x) > half + pad + 0.6;

// --- ARABA GALERİSİ (cam vitrinli showroom) -------------------------------------
export function buildGaleriVenue(lot) {
  DOOR.x = 0;
  const P = newParts('galeri');
  const { w, d } = lot;
  P.base.floor('beton', w, d, 0, 0);
  const extH = 6;
  shell(P, { ext: wallExt('boya_antrasit'), extH, venue: gameVenue('araba_galerisi'), doorKey: 'door_cam', vitrine: true, ceil: '#1c1f25' });
  P.high.box(BW + 0.6, 0.6, BD + 0.6, M('#1c1f25', 0.5, 0.3), 0, extH, RZ);
  P.high.box(BW + 0.62, 0.1, 0.1, glowMat('#ffffff', 2), 0, extH + 0.3, FRONT + 0.31, { cast: false });
  // yanlar ve üst cephe cam (oyundaki cam kutu)
  for (const sx of [-1, 1]) P.high.mesh(new THREE.PlaneGeometry(BD, extH), GLASS(), sx * (BW / 2 + 0.02), extH / 2, RZ, PI / 2, { cast: false });
  P.high.mesh(new THREE.PlaneGeometry(BW, extH - 2.9), GLASS(), 0, 2.9 + (extH - 2.9) / 2, FRONT + 0.03, 0, { cast: false });
  for (let i = 0; i <= 6; i++) {
    const x = -BW / 2 + i * (BW / 6);
    if (offDoor(x, 0.55)) P.low[0].box(0.14, extH, 0.14, M('#262a31', 0.4, 0.7), x, 0, FRONT + 0.08);
  }
  P.high.sign('galeri', 'ARABA GALERİSİ', 1.0, 0, extH + 0.95, FRONT + 0.36, 0, { color: '#ffffff', glow: '#ff2e5a', font: '900 110px Arial, sans-serif', li: 7, ld: 12 });
  ['car_muscle', 'car_suv', 'car_classic', 'car_sedan'].forEach((k, i) => P.base.item(k, [-7.5, -4.5, 4.5, 7.5][i], d / 2 - 3.4, 0, (i * 3 + 1) % 7));
  P.base.pool(0, FRONT + 1.5, '#ffffff', 12, 0.17, 0.32);
  return finish(P, 'galeri', gameVenue('araba_galerisi'), { x: 0, z: FRONT + 1.2 });
}

// --- SİLAH MAĞAZASI (tuğla, parmaklıklı vitrin, neon tüfek) ----------------------
export function buildSilahVenue(lot) {
  DOOR.x = 0;
  const P = newParts('silah');
  const { w, d } = lot;
  P.base.floor('beton', w, d, 0, 0);
  const extH = 7;
  shell(P, { ext: wallExt('tugla', '#7a6a66'), extH, venue: gameVenue('silah_magazasi'), doorKey: 'door_metal', windows: [[-6.3, -2.7], [2.7, 6.3]] });
  P.high.box(BW + 0.4, 0.4, BD + 0.4, M('#1a1a1d', 0.6), 0, extH, RZ);
  for (const sx of [-1, 1]) {
    // v196: gerçek cam (shell windows) — önünde parmaklık
    for (let i = 0; i < 9; i++) P.low[0].box(0.05, 2.6, 0.05, M('#1b1b1d', 0.4, 0.8), sx * 4.5 - 1.8 + i * 0.45, 0.6, FRONT + 0.12, { cast: false });
  }
  const gun = canvasTex('silahneon', 1024, 420, (g, W, H) => {
    g.strokeStyle = '#3ad6ff';
    g.lineWidth = 10;
    g.shadowColor = '#3ad6ff';
    g.lineJoin = 'round';
    for (const b of [36, 18, 6]) {
      g.shadowBlur = b;
      g.beginPath();
      g.moveTo(80, 190); g.lineTo(560, 190); g.lineTo(600, 170); g.lineTo(930, 170); g.lineTo(930, 190); g.lineTo(640, 200);
      g.lineTo(620, 240); g.lineTo(520, 240); g.lineTo(500, 330); g.lineTo(440, 330); g.lineTo(450, 240); g.lineTo(360, 240);
      g.lineTo(330, 300); g.lineTo(150, 300); g.lineTo(170, 240); g.lineTo(80, 230); g.closePath();
      g.stroke();
    }
    g.shadowBlur = 0;
    g.strokeStyle = '#ff3fa0';
    g.lineWidth = 8;
    roundRect(g, 20, 20, W - 40, H - 40, 30);
    g.stroke();
  }, { repeat: false });
  P.high.mesh(new THREE.PlaneGeometry(7.2, 2.95), new THREE.MeshBasicMaterial({ map: gun, transparent: true, toneMapped: false, depthWrite: false }), 0, 5.2, FRONT + 0.05, 0, { cast: false });
  P.low[0].sign('silahyazi', 'SİLAH MAĞAZASI', 0.75, 0, 3.0, FRONT + 0.06, 0, { color: '#ffffff', glow: '#ff3fa0', font: '900 110px Arial, sans-serif', li: 7, ld: 12 });
  P.base.light(0, 5.2, FRONT + 1.5, '#3ad6ff', 8, 14);
  P.base.item('barrel', -6.6, FRONT + 0.7, 0, 0);
  P.base.item('crate', 6.4, FRONT + 0.8, 1, 0);
  P.base.item('hedef', 7.8, FRONT + 0.3, 0, 0, { solid: false });
  P.base.pool(0, FRONT + 2, '#3ad6ff', 11, 0.16, 0.5);
  return finish(P, 'silah', gameVenue('silah_magazasi'), { x: 0, z: FRONT + 1.2 });
}

// --- CASINO / NEON GAZİNO (damask, pembe şeritler, marki, ampuller) ---------------
const gazinoVenue = () => {
  const v = gameVenue('gazino');
  return { ...v, items: v.items.map((d) => (d.i === 'gz_rug' ? { ...d, x: 0 } : d)) };
};
export function buildCasinoVenue(lot) {
  DOOR.x = 0;
  const P = newParts('casino');
  const { w, d } = lot;
  P.base.floor(skinFloor(lot, 'mermer_siyah'), w, d, 0, 0, 0.14);
  P.base.floor('hali_bordo', 3.2, d / 2 - FRONT, 0, (FRONT + d / 2) / 2, 0.16);
  const extH = lot.skin?.shell?.extH ?? 9;
  const venue = gazinoVenue();
  shell(P, skinOpt(lot, { ext: wallExt('damask'), extH, venue, doorKey: 'door_cift' }));
  if (lot.skin) {
    skinDeco(P, lot, { extH });
    return finish(P, 'casino', venue, { x: 0, z: FRONT + 1.4 });
  }
  const pink = glowMat('#ff3fa0', 2.2);
  const gold = glowMat('#ffcf5a', 2.4);
  for (let i = 0; i < 11; i++) {
    const x = -BW / 2 + 0.9 + i * ((BW - 1.8) / 10);
    if (!offDoor(x, 0.95, 0)) continue;
    (i % 2 ? P.low[0] : P.low[0]).box(0.35, 3.3, 0.2, i % 2 ? pink : M('#2a0b1c', 0.4), x, 0.3, FRONT + 0.1, { cast: false });
    P.high.box(0.35, 5.1, 0.2, i % 2 ? pink : M('#2a0b1c', 0.4), x, 3.6, FRONT + 0.1, { cast: false });
  }
  P.high.box(BW + 1, 1.2, 1.6, M('#1a0710', 0.4), 0, 8.8, FRONT + 0.6);
  for (let i = 0; i < 26; i++) P.high.mesh(new THREE.SphereGeometry(0.1, 8, 6), gold, -BW / 2 + i * (BW / 25), 8.85, FRONT + 1.45, 0, { cast: false });
  P.high.sign('casino', 'CASINO', 2.6, 0, 11.3, FRONT + 0.2, 0, { color: '#fff3c4', glow: '#ff3fa0', font: 'italic 900 140px Georgia, serif', stroke: '#ffcf5a', li: 12, ld: 18 });
  const crown = P.high.mesh(new THREE.ConeGeometry(0.9, 1.4, 5), gold, 0, 13.6, FRONT + 0.2, 0, { cast: false });
  crown.rotation.x = PI;
  // giriş saçağı (ampullü)
  P.low[0].box(7, 0.4, 3.4, M('#220914', 0.4, 0.3), 0, 3.6, FRONT + 1.7);
  for (let i = 0; i < 14; i++) P.low[0].mesh(new THREE.SphereGeometry(0.08, 8, 6), gold, -3.4 + i * (6.8 / 13), 3.55, FRONT + 3.42, 0, { cast: false });
  P.low[0].sign('neongazino', 'NEON GAZİNO', 0.6, 0, 4.25, FRONT + 3.42, 0, { color: '#ffe9a8', glow: '#ffcf5a', font: '900 100px Arial, sans-serif', light: false });
  P.base.item('stanchion', -1.8, FRONT + 2.6, 2, 0);
  P.base.item('stanchion', 1.8, FRONT + 2.6, 2, 0);
  P.base.item('palm', -5.5, FRONT + 1.6, 0, 0);
  P.base.item('palm', 5.5, FRONT + 1.6, 0, 0);
  P.base.pool(0, FRONT + 2.4, '#ff3fa0', 16, 0.16, 0.55);
  P.base.pool(0, FRONT + 3, '#ffcf5a', 8, 0.17, 0.4);
  P.base.light(-6, 6, FRONT + 2, '#ff3fa0', 9, 14);
  P.base.light(6, 6, FRONT + 2, '#ff3fa0', 9, 14);
  return finish(P, 'casino', venue, { x: 0, z: FRONT + 1.4 });
}

// --- SPOR SALONU (cam kutu, içi görünen, üstte havuz) ------------------------------
function holeBox(k, w, h, d, m, cx, y, cz, H, o) {
  var x0 = cx - w / 2,
    x1 = cx + w / 2,
    z0 = cz - d / 2,
    z1 = cz + d / 2,
    hx0 = Math.max(x0, H[0]),
    hx1 = Math.min(x1, H[1]),
    hz0 = Math.max(z0, H[2]),
    hz1 = Math.min(z1, H[3]);
  var b = function (a, c, e, f) {
    if (c - a > 0.01 && f - e > 0.01) k.box(c - a, h, f - e, m, (a + c) / 2, y, (e + f) / 2, o || {});
  };
  b(x0, hx0, z0, z1);
  b(hx1, x1, z0, z1);
  b(hx0, hx1, z0, hz0);
  b(hx0, hx1, hz1, z1);
}
function sporStairs(k, fm) {
  var n = 12,
    L = 5.7,
    Z0 = -6.9,
    H0 = 0.16,
    H1 = 4.4,
    run = L / n,
    rise = (H1 - H0) / n,
    cx = 8.275,
    W = 1.25;
  var st = M(`#d9dde3`, 0.5),
    no = glowMat(`#5ad8ff`, 1.6),
    dk = M(`#2a2e36`, 0.4, 0.7),
    gl = GLASS();
  for (var i = 0; i < n; i++) {
    var hh = (i + 1) * rise;
    k.box(W, hh, run + 0.01, st, cx, H0, Z0 + (i + 0.5) * run);
    k.box(W, 0.025, 0.05, no, cx, H0 + hh - 0.01, Z0 + i * run + 0.03, { cast: !1 });
  }
  var ang = Math.atan2(H1 - H0, L),
    len = Math.hypot(L, H1 - H0);
  var r = k.box(0.06, 0.06, len, dk, 7.66, H0 + (H1 - H0) / 2 + 0.95, Z0 + L / 2, { center: !0 });
  r.rotation.x = -ang;
  for (var j = 0; j <= 4; j++) {
    var zz = Z0 + 0.2 + (j * (L - 0.4)) / 4,
      yy = H0 + (H1 - H0) * ((zz - Z0) / L);
    k.box(0.05, 0.95, 0.05, dk, 7.66, yy, zz);
  }
  var gp = k.mesh(new THREE.PlaneGeometry(len, 0.85), gl, 7.64, H0 + (H1 - H0) / 2 + 0.5, Z0 + L / 2, Math.PI / 2, { cast: !1, receive: !1 });
  gp.rotation.order = `YXZ`;
  gp.rotation.x = ang;
  gp.renderOrder = 5;
  k.box(0.06, 0.06, L + 0.1, dk, 7.58, H1 + 1, Z0 + L / 2);
  for (var q = 0; q <= 3; q++) k.box(0.05, 1, 0.05, dk, 7.58, H1, Z0 + (q * L) / 3);
  var g2 = k.mesh(new THREE.PlaneGeometry(L, 0.9), gl, 7.58, H1 + 0.5, Z0 + L / 2, Math.PI / 2, { cast: !1, receive: !1 });
  g2.renderOrder = 5;
  k.box(1.4, 0.06, 0.06, dk, 8.3, H1 + 1, Z0 - 0.02);
  k.box(0.05, 1, 0.05, dk, 8.95, H1, Z0 - 0.02);
  var g3 = k.mesh(new THREE.PlaneGeometry(1.35, 0.9), gl, 8.28, H1 + 0.5, Z0 - 0.02, 0, { cast: !1, receive: !1 });
  g3.renderOrder = 5;
  k.sign(`spor_merdiven`, `↑ 2. KAT · HAVUZ & SPA`, 0.32, 8.28, 2.05, Z0 - 0.12, Math.PI, {
    color: `#06202a`,
    bg: `#5ad8ff`,
    font: `900 100px Arial, sans-serif`,
    light: !1,
  });
}
function sporCeil(j) {
  try {
    const hide = [];
    j.group.traverse((o) => {
      const g = o.geometry && o.geometry.parameters;
      if (o.isMesh && g && Math.abs(g.width - 18) < 0.01 && Math.abs(g.height - 14) < 0.01 && o.position.y > 3 && Math.abs(o.rotation.x - Math.PI / 2) < 0.01)
        hide.push(o);
    });
    hide.forEach((o) => {
      o.visible = !1;
      const m = o.material,
        y = o.position.y;
      [
        [-9, 7.6, -7, 7],
        [7.6, 9, -7, -1.7],
        [7.6, 9, 4, 7],
      ].forEach(([x0, x1, z0, z1]) => {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), m);
        p.rotation.x = Math.PI / 2;
        p.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
        j.group.add(p);
      });
    });
  } catch (err) {
    console.warn(err);
  }
}
function sporUpper(k, o) {
  const s = o.s,
    FL = s,
    wh = M(`#f4f4f2`, 0.35),
    st = M(`#e9e4da`, 0.45),
    dk = M(`#2a2e36`, 0.4, 0.7),
    ch = M(`#c9ccd2`, 0.2, 0.9),
    wd = M(`#a0683a`, 0.75),
    wd2 = M(`#7a4a26`, 0.8),
    tq = M(`#19b8c8`, 0.5);
  k.box(0.06, FL - 3.56, 5.7, M(`#d9dde3`, 0.6), 7.6, 3.56, -4.05);
  k.box(1.4, FL - 3.56, 0.06, M(`#d9dde3`, 0.6), 8.3, 3.56, -6.9);
  k.box(1.4, FL - 3.56, 0.06, M(`#d9dde3`, 0.6), 8.3, 3.56, -1.2);
  // v220: havuz biraz daraldı (X1 6,6 → 4,9) — sauna artık havuzun içinde değil, aradan geçilir
  k.floor(`havuz_karo`, 8.6, 7.2, 0.95, -7, FL + 0.005, { offset: !0 });
  const X0 = -3,
    X1 = 4.9,
    Z0 = -10.6,
    Z1 = -3.4,
    cx = (X0 + X1) / 2,
    cz = (Z0 + Z1) / 2,
    W = X1 - X0,
    D = Z1 - Z0,
    rh = 0.32,
    rw = 0.35;
  k.box(W + 2 * rw, rh, rw, st, cx, FL, Z0 - rw / 2);
  k.box(W + 2 * rw, rh, rw, st, cx, FL, Z1 + rw / 2);
  k.box(rw, rh, D, st, X0 - rw / 2, FL, cz);
  k.box(rw, rh, D, st, X1 + rw / 2, FL, cz);
  for (const [x, z, w, dd] of [
    [cx, Z0 + 0.03, W, 0.06],
    [cx, Z1 - 0.03, W, 0.06],
    [X0 + 0.03, cz, 0.06, D],
    [X1 - 0.03, cz, 0.06, D],
  ])
    k.box(w, rh - 0.06, dd, M(`#7fd3e6`, 0.35), x, FL, z, { cast: !1 });
  const wm = new THREE.MeshStandardMaterial({
    color: `#22b8e0`,
    emissive: `#0b6f99`,
    emissiveIntensity: 0.55,
    roughness: 0.04,
    metalness: 0.15,
    transparent: !0,
    opacity: 0.82,
  });
  k.mesh(new THREE.PlaneGeometry(W, D), wm, cx, FL + rh - 0.07, cz, 0, { rx: -Math.PI / 2, cast: !1 }).renderOrder = 2;
  for (let i = 1; i < 4; i++) {
    const z = Z0 + (D / 4) * i;
    for (let q = 0; q < Math.floor(W / 0.5); q++)
      k.mesh(new THREE.SphereGeometry(0.07, 8, 6), M(q % 4 < 2 ? `#ff2d8a` : `#ffd23f`, 0.5), X0 + 0.25 + q * 0.5, FL + rh - 0.06, z, 0, { cast: !1 });
  }
  for (const z of [cz - 1, cz + 1]) {
    k.box(0.05, 0.05, 0.7, glowMat(`#bff4ff`, 2.6), X0 + 0.1, FL + 0.12, z, { cast: !1 });
    k.box(0.05, 0.05, 0.7, glowMat(`#bff4ff`, 2.6), X1 - 0.1, FL + 0.12, z, { cast: !1 });
  }
  for (const z of [Z1 - 1.2, Z1 - 2]) {
    k.cyl(0.035, 0.035, 1.2, ch, X1 - 0.15, FL, z, 8);
    const t = k.mesh(new THREE.TorusGeometry(0.25, 0.035, 8, 16, Math.PI), ch, X1 - 0.4, FL + 1.2, z, 0, { cast: !1 });
    t.rotation.set(0, 0, 0);
  }
  // v220: havuza girilir (2. kattaki su; sadece bu kattakiler batar, alt kat etkilenmez)
  k.water(cx, cz, W / 2, D / 2, { y: FL + 0.25, max: 0.95 });
  k.sign(`spor_havuz`, `AQUA SPA`, 0.55, cx, FL + 3, Z0 - 1.4 + 0.02, 0, {
    color: `#ffffff`,
    glow: `#19e8ff`,
    font: `900 110px Arial, sans-serif`,
    li: 5,
    ld: 9,
  });
  const SX0 = 5.3,
    SX1 = 8.95,
    SZ0 = -12.15,
    SZ1 = -9.15,
    scx = (SX0 + SX1) / 2,
    scz = (SZ0 + SZ1) / 2;
  // v220: saunanın kapısı açık geçit (SX0+0,55 … SX0+1,45 arası lata yok)
  for (let x = SX0; x < SX1 - 0.05; x += 0.22) {
    if (x + 0.2 > SX0 + 0.55 && x < SX0 + 1.45) continue;
    k.box(0.2, 2.6, 0.08, Math.round((x - SX0) / 0.22) % 2 ? wd : wd2, x + 0.1, FL, SZ1 - 0.04);
  }
  k.box(0.9, 0.5, 0.08, wd2, SX0 + 1.0, FL + 2.1, SZ1 - 0.04);
  for (let z = SZ0; z < SZ1 - 0.05; z += 0.22) k.box(0.08, 2.6, 0.2, Math.round((z - SZ0) / 0.22) % 2 ? wd : wd2, SX0 + 0.04, FL, z + 0.1);
  k.box(SX1 - SX0 + 0.2, 0.14, SZ1 - SZ0 + 0.2, wd2, scx, FL + 2.6, scz);
  const gd = new THREE.MeshStandardMaterial({
    color: `#ffcf8a`,
    roughness: 0.1,
    transparent: !0,
    opacity: 0.35,
    emissive: `#ff9a3d`,
    emissiveIntensity: 0.35,
    depthWrite: !1,
  });
  void gd; // v220: cam kapı kalktı (kapıdan girilir)
  k.box(1.0, 0.08, 0.08, dk, SX0 + 1, FL + 2.08, SZ1 + 0.03);
  for (const h of [0.45, 0.9]) k.box(SX1 - SX0 - 1.6, 0.08, 0.6, wd, (SX0 + 1.6 + SX1) / 2, FL + h, SZ0 + 0.5 + (h > 0.5 ? 0 : 0.6));
  k.box(0.6, 0.5, 0.5, M(`#3a3d42`, 0.6, 0.4), SX0 + 0.5, FL, SZ0 + 0.4);
  for (let q = 0; q < 6; q++)
    k.mesh(new THREE.SphereGeometry(0.07, 6, 4), M(`#6b6b6b`, 0.9), SX0 + 0.35 + (q % 3) * 0.15, FL + 0.55, SZ0 + 0.3 + Math.floor(q / 3) * 0.15, 0);
  k.light(scx, FL + 2.2, scz, `#ffb46a`, 4, 6);
  // v220: saunada alt basamağa oturulur
  {
    const so = new THREE.Object3D();
    k.group.add(so);
    for (const x of [7.2, 7.8, 8.4]) k.seats.push({ o: so, x, y: FL + 0.53, z: SZ0 + 1.1, yaw: 0 });
  }
  k.sign(`spor_sauna2`, `SAUNA`, 0.36, scx + 0.6, FL + 2.25, SZ1 + 0.06, 0, {
    color: `#fff1d6`,
    glow: `#ff9a3d`,
    font: `900 100px Georgia, serif`,
    li: 3,
    ld: 5,
  });
  // v220: jakuzi kaldırıldı
  for (let z = -11.6; z < -4.8; z += 0.62) {
    k.box(0.5, 2, 0.58, M(Math.round(z * 10) % 2 ? `#1f6fd0` : `#2a7ae0`, 0.4, 0.3), -8.65, FL, z + 0.3);
    k.box(0.04, 0.04, 0.12, ch, -8.38, FL + 1.2, z + 0.3);
  }
  k.sign(`spor_soy`, `SOYUNMA`, 0.3, -8.38, FL + 2.3, -8.2, Math.PI / 2, { color: `#ffffff`, bg: `#1f6fd0`, font: `900 100px Arial, sans-serif`, light: !1 });
  for (const z of [-3.6, -2.2]) {
    k.cyl(0.03, 0.03, 2.1, ch, -8.7, FL, z, 8);
    k.cyl(0.16, 0.12, 0.06, ch, -8.5, FL + 2.05, z, 12);
    k.box(0.6, 0.02, 0.8, M(`#d9dde3`, 0.3), -8.55, FL + 0.01, z, { cast: !1 });
  }
  for (const z of [-10.2, -6.6]) {
    k.box(0.45, 0.08, 1.8, wd, -7.35, FL + 0.42, z);
    for (const dz of [-0.7, 0.7]) k.box(0.35, 0.42, 0.08, dk, -7.35, FL, z + dz);
  }
  k.box(2.4, 1.05, 0.6, M(`#f4f4f2`, 0.3), -7.6, FL, 0.75);
  k.box(2.5, 0.06, 0.7, M(`#19b8c8`, 0.3), -7.6, FL + 1.05, 0.75);
  k.box(0.05, 0.05, 2.3, glowMat(`#19e8ff`, 2.2), -7.6, FL + 0.3, 0.44, { ry: Math.PI / 2, cast: !1 });
  for (let q = 0; q < 4; q++) k.cyl(0.05, 0.05, 0.18, M([`#ff9f1c`, `#7fb800`, `#ff4d8d`, `#ffd23f`][q], 0.3), -8.4 + q * 0.5, FL + 1.08, 0.8, 10);
  k.sign(`spor_bar`, `SMOOTHIE BAR`, 0.3, -7.6, FL + 2.2, 1.75, Math.PI, { color: `#ffffff`, bg: `#19b8c8`, font: `900 100px Arial, sans-serif`, light: !1 });
  [-1.4, 0.8, 3, 5.2].forEach((x, i) => {
    k.box(0.7, 0.08, 1.9, wh, x, FL + 0.32, 0.2);
    for (const dz of [-0.8, 0.8]) for (const dx of [-0.28, 0.28]) k.box(0.05, 0.32, 0.05, ch, x + dx, FL, 0.2 + dz);
    const cu = k.box(0.66, 0.08, 1.25, M(i % 2 ? `#19b8c8` : `#ff7a3d`, 0.8), x, FL + 0.4, -0.12);
    const bk = k.box(0.66, 0.08, 0.8, M(i % 2 ? `#19b8c8` : `#ff7a3d`, 0.8), x, FL + 0.62, 0.9, { center: !0 });
    bk.rotation.x = -0.75;
    k.box(0.66, 0.04, 0.4, M(`#ffffff`, 0.7), x, FL + 0.48, -0.55);
    // v220: şezlonga oturulur (sırt yastığına yaslanır, havuza dönük)
    {
      const so = new THREE.Object3D();
      k.group.add(so);
      k.seats.push({ o: so, x, y: FL + 0.46, z: 0.1, yaw: Math.PI });
    }
    if (i < 3) {
      k.cyl(0.22, 0.22, 0.45, wh, x + 1.1, FL, 0.4, 14);
      k.cyl(0.04, 0.04, 0.18, M(`#ff9f1c`, 0.4), x + 1.1, FL + 0.45, 0.4, 8);
    }
  });
  for (const [x, z] of [
    [-3.3, 1.2],
    [6.9, 1.2],
    [-3.3, -11.8],
    [4.9, -11.8],
  ])
    k.item(`plantb`, x, z, 0, 0, { y: FL });
  k.light(cx, FL + 3, cz, `#7fe8ff`, 6, 11);
  k.light(-6, FL + 3, -6, `#fff1d6`, 4, 9);
}
function glassExt(fr) {
  const solid = wallExt(`boya_mor`),
    fm = M(fr || `#2a2440`, 0.4, 0.6);
  const o = (e, t, n, r, i, s, c) => {
    if (s >= 3.5) {
      solid(e, t, n, r, i, s, c);
      return;
    }
    if (t > 1 && r > 1) {
      o(e, t, n, 0.1, i, s, c - r / 2);
      o(e, t, n, 0.1, i, s, c + r / 2);
      o(e, 0.1, n, r, i - t / 2, s, c);
      o(e, 0.1, n, r, i + t / 2, s, c);
      return;
    }
    e.box(t, Math.min(0.45, n), r, M(`#241f33`, 0.5, 0.4), i, s, c);
    if (n > 0.5) {
      const w = t >= r,
        l = w ? t : r;
      const u = e.mesh(new THREE.PlaneGeometry(l, n - 0.45), GLASS(), i, s + 0.45 + (n - 0.45) / 2, c, w ? 0 : PI / 2, { cast: !1, receive: !1 });
      u.renderOrder = 5;
      const d = Math.max(1, Math.round(l / 2.2));
      for (let k = 0; k <= d; k++) {
        const q = -l / 2 + (k * l) / d;
        e.box(0.1, n, 0.12, fm, i + (w ? q : 0), s, c + (w ? 0 : q));
      }
      e.box(w ? t : 0.14, 0.14, w ? 0.14 : r, fm, i, s + n - 0.14, c);
    }
  };
  return o;
}
function nkInner(t) {
  t.lowInner.forEach((e) =>
    e.children.forEach((e) => {
      e.isMesh && e.geometry?.type === `PlaneGeometry` && (e.material = GLASS());
    }),
  );
  const k = t.int,
    H = ROOM.H,
    hw = ROOM.W / 2,
    hd = ROOM.D / 2;
  const strip = (c, x, z, w, d, y) => k.box(w, 0.03, d, glowMat(c, 2.4), x, y == null ? 0.165 : y, z, { cast: !1 });
  strip(`#3ad6ff`, -4.9, -0.55, 8.6, 0.06);
  strip(`#3ad6ff`, -0.55, -4.2, 0.06, 7.2);
  strip(`#ff3d6e`, 5.2, -3.3, 8.8, 0.06);
  strip(`#7a5bff`, 0.6, -0.9, 0.06, 4.8);
  strip(`#7a5bff`, 5.2, 2.5, 8.8, 0.06);
  strip(`#ffcf3a`, -4.9, 0.25, 8.6, 0.06);
  strip(`#ffcf3a`, -0.55, 4, 0.06, 7.4);
  for (const [c, x0, x1, z] of [
    [`#3ad6ff`, -9.6, -0.6, -4],
    [`#ff3d6e`, 1, 9.6, -5.5],
    [`#7a5bff`, 1, 9.6, -0.5],
    [`#ffcf3a`, -9.6, -0.6, 4],
  ])
    k.box(x1 - x0, 0.05, 0.05, glowMat(c, 2.2), (x0 + x1) / 2, H - 0.1, z, { cast: !1 });
  const sg = (key, txt, h, x, y, z, ry, c, g) =>
    k.sign(key, txt, h, x, y, z, ry, { color: c || `#ffffff`, glow: g, font: `900 110px Arial, sans-serif`, light: !1 });
  sg(`nk_z_pc`, `PC ARENA`, 0.42, -4.6, 2.98, -hd + 0.14, 0, `#e8fbff`, `#3ad6ff`);
  sg(`nk_z_st`, `● YAYIN STÜDYOSU`, 0.38, hw - 0.08, 2.8, -5.6, -PI / 2, `#ffe1e8`, `#ff3d6e`);
  sg(`nk_z_ps`, `PLAYSTATION LOUNGE`, 0.38, hw - 0.08, 2.8, -0.4, -PI / 2, `#efe9ff`, `#7a5bff`);
  sg(`nk_z_ar`, `ARCADE`, 0.55, -hw + 0.08, 2.75, 3.4, PI / 2, `#fff4c2`, `#ffb020`);
  k.box(3.8, 1.6, 0.06, M(`#0b0d14`, 0.3, 0.4), -4.6, 0.95, -hd + 0.06, { cast: !1 });
  k.mesh(new THREE.PlaneGeometry(3.6, 1.4), glowMat(`#1b3d6e`, 1.2), -4.6, 1.75, -hd + 0.1, 0, { cast: !1 });
  k.mesh(new THREE.PlaneGeometry(3.4, 0.22), glowMat(`#ff3d6e`, 1.6), -4.6, 2.25, -hd + 0.11, 0, { cast: !1 });
  for (let i = 0; i < 5; i++) k.box(0.6, 0.6, 0.05, M([`#2b2140`, `#1d1830`][i % 2], 0.95), hw - 0.06, 1.2 + (i % 2) * 0.7, -7 + i * 0.75, { cast: !1 });
  k.box(0.08, 2.2, 3.4, M(`#14121e`, 0.6), 2.2, 0.16, -5.6, { cast: !1 });
  k.box(0.1, 0.06, 3.4, glowMat(`#ff3d6e`, 2.2), 2.2, 2.36, -5.6, { cast: !1 });
  k.box(3.2, 1.7, 0.08, M(`#0b0d14`, 0.3, 0.4), 5.3, 0.8, -3.05, { cast: !1 });
  for (const x of [3.6, 7]) k.mesh(new THREE.PlaneGeometry(2.3, 1.3), glowMat(`#2a6bd6`, 1.1), x, 1.45, -2.35, 0, { cast: !1 });
  k.box(0.06, 1.5, 0.06, M(`#222`, 0.5, 0.5), -0.55, 0.16, -0.55, { cast: !1 });
  for (let i = 0; i < 4; i++) {
    const z = 0.9 + i * 1.45;
    k.box(0.05, 0.9, 0.9, glowMat([`#ff3fd1`, `#3ad6ff`, `#ffcf3a`, `#7cff6b`][i], 1.3), -hw + 0.05, 2.05, z, { cast: !1 });
  }
  k.box(2.4, 0.08, 2.4, glowMat(`#ffcf3a`, 0.6), -5.6, 0.17, 4.1, { cast: !1 });
  k.item(`discoball`, -5.6, 4.1, 0, 0, { y: H - 0.9, solid: !1 });
  k.item(`plantb`, -0.9, -0.2, 0, 0);
  k.item(`plantb`, 1.2, -3.2, 0, 0);
  k.item(`speaker`, 1.4, -7.3, 0, 0);
}

// v219 — SPOR SALONU: cam cephe + 2. kat (havuz & spa), iç merdiven. Prototipten aktarıldı.
// 2. kata yürüme: cityExtras.js (yürüme bölgeleri) — kat yüksekliği 4,4 m.
export function buildSporVenue(lot) {
  DOOR.x = 0;
  const P = newParts('spor');
  const { w, d } = lot;
  P.base.floor(skinFloor(lot, 'beton'), w, d, 0, 0);
  const extH = 8.6;
  const dk = M('#2a2e36', 0.4, 0.7);
  // cam giydirme cephe: alt kuşak + cam + dikmeler (köşelerde dört kenar)
  const glassWall = (kit, gw, gh, gd, x, y, z) => {
    if (gw > 1 && gd > 1) {
      glassWall(kit, gw, gh, 0.1, x, y, z - gd / 2);
      glassWall(kit, gw, gh, 0.1, x, y, z + gd / 2);
      glassWall(kit, 0.1, gh, gd, x - gw / 2, y, z);
      glassWall(kit, 0.1, gh, gd, x + gw / 2, y, z);
      return;
    }
    kit.box(gw, Math.min(0.45, gh), gd, M('#3a3f48', 0.5, 0.4), x, y, z);
    if (gh > 0.5) {
      const along = gw >= gd;
      const L = along ? gw : gd;
      const g = kit.mesh(new THREE.PlaneGeometry(L, gh - 0.45), GLASS(), x, y + 0.45 + (gh - 0.45) / 2, z, along ? 0 : PI / 2, { cast: false, receive: false });
      g.renderOrder = 5;
      const n = Math.max(1, Math.round(L / 2.2));
      for (let i = 0; i <= n; i++) {
        const o = -L / 2 + (i * L) / n;
        kit.box(0.1, gh, 0.12, dk, x + (along ? o : 0), y, z + (along ? 0 : o));
      }
      kit.box(along ? gw : 0.14, 0.14, along ? 0.14 : gd, dk, x, y + gh - 0.14, z);
    }
  };
  shell(P, { ext: glassWall, extH, venue: NEW_VENUES.spor, doorKey: 'door_cam', vitrine: true });
  P.lowInner.forEach((g) => g.children.forEach((o) => {
    if (o.isMesh && o.geometry?.type === 'PlaneGeometry') o.material = GLASS();
  }));
  holeBox(P.high, BW, 0.35, BD, M('#d9dde3', 0.6), 0, 4.05, RZ, [7.6, 9.6, -6.9, -1.2]); // ara kat (merdiven boşluğu)
  P.high.box(BW + 0.5, 0.6, BD + 0.5, M('#1a1d24', 0.5, 0.3), 0, extH, RZ);
  P.high.box(BW + 0.52, 0.08, 0.08, glowMat('#5ad8ff', 2.4), 0, 4, FRONT + 0.27, { cast: false });
  const s = 4.4;
  const c = RZ - BD / 2 + T;
  const l = RZ + BD / 2 - T;
  const u = -BW / 2 + T;
  const dd = BW / 2 - T;
  holeBox(P.high, dd - u, 0.02, l - c, M('#e6eef2', 0.3), 0, s - 0.02, RZ, [7.6, 9.6, -6.9, -1.2], { cast: false });
  sporUpper(P.high, { s, l, c, u, d: dd });
  sporStairs(P.high, dk);
  sporCeil(P.int);
  if (lot.skin) {
    skinDeco(P, lot, { extH });
    P.base.light(2.1, 7, RZ - 1.4, '#5ad8ff', 7, 11);
    P.base.light(-5, 7, RZ, '#fff1d6', 5, 9);
    return finish(P, 'spor', NEW_VENUES.spor, { x: 0, z: FRONT + 1.2 });
  }
  for (let i = 0; i < 3; i++) P.high.box(5, 0.06, 0.4, glowMat('#e9fbff', 2.5), -6 + i * 6, extH - 0.1, RZ, { cast: false });
  P.base.light(2.1, 7, RZ - 1.4, '#5ad8ff', 7, 11);
  P.base.light(-5, 7, RZ, '#fff1d6', 5, 9);
  P.high.sign('spor', 'SPOR SALONU', 1.1, -3, 9.6, FRONT + 0.3, 0, { color: '#ffffff', glow: '#5ad8ff', font: '900 110px Arial, sans-serif', li: 7, ld: 12 });
  P.high.sign('spor_kat2', '2. KAT · HAVUZ & SPA', 0.5, 4.5, 7.8, FRONT + 0.2, 0, { color: '#06202a', bg: '#5ad8ff', font: '900 100px Arial, sans-serif', light: false });
  P.base.pool(0, FRONT + 1.5, '#9fe6ff', 14, 0.17, 0.4);
  return finish(P, 'spor', NEW_VENUES.spor, { x: 0, z: FRONT + 1.2 });
}

// --- FABRİKA (tuğla, testere çatı, kırmızı-beyaz bacalar) -----------------------------
export function buildFabrikaVenue(lot) {
  DOOR.x = -3; // oyundaki metal kapı yeri
  const P = newParts('fabrika');
  const { w, d } = lot;
  P.base.floor('asfalt', w, d, 0, 0);
  const extH = 7;
  shell(P, { ext: wallExt('tugla'), extH, venue: NEW_VENUES.fabrika, doorKey: 'door_metal', ceil: '#3a3d42' });
  const tri = new THREE.Shape();
  tri.moveTo(0, 0);
  tri.lineTo(BD / 4, 0);
  tri.lineTo(0, 2.2);
  tri.closePath();
  for (let i = 0; i < 4; i++) {
    const m = P.high.mesh(new THREE.ExtrudeGeometry(tri, { depth: BW, bevelEnabled: false }), M('#3a3f48', 0.6, 0.4), 0, extH, 0);
    m.rotation.y = -PI / 2;
    m.position.set(BW / 2, extH, RZ - BD / 2 + i * (BD / 4));
    P.high.mesh(new THREE.PlaneGeometry(BW - 0.4, 2), glowMat('#ffb15a', 0.9), 0, extH + 1.0, RZ - BD / 2 + i * (BD / 4) + 0.02, 0, { cast: false });
  }
  for (let i = 0; i < 5; i++) P.high.mesh(new THREE.PlaneGeometry(2.4, 1.6), glowMat('#ff9f45', 1.1), -7 + i * 3.5, 4.6, FRONT + 0.02, 0, { cast: false });
  // bacalar (çatıdan yükselir, toplam yükseklik oyundakiyle aynı)
  for (const [cx, cz] of [[-5, RZ - 3], [-1.5, RZ - 4.5]]) {
    for (let s = 2; s < 6; s++) P.high.cyl(0.8 - s * 0.04, 0.84 - s * 0.04, 3.4, M(s % 2 ? '#e9e6df' : '#b3261e', 0.7), cx, s * 3.4, cz, 18);
    P.high.cyl(0.9, 0.9, 0.4, M('#222', 0.8), cx, 20.4, cz, 18);
    P.base.light(cx, 20.6, cz, '#ff3a2a', 2, 5);
  }
  P.high.sign('fabrika', 'FABRİKA', 1.2, 0, 6.2, FRONT + 0.06, 0, { color: '#ffe2c4', glow: '#ff7a2a', font: '900 120px Arial, sans-serif', li: 7, ld: 12 });
  P.low[0].item('garagedoor', 5, FRONT - 0.15, 0, 0, { solid: false });
  P.base.item('pallets', -7.5, FRONT + 1.4, 0, 0);
  P.base.item('barrel', -8.6, FRONT + 2.6, 0, 0);
  P.base.item('barrel', -8.0, FRONT + 3.0, 0, 0);
  P.base.item('crate', 8.2, d / 2 - 2.4, 1, 0);
  P.base.item('forklift', 2, d / 2 - 2.6, 2, 0);
  P.base.item('portlight', w / 2 - 1, FRONT + 1, 6, 0);
  P.base.pool(0, FRONT + 2, '#ff9f45', 12, 0.16, 0.4);
  return finish(P, 'fabrika', NEW_VENUES.fabrika, { x: -3, z: FRONT + 1.2 });
}

// --- İNTERNET KAFE (mor duvar, cam köşe, neon çerçeveler) ----------------------------
function neonFrame(kit, w, h, x, y, z, color, ry = 0) {
  const gm = glowMat(color, 2.6);
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const at = (lx, ly) => [x + lx * c, y + ly, z - lx * s];
  kit.box(w, 0.12, 0.12, gm, ...at(0, h / 2), { cast: false, ry });
  kit.box(w, 0.12, 0.12, gm, ...at(0, -h / 2), { cast: false, ry });
  kit.box(0.12, h, 0.12, gm, ...at(-w / 2, -h / 2), { cast: false, ry });
  kit.box(0.12, h, 0.12, gm, ...at(w / 2, -h / 2), { cast: false, ry });
}
export function buildNetKafeVenue(lot) {
  DOOR.x = 3.5;
  const P = newParts('netkafe');
  const { w, d } = lot;
  P.base.floor(skinFloor(lot, 'kaldirim'), w, d, 0, 0);
  const extH = lot.skin?.shell?.extH ?? 7;
  shell(P, skinOpt(lot, { ext: glassExt('#2a2440'), extH, venue: NEW_VENUES.netkafe, doorKey: 'door_cam', vitrine: true, ceil: '#14161c' })); // v219: cam cephe
  nkInner(P); // v219: iç duvar kaplaması + neon şeritler
  if (lot.skin) {
    skinDeco(P, lot, { extH });
    return finish(P, 'netkafe', NEW_VENUES.netkafe, { x: 3.5, z: FRONT + 1.2 });
  }
  P.high.box(BW + 0.4, 0.5, BD + 0.4, M('#181226', 0.5), 0, extH, RZ);
  P.high.mesh(new THREE.PlaneGeometry(BW, extH - 2.9), GLASS(), 0, 2.9 + (extH - 2.9) / 2, FRONT + 0.03, 0, { cast: false });
  P.high.mesh(new THREE.PlaneGeometry(BD, extH), GLASS(), BW / 2 + 0.03, extH / 2, RZ, PI / 2, { cast: false });
  neonFrame(P.high, BW + 0.4, 7.4, 0, 3.6, FRONT + 0.05, '#ff3fd1');
  neonFrame(P.high, BD + 0.4, 7.4, BW / 2 + 0.05, 3.6, RZ, '#7a5bff', PI / 2);
  P.high.sign('netcafe1', 'NET CAFE', 1.6, -3.5, 8.6, FRONT + 0.25, 0, { color: '#fff6d0', glow: '#ff7a2a', font: '900 120px Arial, sans-serif', li: 8, ld: 12 });
  P.high.sign('netcafe2', 'NET CAFE', 1.2, BW / 2 + 0.25, 8.4, RZ - 1, PI / 2, { color: '#e9f6ff', glow: '#3ad6ff', font: '900 120px Arial, sans-serif', li: 6, ld: 10 });
  P.high.sign('internetkafe', 'İNTERNET KAFE', 0.55, 3.5, 6.2, FRONT + 0.06, 0, { color: '#ffd6f4', glow: '#ff3fd1', font: '800 100px Arial, sans-serif', light: false });
  P.base.pool(0, FRONT + 1.5, '#ff3fd1', 13, 0.17, 0.5);
  return finish(P, 'netkafe', NEW_VENUES.netkafe, { x: 3.5, z: FRONT + 1.2 });
}

// --- BAR (tuğla, ahşap ön yüz, tente, teras + ip ışıklar) ----------------------------
function stringLights(kit, pts, color) {
  const gm = basicGlow(color);
  const pole = M('#1c1c1e', 0.5, 0.6);
  pts.forEach(([x, y, z]) => kit.cyl(0.05, 0.05, y, pole, x, 0, z, 6));
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay, az] = pts[i];
    const [bx, by, bz] = pts[i + 1];
    for (let k = 0; k <= 12; k++) {
      const t = k / 12;
      const sag = Math.sin(t * PI) * 0.45;
      kit.mesh(new THREE.SphereGeometry(0.06, 6, 5), gm, ax + (bx - ax) * t, ay + (by - ay) * t - sag, az + (bz - az) * t, 0, { cast: false });
    }
  }
}
export function buildBarVenue(lot) {
  DOOR.x = 0;
  const P = newParts('bar');
  const { w, d } = lot;
  P.base.floor('kaldirim', w, d, 0, 0);
  P.base.floor('parke_ceviz', w - 4, d / 2 - FRONT - 0.5, 0, (FRONT + d / 2) / 2, 0.16);
  const extH = 8;
  const BAR_WIN = [-6.6, -2.2, 2.2, 6.6].map((x) => [x - 1.3, x + 1.3]);
  shell(P, { ext: wallExt('tugla'), extH, venue: NEW_VENUES.bar, doorKey: 'door_salon', windows: BAR_WIN });
  P.high.box(BW + 0.5, 0.5, BD + 0.5, M('#2a1a12', 0.7), 0, extH, RZ);
  // ahşap ön yüz (kapı ve camlar hariç) — v196: pencereler gerçek cam, içerisi görünür
  {
    const holes = [[DOOR.x - 0.75, DOOR.x + 0.75], ...BAR_WIN].sort((p, q) => p[0] - q[0]);
    let cur = -BW / 2;
    holes.forEach(([a, b]) => {
      if (a > cur) P.low[0].wallBox('ahsap_panel', a - cur, 3.4, 0.2, (cur + a) / 2, 0, FRONT + 0.1);
      cur = Math.max(cur, b);
    });
    if (cur < BW / 2) P.low[0].wallBox('ahsap_panel', BW / 2 - cur, 3.4, 0.2, (cur + BW / 2) / 2, 0, FRONT + 0.1);
    BAR_WIN.forEach(([a, b]) => {
      P.low[0].wallBox('ahsap_panel', b - a, 0.55, 0.2, (a + b) / 2, 0, FRONT + 0.1);
      P.low[0].wallBox('ahsap_panel', b - a, 0.5, 0.2, (a + b) / 2, 2.9, FRONT + 0.1);
      for (const fx of [a, (a + b) / 2, b]) P.low[0].box(0.08, 2.35, 0.08, M('#2a1a12', 0.6), fx, 0.55, FRONT + 0.22, { cast: false });
    });
  }
  P.low[0].wallBox('ahsap_panel', 1.5, 1.0, 0.2, DOOR.x, 2.4, FRONT + 0.1);
  for (let i = 0; i < 4; i++) {
    const x = -6.6 + i * 4.4;
    P.high.mesh(new THREE.PlaneGeometry(2.2, 1.8), glowMat('#ffc06a', 1.0), x, 5.4, FRONT + 0.02, 0, { cast: false });
  }
  P.low[0].box(BW, 0.2, 2.2, M('#3a1610', 0.7), 0, 3.6, FRONT + 1.1);
  P.high.sign('bar', 'BAR', 1.8, 0, 6.9, FRONT + 0.12, 0, { color: '#fff1d0', glow: '#ff9a2a', font: '900 140px Georgia, serif', li: 8, ld: 14 });
  // v157: ön teras — şemsiye yok; fıçı masalar + bar tabureleri
  for (const [x, z] of [[-6, d / 2 - 4.5], [-2.8, d / 2 - 2.2], [3, d / 2 - 4.2], [6.4, d / 2 - 2]]) {
    P.base.item('barreltable', x, z, 0, 0);
    P.base.item('stool', x - 0.85, z, 0, 0);
    P.base.item('stool', x + 0.85, z, 0, 0);
  }
  stringLights(P.base, [[-BW / 2, 3.4, FRONT + 2.2], [-BW / 2, 3.0, d / 2 - 0.5], [BW / 2, 3.0, d / 2 - 0.5], [BW / 2, 3.4, FRONT + 2.2]], '#ffcf7a');
  P.base.pool(0, d / 2 - 3, '#ffab4a', 14, 0.15, 0.45);
  P.base.light(0, 3, d / 2 - 3, '#ffbf6a', 8, 12);
  terraceRail(P, d); // v196
  return finish(P, 'bar', NEW_VENUES.bar, { x: 0, z: FRONT + 1.2 });
}


// v196 — cafe / bar terası: masalı alanı ayıran alçak bölme (saksılar + kısa korkuluk) — ev çitinden farklı
function terraceRail(P, d, gap = 1.6) {
  const z1 = d / 2 - 0.6;
  const z0 = FRONT + 0.6;
  for (let x = -BW / 2 + 0.5; x <= BW / 2 - 0.5; x += 1.6) {
    if (Math.abs(x - DOOR.x) < gap) continue; // giriş ağzı
    P.base.item('planter', x, z1, 0, 0, { solid: true });
  }
  for (const x of [-BW / 2 - 0.2, BW / 2 + 0.2]) {
    for (let z = z0 + 0.8; z < z1; z += 1.8) P.base.item('planter', x, z, 2, 0, { solid: true });
  }
}

// --- CAFE (beyaz tuğla, ahşap ön yüz, yeşil tente, teras) ------------------------------
export function buildCafeVenue(lot) {
  DOOR.x = 0;
  const P = newParts('cafe');
  const { w, d } = lot;
  P.base.floor('kaldirim', w, d, 0, 0);
  P.base.floor('parke_mese', w - 3, d / 2 - FRONT - 0.5, 0, (FRONT + d / 2) / 2, 0.16);
  const extH = 7.5;
  shell(P, { ext: wallExt('tugla_beyaz'), extH, venue: NEW_VENUES.cafe, doorKey: 'door_cam', vitrine: true });
  P.high.box(BW + 0.4, 0.4, BD + 0.4, M('#23262c', 0.6), 0, extH, RZ);
  // ahşap ön yüz çerçevesi (camların etrafı)
  P.low[0].wallBox('ahsap_panel', BW, 0.7, 0.3, 0, 2.9, FRONT + 0.1);
  for (const x of [-BW / 2 + 0.3, BW / 2 - 0.3]) P.low[0].wallBox('ahsap_panel', 0.6, 2.9, 0.3, x, 0, FRONT + 0.1);
  for (let i = 0; i < 4; i++) P.high.mesh(new THREE.PlaneGeometry(2.4, 2.0), glowMat('#ffe3b8', 1.0), -6 + i * 4, 5.4, FRONT + 0.02, 0, { cast: false });
  P.low[0].box(BW, 0.2, 2.0, M('#2f4a3a', 0.7), 0, 3.7, FRONT + 1.0);
  P.high.sign('cafe', 'CAFE', 1.4, 0, 6.4, FRONT + 0.06, 0, { color: '#ffffff', glow: '#ffd59a', font: '900 130px Georgia, serif', li: 7, ld: 12 });
  for (const [x, z] of [[-5.5, d / 2 - 2.8], [-2.2, d / 2 - 5.2], [2.4, d / 2 - 2.6], [5.8, d / 2 - 5]]) {
    P.base.item('cafetable', x, z, 0, 2); // v157: şemsiyesiz kafe masaları
  }
  P.base.item('plantb', -BW / 2 + 0.6, FRONT + 0.8);
  P.base.item('plantb', BW / 2 - 0.6, FRONT + 0.8);
  P.base.item('menuboard', 3.2, FRONT + 0.6, 0, 0);
  P.base.pool(0, d / 2 - 3.5, '#ffd59a', 14, 0.15, 0.45);
  P.base.light(0, 3, d / 2 - 3.5, '#ffe3b8', 8, 12);
  terraceRail(P, d); // v196
  return finish(P, 'cafe', NEW_VENUES.cafe, { x: 0, z: FRONT + 1.3 });
}

// --- EV (krem duvar, beşik çatı, baca) + yanında garaj + tam çevre çit ---------------------
export function buildEvVenue(lot) {
  const { w, d } = lot;
  RX = -w / 2 + BW / 2 + 0.6; // ev sola yaslı, sağında garaj
  DOOR.x = 5; // kapı garaj tarafında (taş yol ikisine birden çıkar)
  const P = newParts('ev');
  P.base.floor('cim', w, d, 0, 0);
  // v196: 3 katlı ev — kabuk sadece kapı / çarpışma / zemin; duvarlar, katlar, çatı houseFloors.js
  const venue = { ...NEW_VENUES.ev, items: [], npcs: [], stations: {} };
  shell(P, { ext: wallExt('boya_krem'), extH: HOUSE_EXT_H, venue, doorKey: 'door_ahsap', ceil: '#f4f1ea', noCeil: true, noHigh: true, ownWalls: true });
  const [dw, dh] = DOOR_SIZE.door_ahsap;
  buildHouseFloors(P, { RX, RZ, T, doorX: DOOR.x, doorW: dw, doorH: dh });
  // ahşap kapının arka levhası (duvara gömülü oda kapısı için siyah dolgu) burada içeriyi kapatıyordu → sadece kasa
  const dr = P.doors[0];
  if (dr) {
    const slab = dr.children.find((o) => o.isMesh && !o.userData.doorVoid && o.geometry?.parameters?.width === 1.3);
    if (slab) {
      slab.visible = false;
      const fm = slab.material;
      const bar = (w, h, x, y) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), fm);
        m.position.set(x, y, 0.06);
        dr.add(m);
      };
      bar(0.1, 2.4, -0.6, 1.2);
      bar(0.1, 2.4, 0.6, 1.2);
      bar(1.3, 0.15, 0, 2.325);
    }
  }
  P.base.light(RX + DOOR.x, 2.5, FRONT + 1.2, '#ffcf8a', 5, 8);
  // GARAJ (araba ve yaya girer): üç duvar + çatı, önü açık, kepenk yukarıda
  const gx0 = RX + BW / 2 + 0.6;
  const gx1 = w / 2 - 0.7;
  const gw = gx1 - gx0;
  const gcx = (gx0 + gx1) / 2;
  const gd = 8;
  const gz1 = FRONT;
  const gz0 = gz1 - gd;
  const gcz = (gz0 + gz1) / 2;
  const gH = 3.2;
  const krem = (k, ww, hh, dd, x, y, z) => k.wallBox('boya_krem', ww, hh, dd, x, y, z);
  // v157.1: garajın duvar + çatısı ayrı grupta — içerideyken gizlenir (kendini görebilesin);
  // yerde alçak duvar dipleri kalır (evdeki kesit gibi)
  const GK = new Kit('ev_garaj');
  P.root.add(GK.group);
  krem(GK, gw, gH, 0.25, gcx, 0, gz0 + 0.125);
  krem(GK, 0.25, gH, gd, gx0 + 0.125, 0, gcz);
  krem(GK, 0.25, gH, gd, gx1 - 0.125, 0, gcz);
  krem(GK, 0.55, gH, 0.25, gx0 + 0.275, 0, gz1 - 0.125);
  krem(GK, 0.55, gH, 0.25, gx1 - 0.275, 0, gz1 - 0.125);
  krem(GK, gw, 0.6, 0.25, gcx, gH - 0.6, gz1 - 0.125);
  GK.box(gw + 0.4, 0.25, gd + 0.4, M('#3b2a26', 0.8), gcx, gH, gcz);
  GK.group.traverse((o) => (o.userData.dyn = true)); // şehir birleştirmesine girmez (mergeVenue kendi içinde birleştirir)
  const stub = 0.45;
  krem(P.base, gw - 0.04, stub, 0.2, gcx, 0, gz0 + 0.125);
  krem(P.base, 0.2, stub, gd - 0.04, gx0 + 0.125, 0, gcz);
  krem(P.base, 0.2, stub, gd - 0.04, gx1 - 0.125, 0, gcz);
  P.base.floor('epoksi', gw - 0.5, gd - 0.3, gcx, gcz, 0.17);
  // otomatik kepenk: yaklaşınca (yaya / araç) açılır, uzaklaşınca kapanır (main.js)
  const gdoor = P.base.item('garagedoor', gcx, gz1 + 0.05, 0, 0, { solid: false, y: 0, scale: 1.0, dyn: true });
  gdoor.scale.set((gw - 1.1) / 2.8, (gH - 0.6) / 2.55, 1); // açıklığı tam kapatsın
  gdoor.traverse((o) => o.userData.doorVoid && (o.visible = false)); // açılınca garajın içi görünsün
  P.garage = { obj: gdoor, hw: (gw - 1.1) / 2, open: 0, shell: GK.group, gw, gd, openR: 10 };
  // v196: garajda ev sahibinin favori aracı (yoksa en pahalısı) — motor yerleştirir (setGarageCar)
  P.garageSpot = { x: gcx, z: gcz - 0.4 };
  P.garageCar = P.base.item('car_classic', gcx, gcz - 0.4, 0, 6, { dyn: true });
  P.base.item('tires', gx1 - 0.9, gz0 + 0.9, 0, 0);
  P.base.item('toolwall', gcx, gz0 + 0.26, 0, 0, { solid: false });
  P.base.light(gcx, 2.8, gcz, '#fff1d6', 5, 9);
  P.base.lights.at(-1).inner = true; // v196: garaj lambası gündüz de yanar (araba görünsün)
  // çarpışma: garaj duvarları (ön ağız açık)
  P.base.solid(gcx, gz0 + 0.125, gw / 2, 0.15);
  P.base.solid(gx0 + 0.125, gcz, 0.15, gd / 2);
  P.base.solid(gx1 - 0.125, gcz, 0.15, gd / 2);
  P.base.solid(gx0 + 0.275, gz1 - 0.125, 0.3, 0.15);
  P.base.solid(gx1 - 0.275, gz1 - 0.125, 0.3, 0.15);
  const E = w / 2 - 0.3;
  // ön çit, parseldeki seyyar satıcının (z ≈ 8,5) gerisinde: satıcı sokakta kalır
  const Z = 7.4;
  const ZB = d / 2 - 0.3;
  // taş yol: evin kapısından ve garajdan sokağa (tek çıkış)
  const px0 = RX + DOOR.x - 1.0;
  const px1 = gx1;
  P.base.floor('kaldirim', px1 - px0, Z - FRONT + 0.4, (px0 + px1) / 2, (FRONT + Z + 0.4) / 2, 0.15);
  P.base.floor('kaldirim', w, d / 2 - Z, 0, (Z + d / 2) / 2, 0.15);
  // ÇİT: parselin dört yanı, sadece taş yolun çıktığı yer açık
  for (let x = -E + 1; x <= E - 0.9; x += 2) {
    if (x + 1 > px0 - 0.1 && x - 1 < px1 + 0.1) continue; // taş yol ağzı
    P.base.item('fence', x, Z, 0, 0);
  }
  for (let x = -E + 1; x <= E - 0.9; x += 2) P.base.item('fence', x, -ZB, 0, 0);
  for (let z = -ZB + 1; z <= Z - 0.9; z += 2) {
    P.base.item('fence', -E, z, 2, 0);
    if (z < gz0 - 0.4 || z > gz1 + 1) P.base.item('fence', E, z, 2, 0);
  }
  // bahçe (v196): iki meyve ağacı, kamelya, mangal
  P.base.item('fruittree', -E + 1.8, Z - 1.5, 0, 0);
  P.base.item('fruittree', -E + 1.8, FRONT + 1.5, 3, 0);
  P.base.item('gazebo', -E + 5.6, (FRONT + Z) / 2, 0, 0, { solid: false }); // içine girilir, 4 kişi oturur
  P.base.item('mangal', -E + 9.4, Z - 1.6, 0, 0);
  return finish(P, 'ev', venue, { x: DOOR.x, z: FRONT + 1.2 });
}

// --- LİMAN & DEPO (beton blok depo, kepenkler, konteyner istifleri) ---------------------
export function buildLimanVenue(lot) {
  const { w, d } = lot;
  RX = -w / 2 + BW / 2 + 2;
  DOOR.x = 0;
  const P = newParts('liman');
  P.base.floor('beton', w, d, 0, 0);
  const extH = 8;
  shell(P, { ext: wallExt('beton_blok', '#9aa5b1'), extH, venue: NEW_VENUES.liman, doorKey: 'door_metal', ceil: '#3a3d42' });
  P.high.box(BW + 0.6, 0.6, BD + 0.6, M('#3a4048', 0.6, 0.4), 0, extH, RZ);
  for (const x of [-6.5, 6.5]) P.low[0].item('garagedoor', x, FRONT - 0.15, 0, 0, { solid: false });
  P.high.sign('depo', 'LİMAN & DEPO', 1.3, 0, 6.6, FRONT + 0.06, 0, { color: '#ffffff', glow: '#ffb15a', font: '900 110px Arial, sans-serif', li: 8, ld: 14 });
  P.base.item('portlight', RX + BW / 2 + 1, FRONT + 1, 6, 0);
  const cx0 = w / 2 - 14;
  let n = 0;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const h = 1 + ((row * 3 + col) % 3);
      for (let k = 0; k < h; k++) P.base.item('container', cx0 + col * 4.6, -d / 2 + 3 + row * 2.4, 0, n++ % 6, { y: k * 1.77, solid: k === 0 });
    }
  }
  P.base.item('forklift', cx0 - 4, 2, 2, 0);
  P.base.item('truck', 6, d / 2 - 4, 2, 1);
  P.base.item('pallets', RX + 8, FRONT + 2.2, 0, 0);
  P.base.item('crates', RX - 8, FRONT + 2.2, 0, 0);
  P.base.pool(RX, FRONT + 2, '#ffb15a', 12, 0.16, 0.45);
  return finish(P, 'liman', NEW_VENUES.liman, { x: 0, z: FRONT + 1.4 });
}

// --- HASTANE (beyaz, pencere bantları, kırmızı haç, acil saçağı, ambulans alanı) -------------
// v228 — HASTANE: boyu 2 katı (26 m), çatıda helikopter pisti, içi 2 katlı (zemin: acil + kayıt · 2. kat: servis).
// Merdiven sağ duvarda (spor salonunun düzeni); 2. kata yürüme cityExtras.js › hastane bölgesi. Pistin üstü kendi
// düz engel kutusu (roofAdd 0) → helikopter / avatar piste gömülmez, havada da durmaz.
export const HS_FL = 4.4; // 2. kat zemini
export const HS_CEIL = 8.0; // 2. kat tavanı
export const HS_PAD = { w: 12, y: 26.4 + 0.5 }; // pist üst yüzeyi
// 2. kattaki eşyaların engelleri (kök yereli: a = x, b = z) — cityExtras hastane bölgesi kullanır
export const HS_UP_BLOCKS = [
  // yataklar (arka duvar)
  ...[-7.0, -3.9, -0.8, 2.3].map((x) => [x - 0.55, x + 0.55, -11.65, -9.4]),
  [-1.3, 1.3, -6.6, -5.75], // doktor masası (orta)
  [-1.5, 1.5, -4.55, -3.85], // hasta sandalyeleri
  [-8.95, -7.9, -4.9, -3.5], // kitaplık
  [3.5, 6.5, 0.55, 1.6], // bekleme kanepesi
  [6.45, 7.55, -12.2, -11.2], // içecek dolabı
  [4.4, 5.6, -12.2, -11.4], // ilaç dolabı
];
function hsStairs(k) {
  const n = 12;
  const L = 5.7;
  const Z0 = -6.9;
  const H0 = 0.16;
  const H1 = HS_FL;
  const run = L / n;
  const rise = (H1 - H0) / n;
  const cx = 8.275;
  const W = 1.25;
  const st = M('#e9edf2', 0.5);
  const no = glowMat('#ff4a5a', 1.4);
  const dk = M('#9aa3ad', 0.35, 0.6);
  for (let i = 0; i < n; i++) {
    const hh = (i + 1) * rise;
    k.box(W, hh, run + 0.01, st, cx, H0, Z0 + (i + 0.5) * run);
    k.box(W, 0.025, 0.05, no, cx, H0 + hh - 0.01, Z0 + i * run + 0.03, { cast: false });
  }
  const ang = Math.atan2(H1 - H0, L);
  const len = Math.hypot(L, H1 - H0);
  const r = k.box(0.06, 0.06, len, dk, 7.66, H0 + (H1 - H0) / 2 + 0.95, Z0 + L / 2, { center: true });
  r.rotation.x = -ang;
  for (let j = 0; j <= 4; j++) {
    const zz = Z0 + 0.2 + (j * (L - 0.4)) / 4;
    const yy = H0 + (H1 - H0) * ((zz - Z0) / L);
    k.box(0.05, 0.95, 0.05, dk, 7.66, yy, zz);
  }
  const gp = k.mesh(new THREE.PlaneGeometry(len, 0.85), GLASS(), 7.64, H0 + (H1 - H0) / 2 + 0.5, Z0 + L / 2, PI / 2, { cast: false, receive: false });
  gp.rotation.order = 'YXZ';
  gp.rotation.x = ang;
  gp.renderOrder = 5;
  // üst katta merdiven boşluğunun korkuluğu
  k.box(0.06, 0.06, L + 0.1, dk, 7.58, H1 + 1, Z0 + L / 2);
  for (let q = 0; q <= 3; q++) k.box(0.05, 1, 0.05, dk, 7.58, H1, Z0 + (q * L) / 3);
  const g2 = k.mesh(new THREE.PlaneGeometry(L, 0.9), GLASS(), 7.58, H1 + 0.5, Z0 + L / 2, PI / 2, { cast: false, receive: false });
  g2.renderOrder = 5;
  k.box(1.4, 0.06, 0.06, dk, 8.3, H1 + 1, Z0 - 0.02);
  k.box(0.05, 1, 0.05, dk, 8.95, H1, Z0 - 0.02);
  const g3 = k.mesh(new THREE.PlaneGeometry(1.35, 0.9), GLASS(), 8.28, H1 + 0.5, Z0 - 0.02, 0, { cast: false, receive: false });
  g3.renderOrder = 5;
  k.sign('hs_merdiven', '↑ 2. KAT · SERVİS', 0.32, 8.28, 2.05, Z0 - 0.12, PI, { color: '#ffffff', bg: '#c8141e', font: '900 100px Arial, sans-serif', light: false });
}
// zemin katın tavanında merdiven boşluğu (oda yereli dikdörtgen)
function holeCeil(j, [hx0, hx1, hz0, hz1]) {
  try {
    const hide = [];
    j.group.traverse((o) => {
      const g = o.geometry && o.geometry.parameters;
      if (o.isMesh && g && Math.abs(g.width - ROOM.W) < 0.01 && Math.abs(g.height - ROOM.D) < 0.01 && o.position.y > 3 && Math.abs(o.rotation.x - PI / 2) < 0.01) hide.push(o);
    });
    hide.forEach((o) => {
      o.visible = false;
      const m = o.material;
      const y = o.position.y;
      const X0 = -ROOM.W / 2;
      const X1 = ROOM.W / 2;
      const Z0 = -ROOM.D / 2;
      const Z1 = ROOM.D / 2;
      [[X0, hx0, Z0, Z1], [hx0, X1, Z0, hz0], [hx0, X1, hz1, Z1], [hx1, X1, hz0, hz1]].forEach(([x0, x1, z0, z1]) => {
        if (x1 - x0 < 0.01 || z1 - z0 < 0.01) return;
        const p = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), m);
        p.rotation.x = PI / 2;
        p.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
        j.group.add(p);
      });
    });
  } catch (err) {
    console.warn(err);
  }
}
function hsUpper(k) {
  const FL = HS_FL;
  const it = (key, x, z, r = 0, ti = 0) => k.item(key, x, z, r, ti, { y: FL, solid: false });
  // v229: zemin MERDİVEN BOŞLUĞU AÇIK (eskiden tam kat düzlemi boşluğu kapatıyordu → yukarıda merdiven görünmüyordu)
  const X0 = -ROOM.W / 2 + 0.05;
  const X1 = ROOM.W / 2 - 0.05;
  const Z0 = RZ - ROOM.D / 2 + 0.05;
  const Z1 = RZ + ROOM.D / 2 - 0.05;
  const [hx0, hz0, hz1] = [7.6, -6.9, -1.2];
  for (const [a, b, c, d] of [[X0, hx0, Z0, Z1], [hx0, X1, Z0, hz0], [hx0, X1, hz1, Z1]]) k.floor('zemin_beyaz', b - a, d - c, (a + b) / 2, (c + d) / 2, FL + 0.012, { offset: true });
  k.box(ROOM.W - 2, 0.02, 0.5, M('#7fd0c8', 0.5), -0.6, FL, RZ + 3.4, { cast: false });
  // servis: 4 yatak + perdeler + serumlar (arka duvar)
  [-7.0, -3.9, -0.8, 2.3].forEach((x, n) => {
    it('hastaneyatak', x, RZ - 5.3); // yatağa uzanılır (eşyanın kendi koltuğu)
    it('serum', x + 1.05, RZ - 6.3);
    if (n < 3) it('perdebolme', x + 1.55, RZ - 5.2, 2);
  });
  it('ilacdolabi', 5.0, RZ - 6.7);
  it('extinguisher', 7.2, RZ - 6.95);
  // doktor masası (orta, merdivene / girişe dönük) + hasta sandalyeleri
  it('officedesk', 0, RZ - 1.0, 4);
  it('chairm', -0.7, RZ + 0.9, 4);
  it('chairm', 0.7, RZ + 0.9, 4);
  k.sign('hs_doktor', 'DR. LEVENT · DOKTOR', 0.3, 0, FL + 1.25, RZ - 0.55, 0, { color: '#ffffff', bg: '#1d6fb8', font: '900 100px Arial, sans-serif', light: false });
  it('bookshelf', -8.4, RZ + 1.0, 2);
  it('plantb', -8.3, RZ + 6.3);
  // bekleme: kanepe + TV + otomat
  it('sofa3', 5.0, RZ + 6.3, 4);
  it('tvwall', -9, RZ - 4.6, 2);
  it('drinkfridge', 7.0, RZ - 6.5);
  it('plantb', 8.3, RZ + 6.3);
  it('clock', 0, RZ - 7);
  // tavan ışıkları + tabela
  for (const x of [-5.5, 0, 5.5]) k.box(2.6, 0.05, 0.4, glowMat('#f4fbff', 2.4), x, HS_CEIL - 0.08, RZ - 2, { cast: false });
  k.sign('hs_servis', 'SERVİS', 0.5, -3.0, FL + 2.7, RZ - 6.95, 0, { color: '#ffffff', bg: '#1d8a7a', font: '900 100px Arial, sans-serif', light: false });
  k.light(-4, FL + 3, RZ - 2, '#f4fbff', 6, 12);
  k.light(4, FL + 3, RZ + 2, '#f4fbff', 5, 11);
}
export function buildHastaneVenue(lot) {
  DOOR.x = 0;
  const P = newParts('hastane');
  const { w, d } = lot;
  P.base.floor('beton', w, d, 0, 0);
  const extH = 26;
  shell(P, { ext: wallExt('beton_duvar', '#eef2f6'), extH, venue: NEW_VENUES.hastane, doorKey: 'door_cam', vitrine: true, noHigh: true });
  const white = M('#eef2f6', 0.75);
  const dkF = M('#5d6a78', 0.4, 0.5);
  // 2. kat bandı (3,6–8 m): cam giydirme cephe — içerisi (servis) dışarıdan görünür
  const glassBand = (gw, gd, x, z, along) => {
    const L = along ? gw : gd;
    const g = P.high.mesh(new THREE.PlaneGeometry(L, HS_CEIL - LOWH - 0.5), GLASS(), x, LOWH + 0.5 + (HS_CEIL - LOWH - 0.5) / 2, z, along ? 0 : PI / 2, { cast: false, receive: false });
    g.renderOrder = 5;
    P.high.box(along ? gw : 0.3, 0.5, along ? 0.3 : gd, white, x, LOWH, z);
    const n = Math.max(1, Math.round(L / 2.3));
    for (let i = 0; i <= n; i++) {
      const o = -L / 2 + (i * L) / n;
      P.high.box(0.12, HS_CEIL - LOWH, 0.14, dkF, x + (along ? o : 0), LOWH, z + (along ? 0 : o));
    }
  };
  glassBand(BW, 0, 0, FRONT - 0.15, true);
  glassBand(BW, 0, 0, RZ - BD / 2 + 0.15, true);
  glassBand(0, BD, -BW / 2 + 0.15, RZ, false);
  glassBand(0, BD, BW / 2 - 0.15, RZ, false);
  // ara kat döşemesi (merdiven boşluğu açık) + 2. katın tavanı
  holeBox(P.high, BW, 0.35, BD, M('#d9dde3', 0.6), 0, 4.05, RZ, [7.6, 9.6, -6.9, -1.2]);
  P.high.mesh(new THREE.PlaneGeometry(ROOM.W, ROOM.D), M('#f4f6f8', 0.8), 0, HS_CEIL - 0.02, RZ, 0, { cast: false, rx: PI / 2 });
  // üst kütle (8–26 m): beyaz beton, kat kat pencere şeritleri
  P.high.box(BW, extH - HS_CEIL, BD, white, 0, HS_CEIL, RZ);
  for (let y = HS_CEIL + 1.1; y < extH - 1.5; y += 3.6) {
    P.high.box(BW - 1.5, 1.3, 0.05, glowMat('#dff2ff', 0.8), 0, y, FRONT + 0.03, { cast: false });
    P.high.box(BW - 1.5, 1.3, 0.05, glowMat('#dff2ff', 0.7), 0, y, RZ - BD / 2 - 0.03, { cast: false });
    for (const sx of [-1, 1]) P.high.box(0.05, 1.3, BD - 1.5, glowMat('#dff2ff', 0.7), sx * (BW / 2 + 0.03), y, RZ, { cast: false });
  }
  P.high.box(BW + 0.4, 0.4, BD + 0.4, M('#c9d3de', 0.6), 0, extH, RZ);
  // kızılay haçı + tabela (yükseltildi)
  const red = glowMat('#ff2a3a', 2.6);
  P.high.box(1.2, 4.2, 0.2, red, BW / 2 - 3, 18.6, FRONT + 0.1, { cast: false });
  P.high.box(4.2, 1.2, 0.2, red, BW / 2 - 3, 18.6 + 1.5, FRONT + 0.1, { cast: false });
  P.high.sign('hastane', 'HASTANE', 1.6, -3, 23.4, FRONT + 0.06, 0, { color: '#ffffff', glow: '#ff2a3a', font: '900 120px Arial, sans-serif', li: 8, ld: 14 });
  P.high.sign('hastane_yan', 'NEON ŞEHİR HASTANESİ', 0.9, BW / 2 + 0.06, 23.4, RZ, PI / 2, { color: '#ffffff', glow: '#ff2a3a', font: '900 110px Arial, sans-serif', light: false });
  // çatı: HELİKOPTER PİSTİ (düz, kendi engel kutusu → gömülme yok)
  const PY = extH + 0.4;
  P.high.box(HS_PAD.w, 0.35, HS_PAD.w, M('#3a3f47', 0.85), 0, PY, RZ);
  P.high.box(HS_PAD.w + 0.1, 0.06, HS_PAD.w + 0.1, M('#f2c200', 0.6), 0, PY + 0.3, RZ, { cast: false });
  P.high.box(HS_PAD.w - 0.4, 0.06, HS_PAD.w - 0.4, M('#3a3f47', 0.85), 0, PY + 0.31, RZ, { cast: false });
  P.high.item('helipad', 0, RZ, 0, 0, { y: PY + 0.375, scale: 2.2, solid: false }); // disk üstü ≈ PY + 0,52
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * PI * 2;
    P.high.item('padlight', Math.sin(a) * 5.6, RZ + Math.cos(a) * 5.6, 0, 0, { y: PY + 0.35, solid: false });
  }
  P.high.item('windsock', BW / 2 - 1, RZ - BD / 2 + 1, 0, 0, { y: PY, solid: false });
  for (const [x, z] of [[-BW / 2 + 0.6, RZ - BD / 2 + 0.6], [BW / 2 - 0.6, RZ + BD / 2 - 0.6]]) P.high.box(0.3, 0.6, 0.3, glowMat('#ff2a3a', 2.2), x, PY, z, { cast: false });
  const pb = P.high.blocker(HS_PAD.w, 2.2, HS_PAD.w, 0, PY + 0.5 - 2.2, RZ); // ≥ 1,8 m (çatı listesine girsin)
  pb.userData.roofOk = true;
  pb.userData.roofAdd = 0;
  const sh = P.base.blockers.find((b) => b.userData.venueShell);
  if (sh) sh.userData.roofAdd = 0.4;
  // iç: 2. kat + merdiven + zemin tavanında merdiven boşluğu
  hsUpper(P.high);
  hsStairs(P.high);
  P.high.sign('hs_hemsire', 'HEMŞİRE · KAYIT', 0.3, -4.2, 1.25, RZ + 4.05, 0, { color: '#ffffff', bg: '#1d8a7a', font: '900 100px Arial, sans-serif', light: false });
  holeCeil(P.int, [7.6, 9.6, -1.7, 4.0]);
  // acil girişi saçağı
  P.low[0].box(8, 0.3, 4.0, M('#d9e1ea', 0.5, 0.2), 0, 3.6, FRONT + 2.0);
  for (const x of [-3.7, 3.7]) {
    P.low[0].box(0.3, 3.6, 0.3, M('#c0c8d2', 0.5), x, 0, FRONT + 3.8);
    P.base.solid(x, FRONT + 3.8, 0.2, 0.2);
  }
  P.low[0].sign('acil', 'ACİL', 0.8, 0, 4.25, FRONT + 4.02, 0, { color: '#ffffff', glow: '#ff2a3a', bg: '#c8141e', font: '900 110px Arial, sans-serif', li: 6, ld: 10 });
  J.paintBay(P.base, 0, d / 2 - 4, 8, 6, '#ff2a3a', 'AMBULANS');
  P.base.pool(0, FRONT + 3, '#ff2a3a', 12, 0.16, 0.4);
  return finish(P, 'hastane', NEW_VENUES.hastane, { x: 0, z: FRONT + 1.2 });
}

// v228 — NEON HABER AJANSI (hastane ile motor galerisinin arasındaki bina): cam kule, cephede dev LED ekran ve
// kayan haber bandı, çatıda uydu antenleri + verici direği. İçeride iki haber stüdyosu (röportaj · dakikası 1.000),
// haber merkezi ve danışma. Stüdyo istasyonları: 'studio' bölgesi (CityScreen › GameStudios).
function newsScreenTex(key, title, sub, c1, c2) {
  return canvasTex(key, 1024, 512, (g, W, H) => {
    const gr = g.createLinearGradient(0, 0, W, H);
    gr.addColorStop(0, '#071026');
    gr.addColorStop(1, '#0d2a5c');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    g.globalAlpha = 0.18;
    g.strokeStyle = '#38d1ff';
    g.lineWidth = 2;
    for (let x = 0; x < W; x += 48) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, H);
      g.stroke();
    }
    for (let y = 0; y < H; y += 48) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(W, y);
      g.stroke();
    }
    g.globalAlpha = 0.35;
    g.fillStyle = '#38d1ff';
    g.beginPath();
    g.arc(W * 0.78, H * 0.42, 150, 0, PI * 2);
    g.fill();
    g.globalAlpha = 1;
    g.fillStyle = c1;
    g.fillRect(0, H - 120, W, 120);
    g.fillStyle = c2;
    g.fillRect(0, H - 120, 300, 120);
    g.fillStyle = '#ffffff';
    g.font = '900 64px Arial';
    g.textBaseline = 'middle';
    g.fillText(sub, 26, H - 60);
    g.font = '900 54px Arial';
    g.fillText('SON DAKİKA · Neon Şehir\'de bugün neler oldu?', 330, H - 60);
    g.font = '900 150px Arial';
    g.fillText(title, 44, H * 0.36);
    g.font = '700 54px Arial';
    g.fillStyle = '#bfe9ff';
    g.fillText('7/24 CANLI YAYIN', 50, H * 0.6);
  }, { repeat: false });
}
const geoH = (o) => {
  const g = o.geometry;
  if (!g) return 0;
  if (!g.boundingBox) g.computeBoundingBox();
  return g.boundingBox.max.y - g.boundingBox.min.y;
};
// haber ajansı içi: video duvarı, stüdyo ışıkları, stüdyo bölgeleri (oyunun ve organik cephenin ortak parçası)
function haberInner(P) {
  // iç: arka duvarda video duvarı, stüdyo ışık rampası, stüdyo zemin çizgileri
  const inn = P.int;
  const vw = newsScreenTex('haber_vw', 'NEON 24', 'CANLI', '#c8141e', '#7a0a12');
  inn.box(5.6, 2.7, 0.12, M('#0a0d14', 0.4, 0.5), 0, 0.55, -ROOM.D / 2 + 0.08, { cast: false });
  inn.mesh(new THREE.PlaneGeometry(5.3, 2.45), new THREE.MeshBasicMaterial({ map: vw, toneMapped: false }), 0, 1.9, -ROOM.D / 2 + 0.15, 0, { cast: false });
  for (const sx of [-1, 1]) {
    inn.box(5.4, 0.12, 0.12, M('#2a2f3a', 0.4, 0.7), sx * 4.6, ROOM.H - 0.35, -2.6, { cast: false });
    for (let i = 0; i < 4; i++) {
      const lx = sx * 4.6 - 2 + i * 1.33;
      inn.cyl(0.13, 0.17, 0.32, M('#14161b', 0.4, 0.6), lx, ROOM.H - 0.75, -2.6, 10);
      inn.cyl(0.13, 0.13, 0.02, glowMat(i % 2 ? '#bfe9ff' : '#fff4e0', 2.2), lx, ROOM.H - 0.77, -2.6, 10, { cast: false });
    }
    inn.box(5.2, 0.015, 0.06, glowMat('#38d1ff', 1.8), sx * 4.6, 0.17, -1.2, { cast: false });
    inn.sign(`haber_st${sx}`, sx < 0 ? 'STÜDYO 1' : 'STÜDYO 2', 0.32, sx * 4.6, 3.05, -ROOM.D / 2 + 0.14, 0, { color: '#ffffff', bg: '#c8141e', font: '900 100px Arial, sans-serif', light: false });
  }
  inn.sign('haber_hm', 'HABER MERKEZİ', 0.34, -ROOM.W / 2 + 0.1, 2.6, 3.6, PI / 2, { color: '#ffffff', bg: '#1d2a4a', font: '900 100px Arial, sans-serif', light: false });
  // stüdyo bölgeleri (haber masasının koltuğuna oturunca "🎙️ Röportaj ver")
  [['hb_d1', -4.6], ['hb_d2', 4.6]].forEach(([id, x], n) => {
    // v229: sadece sunucu koltuğuna OTURUNCA (koltuk: masanın NEWS_CHAIR_Z = −0,5 m gerisinde) — koltukta tek kişi
    P.base.zone({ kind: 'studio', studio: 'haber', itemId: id, title: `📺 Neon Haber Ajansı · Stüdyo ${n + 1}`, x, z: RZ - 4.4, r: 2.4, chairLocal: { x, z: RZ - 4.9, r: 0.8 } });
  });
}

export function buildHaberVenue(lot) {
  DOOR.x = 0;
  const P = newParts('haber');
  const { w, d } = lot;
  const venue = NEW_VENUES.haber;
  P.base.floor(skinFloor(lot, 'mermer_beyaz'), w, d, 0, 0);
  const extH = lot.skin?.shell?.extH ?? 5.2;
  shell(P, skinOpt(lot, { ext: wallExt('boya_lacivert', '#1d2a4a'), extH, venue, doorKey: 'door_cam', vitrine: true, ceil: '#0c1222' }));
  if (lot.skin) {
    skinDeco(P, lot, { extH });
    haberInner(P);
    return finish(P, 'haber', venue, { x: DOOR.x, z: FRONT + 1.2 });
  }
  const bw = ROOM.W + 2 * T;
  const bd = ROOM.D + 2 * T;
  const H = 34;
  // cam kule (lobinin üstünde) — sadece görüntü
  tower(P.high, { w: bw - 1.2, d: bd - 1.2, h: H, x: 0, z: RZ, style: 'cam_ofis', crown: '#38d1ff', seed: 2281, base: { h: extH } });
  P.high.solids.length = 0;
  P.high.blockers.length = 0;
  // v229: gövde kutusu (0–H) ve gerçek cephenin zemin subasmanı (0–0,7 m: lobinin zeminini bele kadar dolduruyordu) kaldırılır
  P.high.group.children
    .filter((o) => o.isMesh && (Math.abs(o.position.y - H / 2) < 0.05 || (Math.abs(o.position.y - 0.35) < 0.02 && geoH(o) > 0.69 && geoH(o) < 0.71)))
    .forEach((o) => o.removeFromParent());
  P.high.box(bw - 1.3, H - extH, bd - 1.3, M('#1b2333', 0.9), 0, extH, RZ, { receive: false });
  const tb = P.high.blocker(bw - 1.2, H - extH, bd - 1.2, 0, extH, RZ);
  tb.userData.roofOk = true; // çatısında durulur
  // lobi üstü kuşak + kayan haber bandı (kırmızı)
  P.high.box(bw + 0.3, 0.9, bd + 0.3, M('#0c1222', 0.5, 0.3), 0, extH - 0.2, RZ);
  // v229: kayan haber bandı — ekran dokusu 18 m'lik banda gerilip basık görünüyordu; düz kırmızı bant + düzgün yazı
  P.high.box(bw + 0.1, 0.62, 0.04, glowMat('#c8141e', 1.1), 0, extH - 0.06, FRONT + 0.15, { cast: false });
  P.high.sign('haber_band2', 'CANLI  •  NEON 24  •  SON DAKİKA  •  NEON HABER AJANSI', 0.5, 0, extH + 0.25, FRONT + 0.19, 0, { color: '#ffffff', font: '900 110px Arial, sans-serif', light: false });
  // cephede dev LED ekran
  const scr = newsScreenTex('haber_led', 'NEON HABER', 'CANLI', '#c8141e', '#7a0a12');
  P.high.box(11.4, 6.6, 0.35, M('#0a0d14', 0.4, 0.5), -2.2, 9.2, FRONT - 0.42);
  P.high.mesh(new THREE.PlaneGeometry(11, 6.2), new THREE.MeshBasicMaterial({ map: scr, toneMapped: false }), -2.2, 12.5, FRONT - 0.06, 0, { cast: false });
  P.high.box(11.6, 0.12, 0.12, glowMat('#38d1ff', 2.4), -2.2, 15.8, FRONT - 0.2, { cast: false });
  P.high.box(11.6, 0.12, 0.12, glowMat('#38d1ff', 2.4), -2.2, 9.15, FRONT - 0.2, { cast: false });
  // v229: tabela basık görünüyordu (34 m'lik kulede tek satır, 1 m) — iki satır, harfler 2,5 kat
  P.high.sign('haber_ajans1', 'NEON HABER', 2.6, 0, H - 2.5, FRONT - 0.3, 0, { color: '#ffffff', glow: '#38d1ff', font: '900 130px Arial, sans-serif', li: 8, ld: 14 });
  P.high.sign('haber_ajans2', 'AJANSI', 1.7, 0, H - 4.75, FRONT - 0.3, 0, { color: '#ffffff', glow: '#38d1ff', font: '900 130px Arial, sans-serif', light: false });
  P.high.sign('haber_yan', 'NEON 24 · HABER', 1.9, bw / 2 - 0.3, H - 2.9, RZ, PI / 2, { color: '#ffffff', glow: '#e02636', font: '900 110px Arial, sans-serif', light: false });
  P.low[0].sign('haber_giris', '📺 NEON HABER AJANSI', 0.62, -4.6, 3.95, FRONT + 0.08, 0, { color: '#ffffff', bg: '#0c1222', border: '#38d1ff', font: '900 100px Arial, sans-serif', light: false, opaque: true });
  // çatı: uydu antenleri + verici direği (kırmızı ikaz lambalı)
  const ry = H + 0.5;
  const steel = M('#c9d1db', 0.35, 0.8);
  [[-5, RZ - 3], [-1.5, RZ - 4.5], [2.5, RZ - 3.2]].forEach(([x, z], i) => {
    P.high.cyl(0.12, 0.16, 1.4, steel, x, ry, z, 10);
    const dish = P.high.mesh(new THREE.SphereGeometry(1.2 - i * 0.15, 20, 10, 0, PI * 2, 0, 0.9), new THREE.MeshStandardMaterial({ color: '#f4f6f8', roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide }), x, ry + 1.6, z, 0);
    dish.rotation.x = -0.9;
    dish.rotation.z = 0.3 * (i - 1);
  });
  P.high.cyl(0.25, 0.45, 14, steel, 5.6, ry, RZ + 2.4, 8);
  for (let y = 2; y < 14; y += 2.5) P.high.box(1.4 - y * 0.06, 0.08, 0.08, steel, 5.6, ry + y, RZ + 2.4, { cast: false });
  P.high.mesh(new THREE.SphereGeometry(0.28, 10, 8), glowMat('#ff2a3a', 3), 5.6, ry + 14.2, RZ + 2.4, 0, { cast: false });
  haberInner(P);
  P.base.pool(0, FRONT + 1.8, '#38d1ff', 12, 0.17, 0.45);
  P.base.light(0, 4.6, FRONT + 2.2, '#bfe9ff', 7, 12);
  P.base.item('planter', -w / 2 + 1.2, d / 2 - 0.8, 0);
  P.base.item('planter', w / 2 - 1.2, d / 2 - 0.8, 0);
  P.base.item('streetlamp', w / 2 - 0.8, FRONT + 2.5, 4);
  return finish(P, 'haber', venue, { x: 0, z: FRONT + 1.2 });
}

// v228 — TEKNOLOJİ ÜSSÜ: haritanın sağındaki isimsiz dağın tepesinde ince uzun kule (TV kulesi gibi: gövde, seyir
// küresi, verici direği). Kulenin dibindeki camlı salona girilir; içeride uçan kaykay ve jetpack sergileniyor,
// "🚀 Teknoloji Mağazası" düğmesiyle zümrütle alınır (functions/stable.js GADGETS). Kurulum: roadside.js › B.tekno.
export const TEKNO_TOWER = { h: 78, pod: 52 };
function hoverModel(k, x, y, z, ry = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.5), M('#5a1fb0', 0.35, 0.4));
  deck.position.y = 0.1;
  g.add(deck);
  for (const sx of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.12, 20), M('#5a1fb0', 0.35, 0.4));
    cap.position.set(sx * 0.8, 0.1, 0);
    g.add(cap);
    const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 18), glowMat('#19e8ff', 2.6));
    jet.position.set(sx * 0.62, 0.02, 0);
    g.add(jet);
  }
  const strip = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.03, 0.52), glowMat('#19e8ff', 2));
  strip.position.y = 0.04;
  g.add(strip);
  k.add(g);
  return g;
}
function jetModel(k, x, y, z, ry = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.22), M('#262a33', 0.4, 0.5));
  body.position.y = 0.55;
  g.add(body);
  for (const sx of [-1, 1]) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.72, 16), M('#e9edf2', 0.25, 0.85));
    tank.position.set(sx * 0.3, 0.55, -0.02);
    g.add(tank);
    const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.14, 12), M('#3a3d44', 0.4, 0.6));
    noz.position.set(sx * 0.3, 0.12, -0.02);
    g.add(noz);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.3, 12), glowMat('#ff9a2e', 2.6));
    fl.position.set(sx * 0.3, -0.08, -0.02);
    fl.rotation.x = PI;
    g.add(fl);
  }
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.05, 0.23), glowMat('#19e8ff', 2.2));
  band.position.y = 0.66;
  g.add(band);
  k.add(g);
  return g;
}
function teknoScreen(key, lines) {
  return canvasTex(key, 1024, 512, (g, W, H) => {
    const gr = g.createLinearGradient(0, 0, W, H);
    gr.addColorStop(0, '#02121c');
    gr.addColorStop(1, '#062a3a');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(25,232,255,0.25)';
    g.lineWidth = 2;
    for (let x = 0; x < W; x += 40) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + 120, H);
      g.stroke();
    }
    g.strokeStyle = '#19e8ff';
    g.lineWidth = 8;
    roundRect(g, 14, 14, W - 28, H - 28, 26);
    g.stroke();
    g.fillStyle = '#e9fdff';
    g.textBaseline = 'middle';
    g.font = '900 96px Arial';
    g.fillText(lines[0], 56, 120);
    g.font = '700 52px Arial';
    g.fillStyle = '#9ff3ff';
    lines.slice(1).forEach((t, i) => g.fillText(t, 60, 240 + i * 80));
  }, { repeat: false });
}
export function buildTeknoVenue(lot) {
  DOOR.x = 0;
  const P = newParts('tekno');
  const { w, d } = lot;
  const venue = NEW_VENUES.tekno;
  P.base.floor('beton', w, d, 0, 0);
  // v229 — UZAY ÜSSÜ: dükkân bölümü dev CAM KUBBE (içi her yerden görünür), girişte camlı hava kilidi tüneli;
  // kule kubbenin tepesinden yükselir. Kubbe 13,2 × 10,3 m (elips) → oda (18 × 14) içinde kalır.
  const DRX = 13.2;
  const DRZ = 10.3;
  const DH = 7.8;
  const extH = DH;
  shell(P, { ext: () => {}, extH, venue, doorKey: 'door_cam', vitrine: true, noCeil: true, noHigh: true, ownWalls: true });
  // odanın arka / yan duvar çarpışmaları kalkar (kubbenin içi serbest) — kubbenin kenarı engel
  {
    const W2 = ROOM.W / 2 + T / 2;
    const zb = RZ - ROOM.D / 2 - T / 2;
    P.base.solids = P.base.solids.filter((q) => !(Math.abs(q.o.position.z - zb) < 0.01 || (Math.abs(Math.abs(q.o.position.x) - W2) < 0.01 && Math.abs(q.o.position.z - RZ) < 0.01)));
  }
  const dome = new THREE.MeshStandardMaterial({ color: '#bff6ff', emissive: '#0d5a6a', emissiveIntensity: 0.35, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide });
  const dm = P.high.mesh(new THREE.SphereGeometry(1, 48, 18, 0, PI * 2, 0, PI / 2), dome, 0, 0.16, RZ, 0, { cast: false, receive: false });
  dm.scale.set(DRX, DH, DRZ);
  dm.renderOrder = 6;
  // kubbe iskeleti: meridyen kaburgaları + iki enlem halkası + taban halkası (ışıklı)
  const rib = M('#d9e1ea', 0.25, 0.8);
  const ellPt = (a, t) => new THREE.Vector3(Math.cos(a) * Math.cos(t) * DRX, 0.16 + Math.sin(t) * DH, RZ + Math.sin(a) * Math.cos(t) * DRZ);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * PI * 2 + PI / 12;
    const pts = [];
    for (let q = 0; q <= 12; q++) pts.push(ellPt(a, (q / 12) * (PI / 2)));
    P.high.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.09, 6, false), rib, 0, 0, 0, 0, { cast: false });
  }
  for (const t of [0.42, 0.95]) {
    const r = P.high.mesh(new THREE.TorusGeometry(1, 0.07 / Math.min(DRX, DRZ) / Math.cos(t), 6, 64), rib, 0, 0.16 + Math.sin(t) * DH, RZ, 0, { cast: false, rx: PI / 2 });
    r.scale.set(DRX * Math.cos(t), DRZ * Math.cos(t), 1);
  }
  {
    const base = P.high.mesh(new THREE.TorusGeometry(1, 0.035, 6, 72), glowMat('#19e8ff', 2.6), 0, 0.3, RZ, 0, { cast: false, rx: PI / 2 });
    base.scale.set(DRX, DRZ, 1);
    const curb = P.base.mesh(new THREE.CylinderGeometry(1, 1, 0.3, 72, 1, true), M('#1a2330', 0.35, 0.7), 0, 0.15, RZ, 0, { cast: false });
    curb.scale.set(DRX, 1, DRZ);
    // kubbe içi zemin (koyu, ışıklı halkalar) — oda zemininin çevresi
    const fl = P.base.mesh(new THREE.CircleGeometry(1, 64), M('#0a1018', 0.35, 0.4), 0, 0.15, RZ, 0, { cast: false, rx: -PI / 2 });
    fl.scale.set(DRX - 0.05, DRZ - 0.05, 1);
    for (const k of [0.82, 0.95]) {
      const rg = P.base.mesh(new THREE.RingGeometry(k - 0.006, k, 64), glowMat(k > 0.9 ? '#ff3fd1' : '#19e8ff', 1.8), 0, 0.152, RZ, 0, { cast: false, rx: -PI / 2 });
      rg.scale.set(DRX, DRZ, 1);
    }
  }
  // kubbenin kenarı engel (elipsin çevresinde kısa parçalar; önde hava kilidi açıklığı)
  for (let k = 0; k < 32; k++) {
    const a = ((k + 0.5) / 32) * PI * 2;
    const x = Math.cos(a) * DRX;
    const z = RZ + Math.sin(a) * DRZ;
    if (z > RZ && Math.abs(x) < 2.4) continue;
    const seg = (PI * 2 * Math.max(DRX, DRZ)) / 32 / 2 + 0.25;
    P.base.solid(x, z, seg, 0.15, Math.atan2(-Math.cos(a) * DRZ, -Math.sin(a) * DRX)); // parça kenara teğet
  }
  // HAVA KİLİDİ: kapıdan kubbenin dışına camlı yarım tüp + kemerli ağız
  const z0 = FRONT - 0.1;
  const z1 = RZ + DRZ + 1.6;
  const TL = z1 - z0;
  const tube = P.high.mesh(new THREE.CylinderGeometry(1.8, 1.8, TL, 32, 1, true, PI / 2, PI), dome, 0, 0.16, (z0 + z1) / 2, 0, { cast: false, receive: false, rx: PI / 2 });
  tube.renderOrder = 6;
  for (let q = 0; q <= 3; q++) {
    const rr = P.high.mesh(new THREE.TorusGeometry(1.82, 0.08, 6, 24, PI), q === 3 ? glowMat('#19e8ff', 2.6) : rib, 0, 0.16, z0 + (q / 3) * TL, 0, { cast: false });
    void rr;
  }
  for (const sx of [-1, 1]) P.base.solid(sx * 1.95, (z0 + z1) / 2, 0.12, TL / 2);
  P.high.sign('tekno_kule', 'TEKNOLOJİ ÜSSÜ', 0.62, 0, 2.35, z1 + 0.05, 0, { color: '#e9fdff', glow: '#19e8ff', font: '900 110px Arial, sans-serif', li: 8, ld: 14 });
  const sh = P.base.blockers.find((b) => b.userData.venueShell);
  if (sh) sh.userData.roofAdd = 0; // kubbenin üstü: görünen yüzey (yoklama)
  // KULE: kubbenin tepesinden yükselir — ince gövde, seyir küresi, verici direği
  const steel = M('#d9e1ea', 0.3, 0.75);
  const TZ = RZ;
  const { h: TH, pod: PODY } = TEKNO_TOWER;
  const TB = DH - 0.6;
  P.high.cyl(3.2, 3.4, 0.6, M('#101b27', 0.35, 0.7), 0, TB - 0.2, TZ, 24);
  P.high.cyl(3.3, 3.3, 0.08, glowMat('#ff3fd1', 2.4), 0, TB + 0.35, TZ, 24, { cast: false, open: true });
  P.high.cyl(1.9, 2.6, PODY - TB, steel, 0, TB, TZ, 20);
  for (let y = TB + 4; y < PODY; y += 6) P.high.cyl(2.25, 2.25, 0.18, glowMat('#19e8ff', 1.8), 0, y, TZ, 20, { cast: false });
  // seyir küresi (iki katlı disk, camlı kuşak)
  P.high.cyl(6.4, 3.0, 2.2, M('#e9edf2', 0.3, 0.7), 0, PODY - 2.2, TZ, 32);
  P.high.cyl(7.0, 6.4, 0.5, M('#e9edf2', 0.3, 0.7), 0, PODY, TZ, 32);
  const ring = P.high.cyl(7.02, 7.02, 2.6, new THREE.MeshStandardMaterial({ color: '#7ff4ff', emissive: '#19c8e8', emissiveIntensity: 1.1, roughness: 0.1, metalness: 0.4, transparent: true, opacity: 0.85 }), 0, PODY + 0.5, TZ, 32, { open: true, cast: false });
  ring.renderOrder = 4;
  P.high.cyl(6.6, 7.0, 0.5, M('#e9edf2', 0.3, 0.7), 0, PODY + 3.1, TZ, 32);
  P.high.cyl(3.2, 6.6, 1.6, M('#e9edf2', 0.3, 0.7), 0, PODY + 3.6, TZ, 32);
  P.high.cyl(7.12, 7.12, 0.12, glowMat('#ff3fd1', 2.4), 0, PODY + 0.42, TZ, 32, { cast: false, open: true });
  // direk + ikaz lambaları
  P.high.cyl(0.9, 1.4, TH - PODY - 5, steel, 0, PODY + 5.2, TZ, 12);
  P.high.cyl(0.18, 0.35, 14, M('#c8141e', 0.5, 0.4), 0, TH - 0.2, TZ, 8);
  P.high.mesh(new THREE.SphereGeometry(0.5, 12, 8), glowMat('#ff2a3a', 3), 0, TH + 14, TZ, 0, { cast: false });
  P.high.mesh(new THREE.SphereGeometry(0.4, 10, 8), glowMat('#ff2a3a', 3), 0, PODY + 5.6, TZ + 2.4, 0, { cast: false });
  // İÇ: ışıklı ızgara zemin, tavanda ışık halkası, arka duvarda dev ekran, iki sergi kaidesi, sunucu dolapları
  const inn = P.int;
  const cy = glowMat('#19e8ff', 1.6);
  for (let x = -8; x <= 8; x += 2) inn.box(0.04, 0.012, ROOM.D - 0.6, cy, x, 0.165, 0, { cast: false });
  for (let z = -6; z <= 6; z += 2) inn.box(ROOM.W - 0.6, 0.012, 0.04, cy, 0, 0.165, z, { cast: false });
  inn.cyl(4.2, 4.2, 0.08, glowMat('#ff3fd1', 2.2), 0, ROOM.H - 0.12, -0.5, 40, { cast: false, open: true });
  inn.cyl(2.6, 2.6, 0.08, glowMat('#19e8ff', 2.2), 0, ROOM.H - 0.12, -0.5, 40, { cast: false, open: true });
  const scr = teknoScreen('tekno_scr', ['TEKNOLOJİ ÜSSÜ', '🛸 Uçan Kaykay · 99 zümrüt', '🎒 Jetpack · 199 zümrüt', 'Süresiz · bir kez al, hep senin']);
  inn.box(8.2, 3.0, 0.14, M('#05080c', 0.3, 0.5), 0, 0.4, -ROOM.D / 2 + 0.09, { cast: false });
  inn.mesh(new THREE.PlaneGeometry(7.9, 2.75), new THREE.MeshBasicMaterial({ map: scr, toneMapped: false }), 0, 1.9, -ROOM.D / 2 + 0.17, 0, { cast: false });
  [[-3.2, 'hover'], [3.2, 'jet']].forEach(([x, kind]) => {
    inn.cyl(1.05, 1.2, 0.7, M('#0c121a', 0.25, 0.7), x, 0.16, -1.6, 32);
    inn.cyl(1.07, 1.07, 0.05, glowMat(kind === 'hover' ? '#b44cff' : '#ff9a2e', 2.6), x, 0.86, -1.6, 32, { cast: false });
    const glass = inn.cyl(0.95, 0.95, 1.6, new THREE.MeshStandardMaterial({ color: '#cfe8f5', roughness: 0.05, transparent: true, opacity: 0.18, depthWrite: false }), x, 0.88, -1.6, 32, { cast: false, open: true });
    glass.renderOrder = 5;
    if (kind === 'hover') hoverModel(inn, x, 1.15, -1.6, 0.5);
    else jetModel(inn, x, 0.88, -1.6, -0.4);
    inn.solid(x, -1.6, 1.2, 1.2);
    inn.sign(`tekno_lbl_${kind}`, kind === 'hover' ? '🛸 UÇAN KAYKAY · 99 💎' : '🎒 JETPACK · 199 💎', 0.26, x, 0.5, -0.38, 0, { color: '#ffffff', bg: '#05080c', border: kind === 'hover' ? '#b44cff' : '#ff9a2e', font: '900 100px Arial, sans-serif', light: false, opaque: true });
  });
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const z = -5.6 + i * 1.3;
      inn.box(0.9, 2.3, 1.1, M('#0b0f16', 0.4, 0.6), sx * 8.4, 0.16, z);
      for (let r = 0; r < 6; r++) inn.box(0.02, 0.05, 0.7, glowMat(r % 2 ? '#19e8ff' : '#7cff6b', 2.2), sx * (8.4 - 0.46), 0.5 + r * 0.3, z, { cast: false });
      inn.solid(sx * 8.4, z, 0.45, 0.55);
    }
  }
  inn.light(0, ROOM.H - 0.5, -1.5, '#9ff3ff', 7, 12);
  inn.light(-5, ROOM.H - 0.5, 3, '#ff9ae8', 4, 9);
  inn.light(5, ROOM.H - 0.5, 3, '#9ff3ff', 4, 9);
  P.base.pool(0, FRONT + 1.8, '#19e8ff', 14, 0.17, 0.5);
  P.base.light(0, 4.8, FRONT + 2.5, '#9ff3ff', 8, 14);
  return finish(P, 'tekno', venue, { x: 0, z: FRONT + 1.2 });
}

// --- BENZİNLİK (arka: market · önde kanopi + pompalar, oyundaki benzinlik mobilyaları) -------
// v157.4: road → yol üstü Neon Petrol'ün marketi (kanopi / pompalar istasyonun kendisinde)
export function buildBenzinlikVenue(lot, { road = false } = {}) {
  DOOR.x = 0;
  const P = newParts('benzinlik');
  const { w, d } = lot;
  P.base.floor('beton', w, d, 0, 0);
  const extH = 6;
  shell(P, { ext: wallExt('beton_duvar', '#f2f2ee'), extH, venue: NEW_VENUES.market, doorKey: 'door_market', vitrine: true });
  P.high.box(BW + 0.3, 0.3, BD + 0.3, M('#d9d9d4', 0.6), 0, extH, RZ);
  P.high.sign('benzinmarket', 'MARKET 7/24', 0.7, 0, 3.95, FRONT + 0.06, 0, { color: '#ffffff', glow: '#3ad07a', font: '900 100px Arial, sans-serif', li: 5, ld: 9 });
  P.high.sign('benzinlik', 'NEON PETROL', 0.9, 0, 5.2, FRONT + 0.06, 0, { color: '#3ad07a', glow: '#3ad07a', font: '900 100px Arial, sans-serif', li: 5, ld: 9 });
  if (road) return finish(P, 'benzinlik', NEW_VENUES.market, { x: 0, z: FRONT + 1.2 });
  // v157.4: kanopi 1,2 m öne alındı — ayakları kapının hemen önündeydi, yayalar girişte takılıyordu
  const cz = FRONT + 6.6;
  for (const x of [-4.4, 4.4]) {
    P.base.item('canopy', x, cz, 0, 0, { scale: 1.55 });
    P.base.item('pump', x - 1.6, cz, 2, 0);
    P.base.item('pump', x + 1.6, cz, 2, 0);
  }
  P.base.light(0, 4.6, cz, '#f2fff6', 9, 16);
  P.base.item('pricesign', w / 2 - 1.6, d / 2 - 1.6, 0, 0, { scale: 1.6 });
  P.base.item('airpump', -w / 2 + 1.4, FRONT + 1.4, 2, 0);
  P.base.item('cone', -w / 2 + 1.5, d / 2 - 2, 0, 0);
  P.base.item('cone', -w / 2 + 1.5, d / 2 - 4, 0, 0);
  P.base.pool(0, cz, '#3ad07a', 16, 0.16, 0.3);
  return finish(P, 'benzinlik', NEW_VENUES.market, { x: 0, z: FRONT + 1.2 });
}

// --- OTOGAR (şehirlerarası otobüs terminali) -------------------------------------------
// Geniş lot (w > 50, Neon Şehir): bina bir uçta, peronlar yanda (burun perona, arka yola).
// Derin lot (Kervankent): bina ortada, peron cephenin hemen önünde, otobüs yerleri caddeye uzanır.
export function buildOtogarVenue(lot, { kk = false } = {}) {
  const { w, d } = lot;
  const side = w > 50;
  RX = side ? -w / 2 + BW / 2 + 1.5 : 0;
  DOOR.x = 0;
  const P = newParts(kk ? 'otogar_kk' : 'otogar');
  P.base.floor('beton', w, d, 0, 0);
  const name = kk ? 'Kervankent Otogarı' : 'Neon Şehir Otogarı';
  const extH = 8.2;
  const venue = { ...NEW_VENUES.otogar, name };
  shell(P, { ext: wallExt('beton_duvar', '#eef1f4'), extH, venue, doorKey: 'door_cift', vitrine: true, ceil: '#e9ecef' });
  // cephe: lacivert kuşak, cam bant, yuvarlak saat, neon yazı
  P.high.box(BW + 0.6, 0.45, BD + 0.6, M('#1d2a44', 0.5, 0.3), 0, extH, RZ);
  P.high.box(BW - 1.2, 2.6, 0.05, glowMat('#dff2ff', 0.75), 0, 4.4, FRONT + 0.03, { cast: false });
  for (let x = -BW / 2 + 1.2; x <= BW / 2 - 1.2; x += 2.2) P.high.box(0.08, 2.6, 0.08, M('#2a2f3a', 0.4, 0.6), x, 4.4, FRONT + 0.06);
  P.high.box(BW + 0.6, 0.18, 0.2, glowMat('#4fd2ff', 1.8), 0, 7.2, FRONT + 0.12, { cast: false });
  P.high.sign(`${P.root.name}_ad`, name.toLocaleUpperCase('tr-TR'), 0.95, 0, 7.75, FRONT + 0.12, 0, { color: '#ffffff', glow: '#4fd2ff', font: '900 110px Arial, sans-serif', li: 7, ld: 14 });
  P.high.cyl(0.75, 0.75, 0.12, M('#f4f4f2', 0.4), BW / 2 - 1.6, 5.1, FRONT + 0.1, 24, { rx: PI / 2 });
  P.high.box(0.05, 0.5, 0.03, M('#111', 0.5), BW / 2 - 1.6, 5.4, FRONT + 0.2, { cast: false });
  P.high.box(0.36, 0.05, 0.03, M('#111', 0.5), BW / 2 - 1.45, 5.4, FRONT + 0.2, { cast: false });
  // giriş saçağı
  P.low[0].box(7, 0.25, 2.6, M('#e9edf2', 0.5, 0.2), 0, 3.5, FRONT + 1.3);
  // peronlar + otobüs yerleri
  // iç: arka duvarda firma tabelaları + kalkış panosu (arka duvar katmanında: kesitte duvarla gizlenir)
  [['KERVAN SEYAHAT', -6.2, '#1d2a44'], ['ANADOLU EKSPRES', -1.6, '#2f8f4a'], ['HAREKET MEMURU', 3.0, '#c8141e']].forEach(([t, x, bg], i) => {
    const sg = P.int.sign(`${P.root.name}_firma${i}`, t, 0.36, x, 2.55, -ROOM.D / 2 + 0.05, 0, { color: '#ffffff', bg, font: '900 90px Arial, sans-serif', light: false });
    P.lowInner[2].add(sg);
  });
  const board = P.int.sign(`${P.root.name}_kalkis`, kk ? 'KALKIŞ · NEON ŞEHİR · PERON 3' : 'KALKIŞ · KERVANKENT · PERON 5', 0.42, -0.3, 3.15, -ROOM.D / 2 + 0.05, 0, { color: '#ffcf3a', bg: '#0b0d12', font: '900 90px "Courier New", monospace', light: false });
  P.lowInner[2].add(board);
  const coach = (i) => makeCoach(1 + (i % 2), `${kk ? '43' : '34'} K ${210 + i * 7}`);
  let yard;
  if (side) {
    const x0 = RX + BW / 2 + 2.5;
    yard = J.otogarYard(P.base, { x0, x1: w / 2 - 1, zP: -d / 2 + 6.6, name: P.root.name, parked: [1, 3, 6], makeBus: coach, roadZ: d / 2 });
    // binadan perona yaya yolu
    P.base.box(x0 - (RX + BW / 2) + 0.6, 0.05, 3.4, M('#c9c4ba', 0.75), (x0 + RX + BW / 2) / 2, 0.12, -d / 2 + 6.6 - 1.7, { cast: false });
  } else {
    yard = J.otogarYard(P.base, { x0: -w / 2 + 1, x1: w / 2 - 1, zP: FRONT + 3.6, name: P.root.name, parked: [0, 3, 5], makeBus: coach, roadZ: d / 2, clearX: DOOR.x });
    // arka bahçe: çim + ağaçlar + banklar
    P.base.floor('cim', w, d / 2 + RZ - 7.6, 0, (-d / 2 + RZ - 7.6) / 2, 0.15);
    for (const [x, z] of [[-12, -22], [-4, -27], [5, -21], [13, -28], [-13, -32], [9, -33]]) P.base.item('tree', x, z, 0, 0, { y: 0.15 });
    for (const x of [-7, 7]) P.base.item('parkbench', x, -16, 4, 0, { y: 0.15 });
  }
  // totem (yol kenarında)
  const tx = w / 2 - 2;
  const tz = d / 2 - 1.5;
  P.base.box(0.5, 7, 0.5, M('#2a2f3a', 0.5, 0.5), tx, 0, tz);
  // çift yüzlü tabela (arkadan ters yazı görünmesin)
  P.base.sign(`${P.root.name}_totem`, 'OTOGAR', 1.3, tx, 7.6, tz + 0.3, 0, { color: '#ffffff', bg: '#c8141e', glow: '#ff3a4a', font: '900 120px Arial, sans-serif', li: 5, ld: 10 });
  P.base.sign(`${P.root.name}_totem_b`, 'OTOGAR', 1.3, tx, 7.6, tz - 0.3, PI, { color: '#ffffff', bg: '#c8141e', font: '900 120px Arial, sans-serif', light: false });
  P.base.solid(tx, tz, 0.35, 0.35);
  P.base.light(RX, 4, FRONT + 4, '#e8f6ff', 9, 18);
  const out = finish(P, kk ? 'otogar_kk' : 'otogar', venue, { x: 0, z: FRONT + 1.3 });
  out.bays = yard.bays;
  return out;
}

// --- v157 TAKSİ DURAĞI (girilir: bekleme salonu + durakçı; önde sıra bekleyen taksiler) ------
export function buildTaksiVenue(lot) {
  DOOR.x = 0;
  const P = newParts('taksi_duragi');
  const { w, d } = lot;
  P.base.floor('beton', w, d, 0, 0);
  const Y = '#f6c400';
  const ym = M(Y, 0.55);
  const extH = 4.4;
  shell(P, { ext: wallExt('beton_duvar', '#f4f1e6'), extH, venue: NEW_VENUES.taksi, doorKey: 'door_cam', vitrine: true, ceil: '#e9e6dc' });
  P.high.box(BW + 1.2, 0.35, BD + 1.2, M('#1d1f24', 0.5, 0.3), 0, extH, RZ);
  P.high.box(BW + 1.22, 0.12, 0.08, glowMat(Y, 2.4), 0, extH + 0.02, FRONT + 0.62, { cast: false });
  // v228: çatı = görünen saçaklı tabla (eskiden engel kutusu 4,4 m'de bitiyordu: çatıda 0,5 m havada durulup
  // taşan saçakta "görünmez" kenardan düşülüyordu)
  const rb = P.high.blocker(BW + 1.2, 2.2, BD + 1.2, 0, extH + 0.35 - 2.2, RZ); // ≥ 1,8 m (çatı listesine girsin)
  rb.userData.roofOk = true;
  rb.userData.roofAdd = 0;
  const sh = P.base.blockers.find((b) => b.userData.venueShell);
  if (sh) sh.userData.roofAdd = 0.35;
  // dama şeridi (ön cephe, camların üstü)
  for (let i = 0; i < 38; i++) P.high.box(0.5, 0.25, 0.05, M(i % 2 ? '#111111' : Y, 0.5), -BW / 2 + 0.25 + i * 0.5, 3.75, FRONT + 0.04, { cast: false });
  P.high.sign('taksidurak', 'TAKSİ DURAĞI', 0.85, 0, extH + 0.75, FRONT + 0.55, 0, { color: '#111111', bg: Y, glow: Y, font: '900 110px Arial, sans-serif', li: 6, ld: 12 });
  // totem (köşede, yoldan görünsün)
  P.base.box(0.35, 5.2, 0.35, M('#2a2f3a', 0.5, 0.5), w / 2 - 2, 0, d / 2 - 2);
  P.base.sign('taksitotem', 'TAKSİ', 1.1, w / 2 - 2, 5.6, d / 2 - 1.8, 0, { color: '#111111', bg: Y, glow: Y, font: '900 120px Arial, sans-serif', li: 5, ld: 10 });
  P.base.solid(w / 2 - 2, d / 2 - 2, 0.3, 0.3);
  P.base.item('parkbench', -6, FRONT + 1.0, 0, 0);
  P.base.item('plantb', -BW / 2 + 0.6, FRONT + 0.8);
  P.base.item('plantb', BW / 2 - 0.6, FRONT + 0.8);
  // sıra çizgileri + bekleyen taksiler (ön tarafta, yola dik)
  const slots = [-7.5, -2.5, 2.5, 7.5];
  for (const x of [-10, -5, 0, 5, 10]) P.base.box(0.14, 0.02, 5.4, ym, x, 0.14, d / 2 - 4.4, { cast: false });
  P.base.box(20, 0.02, 0.14, ym, 0, 0.14, d / 2 - 7.1, { cast: false });
  slots.slice(0, 3).forEach((x, i) => {
    const car = P.base.item('car_sedan', x, d / 2 - 4.4, 0, 4);
    if (!car) return;
    // çift yüzlü tepe lambası (arkadan ters yazı görünmesin)
    [0, PI].forEach((ry, k) => {
      const sg = P.base.sign(`taksitepe${i}_${k}`, 'TAKSİ', 0.28, 0, 0, 0, ry, { color: '#111111', bg: Y, font: '900 110px Arial, sans-serif', light: false });
      sg.position.set(car.position.x, 1.62, car.position.z + (k ? -0.03 : 0.03));
    });
  });
  P.base.sign('bay_taksi', 'TAKSİ', 0.9, slots[3], 0.17, d / 2 - 4.4, 0, { color: '#1a1a1a', bg: Y, font: '900 110px Arial, sans-serif', light: false }).rotation.x = -PI / 2;
  P.base.pool(0, FRONT + 2, Y, 12, 0.16, 0.4);
  return finish(P, 'taksi_duragi', NEW_VENUES.taksi, { x: 0, z: FRONT + 1.2 });
}

// --- v157.4 OFİS BİNASI (cam kule; girişte danışma lobisi — "🏢 Ofisler" listesi buradan) ------
export function buildOfisVenue(lot) {
  DOOR.x = 0;
  const P = newParts('ofis');
  const { w, d } = lot;
  P.base.floor('kaldirim', w, d, 0, 0);
  const extH = 4.6;
  shell(P, { ext: wallExt('mermer_duvar', '#eef0f2'), extH, venue: NEW_VENUES.ofis, doorKey: 'door_doner', vitrine: true, ceil: '#e9ecef' });
  // lobinin üstünde cam kule (7 kat)
  const glassT = new THREE.MeshStandardMaterial({ color: '#7fa6bf', roughness: 0.12, metalness: 0.55 });
  const bandM = M('#dfe4e8', 0.5, 0.2);
  const TH = 7 * 3.4;
  P.high.box(BW + 0.6, TH, BD + 0.6, glassT, 0, extH, RZ);
  for (let k = 0; k <= 7; k++) P.high.box(BW + 0.75, 0.32, BD + 0.75, bandM, 0, extH + k * 3.4 - 0.16, RZ, { cast: false });
  for (const x of [-BW / 2, -BW / 6, BW / 6, BW / 2]) P.high.box(0.3, TH, 0.3, bandM, x, extH, FRONT + 0.32, { cast: false });
  P.high.box(BW + 1.2, 0.4, BD + 1.2, M('#1d2128', 0.5, 0.4), 0, extH + TH, RZ);
  P.high.box(BW + 1.22, 0.12, 0.08, glowMat('#19e8ff', 2.2), 0, extH + TH + 0.3, FRONT + 0.92, { cast: false });
  P.high.box(BW + 0.8, 0.35, BD + 0.8, M('#2a2f38', 0.5, 0.3), 0, extH, RZ);
  P.high.sign('ofis_ad', 'NEON PLAZA · OFİSLER', 0.8, 0, extH + 0.75, FRONT + 0.75, 0, { color: '#ffffff', glow: '#19e8ff', font: '800 100px Arial, sans-serif', li: 7, ld: 14 });
  // ön meydan: bayrak direkleri, saksılar, banklar
  for (const x of [-7.5, -6, -4.5]) {
    P.base.box(0.1, 7, 0.1, M('#c9ced4', 0.3, 0.8), x, 0, d / 2 - 2.2);
    P.base.solid(x, d / 2 - 2.2, 0.12, 0.12);
  }
  [['#e30a17', -7.5], ['#1d4f9a', -6], ['#19e8ff', -4.5]].forEach(([c, x]) => P.base.box(0.9, 0.55, 0.03, M(c, 0.7), x + 0.5, 6.2, d / 2 - 2.2, { cast: false }));
  for (const x of [-BW / 2 + 0.7, BW / 2 - 0.7]) P.base.item('plantb', x, FRONT + 0.9);
  P.base.item('parkbench', 5.5, FRONT + 4.5, 0, 0);
  P.base.item('parkbench', -2.5, FRONT + 4.5, 0, 0);
  P.base.pool(0, FRONT + 2, '#19e8ff', 12, 0.14, 0.38);
  return finish(P, 'ofis', NEW_VENUES.ofis, { x: 0, z: FRONT + 1.2 });
}

// --- v157.4 ÇETE KARARGAHI (hurdalıktaki 6 hangar) ---------------------------------------------
// İçerisi çetenin kendi karargah tasarımı (houses/hq_{gangId} — sadece satın alınmış eşyalar);
// tasarım şehirde karargaha yaklaşınca okunur (HQ_CACHE) ve iç mekân yeniden kurulur.
export const HQ_SLOTS = [[-44, 1], [0, 1], [44, 1], [-44, -1], [0, -1], [44, -1]]; // [cep yerel x, taraf]
export const HQ_CACHE = { designs: {} };
const HQ_TINTS = ['#8a6a50', '#8f8a7e', '#7f6c58', '#868278', '#8a6248', '#94806a'];
export function buildHqVenue(lot, slot) {
  DOOR.x = 0;
  const P = newParts(`hq${slot}`);
  const { w, d } = lot;
  P.base.floor('beton', w, d, 0, 0);
  const design = HQ_CACHE.designs[slot] || null;
  const items = (Array.isArray(design?.items) ? design.items : []).filter((it) => it && it.p === 1 && typeof it.k === 'string' && !(Math.abs(it.x) < 1.6 && it.z > ROOM.D / 2 - 1.8)).slice(0, 220);
  const venue = { name: 'Karargah', icon: '🏴', wall: design?.wall || 'boya_beyaz', floor: design?.floor || 'parke_mese', items, npcs: [] };
  const tint = HQ_TINTS[slot % HQ_TINTS.length];
  const metal = M(tint, 0.75, 0.45);
  const extH = 6.2;
  // v196: karargahın kapısı garaj kapısı (değiştirilemez)
  shell(P, { ext: (kit, ww, hh, dd, x, y, z) => kit.box(ww, hh, dd, metal, x, y, z), extH, venue, doorKey: 'garagedoor', ceil: '#2a2a2e' });
  // oluklu sac nervürleri + yarım silindir çatı (eski hangarlar gibi)
  const rib = M('#5a564f', 0.6, 0.6);
  for (let x = -BW / 2; x <= BW / 2 + 0.01; x += 1.55) if (Math.abs(x - DOOR.x) > 1.8) P.high.box(0.12, extH - 0.2, 0.1, rib, x, 0.1, FRONT + 0.06, { cast: false });
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(BW / 2 + 0.3, BW / 2 + 0.3, BD + 0.8, 18, 1, false, PI / 2, PI), M(tint, 0.7, 0.5));
  roof.rotation.x = PI / 2;
  roof.scale.set(1, 1, 0.42);
  roof.position.set(0, extH, RZ);
  roof.castShadow = true;
  P.high.group.add(roof);
  P.high.box(BW + 0.4, 0.3, BD + 0.4, M('#3a3834', 0.7, 0.4), 0, extH - 0.15, RZ);
  // kapı üstü lamba + numara (çetenin adı şehirde karargah bilgisi gelince eklenir)
  P.high.box(0.5, 0.14, 0.22, glowMat('#ffd9a0', 1.6), DOOR.x, 4.05, FRONT + 0.12, { cast: false }); // kamera kapı arkasındayken önüne girmesin
  P.high.sign(`hq_no${slot}`, `${slot + 1}`, 0.9, BW / 2 - 1.4, 4.4, FRONT + 0.08, 0, { color: '#e8e2d0', font: '900 120px Impact, Arial Black, sans-serif', light: false });
  // v158 — karargah HARİTADAN BAĞIMSIZ: kapı kapalı ve geçilmez; içeri "İçeri gir", dışarı "Şehre çık"
  // düğmesiyle geçilir. İçerideyken şehir çizilmez (ayrı bir iç mekân gibi), dışarıdan içerisi görünmez.
  P.base.solid(DOOR.x, FRONT - T / 2, 1.9, T / 2 + 0.08);
  // v158.1: kapı hep kapalı (yaklaşınca açılmaz) ve arkası opak — dışarıdan içerisi görünmez
  P.doors.forEach((dr) => {
    if (dr?.userData.ctl) dr.userData.ctl.tick = undefined;
    dr?.traverse((o) => o.userData.doorVoid && (o.visible = true));
  });
  // içeriden de kapalı bir kapı görünür (duvardaki boşluktan dışarısı görünmesin)
  const inDoor = P.int.item('garagedoor', DOOR.x, ROOM.D / 2 - 0.02, 4, 0, { solid: false, y: 0.16 });
  if (inDoor) {
    if (inDoor.userData.ctl) inDoor.userData.ctl.tick = undefined;
    P.int.group.remove(inDoor);
    P.lowInner[0].add(inDoor);
  }
  const out = finish(P, `hq${slot}`, venue, { x: DOOR.x, z: FRONT + 1.2 });
  out.isolated = true;
  return out;
}

// v159.1 — İÇİ GÖRÜNMEYEN, İÇİNE GİRİLMEYEN mekân (kapalı dükkân / ev / depo, çete karargahı): iç eşyalar,
// iç ışıklar, oturma yerleri, iç engeller ve NPC'ler tamamen kaldırılır (telefonda kasma olmasın).
// Dış cephe, kapı ve dış duvarlar aynen kalır. Camlı cepheli (içi görünen) mekânlara dokunulmaz.
export function stripVenueInt(v) {
  const k = v.int;
  if (!k) return v;
  ['solids', 'lights', 'zones', 'labels', 'blockers', 'ticks', 'npcs', 'seats', 'heights', 'areas', 'waters'].forEach((n) => {
    if (Array.isArray(k[n])) k[n].length = 0;
  });
  [...k.group.children].forEach((c) => k.group.remove(c));
  k.group.visible = false;
  v.noInt = true;
  v.intOn = false;
  v.rebuild = null;
  v.lowInner = [];
  v.stubs = [];
  if (v.venue) v.venue = { ...v.venue, npcs: [], bots: [], items: [] };
  return v;
}

export const VENUE_BUILDERS = {
  camii: buildCamiiVenue,
  banka: buildBankaVenue,
  karakol: buildKarakolVenue,
  belediye: buildBelediyeVenue,
  galeri: buildGaleriVenue,
  silah: buildSilahVenue,
  casino: buildCasinoVenue,
  spor: buildSporVenue,
  fabrika: buildFabrikaVenue,
  netkafe: buildNetKafeVenue,
  restoran: buildRestoranVenue, // v219
  bar: buildBarVenue,
  cafe: buildCafeVenue,
  ev: buildEvVenue,
  liman: buildLimanVenue,
  hastane: buildHastaneVenue,
  haber: buildHaberVenue, // v228
  tekno: buildTeknoVenue, // v228 (dağın tepesi: roadside.js › B.tekno)
  benzinlik: buildBenzinlikVenue,
  otogar: (lot) => buildOtogarVenue(lot),
  otogar_kk: (lot) => buildOtogarVenue(lot, { kk: true }),
  taksi_duragi: buildTaksiVenue,
  ofis: buildOfisVenue,
};
