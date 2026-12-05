// =============================================================================
// ORGANİK NEON ŞEHİR — 3D dünya v2 (SADECE PROTOTİP). Oyunun kodu değişmez; binalar oyunun
// kendi yapıcılarıyla (venues.js, buildings.js, areas.js…) kurulur, sadece yerleri yeni plandan gelir.
// v2: yol önceliği (araç yola gömülmez), araç girişleri, kapalı sanayi sitesi, gerçek ağaçlar, çim.
// =============================================================================
import { parkLinkDist } from './parkLinks.js'; // v241
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Kit, M, floorMat, floorRep, wallMat, rng as kitRng } from '../kit.js';
import * as B from '../buildings.js';
import * as A from '../areas.js';
import { LOT_TYPES } from '../cityPlan.js';
import { VENUE_BUILDERS, stripVenueInt } from '../world/venues.js';
import { buildCoast } from '../coast.js';
import { buildVehicle } from '../vehicles.js';
import { VENUES } from '../../../../functions/venueLayouts.js';
import { VENDOR_SPOTS, LIMAN_BAY } from '../../../../functions/cityJobsData.js';
import { paintBay } from '../jobBuildings.js';
import { LOTS, BOUNDS, SANAYI, APRON, WALKWAYS, PARKLETS, PICNICS, SIDE_OVER } from './plan.js';
import { buildStops, nearStop } from './busline.js';
import { asphaltMaterial, waterMaterial, WATER } from './textures3.js';
import { buildApartment, buildParklet, stripBenzinlik, buildForecourt, buildStairs, buildGlassOffice, buildHouse2, buildPicnic } from './buildings3.js';
import { makeTree as makeTree2 } from './trees.js';
import { buildModernHouse, buildStudioBlock, realPlanter, container, CONT, CONT_COLORS, rng as rng4, SLIDERS } from './buildings4.js';
import { buildCasinoExt, buildBelediyeExt, buildCamiiExt, buildKarakolExt, buildNetKafeExt, buildSporExt, buildStadiumShell } from './buildings5.js';
import { RD, H0, nearRoads, lotPadHeight, lotSD, lotCorners } from './terrain.js';
import { buildFillers, district, inSanayi } from './fill.js';
import { makeTree, grassTexture } from './trees.js';
import { GRID, G, S, FA, FS, PV, BT, CITY, ALL_LOTS, DRIVES, sanH, walkAt, inDrive, driveAt, groundAt, fieldA, fieldS, ASPH_Y, WALK_Y, STAIRS, surfaceAt, ensureGrids, pavedWeight, lipDrop } from './gridCore.js';
import { BAKED } from './gridData.js';
export { GRID, ALL_LOTS, DRIVES, sanH, walkAt, driveAt, groundAt, fieldA, fieldS, ASPH_Y, WALK_Y, STAIRS, surfaceAt };

const PI = Math.PI;
const rad = (d) => (d * PI) / 180;
const sstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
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
const fwd = (l) => {
  const a = rad(l.face);
  return { fx: Math.sin(a), fz: Math.cos(a), rx: Math.cos(a), rz: -Math.sin(a) };
};
const toW = (l, u, v) => {
  const { fx, fz, rx, rz } = fwd(l);
  return [l.x + rx * u + fx * v, l.z + rz * u + fz * v];
};

// --- malzemeler -----------------------------------------------------------------------------
const MAT = {};
function mats() {
  if (MAT.asfalt) return MAT;
  // v6: asfalt tek parça (tekrar eden desen yok), kaldırım oyunun kendi taş dokusu (eskisi gibi)
  MAT.asfalt = asphaltMaterial(); // v7: ince agrega × büyük ölçekli ton (kare kare desen yok)
  MAT.kaldirim = floorMat('kaldirim');
  MAT.cim = floorMat('cim');
  MAT.curb = M('#9a958b', 0.85);
  MAT.line = new THREE.MeshStandardMaterial({ color: '#f1ede2', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  MAT.yellow = new THREE.MeshStandardMaterial({ color: '#e8b923', roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  MAT.wall = wallMat('beton_blok');
  MAT.stone = wallMat('tugla_beyaz');
  MAT.sanWall = wallMat('beton_duvar');
  MAT.median = null; // aşağıda gerçekçi çimle
  const gt = grassTexture();
  MAT.grass = new THREE.MeshStandardMaterial({ map: gt, roughness: 1, vertexColors: true });
  MAT.median = new THREE.MeshStandardMaterial({ map: gt, roughness: 1, color: '#d8dcc0' });
  return MAT;
}
const asphaltRep = () => floorRep('asfalt');

// --- şerit geometrisi -----------------------------------------------------------------------
function ribbon(r, a, b, yOff, { from = 0, to = null, rep = 4, keep = null, ground = false } = {}) {
  const P = r.pts;
  const n = P.length;
  const last = to == null ? (r.loop ? n : n - 1) : to;
  const pos = [], uv = [], idx = [];
  let vi = 0;
  let open = false;
  for (let i = from; i <= last; i++) {
    const p = P[i % n];
    const h = r.h[i % n];
    const ok = !keep || keep(i % n);
    if (!ok) {
      open = false;
      continue;
    }
    const xa = p.x + p.rx * a, za = p.z + p.rz * a, xb = p.x + p.rx * b, zb = p.z + p.rz * b;
    const ya = ground ? groundAt(xa, za) : h, yb = ground ? groundAt(xb, zb) : h;
    pos.push(xa, ya + yOff, za, xb, yb + yOff, zb);
    const s = (p.s + (i >= n ? P[n - 1].s + 1 : 0)) / rep;
    uv.push(a / rep, s, b / rep, s);
    if (open) idx.push(vi - 2, vi - 1, vi, vi - 1, vi + 1, vi);
    open = true;
    vi += 2;
  }
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function curbFace(r, a, y0, y1, keep) {
  const P = r.pts;
  const n = P.length;
  const last = r.loop ? n : n - 1;
  const pos = [], idx = [];
  let vi = 0, open = false;
  for (let i = 0; i <= last; i++) {
    const p = P[i % n];
    const h = r.h[i % n];
    if (keep && !keep(i % n)) {
      open = false;
      continue;
    }
    const gx = p.x + p.rx * a, gz = p.z + p.rz * a, gy = groundAt(gx, gz);
    void h;
    pos.push(gx, gy + y0, gz, gx, gy + y1, gz);
    if (open) idx.push(vi - 2, vi, vi - 1, vi - 1, vi, vi + 1);
    open = true;
    vi += 2;
  }
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function otherCover(r, i, lat) {
  const p = r.pts[i];
  const x = p.x + p.rx * lat, z = p.z + p.rz * lat;
  let best = Infinity;
  for (const o of nearRoads(x, z, 16)) {
    if (o.ri === r.idx) continue;
    best = Math.min(best, o.d - RD[o.ri].half);
  }
  return best;
}
function nearOtherRoad(r, i, m) {
  const p = r.pts[i];
  for (const o of nearRoads(p.x, p.z, 20)) {
    if (o.ri === r.idx) continue;
    if (o.d < RD[o.ri].outer + m) return true;
  }
  return false;
}
// tek bina: buildFiller'ın 1 bina kurduğu tohum (oyunun kendi rastgele üreteciyle)
function singleSeed(seed) {
  for (let s = seed; s < seed + 400; s++) {
    const r = kitRng(s * 7919 + 13);
    if (r() >= 0.4 && r() >= 0.6) return s;
  }
  return seed;
}

// ============================================================================================
// yürüme yoluna bakan parsel: girişinin önündeki yürüme yolu yüksekliği
const OFFICE = {
  banka: { name: 'NEON BANK', sub: 'BANKA · ATM 7/24', color: '#1d4f9a', floors: 7, extra: 'atm' },
  haber: { name: 'NEON HABER', sub: 'HABER AJANSI', color: '#c8141e', floors: 8, extra: 'ekran' },
};
const SHOPAPT = { shops3a: ['berber', 'giyim', 'petshop'], shops3b: ['ozel', 'kostum', 'aksesuar'] };
// v6: yeniden tasarlanan mekânlar (sadece dış görünüş)
const NEWV = { casino: buildCasinoExt, belediye: buildBelediyeExt, camii: buildCamiiExt, karakol: buildKarakolExt, netkafe: buildNetKafeExt, spor: buildSporExt, shops2: null, konteyner: null };
const STUDIO_NAMES = { resim: ['RESİM ATÖLYESİ', '#ffffff', '#7a2ad0'], muzik: ['MÜZİK STÜDYOSU', '#ffffff', '#c8141e'] };
// game: oyun modu — girilebilir mekânlar (VENUE_BUILDERS) burada KURULMAZ: parselde boş bir yer tutucu kit
// bırakılır, mekânı outerWorld › patchCity içiyle birlikte kurar (iç mekân, kapı, yeniden kurulum aynı kalır)
// ve kurduktan sonra l.afterVenue(v) ile prototipin düzeltmeleri (ev bahçesi, liman, büyük benzinlik) uygulanır.
// v239: casino, belediye, camii, karakol, netkafe, spor, banka, haber oyunda da prototipin yeni cephesiyle
// (organik/venueSkins.js — iç mekân ve kapı oyunun).
let GAME = false;
export function buildWorld({ game = false } = {}) {
  GAME = game;
  mats();
  // modül düzeyindeki listeler her kurulumda baştan (şehir motoru birden çok kez kurulabilir: fotoğraf, yeniden giriş)
  STAIRS.length = 0;
  SKIRT.length = 0;
  SLIDERS.length = 0;
  WATER.length = 0;
  const root = new THREE.Group();
  const kits = [];

  // 1) parseller, yükseklikler, araç girişleri + ızgaralar (v239: oyunda hazır veriden — gridData.js)
  const lots = ensureGrids(game ? BAKED : null, district);

  // 2) arazi: düz şehir içi taş döşeme, sanayide beton, yamaç / tepe / şehir dışı gerçekçi çim
  // v239 (oyun): 32 m'lik karelerde, 2 m aralıklı köşelerle (eskiden 1 m, tek parça); yolun / kaldırımın
  // tamamen altında kalan kareler hiç çizilmez (görünmüyordu). Normaller kareler arasında dikişsiz
  // (yükseklik fonksiyonundan) — karelerin kenarında ışık kırılması olmaz.
  buildTerrainTiles(root, game ? 2 : 1);
  // 3) yollar: birleşik asfalt + kaldırım yüzeyi (alanlardan), üstüne çizgiler / refüj / yaya geçitleri
  const roadGroup = new THREE.Group();
  roadGroup.name = 'yollar';
  root.add(roadGroup);
  const geos = { line: [], median: [], curb: [] };
  buildRoadSurface(roadGroup, game);
  const cross = [];
  const inAnyDrive = (x, z) => DRIVES.some((d) => inDrive(d, x, z) != null);
  RD.forEach((r) => {
    const yA = ASPH_Y + 0.012;
    const n = r.pts.length;
    const nearJ = r.pts.map((_, i) => nearOtherRoad(r, i, 2.5));
    if (r.median) {
      const mw = r.median / 2;
      const keep = (i) => !nearJ[i] && !nearOtherRoad(r, i, 6) && !inAnyDrive(r.pts[i].x, r.pts[i].z);
      const gm = ribbon(r, -mw, mw, 0.22, { rep: 5, keep, ground: true });
      if (gm) geos.median.push(gm);
      const cm1 = curbFace(r, mw, 0.22, 0.0, keep);
      const cm2 = curbFace(r, -mw, 0.0, 0.22, keep);
      if (cm1) geos.curb.push(cm1);
      if (cm2) geos.curb.push(cm2);
      r.medianKeep = keep;
      for (const lat of [-r.half / 2 - mw / 2, r.half / 2 + mw / 2]) {
        for (let i = 0; i < n - 3; i += 6) if (!nearJ[i] && !nearJ[i + 3]) {
          const g = ribbon(r, lat - 0.08, lat + 0.08, yA, { from: i, to: i + 3, ground: true });
          if (g) geos.line.push(g);
        }
      }
    } else if (!r.circle && !r.inner && !(game && r.id === 'otoyol')) {
      for (let i = 0; i < n - 3; i += 5) if (!nearJ[i] && !nearJ[i + 3]) {
        const g = ribbon(r, -0.08, 0.08, yA, { from: i, to: i + 2, ground: true });
        if (g) geos.line.push(g);
      }
    }
    if (r.w >= 9 && !r.inner && !(game && r.id === 'otoyol')) {
      for (const lat of [-r.half + 0.35, r.half - 0.35]) {
        const keep = (i) => !nearJ[i] && !inAnyDrive(r.pts[i].x + r.pts[i].rx * lat, r.pts[i].z + r.pts[i].rz * lat);
        const g = ribbon(r, lat - 0.07, lat + 0.07, yA, { keep, ground: true });
        if (g) geos.line.push(g);
      }
    }
    if (r.circle) {
      const c = r.circle;
      const ir = c.r - r.half;
      const h = r.h.reduce((a, b) => a + b, 0) / r.h.length;
      const isle = new THREE.Mesh(new THREE.CylinderGeometry(ir - 0.05, ir, 0.4, 48), MAT.curb);
      isle.position.set(c.x, h + 0.2, c.z);
      roadGroup.add(isle);
      const cg = new THREE.CircleGeometry(ir - 0.4, 48);
      { // çim dokusu dünya ölçeğinde (5 m) — gerilip bulanıklaşmasın
        const pp = cg.getAttribute('position'), uu = cg.getAttribute('uv');
        for (let i = 0; i < pp.count; i++) uu.setXY(i, (pp.getX(i) + c.x) / 5, (pp.getY(i) + c.z) / 5);
      }
      const top = new THREE.Mesh(cg, MAT.median);
      top.rotation.x = -PI / 2;
      top.position.set(c.x, h + 0.41, c.z);
      roadGroup.add(top);
      r.island = { x: c.x, z: c.z, r: ir, y: h + 0.41 };
    }
    // yaya geçitleri: kavşağa girmeden hemen önce (sanayi içinde yok)
    if (!r.inner) for (let i = 1; i < n; i++) {
      const a = nearJ[i - 1], b = nearJ[i];
      if (a === b) continue;
      const k = a ? i + 4 : i - 5;
      if (k < 0 || k >= n) continue;
      if (nearOtherRoad(r, k, 1)) continue;
      // aynı yolda arka arkaya iki yaya geçidi olmasın (14 m içinde tek geçit)
      if (cross.some((c) => c.r === r && Math.abs(r.pts[c.k].s - r.pts[k].s) < 14)) continue;
      cross.push({ r, k });
    }
  });
  cross.forEach(({ r, k }) => {
    const p = r.pts[k];
    for (let lat = -r.half + 0.7; lat <= r.half - 0.6; lat += 1.1) {
      const x = p.x + p.rx * lat, z = p.z + p.rz * lat;
      const g = new THREE.PlaneGeometry(0.55, 2.6);
      g.rotateX(-PI / 2);
      g.rotateY(Math.atan2(p.dx, p.dz));
      g.translate(x, groundAt(x, z) + ASPH_Y + 0.014, z);
      geos.line.push(g);
    }
  });
  // hastane önü: ambulans + hasta indirme cepleri (yola dik park yerleri)
  DRIVES.forEach((d) => {
    if (!d.bays) return;
    const nB = Math.floor((d.hw * 2) / 3.2);
    for (let k = 0; k <= nB; k++) {
      const s = -d.hw + 0.4 + k * ((d.hw * 2 - 0.8) / nB);
      for (let t = 0.3; t < Math.min(d.bays, d.L) - 0.2; t += 0.5) {
        const x = d.x0 + d.dx * t + d.lx * s, z = d.z0 + d.dz * t + d.lz * s;
        const pl = new THREE.PlaneGeometry(0.12, 0.5);
        pl.rotateX(-PI / 2);
        pl.rotateY(Math.atan2(d.dx, d.dz));
        pl.translate(x, groundAt(x, z) + ASPH_Y + 0.014, z);
        geos.line.push(pl);
      }
    }
  });
  const addMerged = (list, mat, name) => {
    if (!list.length) return;
    const idxd = list.filter((g) => g.index);
    const non = list.filter((g) => !g.index);
    for (const set of [idxd, non]) {
      if (!set.length) continue;
      const mg = mergeGeometries(set.map((g) => {
        const c = g.clone();
        if (!c.getAttribute('uv')) c.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(c.getAttribute('position').count * 2), 2));
        if (!c.getAttribute('normal')) c.computeVertexNormals();
        return c;
      }), false);
      const m = new THREE.Mesh(mg, mat);
      m.receiveShadow = true;
      m.name = name;
      roadGroup.add(m);
    }
  };
  addMerged(geos.curb, MAT.curb, 'refuj_bordur');
  addMerged(geos.line, MAT.line, 'cizgi');
  addMerged(geos.median, MAT.median, 'refuj');

  // 4) kıyı (kordon), rıhtım, deniz, oyunun kumsalı / marinası
  const coastKit = new Kit('kordon');
  kits.push(coastKit);
  buildKordon(roadGroup);
  const limanL = lots.find((l) => l.type === 'liman');
  {
    const X0 = BOUNDS.x0, X1 = BOUNDS.x1;
    coastKit.box(X1 - X0, 0.9, 3, M('#6b7078', 0.85), (X0 + X1) / 2, -0.7, BOUNDS.z1 + 1.5, { cast: false });
    coastKit.floor('kaldirim', X1 - X0, 3, (X0 + X1) / 2, BOUNDS.z1 + 1.5, 0.2);
    const q0 = limanL.x - limanL.w / 2 - 2, q1 = limanL.x + limanL.w / 2 + 2;
    for (let x = X0 + 1; x < X1; x += 2) {
      if (x > q0 && x < q1) continue;
      if ([-80, 28].some((g) => Math.abs(x - g) < 2.2)) continue;
      coastKit.item('korkuluk', x, BOUNDS.z1 + 2.8, 0, 0, { y: 0.2, solid: false });
    }
    coastKit.solid((X0 + q0) / 2, BOUNDS.z1 + 2.9, (q0 - X0) / 2, 0.2);
    coastKit.solid((q1 + X1) / 2, BOUNDS.z1 + 2.9, (X1 - q1) / 2, 0.2);
    for (let x = X0 + 10; x < X1; x += 16) if (x < q0 - 2 || x > q1 + 2) coastKit.item('streetlamp', x, BOUNDS.z1 + 2.2, 4, 0, { y: 0.2 });
    const q = new Kit('rihtim');
    kits.push(q);
    q.group.position.set(limanL.x, 0, BOUNDS.z1 + 9);
    A.buildQuay(q, { w: limanL.w + 6, d: 18 });
    A.cargoShip(q, -12, 15, 0, 38, 1);
    A.cargoShip(q, 22, 16, 0.05, 30, 4);
    fixShipContainers(q.group);
    // v239: liman işinin yükleme alanı (eski şehirdeki gibi rıhtımda sarı YÜKLEME cebi)
    if (game) paintBay(q, LIMAN_BAY.x - limanL.x, LIMAN_BAY.z - (BOUNDS.z1 + 9), 9, 7, '#e8b923', 'YÜKLEME', 0.17);
    root.add(q.group);
  }
  root.add(coastKit.group);
  const sea = new Kit('deniz');
  kits.push(sea);
  A.buildSea(sea, { x0: BOUNDS.x0 - 400, x1: BOUNDS.x1 + 400, z0: BOUNDS.z1 + 2, z1: BOUNDS.z1 + 420 });
  A.buildSea(sea, { x0: BOUNDS.x0 - 900, x1: BOUNDS.x0 - 6, z0: BOUNDS.z0 - 600, z1: BOUNDS.z1 + 2.01 });
  root.add(sea.group);
  try {
    buildCoast().forEach((k) => {
      kits.push(k);
      root.add(k.group);
      fixCoastPalms(k);
    });
  } catch (e) {
    console.warn('kıyı', e);
  }

  // 5) mekânlar (oyunun yapıcılarıyla) + dolgu binalar
  const venues = [];
  const R = rng(77);
  lots.forEach((l, n) => {
    const ry = rad(l.face);
    let host = null;
    let door = null;
    const custom = l.venue && (game ? l.type === 'konteyner' : OFFICE[l.type] || SHOPAPT[l.type] || l.type in NEWV);
    const vb = custom ? null : VENUE_BUILDERS[l.type];
    if (game && l.venue && vb) {
      // oyun: yer tutucu (patchCity mekânı kurar). Seyyar satıcılar bu kitin grubuna eklenir, patchCity taşır.
      const kit = new Kit(l.type);
      kits.push(kit);
      kit.group.position.set(l.x, l.pad, l.z);
      kit.group.rotation.y = ry;
      root.add(kit.group);
      l.kit = kit;
      l.afterVenue = (v) => {
        if (l.type === 'ev') fixEvYard(v.root, v.kits, l);
        if (l.type === 'liman') fixLimanContainers(v.root, v.kits);
        if (l.big && l.type === 'benzinlik') {
          const gone = new Set(stripBenzinlik(v.root));
          v.kits.forEach((k) => (k.solids = k.solids.filter((sd) => !gone.has(sd.o))));
          const pk = new Kit('benzinlik_pist');
          buildForecourt(pk, { w: l.w, d: l.d });
          v.root.add(pk.group);
          v.kits.push(pk);
        }
        trimOverflow(v.root, l);
      };
      l.host = kit.group;
      venues.push(l);
      plinth(root, l);
      return;
    }
    if (custom) {
      const kit = new Kit(l.type);
      kits.push(kit);
      kit.group.position.set(l.x, l.pad, l.z);
      kit.group.rotation.y = ry;
      try {
        if (OFFICE[l.type]) buildGlassOffice(kit, { w: l.w, d: l.d }, n + 11, OFFICE[l.type]);
        else if (SHOPAPT[l.type]) buildApartment(kit, { w: l.w, d: l.d }, 9000 + n, { floors: 4, shopList: SHOPAPT[l.type] });
        else if (l.type === 'shops2') buildStudioBlock(kit, { w: l.w, d: l.d }, ['resim', 'muzik'], STUDIO_NAMES); // tek katlı beyaz tuğla
        else if (l.type === 'konteyner') buildContainerYard(kit, { w: l.w, d: l.d });
        else NEWV[l.type](kit, { w: l.w, d: l.d });
      } catch (e) {
        console.warn('bina', l.type, e);
      }
      root.add(kit.group);
      host = kit.group;
      l.kit = kit;
    } else if (l.venue && vb) {
      try {
        const v = vb({ w: l.w, d: l.d });
        stripVenueInt(v);
        if (l.type === 'ev') fixEvYard(v.root, v.kits, l);
        if (l.type === 'liman') fixLimanContainers(v.root, v.kits);
        if (l.big && l.type === 'benzinlik') {
          // oyunun küçük kanopisi / pompaları yerine büyük pist (market binası oyunun)
          const gone = new Set(stripBenzinlik(v.root));
          v.kits.forEach((k) => (k.solids = k.solids.filter((sd) => !gone.has(sd.o))));
          const pk = new Kit('benzinlik_pist');
          buildForecourt(pk, { w: l.w, d: l.d });
          v.root.add(pk.group);
          v.kits.push(pk);
        }
        v.root.position.set(l.x, l.pad, l.z);
        v.root.rotation.y = ry;
        root.add(v.root);
        kits.push(...v.kits);
        host = v.root;
        door = v.door;
      } catch (e) {
        console.warn('mekân', l.type, e);
      }
    } else {
      const kit = new Kit(l.type);
      kits.push(kit);
      kit.group.position.set(l.x, l.pad, l.z);
      kit.group.rotation.y = ry;
      const lot = { w: l.w, d: l.d };
      const def = LOT_TYPES[l.type];
      l.kit = kit;
      try {
        if (l.venue && def) {
          const info = def.build(kit, lot) || {};
          door = info.door || null;
          if (l.type === 'otopark2') fixOtopark(kit, l);
          if (l.type === 'stadyum') buildStadiumShell(kit, lot); // v7: içi oyunun stadyumu, dışı yeni kabuk (v239: oyunda da)
          l.info = info;
          if (l.type === 'park') fixPark(kit, l);
        } else if (game && (SHOPAPT[l.type] || l.type === 'shops2')) {
          // oyun: görünüm dükkânları / stüdyolar oyunun dolgu binasının zemin katında (içleri, düğmeleri oyunun)
          B.buildFiller(kit, lot, singleSeed(1400 + n * 13), { tall: 1, shops: l.shops || SHOPAPT[l.type] });
        } else if (l.shops) {
          B.buildFiller(kit, lot, singleSeed(1400 + n * 13), { tall: 1, shops: l.shops });
        } else if (l.parklet) {
          buildParklet(kit, lot);
        } else if (l.picnic) {
          // denize (batı) dönük piknik alanı: dünya batı yönü → parselin yerel ekseni
          const a = (l.face * Math.PI) / 180;
          buildPicnic(kit, lot, [-Math.cos(a), -Math.sin(a)]);
        } else if (l.dist === 'tepe') {
          buildModernHouse(kit, lot, l.seed); // v6: sade-modern
        } else {
          // v4: gerçekçi apartman (sıva, doğrama, balkon, dükkân, çatı donanımı); kat sayısı semte göre,
          // taban alanıyla orantılı (ince uzun kule olmasın)
          const base = l.dist === 'sahil' ? 3 : l.road === 'bulvar' ? 6 : 4;
          const floors = Math.max(2, Math.min(base + Math.floor(R() * 3), Math.floor((Math.min(l.w, l.d) * 1.6) / 3.0)));
          buildApartment(kit, lot, l.seed % 100000, { floors, shops: l.dist !== 'sahil' || R() < 0.5, dist: l.dist });
        }
      } catch (e) {
        console.warn('parsel', l.type, e);
      }
      root.add(kit.group);
      host = kit.group;
    }
    // parselin arkasına / yanına taşan alçak döşemeler kaldırılır (önündeki teras / pist alanı kalır)
    if (host) trimOverflow(host, l);
    l.host = host;
    l.door = door;
    if (l.venue) venues.push(l);
    plinth(root, l);
    if (l.type === 'stadyum') stadiumStairs(root, l);
  });
  flushSkirts(root);

  // seyyar satıcılar
  VENDOR_SPOTS.forEach((v) => {
    const host = lots.find((l) => l.venue && l.type === v.lot);
    if (!host?.host) return;
    const k = new Kit(`vendor_${v.key}`);
    kits.push(k);
    k.group.position.set(Math.max(-host.w / 2 + 2, Math.min(host.w / 2 - 2, v.x)), 0, Math.min(host.d / 2 - 1.5, v.z));
    k.group.rotation.y = (v.r * PI) / 4;
    host.host.add(k.group);
    try {
      if (game) k.pool = () => null; // v239: yerdeki ışık lekesi eğimli meydanda ayrı bir kare gibi duruyordu (dondurmacı)
      B.buildVendor(k, v.key, VENUES[v.key], { compact: Boolean(v.compact), along: Boolean(v.along) });
      if (game) k.label(VENUES[v.key].name.toUpperCase(), 0, 4.2, 0, 'vendor');
    } catch (e) {
      console.warn('satıcı', e);
    }
  });

  // 6) sanayi sitesi: duvar, kapı, tabelalar, sanayi havası
  const san = new Kit('sanayi_sitesi');
  kits.push(san);
  root.add(san.group);
  buildSanayi(san, root);

  // 7) sokak donatıları (lamba, bank), meydan, hastane ambulansı, ağaçlar
  const street = new Kit('sokak');
  kits.push(street);
  root.add(street.group);
  streetProps(street, lots);
  buildWalkways(street);
  meydanDecor(street);
  hospitalExtras(root, lots);
  // otobüs durakları (hat 1)
  const stopG = new THREE.Group();
  stopG.name = 'duraklar';
  root.add(stopG);
  const stopSeats = [];
  const stopSolids = buildStops(stopG, groundAt, WALK_Y, ASPH_Y, stopSeats, (x, z) => DRIVES.some((d) => inDrive(d, x, z) != null)); // v243: cep girişlere boyanmaz
  const trees = new THREE.Group();
  trees.name = 'agaclar';
  root.add(trees);
  const treeSolids = [];
  scatterTrees(trees, treeSolids, lots);
  // v6: tüm saksılar gerçekçi; oyunun parlak çim zemini → çevredeki gerçekçi çim
  let ps = 1;
  root.updateMatrixWorld(true);
  const planters = [];
  root.traverse((o) => o.userData?.itemKey === 'planter' && planters.push(o));
  planters.forEach((o) => realPlanter(o, ps++));
  const cim = floorMat('cim');
  if (!MAT.lawn) MAT.lawn = new THREE.MeshStandardMaterial({ map: MAT.grass.map, roughness: 1, color: '#d4dabb' });
  root.traverse((o) => {
    if (o.isMesh && o.material === cim) o.material = MAT.lawn;
  });
  make3DSigns(root);
  return { root, kits, lots, venues, roads: RD, treeSolids, stopSolids, stopSeats };
}

// --- tabelalar 3B: zeminli tabela → kalın kutu (kasa) + arkasında da yazı; zeminsiz ışıklı harfler → kabartma
// (aynı yazı arkaya doğru katman katman, koyulaşarak). Oyunun tabela yapıcısı değişmez, kurulduktan sonra eklenir.
function make3DSigns(root) {
  const list = [];
  root.traverse((o) => o.isMesh && o.userData?.signW && o.geometry?.type === 'PlaneGeometry' && list.push(o));
  const back = new THREE.Vector3();
  const boxMats = new Map();
  list.forEach((o) => {
    const par = o.parent;
    if (!par) return;
    const { width: w, height: h } = o.geometry.parameters;
    const img = o.material.map?.image;
    let bg = null;
    try {
      const g = img.getContext('2d');
      const px = g.getImageData(Math.max(1, Math.round(img.width * 0.012)), Math.round(img.height / 2), 1, 1).data;
      if (px[3] > 200) bg = `rgb(${px[0]},${px[1]},${px[2]})`;
    } catch (e) {
      void e;
    }
    const at = (dz) => back.set(0, 0, -dz).applyQuaternion(o.quaternion).add(o.position);
    if (bg) {
      const D = Math.min(0.22, Math.max(0.1, h * 0.16));
      let bm = boxMats.get(bg);
      if (!bm) boxMats.set(bg, (bm = new THREE.MeshStandardMaterial({ color: new THREE.Color(bg).multiplyScalar(0.85), roughness: 0.5, metalness: 0.15 })));
      const box = new THREE.Mesh(new THREE.BoxGeometry(w * 0.985, h * 0.95, D), bm);
      box.position.copy(at(D / 2 + 0.004));
      box.quaternion.copy(o.quaternion);
      box.castShadow = true;
      par.add(box);
      const bk = new THREE.Mesh(o.geometry, o.material); // arkası da okunsun (direkli tabelalar)
      bk.position.copy(at(D + 0.008));
      bk.quaternion.copy(o.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI));
      bk.renderOrder = o.renderOrder;
      par.add(bk);
    } else {
      const lm = o.material.clone();
      lm.color = new THREE.Color('#4a4a4a');
      lm.transparent = false;
      lm.alphaTest = 0.45;
      lm.depthWrite = true;
      const n = 4, step = Math.min(0.025, h * 0.03);
      for (let k = 1; k <= n; k++) {
        const L = new THREE.Mesh(o.geometry, lm);
        L.position.copy(at(k * step));
        L.quaternion.copy(o.quaternion);
        par.add(L);
      }
    }
  });
}

// --- birleşik yol yüzeyi ------------------------------------------------------------------------
// Her 1 m'lik hücre iki üçgene bölünür; üçgen asfalt (FA < 0) ve kaldırım (FS < 0, FA > 0) alanlarıyla kırpılır.
// Komşu hücreler aynı kenar noktalarını paylaşır → dikişsiz, üst üste binmeyen tek yüzey. Bordür yüzleri
// alanların sıfır çizgisinden çıkar (asfalt ↔ kaldırım: 15 cm bordür; kaldırımın dış kenarı: araziye iner).
function buildRoadSurface(group, game = false) {
  const W = GRID.W;
  const arep = MAT.asfalt.userData.rep || floorRep('asfalt'), srep = MAT.kaldirim.userData.rep || floorRep('kaldirim');
  // v239: köşeler paylaşılır (aynı nokta tek köşe — ekran kartı belleği ~⅓); yolun derin içi 2 m'lik karelerle
  const A = { p: [], u: [], i: [], m: new Map() }, Sw = { p: [], u: [], i: [], m: new Map() }, C = { p: [] };
  const vtx = (T, x, z, y, rep) => {
    const key = (Math.round(x * 256) + 70000) * 131072 + Math.round(z * 256) + 70000;
    let n = T.m.get(key);
    if (n == null) {
      n = T.p.length / 3;
      T.m.set(key, n);
      T.p.push(x, groundAt(x, z) + y, z);
      T.u.push(x / rep, z / rep);
    }
    T.i.push(n);
  };
  const lerpV = (P, Q, t, tag) => ({ x: P.x + (Q.x - P.x) * t, z: P.z + (Q.z - P.z) * t, a: P.a + (Q.a - P.a) * t, s: P.s + (Q.s - P.s) * t, tag });
  const clip = (poly, key, sign, tag) => {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const P = poly[i], Q = poly[(i + 1) % poly.length];
      const fp = sign * P[key], fq = sign * Q[key];
      if (fp <= 0) out.push(P);
      if ((fp <= 0) !== (fq <= 0)) out.push(lerpV(P, Q, fp / (fp - fq), tag));
    }
    return out;
  };
  const pushTri = (T, a, b, c, y, rep) => {
    const cy = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
    if (Math.abs(cy) < 1e-7) return;
    const L = cy > 0 ? [a, b, c] : [a, c, b];
    for (const v of L) vtx(T, v.x, v.z, y, rep);
  };
  const quad = (x0, z0, y0a, y0b, x1, z1, y1a, y1b) => {
    C.p.push(x0, y0a, z0, x1, y1a, z1, x1, y1b, z1, x0, y0a, z0, x1, y1b, z1, x0, y0b, z0);
  };
  const outward = (P, Q, field) => {
    let nx = Q.z - P.z, nz = -(Q.x - P.x);
    const l = Math.hypot(nx, nz) || 1;
    nx /= l;
    nz /= l;
    const mx = (P.x + Q.x) / 2, mz = (P.z + Q.z) / 2;
    if (field(mx + nx * 0.3, mz + nz * 0.3) < field(mx - nx * 0.3, mz - nz * 0.3)) {
      nx = -nx;
      nz = -nz;
    }
    return [nx, nz];
  };
  const edges = (poly, tag, fn) => {
    for (let i = 0; i < poly.length; i++) {
      const P = poly[i], Q = poly[(i + 1) % poly.length];
      if (P.tag === tag && Q.tag === tag && Math.hypot(P.x - Q.x, P.z - Q.z) > 1e-4) fn(P, Q);
    }
  };
  const done = new Uint8Array(W * GRID.H);
  if (game) {
    // yolun derin içi (3×3 köşenin hepsi asfaltın en az 0,4 m içinde): 2 m'lik kare, iki üçgen
    const isDeep = (i, j) => {
      if (i < 0 || j < 0 || i + 2 >= W || j + 2 >= GRID.H) return false;
      if (GRID.x0 + i * GRID.res >= BOUNDS.x1 + 0.5) return false;
      for (let dj = 0; dj <= 2; dj++) for (let di = 0; di <= 2; di++) if (FA[(j + dj) * W + i + di] > -0.4) return false;
      return true;
    };
    for (let j = 0; j + 2 < GRID.H; j += 2) for (let i = 0; i + 2 < W; i += 2) {
      if (!isDeep(i, j)) continue;
      const x0 = GRID.x0 + i * GRID.res, z0 = GRID.z0 + j * GRID.res;
      const P = (x, z) => ({ x, z });
      // v239: komşusu 1 m'lik hücre olan kenarda orta nokta da köşe olur (T-birleşimi → asfaltta ince yarık /
      // pırıltı vardı). Komşuların hepsi derinse iki üçgen, değilse merkezden yelpaze.
      const nS = !isDeep(i, j - 2), nE = !isDeep(i + 2, j), nN = !isDeep(i, j + 2), nW = !isDeep(i - 2, j);
      if (!nS && !nE && !nN && !nW) {
        pushTri(A, P(x0, z0), P(x0 + 2, z0), P(x0 + 2, z0 + 2), ASPH_Y, arep);
        pushTri(A, P(x0, z0), P(x0 + 2, z0 + 2), P(x0, z0 + 2), ASPH_Y, arep);
      } else {
        const ring = [P(x0, z0)];
        if (nS) ring.push(P(x0 + 1, z0));
        ring.push(P(x0 + 2, z0));
        if (nE) ring.push(P(x0 + 2, z0 + 1));
        ring.push(P(x0 + 2, z0 + 2));
        if (nN) ring.push(P(x0 + 1, z0 + 2));
        ring.push(P(x0, z0 + 2));
        if (nW) ring.push(P(x0, z0 + 1));
        const c = P(x0 + 1, z0 + 1);
        for (let n = 0; n < ring.length; n++) pushTri(A, c, ring[n], ring[(n + 1) % ring.length], ASPH_Y, arep);
      }
      done[j * W + i] = done[j * W + i + 1] = done[(j + 1) * W + i] = done[(j + 1) * W + i + 1] = 1;
    }
  }
  for (let j = 0; j < GRID.H - 1; j++) for (let i = 0; i < W - 1; i++) {
    const k = j * W + i;
    if (done[k]) continue;
    const ks = [k, k + 1, k + W + 1, k + W];
    let mn = Infinity;
    for (const q of ks) mn = Math.min(mn, FA[q], FS[q]);
    if (mn > 0.05) continue;
    const x0 = GRID.x0 + i * GRID.res, z0 = GRID.z0 + j * GRID.res, x1 = x0 + GRID.res, z1 = z0 + GRID.res;
    if (game && x0 >= BOUNDS.x1 + 0.5) continue; // v239: otoyol ağzının ötesi oyunun otoyolu
    const c = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z], n) => ({ x, z, a: FA[ks[n]], s: FS[ks[n]], tag: null }));
    for (const tri of [[c[0], c[1], c[2]], [c[0], c[2], c[3]]]) {
      // asfalt
      const pa = clip(tri, 'a', 1, 'A');
      if (pa.length >= 3) {
        for (let n = 1; n < pa.length - 1; n++) pushTri(A, pa[0], pa[n], pa[n + 1], ASPH_Y, arep);
        // kaldırımsız asfalt kenarı (araç girişi, otoyol banketi): araziye inen kısa etek
        edges(pa, 'A', (P, Q) => {
          const [nx, nz] = outward(P, Q, fieldA);
          const mx = (P.x + Q.x) / 2 + nx * 0.35, mz = (P.z + Q.z) / 2 + nz * 0.35;
          if (fieldS(mx, mz) < 0) return; // kaldırım tarafı: bordür aşağıda
          const gP = groundAt(P.x, P.z), gQ = groundAt(Q.x, Q.z);
          const oP = groundAt(P.x + nx * 0.8, P.z + nz * 0.8), oQ = groundAt(Q.x + nx * 0.8, Q.z + nz * 0.8);
          quad(P.x, P.z, gP + ASPH_Y, Math.min(gP, oP) - 0.35, Q.x, Q.z, gQ + ASPH_Y, Math.min(gQ, oQ) - 0.35);
        });
      }
      // kaldırım
      const ps = clip(clip(tri, 's', 1, 'S'), 'a', -1, 'A');
      if (ps.length >= 3) {
        for (let n = 1; n < ps.length - 1; n++) pushTri(Sw, ps[0], ps[n], ps[n + 1], WALK_Y, srep);
        edges(ps, 'A', (P, Q) => {
          const gP = groundAt(P.x, P.z), gQ = groundAt(Q.x, Q.z);
          quad(P.x, P.z, gP + WALK_Y, gP + ASPH_Y - 0.01, Q.x, Q.z, gQ + WALK_Y, gQ + ASPH_Y - 0.01);
        });
        edges(ps, 'S', (P, Q) => {
          const [nx, nz] = outward(P, Q, fieldS);
          const gP = groundAt(P.x, P.z), gQ = groundAt(Q.x, Q.z);
          const oP = groundAt(P.x + nx * 0.8, P.z + nz * 0.8), oQ = groundAt(Q.x + nx * 0.8, Q.z + nz * 0.8);
          quad(P.x, P.z, gP + WALK_Y, Math.min(gP, oP) - 0.35, Q.x, Q.z, gQ + WALK_Y, Math.min(gQ, oQ) - 0.35);
        });
      }
    }
  }
  const mk = (T, mat, name, uv = true) => {
    if (!T.p.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(T.p, 3));
    if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(T.u, 2));
    if (T.i) g.setIndex(T.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(T.i, 1) : new THREE.Uint16BufferAttribute(T.i, 1));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    m.name = name;
    m.matrixAutoUpdate = false;
    group.add(m);
  };
  mk(A, MAT.asfalt, 'asfalt');
  mk(Sw, MAT.kaldirim, 'kaldirim');
  if (!MAT.curbD) {
    MAT.curbD = MAT.curb.clone();
    MAT.curbD.side = THREE.DoubleSide;
  }
  C.u = new Array((C.p.length / 3) * 2).fill(0);
  mk(C, MAT.curbD, 'bordur');
}

// --- arazi kareleri (v239) ----------------------------------------------------------------------------
const TILE = 64; // v239: arazi kareleri 64 m (yüzey çizimi az parçalı; uzaktaki kare yine çizilmez)
function terrainH(x, z) {
  let y = groundAt(x, z) - 0.03;
  const i = Math.round(x - GRID.x0), j = Math.round(z - GRID.z0);
  if (i >= 0 && j >= 0 && i < GRID.W && j < GRID.H) {
    const k = j * GRID.W + i;
    if (FS[k] < 0.05 || FA[k] < 0.05) y -= 0.3;
  }
  y -= lipDrop(x, z); // v242: kenardan taşan şerit dış arazinin altına iner (gridCore › cityLipH)
  if (x < BOUNDS.x0 - 1 || z > BOUNDS.z1 + 1) y = -3;
  return y;
}
const gridIdx = (x, z) => {
  const i = Math.round(x - GRID.x0), j = Math.round(z - GRID.z0);
  return i >= 0 && j >= 0 && i < GRID.W && j < GRID.H ? j * GRID.W + i : -1;
};
function buildTerrainTiles(root, step) {
  const rep = 5; // çim dokusu 5 m'de tekrar
  const mat = terrainMaterial(rep);
  const covered = (x, z) => {
    const k = gridIdx(x, z);
    return k >= 0 && Math.min(FA[k], FS[k]) < -0.6;
  };
  const tx0 = Math.floor(GRID.x0 / TILE), tx1 = Math.floor((GRID.x1 - 0.001) / TILE);
  const tz0 = Math.floor(GRID.z0 / TILE), tz1 = Math.floor((GRID.z1 - 0.001) / TILE);
  for (let ti = tx0; ti <= tx1; ti++) for (let tj = tz0; tj <= tz1; tj++) {
    const x0 = Math.max(GRID.x0, ti * TILE), x1 = Math.min(GRID.x1, (ti + 1) * TILE);
    const z0 = Math.max(GRID.z0, tj * TILE), z1 = Math.min(GRID.z1, (tj + 1) * TILE);
    const nx = Math.round((x1 - x0) / step) + 1, nz = Math.round((z1 - z0) / step) + 1;
    if (nx < 2 || nz < 2) continue;
    // önce hangi hücreler çizilecek
    const cells = [];
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const xa = x0 + i * step, za = z0 + j * step;
      if (xa < BOUNDS.x0 - 2 || za > BOUNDS.z1 + 1) continue;
      // v239 (oyun): şehrin dışı oyunun kendi arazisi (kenara oturur) — organik arazi sınırda biter
      if (step > 1 && (xa >= BOUNDS.x1 + 3 || za + step <= BOUNDS.z0 - 3)) continue;
      if (covered(xa, za) && covered(xa + step, za) && covered(xa, za + step) && covered(xa + step, za + step)) continue;
      cells.push(j * nx + i);
    }
    if (!cells.length) continue;
    const used = new Int32Array(nx * nz).fill(-1);
    const vlist = [];
    const vid = (k) => {
      if (used[k] < 0) {
        used[k] = vlist.length;
        vlist.push(k);
      }
      return used[k];
    };
    const idx = [];
    for (const c of cells) {
      const a = vid(c), b = vid(c + 1), cc = vid(c + nx), d = vid(c + nx + 1);
      idx.push(a, cc, b, b, cc, d);
    }
    const n = vlist.length;
    const ox = (ti + 0.5) * TILE, oz = (tj + 0.5) * TILE;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2), pave = new Float32Array(n * 2);
    vlist.forEach((k, q) => {
      const i = k % nx, j = (k / nx) | 0;
      const x = x0 + i * step, z = z0 + j * step;
      const y = terrainH(x, z);
      pos[q * 3] = x - ox;
      pos[q * 3 + 1] = y;
      pos[q * 3 + 2] = z - oz;
      const hx = terrainH(x + step, z) - terrainH(x - step, z), hz = terrainH(x, z + step) - terrainH(x, z - step);
      const L = Math.hypot(hx, 2 * step, hz);
      nor[q * 3] = -hx / L;
      nor[q * 3 + 1] = (2 * step) / L;
      nor[q * 3 + 2] = -hz / L;
      uv[q * 2] = x / rep;
      uv[q * 2 + 1] = z / rep;
      const n1 = Math.sin(x * 0.045 + Math.cos(z * 0.031) * 2) * 0.5 + Math.sin(z * 0.052 - x * 0.013) * 0.5;
      const n2 = Math.sin(x * 0.17 + z * 0.11) * 0.5;
      const dry = Math.max(0, n1) * 0.35 + (CITY(x, z) ? 0.1 : 0);
      col[q * 3] = 1 + dry * 0.35 + n2 * 0.05;
      col[q * 3 + 1] = 1 + dry * 0.12 + n2 * 0.06;
      col[q * 3 + 2] = 0.95 - dry * 0.1;
      const gk = gridIdx(x, z);
      pave[q * 2] = gk >= 0 ? PV[gk] : 0;
      pave[q * 2 + 1] = gk >= 0 ? BT[gk] : 0;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('pave', new THREE.BufferAttribute(pave, 2));
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.position.set(ox, 0, oz);
    m.receiveShadow = true;
    m.name = `arazi_${ti},${tj}`;
    m.userData.orgTile = true;
    m.userData.farSkip = true;
    m.userData.orgCell = `${ti},${tj}`;
    root.add(m);
  }
}

// çim + taş döşeme + beton, köşe ağırlığıyla yumuşak karışım (tek malzeme)
function terrainMaterial(rep) {
  const m = MAT.grass.clone();
  const kTex = floorMat('kaldirim').map.clone();
  kTex.wrapS = kTex.wrapT = THREE.RepeatWrapping;
  kTex.needsUpdate = true;
  const bTex = (floorMat('beton').map || kTex).clone();
  bTex.wrapS = bTex.wrapT = THREE.RepeatWrapping;
  bTex.needsUpdate = true;
  const kr = rep / floorRep('kaldirim'), br = rep / floorRep('beton');
  m.onBeforeCompile = (sh) => {
    sh.uniforms.paveMap = { value: kTex };
    sh.uniforms.betonMap = { value: bTex };
    sh.uniforms.reps = { value: new THREE.Vector2(kr, br) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 pave;\nvarying vec2 vPave;\nvarying vec2 vUvT;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvPave = pave;\nvUvT = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D paveMap;\nuniform sampler2D betonMap;\nuniform vec2 reps;\nvarying vec2 vPave;\nvarying vec2 vUvT;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 pv = texture2D(paveMap, vUvT * reps.x).rgb;
        vec3 bt = texture2D(betonMap, vUvT * reps.y).rgb * 0.92;
        float wp = smoothstep(0.42, 0.58, vPave.x); // v239: keskin kenar (yarı karışım kum gibi görünüyordu)
        float wb = smoothstep(0.2, 0.6, vPave.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, pv, wp);
        diffuseColor.rgb = mix(diffuseColor.rgb, bt, wb);`);
  };
  m.customProgramCacheKey = () => 'arazi_karisim';
  return m;
}
function nearPaved(x, z, lots) {
  // döşeme: parsellerin ve yolların hemen çevresi (6 m) — uzak boşluklar çim kalır
  for (const o of nearRoads(x, z, 14)) if (o.d < RD[o.ri].outer + 4) return true;
  for (const l of lots) if (Math.abs(l.x - x) < 40 && Math.abs(l.z - z) < 40 && lotSD(l, x, z) < 3.5) return true;
  return false;
}

// parselin dışına (arka / yan) taşan alçak döşemeleri kaldır
function trimOverflow(host, l) {
  host.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(host.matrixWorld).invert();
  const box = new THREE.Box3();
  const victims = [];
  host.traverse((o) => {
    if (!o.isMesh) return;
    // parselin kendi ekseninde kutu (dünya AABB'sinden geri dönmek, açılı parsellerde kutuyu şişirip zemini siliyordu)
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    box.copy(o.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const low = box.max.y < 0.6;
    if (!low) return;
    if (box.min.z < -l.d / 2 - 1.2 || box.min.x < -l.w / 2 - 2.5 || box.max.x > l.w / 2 + 2.5) victims.push(o);
  });
  victims.forEach((o) => o.parent && o.parent.remove(o));
}

// --- parsel kaidesi: zemin parselin kenarında aşağıda kalıyorsa (yamaç) taş etek — havada duran döşeme olmaz.
// İstinat duvarı YOK: arazi parselin kenarına kadar yumuşak şevle iner / çıkar (computeGrid).
const SKIRT = [];
function plinth(root, l) {
  const c = lotCorners(l);
  const top = l.pad + 0.13;
  for (let e = 0; e < 4; e++) {
    const a = c[e], b = c[(e + 1) % 4];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const ox = (a[0] + b[0]) / 2 - l.x, oz = (a[1] + b[1]) / 2 - l.z;
    const ol = Math.hypot(ox, oz) || 1;
    const nx = ox / ol, nz = oz / ol;
    const m = Math.max(2, Math.ceil(len / 1));
    let prev = null;
    for (let k = 0; k <= m; k++) {
      const t = k / m;
      const x = a[0] + (b[0] - a[0]) * t + nx * 0.02, z = a[1] + (b[1] - a[1]) * t + nz * 0.02;
      // dışarıdaki en alçak zemin (yol kaldırımı / yamaç)
      const g = Math.min(groundAt(x + nx * 0.5, z + nz * 0.5), groundAt(x + nx * 1.2, z + nz * 1.2));
      const cur = { x, z, bot: Math.min(g, top) - 0.25, need: top - g > 0.08 };
      if (prev && (prev.need || cur.need)) SKIRT.push(prev.x, top, prev.z, cur.x, top, cur.z, cur.x, cur.bot, cur.z, prev.x, top, prev.z, cur.x, cur.bot, cur.z, prev.x, prev.bot, prev.z);
      prev = cur;
    }
  }
  void root;
}
function flushSkirts(root) {
  if (!SKIRT.length) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(SKIRT, 3));
  const uv = [];
  for (let i = 0; i < SKIRT.length; i += 3) uv.push((SKIRT[i] + SKIRT[i + 2]) / 2.5, SKIRT[i + 1] / 2.5);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const mat = MAT.stone.clone();
  mat.side = THREE.DoubleSide;
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true;
  m.name = 'kaide';
  root.add(m);
  SKIRT.length = 0;
}

// --- kordon (sahil yolu ile deniz arası yürüyüş yolu) -----------------------------------------
function buildKordon(group) {
  const r = RD.find((q) => q.id === 'cevre');
  const pos = [], idx = [], uv = [];
  let vi = 0, open = false;
  const krep = MAT.kaldirim.userData.rep || floorRep('kaldirim');
  r.pts.forEach((p, i) => {
    const ox = p.x + p.rx * r.outer, oz = p.z + p.rz * r.outer;
    const ix = p.x - p.rx * r.outer, iz = p.z - p.rz * r.outer;
    const dO = Math.min(ox - BOUNDS.x0, BOUNDS.z1 - oz), dI = Math.min(ix - BOUNDS.x0, BOUNDS.z1 - iz);
    const [ex, ez] = dO < dI ? [ox, oz] : [ix, iz];
    const west = ex - BOUNDS.x0 < 16, south = BOUNDS.z1 - ez < 12;
    if (!west && !south) {
      open = false;
      return;
    }
    let tx = ex, tz = ez;
    if (west && (!south || ex - BOUNDS.x0 < BOUNDS.z1 - ez)) tx = BOUNDS.x0;
    else tz = BOUNDS.z1;
    const y = r.h[i] + 0.17;
    pos.push(ex, y, ez, tx, y - 0.02, tz);
    uv.push(ex / krep, ez / krep, tx / krep, tz / krep);
    if (open) idx.push(vi - 2, vi - 1, vi, vi - 1, vi + 1, vi);
    open = true;
    vi += 2;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, MAT.kaldirim.clone());
  m.material.side = THREE.DoubleSide;
  m.receiveShadow = true;
  group.add(m);
}

// --- OTO SANAYİ SİTESİ: oyundaki gibi düz iç cadde + iki kemerli kapı (batı GİRİŞ, doğu ÇIKIŞ) -------------
function buildSanayi(k, root) {
  const { x0, x1, z0, z1, gateZ, gateW } = SANAYI;
  const WH = 2.8;
  const seg = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(len / 4));
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      const px = ax + (bx - ax) * (t0 + t1) / 2, pz = az + (bz - az) * (t0 + t1) / 2;
      const L = len / n;
      const ry = Math.atan2(bx - ax, bz - az) + PI / 2;
      // iki yandaki zeminin alçağından başla (yamaçta boşluk kalmasın), üstü site zemininden 2,8 m
      const nxn = Math.cos(ry), nzn = -Math.sin(ry);
      const gy = Math.min(groundAt(px + nxn * 0.8, pz + nzn * 0.8), groundAt(px - nxn * 0.8, pz - nzn * 0.8), sanH(px));
      const H = sanH(px);
      const yb = gy - 0.6;
      const hh = H + WH - yb;
      const m = new THREE.Mesh(new THREE.BoxGeometry(L + 0.02, hh, 0.45), MAT.sanWall);
      const uv = m.geometry.getAttribute('uv');
      for (let q = 0; q < uv.count; q++) uv.setXY(q, uv.getX(q) * (L / 3), uv.getY(q) * (hh / 3));
      m.position.set(px, yb + hh / 2, pz);
      m.rotation.y = ry;
      m.castShadow = true;
      m.receiveShadow = true;
      k.group.add(m);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(L + 0.02, 0.18, 0.55), i % 2 ? M('#1d1f24', 0.6) : M('#e8b923', 0.6));
      cap.position.set(px, H + WH + 0.09, pz);
      cap.rotation.y = ry;
      k.group.add(cap);
      k.solid(px, pz, L / 2 + 0.05, 0.3, ry);
    }
  };
  // kuzey + güney duvarı kesintisiz (arkalarında yol yok); batı / doğu duvarında cadde kadar kapı
  seg(x0, z0, x1, z0);
  // güneybatı köşesi pahlı (Spor Cd. → Arena Sk. dönüşünde otobüs / tır köşeye sürtmesin)
  const CH = 3.5;
  seg(x1, z1, x0 + CH, z1);
  seg(x0 + CH, z1, x0, z1 - CH);
  seg(x0, z1 - CH, x0, gateZ + gateW);
  seg(x0, gateZ - gateW, x0, z0);
  seg(x1, z0, x1, gateZ - gateW);
  seg(x1, gateZ + gateW, x1, z1);
  // kemer (oyundaki "SANAYİ SİTESİ" kemeri gibi): iki ayak + üst kiriş + iki yüzlü tabela
  const arch = (x, out, inner, outSub, inSub) => {
    const H = sanH(x);
    const so = x < (x0 + x1) / 2 ? -1 : 1; // dış yüz yönü (batı kapısı → -x)
    for (const sz of [-1, 1]) {
      k.box(1.1, 7.0, 1.1, M('#2a2d33', 0.5, 0.4), x, H - 0.5, gateZ + sz * (gateW + 0.15));
      k.box(1.25, 0.3, 1.25, M('#e8b923', 0.5), x, H + 6.5, gateZ + sz * (gateW + 0.15));
      k.solid(x, gateZ + sz * (gateW + 0.15), 0.6, 0.6);
    }
    k.box(0.7, 1.7, gateW * 2 + 2.4, M('#14161b', 0.5, 0.3), x, H + 5.0, gateZ);
    const ry = so < 0 ? -PI / 2 : PI / 2;
    k.sign(`san_kapi_${x}_o`, out, 0.95, x + so * 0.37, H + 6.15, gateZ, ry, { color: '#ffd23f', font: '900 110px Arial, sans-serif', glow: '#ffb000', li: 4, ld: 10 });
    k.sign(`san_kapi_${x}_o2`, outSub, 0.48, x + so * 0.37, H + 5.3, gateZ, ry, { color: '#ffffff', font: '900 90px Arial, sans-serif', light: false });
    k.sign(`san_kapi_${x}_i`, inner, 0.75, x - so * 0.37, H + 6.0, gateZ, -ry, { color: '#ffffff', font: '900 100px Arial, sans-serif', light: false });
    k.sign(`san_kapi_${x}_i2`, inSub, 0.42, x - so * 0.37, H + 5.3, gateZ, -ry, { color: '#ffd23f', font: '900 90px Arial, sans-serif', light: false });
  };
  arch(x0, 'NEON OTO SANAYİ SİTESİ', 'OTO SANAYİ SİTESİ', 'GİRİŞ ▸', '◂ ÇIKIŞ DOĞU KAPISINDAN');
  arch(x1, 'NEON OTO SANAYİ SİTESİ', 'ÇIKIŞ', 'ÇIKIŞ · GİRİLMEZ', 'DOĞU ÇEVRE YOLU ▸');
  // giriş kapısında bekçi kulübesi + kalkık bariyer (yolun dışında, kaldırım kenarında)
  {
    const H = sanH(x0);
    const bx = x0 + 3.2, bz = gateZ - gateW + 1.0;
    k.box(2.2, 2.6, 1.6, M('#d9d6cf', 0.8), bx, H, bz - 0.9);
    k.box(2.4, 0.2, 1.8, M('#c8141e', 0.6), bx, H + 2.6, bz - 0.9);
    k.box(1.4, 0.9, 0.06, M('#2c3a46', 0.2, 0.4), bx, H + 1.2, bz - 0.06);
    k.solid(bx, bz - 0.9, 1.1, 0.8);
    k.box(0.35, 1.1, 0.35, M('#e8b923', 0.5), x0 + 1.2, H, gateZ - 4.7);
    const arm = k.box(0.14, 6.2, 0.14, M('#ffffff', 0.5), x0 + 1.2, H + 1.1, gateZ - 4.7);
    arm.rotation.x = -0.1;
    k.solid(x0 + 1.2, gateZ - 4.7, 0.2, 0.2);
  }
  // dışarıda yön tabelaları (Arena Sokağı'nda, kaldırımda)
  for (const [z, txt] of [[gateZ - 15, 'OTO SANAYİ GİRİŞİ'], [gateZ + 15, 'OTO SANAYİ GİRİŞİ']]) {
    const x = x0 - 1.0;
    const gy = groundAt(x, z) + WALK_Y;
    k.box(0.12, 3.2, 0.12, M('#5a5f68', 0.5, 0.5), x, gy, z);
    k.sign(`san_yon${z}`, txt, 0.55, x - 0.08, gy + 3.0, z, -PI / 2, { color: '#ffffff', bg: '#1d4f9a', font: '900 90px Arial, sans-serif', light: false });
    k.solid(x, z, 0.12, 0.12);
  }
  // içerisi: lastik yığınları, variller, paletler, forklift (parsellerin arasında, caddede değil)
  const R = rng(515);
  const spots = [[108, -80], [108, -74], [145.5, -80], [145.5, -72], [188, -80], [188, -74], [148, -64.5]];
  spots.forEach(([x, z], i) => {
    const pick = ['tires', 'barrel', 'pallets', 'tires', 'crates', 'barrel', 'forklift'][i];
    k.item(pick, x, z, R() * 8, 0, { y: sanH(x) + 0.12 });
  });
  for (let i = 0; i < 7; i++) {
    const x = x0 + 10 + R() * (x1 - x0 - 20), z = gateZ + (R() - 0.5) * 6;
    const st = new THREE.Mesh(new THREE.CircleGeometry(0.5 + R() * 0.8, 16), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.12, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    st.rotation.x = -PI / 2;
    st.scale.y = 0.6 + R() * 0.5;
    st.position.set(x, groundAt(x, z) + ASPH_Y + 0.03, z);
    k.group.add(st);
  }
  void root;
}

// --- stadyum kapılarının önü: kaldırımdan kapıya merdiven (kapı zemini kaldırımdan yüksekse) ----------------
function stadiumStairs(root, l) {
  const so = SIDE_OVER.stadyum || 0;
  const mat = MAT.stone, rail = M('#9aa0a8', 0.4, 0.7);
  // dört yanın ortası (stadyumun kapıları); yön: dışarı
  const a = (l.face * Math.PI) / 180, fx = Math.sin(a), fz = Math.cos(a), rx = fz, rz = -fx;
  const sides = [[fx, fz, l.d / 2], [-fx, -fz, l.d / 2], [rx, rz, l.w / 2], [-rx, -rz, l.w / 2]];
  sides.forEach(([ox, oz, half]) => {
    const ex = l.x + ox * half, ez = l.z + oz * half; // parselin kenarı
    // dışarı doğru kaldırımın başladığı yer
    let t = 0;
    for (; t < 12; t += 0.1) if (fieldS(ex + ox * t, ez + oz * t) < 0) break;
    if (t >= 12) return;
    const sx = ex + ox * t, sz = ez + oz * t;
    const y0 = groundAt(sx + ox * 0.3, sz + oz * 0.3) + WALK_Y, y1 = l.pad + 0.13;
    if (y1 - y0 < 0.25 || t < 0.3) return; // aynı seviyede: merdivene gerek yok
    const gap = t; // kenar ↔ kaldırım
    const n = Math.max(2, Math.round((y1 - y0) / 0.17));
    const run = Math.min(0.45, gap / n);
    const st = buildStairs(root, mat, rail, { x: sx, z: sz, dx: -ox, dz: -oz, width: 6.4, y0, y1, run }); // kapı açıklığı 7,2 m
    STAIRS.push(st);
    void so;
  });
}

// --- park: oyunun küçük ağaçları yerine şehirdeki gibi büyük ağaçlar; park yolunun girişi açık ------------------
function fixPark(kit, l) {
  const R = rng(4321);
  const gone = [];
  const trees = [];
  kit.group.updateMatrixWorld(true);
  kit.group.traverse((o) => {
    const k = o.userData?.itemKey;
    if (k === 'tree' || k === 'palm') {
      trees.push({ x: o.position.x, z: o.position.z, k });
      gone.push(o);
    }
  });
  // park yolunun parka girdiği yer (parselin yerel koordinatında): o hizadaki saksı / çalı / ağaç kalkar
  const walk = WALKWAYS.find((w) => w.endLot === 'park');
  let wl = null;
  if (walk) {
    const inv = new THREE.Matrix4().copy(kit.group.matrixWorld).invert();
    const p0 = new THREE.Vector3((walk.x0 + walk.x1) / 2, 0, walk.z1).applyMatrix4(inv);
    wl = { x: p0.x, z: p0.z, hw: (walk.x1 - walk.x0) / 2 + 0.8 };
    kit.group.traverse((o) => {
      const k = o.userData?.itemKey;
      if ((k === 'planter' || k === 'plantb' || k === 'copkutusu') && Math.abs(o.position.x - wl.x) < wl.hw + 0.6 && Math.abs(o.position.z - wl.z) < 4) gone.push(o);
    });
  }
  const set = new Set(gone);
  gone.forEach((o) => o.parent && o.parent.remove(o));
  kit.solids = kit.solids.filter((sd) => !set.has(sd.o));
  // havuz suyu: gerçekçi (dalgacıklı, gök yansımalı)
  const wm = waterMaterial();
  kit.group.traverse((o) => {
    const c = o.isMesh && o.material && !Array.isArray(o.material) && o.material.color;
    if (!c) return;
    if (c.b > 0.45 && c.b > c.r + 0.25 && c.g > c.r) {
      const bb = new THREE.Box3().setFromObject(o);
      if (bb.max.y - bb.min.y < 0.6 && bb.max.x - bb.min.x > 3) o.material = wm;
    }
  });
  trees.forEach((t) => {
    if (wl && Math.abs(t.x - wl.x) < wl.hw + 1.5 && Math.abs(t.z - wl.z) < 5) return;
    const tr = makeTree2(t.k === 'palm' ? 'palm' : R() < 0.6 ? 'cinar' : 'cam', R, t.k === 'palm' ? 1.3 + R() * 0.25 : 1.15 + R() * 0.35);
    tr.g.position.set(t.x, 0.14, t.z);
    tr.g.rotation.y = R() * PI * 2;
    kit.group.add(tr.g);
    kit.solid(t.x, t.z, 0.45, 0.45);
  });
}

// --- v6: konteyner sahası (tek tip 20 ft konteyner yığınları + portal vinç + tabela) ------------------------
function buildContainerYard(kit, lot) {
  const { w, d } = lot;
  kit.floor('beton', w, d, 0, 0, 0.15);
  const R = rng4(77);
  let c = 0;
  for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
    const x = -w / 2 + 4.0 + col * 7.0, z = -d / 2 + 3 + row * 3.2;
    const h = 1 + ((row * 3 + col) % 3);
    for (let k = 0; k < h; k++) container(kit.group, x, 0.15 + k * CONT.H, z, 0, CONT_COLORS[c++ % CONT_COLORS.length]);
    kit.solid(x, z, CONT.L / 2, CONT.W / 2);
    kit.blocker(CONT.L, h * CONT.H, CONT.W, x, 0.15, z);
  }
  // portal vinç (sarı)
  const yel = M('#e8b923', 0.5, 0.3);
  const vx = w / 2 - 6;
  for (const s2 of [-1, 1]) {
    for (const sz of [-1, 1]) {
      kit.box(0.6, 11, 0.6, yel, vx + s2 * 4.5, 0.15, sz * (d / 2 - 2));
      kit.solid(vx + s2 * 4.5, sz * (d / 2 - 2), 0.35, 0.35);
    }
    kit.box(0.7, 0.9, d - 3.4, yel, vx + s2 * 4.5, 11, 0);
  }
  kit.box(9.7, 0.7, 2.2, yel, vx, 10.4, 2);
  kit.sign('konteyner_tab', 'KONTEYNER SAHASI', 0.8, 0, 2.6, d / 2 + 0.2, 0, { color: '#14161b', bg: '#e8b923', font: '900 100px Arial, sans-serif', light: false });
  for (const sx of [-2.6, 2.6]) kit.box(0.14, 2.3, 0.14, M('#9aa0a8', 0.4, 0.7), sx, 0.15, d / 2 + 0.1);
}
// gemilerdeki kutular → gemi boyunca dizili tek tip 20 ft konteyner yığınları
function fixShipContainers(group) {
  const ships = new Map();
  group.traverse((o) => {
    const p = o.isMesh && o.geometry?.parameters;
    if (p && Math.abs(p.width - 3) < 0.01 && Math.abs(p.height - 2.4) < 0.01 && Math.abs(p.depth - 2.9) < 0.01) {
      if (!ships.has(o.parent)) ships.set(o.parent, []);
      ships.get(o.parent).push(o);
    }
  });
  let ci = 3;
  for (const [g, list] of ships) {
    const xs = list.map((o) => o.position.x);
    const x0 = Math.min(...xs) - 1.5, x1 = Math.max(...xs) + 1.5;
    const y0 = Math.min(...list.map((o) => o.position.y)) - 1.2;
    list.forEach((o) => g.remove(o));
    const n = Math.floor((x1 - x0) / (CONT.L + 0.15));
    for (let i = 0; i < n; i++) for (const zz of [-1.3, 1.3]) {
      const h = 1 + ((i + (zz > 0 ? 1 : 0) + ci) % 3);
      for (let k = 0; k < h; k++) container(g, x0 + CONT.L / 2 + i * (CONT.L + 0.15), y0 + k * CONT.H, zz, 0, CONT_COLORS[ci++ % CONT_COLORS.length]);
    }
  }
}
// liman: oyunun küçük konteyner eşyaları → aynı alanda tek tip 20 ft yığınlar
function fixLimanContainers(root, kits) {
  const items = [];
  root.traverse((o) => o.userData?.itemKey === 'container' && items.push(o));
  if (!items.length) return;
  const parent = items[0].parent;
  const xs = items.map((o) => o.position.x), zs = items.map((o) => o.position.z);
  const y0 = Math.min(...items.map((o) => o.position.y));
  const x0 = Math.min(...xs) - 1.5, z0 = Math.min(...zs) - 1.0, z1 = Math.max(...zs) + 1.0, x1 = Math.max(...xs) + 1.5;
  const gone = new Set(items);
  items.forEach((o) => o.parent && o.parent.remove(o));
  kits.forEach((k) => (k.solids = k.solids.filter((sd) => !gone.has(sd.o))));
  const kit = kits.find((k) => k.group === parent) || kits[0];
  let ci = 0;
  const cols = Math.max(1, Math.floor((x1 - x0) / (CONT.L + 0.3))), rows = Math.max(1, Math.floor((z1 - z0) / (CONT.W + 0.3)));
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const x = x0 + CONT.L / 2 + c * (CONT.L + 0.3), z = z0 + CONT.W / 2 + r * (CONT.W + 0.3);
    const h = 1 + ((c + r) % 3);
    for (let k = 0; k < h; k++) container(parent, x, y0 + k * CONT.H, z, 0, CONT_COLORS[ci++ % CONT_COLORS.length]);
    kit.solid(x, z, CONT.L / 2, CONT.W / 2);
  }
}
// oyuncunun evi (oyunun ev yapıcısı, boyutu değişmez): beyaz cephe; ön bahçe kaldırıma kadar çim;
// garaj genişliğinde asfalt araç yolu ve kapı genişliğinde taş yaya yolu (aralarında çim); müstakil evlerdeki gibi
// çıtalı çit, önde kaldırıma kadar (sadece iki yolun açıklığı boş)
function fixEvYard(root, kits, l) {
  const kmat = floorMat('kaldirim');
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const gone = [];
  root.traverse((o) => {
    if (o.userData?.itemKey === 'fence') {
      gone.push(o);
      return;
    }
    if (!o.isMesh || o.material !== kmat) return;
    const bb = new THREE.Box3().setFromObject(o).applyMatrix4(inv);
    if (bb.max.z < l.d / 2 - 6.5 || bb.max.y > 0.4) return;
    gone.push(o);
  });
  const set = new Set(gone);
  gone.forEach((o) => o.parent && o.parent.remove(o));
  kits.forEach((k) => (k.solids = k.solids.filter((sd) => !set.has(sd.o))));
  // beyaz cephe: krem duvar malzemesi → beyaz
  const krem = wallMat('boya_krem'), beyaz = wallMat('boya_beyaz');
  root.traverse((o) => {
    if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
    if (o.material === krem || (krem.map && o.material.map && o.material.map.image === krem.map.image)) o.material = beyaz;
  });
  const k = new Kit('ev_bahce');
  root.add(k.group);
  kits.push(k);
  const w = l.w, d = l.d;
  const BWv = 18.6, RX = -w / 2 + BWv / 2 + 0.6, FRONT = 2.1;
  const doorX = RX + 5, gx0 = RX + BWv / 2 + 0.6, gx1 = w / 2 - 0.7, gcx = (gx0 + gx1) / 2;
  k.floor('asfalt', gx1 - gx0 - 0.3, d / 2 - FRONT, gcx, (FRONT + d / 2) / 2, 0.152); // araç yolu: garajdan yola
  k.floor('kaldirim', 1.5, d / 2 - FRONT, doorX, (FRONT + d / 2) / 2, 0.155); // yaya yolu: kapıdan yola
  // çıtalı çit (müstakil evlerdeki gibi)
  const Y = 0.14;
  const post = M('#2e3134', 0.45, 0.5), slat = M('#8a5a36', 0.75);
  const fence = (ax, az, bx2, bz2, h = 1.0) => {
    const L = Math.hypot(bx2 - ax, bz2 - az);
    if (L < 0.3) return;
    const ry = Math.atan2(bx2 - ax, bz2 - az) + PI / 2;
    const n = Math.max(1, Math.round(L / 2.2));
    for (let i = 0; i <= n; i++) k.box(0.08, h, 0.08, post, ax + ((bx2 - ax) * i) / n, Y, az + ((bz2 - az) * i) / n);
    for (let q = 0; q < Math.floor(h / 0.18); q++) k.box(L, 0.1, 0.03, slat, (ax + bx2) / 2, Y + 0.12 + q * 0.18, (az + bz2) / 2, { ry, cast: false });
    k.solid((ax + bx2) / 2, (az + bz2) / 2, L / 2, 0.06, ry);
  };
  const E = w / 2 - 0.15, F = d / 2 - 0.12;
  const gaps = [[doorX - 0.85, doorX + 0.85], [gx0 - 0.1, gx1 + 0.1]].sort((p, q) => p[0] - q[0]);
  let x0 = -E;
  for (const [a, b] of gaps) {
    fence(x0, F, a, F);
    x0 = b;
  }
  fence(x0, F, E, F);
  fence(-E, -d / 2 + 0.15, E, -d / 2 + 0.15, 1.5);
  fence(-E, -d / 2 + 0.15, -E, F, 1.2);
  fence(E, -d / 2 + 0.15, E, FRONT - 8.2, 1.2); // garaj duvarına kadar
}

// sahildeki (oyunun) basit palmiyeleri → şehirdeki gibi büyük, kalın palmiyeler
function fixCoastPalms(k) {
  const R = rng(2468);
  const items = [];
  k.group.traverse((o) => o.userData?.itemKey === 'palm' && items.push(o));
  const set = new Set(items);
  items.forEach((o) => {
    const t = makeTree2('palm', R, 1.15 + R() * 0.25);
    t.g.position.copy(o.position);
    t.g.rotation.y = R() * PI * 2;
    o.parent.add(t.g);
    o.parent.remove(o);
    k.solid(o.position.x, o.position.z, 0.42, 0.42);
  });
  k.solids = k.solids.filter((sd) => !set.has(sd.o));
}
// --- otopark: yeşil küpler (çit niyetine dizilmiş kutular) yerine metal çit; önde net giriş -----------------
// Oyunun yapıcısı (buildOtoparkLot) değişmez; kurulduktan sonra prototipte küpler kaldırılıp çit eklenir.
function fixOtopark(kit, l) {
  const victims = [];
  kit.group.traverse((o) => {
    if (!o.isMesh || !o.geometry?.parameters) return;
    const p = o.geometry.parameters;
    const hedge = Math.abs((p.width || 0) - 0.9) < 0.01 && Math.abs((p.height || 0) - 0.6) < 0.01 && Math.abs((p.depth || 0) - 0.9) < 0.01;
    const hedgeB = o.material?.color && o.material.color.getHexString() === '3a6a2e';
    if (hedge || hedgeB) victims.push(o);
  });
  victims.forEach((o) => o.parent && o.parent.remove(o));
  // küplerin katıları (iki yan + arka)
  kit.solids = kit.solids.filter((s) => !((Math.abs(s.hw - 0.45) < 0.01 && Math.abs(s.hd - 12.5) < 0.01) || (Math.abs(s.hw - 14.5) < 0.01 && Math.abs(s.hd - 0.45) < 0.01)));
  const Y = 0.13;
  const W = l.w / 2 - 0.3, D = l.d / 2 - 0.3;
  const post = M('#2f3a33', 0.5, 0.5), rail = M('#3d4a40', 0.45, 0.6);
  const fence = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az);
    const ry = Math.atan2(bx - ax, bz - az);
    const n = Math.max(1, Math.round(len / 2.2));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      kit.box(0.09, 1.25, 0.09, post, ax + (bx - ax) * t, Y, az + (bz - az) * t);
    }
    for (const y of [0.35, 0.8, 1.2]) kit.box(0.05, 0.06, len, rail, (ax + bx) / 2, Y + y, (az + bz) / 2, { ry });
    // dikey çubuklar (çit)
    for (let i = 0; i < Math.floor(len / 0.3); i++) {
      const t = (i + 0.5) / Math.floor(len / 0.3);
      kit.box(0.025, 0.85, 0.025, rail, ax + (bx - ax) * t, Y + 0.35, az + (bz - az) * t, { cast: false });
    }
    kit.solid((ax + bx) / 2, (az + bz) / 2, 0.12, len / 2, ry);
  };
  // yanlar + arka
  fence(-W, -D, -W, D);
  fence(W, -D, W, D);
  fence(-W, -D, W, -D);
  // ön: giriş (bariyer + gişe) açık
  const e0 = (l.entX || 0) - (l.entW || 6) / 2, e1 = (l.entX || 0) + (l.entW || 6) / 2;
  fence(-W, D, e0 - 0.2, D);
  if (W - 12.0 > 0.5) fence(12.0, D, W, D);
  // giriş zemininde yön okları + "GİRİŞ" yazısı
  const yl = M('#ffd23f', 0.6);
  // v243: ok başı iki kollu (eskiden tek çapraz çubuk gövdeyi kesiyordu → ok değil "çarpı" gibi bozuk şerit)
  const ax = (e0 + e1) / 2;
  for (const z of [D - 1.2, D - 4.2]) {
    const tip = z - 0.85; // içeri (−z) bakan uç
    kit.box(0.25, 0.02, 1.4, yl, ax, Y + 0.01, z + 0.05, { cast: false });
    kit.box(0.95, 0.02, 0.25, yl, ax + 0.3, Y + 0.012, tip + 0.3, { cast: false, ry: -PI / 4 });
    kit.box(0.95, 0.02, 0.25, yl, ax - 0.3, Y + 0.012, tip + 0.3, { cast: false, ry: PI / 4 });
  }
  kit.sign('op_giris', 'GİRİŞ', 0.42, (e0 + e1) / 2 - 2.2, Y + 1.75, D + 0.05, 0, { color: '#ffffff', bg: '#1d4fa0', font: '900 100px Arial, sans-serif', light: false });
  kit.box(0.08, 1.6, 0.08, post, (e0 + e1) / 2 - 2.2, Y, D + 0.02);
}

// --- yürüme yolu (spor salonu ↔ internet kafe): taş döşeme, lamba, bank, saksı (ağaç yok) -------------------
function buildWalkways(kit) {
  WALKWAYS.forEach((w) => {
    const cx = (w.x0 + w.x1) / 2;
    for (let z = w.z0 + 4; z < w.z1 - 2; z += 7.5) {
      for (const sx of [-1, 1]) {
        const x = cx + sx * ((w.x1 - w.x0) / 2 - 0.6);
        const o = kit.item('streetlamp', x, z, 0, 0, { y: groundAt(x, z) + WALK_Y });
        if (o) o.rotation.y = sx > 0 ? -PI / 2 : PI / 2;
      }
      const isBench = Boolean(z % 2) && z + 3.5 < w.z1 - 4; // v4: Lale Sokağı ucundaki bank yola çok yakındı
      if (isBench) {
        const ob = kit.item('parkbench', cx + 2.2, z + 3.5, 0, 0, { y: groundAt(cx + 2.2, z + 3.5) + WALK_Y, solid: false });
        if (ob) ob.rotation.y = -PI / 2;
      } else if (!(z % 2)) {
        // saksı + karşısında ona dönük bank
        kit.item('planter', cx + 2.2, z + 3.5, 2, 0, { y: groundAt(cx + 2.2, z + 3.5) + WALK_Y, solid: false }); // yola paralel (düz)
        const ob = kit.item('parkbench', cx - 2.2, z + 3.5, 0, 0, { y: groundAt(cx - 2.2, z + 3.5) + WALK_Y, solid: false });
        if (ob) ob.rotation.y = PI / 2;
      }
    }
  });
}

// --- hastane: ambulans cebinde bekleyen ambulans ---------------------------------------------------
function hospitalExtras(root, lots) {
  const h = lots.find((l) => l.type === 'hastane');
  if (!h) return;
  const d = DRIVES.find((q) => q.l === h);
  if (!d) return;
  try {
    const v = buildVehicle(15);
    const s = -d.hw + 2.2;
    const t = Math.min(d.bays, d.L) * 0.5 + 0.3;
    const x = d.x0 + d.dx * t + d.lx * s, z = d.z0 + d.dz * t + d.lz * s;
    v.root.position.set(x, groundAt(x, z) + 0.05, z);
    v.root.rotation.y = Math.atan2(-d.dx, -d.dz);
    v.root.scale.setScalar(1);
    root.add(v.root);
    h.ambulance = { x, z, r: 1.6 };
  } catch (e) {
    console.warn('ambulans', e);
  }
}

// --- tepe mahallesi: bahçeli, 1–3 katlı müstakil evler ---------------------------------------
const HOUSE_WALLS = ['#e9dcc4', '#f1e7d6', '#d9c6a8', '#e8d0c0', '#cfd9c8', '#f0e1c6', '#e3e0d4', '#d8c3b0'];
const HOUSE_ROOFS = ['#a34a2c', '#8e3b24', '#b25a38', '#6e5a50', '#9a4a32'];
function buildHouse(kit, lot, seed) {
  const r = rng(seed);
  const { w, d } = lot;
  kit.floor('cim', w, d, 0, 0, 0.12);
  const wallM = M('#d8d2c4', 0.9);
  const gate = (r() - 0.5) * (w - 6);
  for (const [x0, x1] of [[-w / 2, gate - 1], [gate + 1, w / 2]]) if (x1 - x0 > 0.3) {
    kit.box(x1 - x0, 0.7, 0.25, wallM, (x0 + x1) / 2, 0.12, d / 2 - 0.15);
    kit.solid((x0 + x1) / 2, d / 2 - 0.15, (x1 - x0) / 2, 0.15);
  }
  kit.floor('kaldirim', 1.6, d / 2 - 1, gate, d / 4, 0.14);
  const floors = 2 + Math.floor(r() * 2);
  const bw = Math.min(w - 3, 8 + r() * 3);
  const bd = Math.min(d - 4, 7 + r() * 2);
  const bx = (r() - 0.5) * (w - bw - 2) * 0.6;
  const bz = -d / 2 + bd / 2 + 1 + r() * 0.8;
  const H = floors * 2.9;
  const wc = HOUSE_WALLS[Math.floor(r() * HOUSE_WALLS.length)];
  kit.wallBox('boya_beyaz', bw, H, bd, bx, 0.12, bz, { tint: wc });
  kit.solid(bx, bz, bw / 2, bd / 2);
  kit.blocker(bw, H, bd, bx, 0.12, bz);
  const roof = new THREE.ConeGeometry(Math.hypot(bw, bd) / 2 + 0.5, 1.8 + r() * 0.6, 4, 1);
  roof.rotateY(PI / 4);
  const rm = kit.mesh(roof, M(HOUSE_ROOFS[Math.floor(r() * HOUSE_ROOFS.length)], 0.8), bx, 0.12 + H + 0.9, bz, 0);
  rm.scale.set((bw + 1) / Math.hypot(bw, bd) / 0.72, 1, (bd + 1) / Math.hypot(bw, bd) / 0.72);
  const glass = M('#2c3a46', 0.25, 0.4);
  const frame = M('#f4f1ea', 0.7);
  for (let f = 0; f < floors; f++) {
    const y = 0.12 + f * 2.9 + 1.0;
    const nW = Math.max(1, Math.floor(bw / 2.6));
    for (let q = 0; q < nW; q++) {
      const x = bx - bw / 2 + (bw / nW) * (q + 0.5);
      if (f === 0 && q === Math.floor(nW / 2)) {
        kit.box(1.1, 2.1, 0.08, M('#6a4a32', 0.6), x, 0.12, bz + bd / 2 + 0.04);
        kit.box(1.5, 0.12, 0.7, frame, x, 2.3, bz + bd / 2 + 0.35);
        continue;
      }
      kit.box(1.1, 1.2, 0.06, frame, x, y, bz + bd / 2 + 0.03);
      kit.box(0.9, 1.0, 0.07, glass, x, y + 0.1, bz + bd / 2 + 0.05);
    }
    if (f > 0 && r() < 0.5) {
      kit.box(bw * 0.5, 0.15, 1.1, frame, bx, 0.12 + f * 2.9 - 0.05, bz + bd / 2 + 0.55);
      kit.box(bw * 0.5, 0.9, 0.05, M('#3a3d44', 0.5, 0.4), bx, 0.12 + f * 2.9, bz + bd / 2 + 1.08);
    }
  }
  if (r() < 0.6) kit.item('planter', gate + 1.8, d / 2 - 1, 0, 0, { y: 0.12, solid: false });
}

// --- sokak donatıları: SADECE lamba + ara ara bank (kaldırımda ağaç / park etmiş araba yok) --------
function streetProps(kit, lots) {
  const R = rng(4242);
  const lampEvery = 28;
  RD.forEach((r) => {
    if (r.circle) return;
    const n = r.pts.length;
    for (const side of [1, -1]) {
      let next = 6 + (side > 0 ? 0 : lampEvery / 2);
      for (let i = 0; i < n; i++) {
        const p = r.pts[i];
        if (p.s < next) continue;
        next = p.s + lampEvery;
        const lat = side * (r.outer - 0.45);
        const x = p.x + p.rx * lat, z = p.z + p.rz * lat;
        if (nearOtherRoad(r, i, 3) || otherCover(r, i, lat) < 1 || DRIVES.some((d) => inDrive(d, x, z) != null) || nearStop(x, z, 4) || walkAt(x, z, 2)) continue;
        if (r.inner && inSanayi(x, z, 0)) continue;
        const o = kit.item('streetlamp', x, z, 0, 0, { y: groundAt(x, z) + (fieldS(x, z) < 0 && fieldA(x, z) > 0 ? WALK_Y : ASPH_Y) });
        if (o) o.rotation.y = Math.atan2(p.rx * side, p.rz * side) + PI;
      }
    }
  });
  // mekân önlerinde bank / çöp kutusu (parsel içinde, kaldırımda değil)
  lots.forEach((l) => {
    if (l.venue || l.dist === 'tepe' || R() > 0.3) return;
    const [x, z] = toW(l, (R() - 0.5) * l.w * 0.5, l.d / 2 - 0.8);
    const o = kit.item(R() < 0.5 ? 'parkbench' : 'copkutusu', x, z, 0, 0, { y: l.pad + 0.14 });
    if (o) o.rotation.y = rad(l.face);
  });
}
function meydanDecor(kit) {
  // v7: göbekte heykel / bayrak / saksı yok; kenarında saksısız tek sıra çiçek
  const r = RD.find((q) => q.id === 'meydan');
  const is = r.island;
  if (!is) return;
  const leafG = new THREE.IcosahedronGeometry(0.22, 0), flowG = new THREE.IcosahedronGeometry(0.075, 0);
  const leafMs = [M('#3f7a34', 0.85), M('#4f8a3c', 0.85)];
  const cols = ['#e8344a', '#f2c230', '#ffffff', '#9a4ad0', '#ff7ab0'].map((c) => M(c, 0.6));
  const rr = is.r - 0.75;
  const n = Math.round((2 * PI * rr) / 0.38);
  const R = rng(808);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2;
    const x = is.x + Math.cos(a) * rr, z = is.z + Math.sin(a) * rr;
    const lf = kit.mesh(leafG, leafMs[i % 2], x, is.y + 0.12, z, R() * 6);
    lf.scale.set(1, 0.7, 1);
    const c = cols[Math.floor(i / 6) % cols.length];
    for (let k = 0; k < 3; k++) kit.mesh(flowG, c, x + (R() - 0.5) * 0.3, is.y + 0.3 + R() * 0.1, z + (R() - 0.5) * 0.3, 0, { cast: false });
  }
  // göbeğin ortasında tek büyük ağaç
  const tr = makeTree2('cinar', rng(515), 1.5);
  tr.g.position.set(is.x, is.y + 0.05, is.z);
  kit.add(tr.g);
  kit.ellipse(is.x, is.z, is.r - 0.25, is.r - 0.25);
}

// --- ağaçlar: çim alanlara, tepeye, yamaçlara, şehir kenarına; kordonda palmiye ---------------------
function scatterTrees(group, solids, lots) {
  const R = rng(99);
  const LI = lots.map((l) => ({ l, r: Math.hypot(l.w, l.d) / 2 + 4 }));
  const free = (x, z, m) => {
    for (const q of LI) if (Math.abs(x - q.l.x) < q.r && Math.abs(z - q.l.z) < q.r && lotSD(q.l, x, z) < m) return false;
    for (const o of nearRoads(x, z, 18)) if (o.d < RD[o.ri].outer + m) return false;
    if (inSanayi(x, z, 3)) return false;
    if (DRIVES.some((d) => inDrive(d, x, z) != null)) return false;
    if (walkAt(x, z, m)) return false;
    if (fieldS(x, z) < m || fieldA(x, z) < m) return false; // kaldırım / asfalt (köşe yuvarlakları dahil)
    return true;
  };
  const place = (kind, x, z, s) => {
    const t = makeTree(kind, R, s);
    t.g.position.set(x, groundAt(x, z) - 0.05, z);
    t.g.rotation.y = R() * PI * 2;
    if (GAME && parkLinkDist(x, z) < 3.2) return; // v241: parka giden yürüyüş yolunun üstü / kenarı boş (rastgele sıra aynı kalır)
    group.add(t.g);
    solids.push({ x, z, hw: Math.max(0.45, t.r), hd: Math.max(0.45, t.r), yaw: 0, ell: true, tree: true });
  };
  // v239 (oyun): sadece şehrin içi — dışarısı oyunun kendi ağaçlı arazisi
  const zA = GAME ? BOUNDS.z0 + 2 : GRID.z0 + 6, xB = GAME ? BOUNDS.x1 - 2 : GRID.x1 - 6;
  for (let z = zA; z < BOUNDS.z1 - 4; z += 7) {
    for (let x = BOUNDS.x0 + 8; x < xB; x += 7) {
      const px = x + (R() - 0.5) * 5, pz = z + (R() - 0.5) * 5;
      const inC = CITY(px, pz);
      const sl = Math.abs(groundAt(px + 1, pz) - groundAt(px - 1, pz)) / 2 + Math.abs(groundAt(px, pz + 1) - groundAt(px, pz - 1)) / 2;
      const ds = district(px, pz);
      const p = inC ? (ds === 'tepe' ? 0.55 : sl >= 0.12 ? 0.5 : 0.18) : 0.6;
      if (R() > p) continue;
      if (!free(px, pz, inC ? 3 : 4)) continue;
      let kind;
      if (!inC) kind = R() < 0.55 ? 'cam' : 'cinar';
      else if (ds === 'tepe') kind = R() < 0.4 ? 'servi' : R() < 0.5 ? 'cam' : 'cinar';
      else if (ds === 'sahil' && px < -60) kind = 'palm';
      else kind = R() < 0.25 ? 'servi' : 'cinar';
      place(kind, px, pz, 1.2 + R() * 0.45); // v3: daha büyük ağaçlar
    }
  }
  // bulvarın çimli refüjünde ağaç sırası (çınar; refüjün ortasında, kavşak / araç girişi yakınında yok)
  RD.filter((r) => r.median && r.medianKeep).forEach((r) => {
    let nextS = 6;
    r.pts.forEach((p, i) => {
      if (p.s < nextS) return;
      for (let k = -5; k <= 5; k++) {
        const j = i + k;
        if (j < 0 || j >= r.pts.length || !r.medianKeep(j)) return;
      }
      const t = makeTree('cinar', R, 1.05 + R() * 0.2);
      t.g.position.set(p.x, groundAt(p.x, p.z) + 0.2, p.z);
      t.g.rotation.y = R() * PI * 2;
      group.add(t.g);
      solids.push({ x: p.x, z: p.z, hw: 0.45, hd: 0.45, yaw: 0, ell: true, tree: true });
      nextS = p.s + 11;
    });
  });
  // kordon boyunca palmiyeler (sahil yolu ile deniz arasındaki yürüyüş yolunda, kaldırımda değil)
  const cv = RD.find((r) => r.id === 'cevre');
  let next = 0;
  cv.pts.forEach((p, i) => {
    if (p.s < next) return;
    for (const side of [1, -1]) {
      const lat = side * (cv.outer + 3.2);
      const x = p.x + p.rx * lat, z = p.z + p.rz * lat;
      const sea = x < BOUNDS.x0 + 1.5 || z > BOUNDS.z1 - 1.5;
      const nearSea = x - BOUNDS.x0 < 8 || BOUNDS.z1 - z < 6;
      if (!nearSea || sea) continue;
      if (!free(x, z, 1.2)) continue;
      const t = makeTree('palm', R, 1.35 + R() * 0.3);
      t.g.position.set(x, cv.h[i] + 0.12, z);
      group.add(t.g);
      solids.push({ x, z, hw: 0.45, hd: 0.45, yaw: 0, ell: true, tree: true });
      next = p.s + 15;
    }
  });
}

export { district };
