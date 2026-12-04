// =============================================================================
// v239 — ORGANİK NEON ŞEHİR (oyun). Şehrin içi artık ızgara değil: kıvrımlı yollar, yokuşlar, mahalleler
// (prototip: preview/organik, "organik-sehir-prototip-v8"). Şehrin dışı (otoyol, kasaba, köyler, park…) aynı.
//
// Bu dosya prototipin dünyasını (world3d.buildWorld, oyun modu) oyunun şehir motorunun beklediği biçime
// çevirir: { kits, lots, … } — eski cityPlan.buildCity ile aynı sözleşme. Girilebilir mekânları
// outerWorld › patchCity kurar (iç mekân + kapı oyundaki gibi), sonra parselin düzeltmeleri uygulanır.
//
// Bellek / akıcılık: arazi ve yol yüzeyi şehrin tamamını kaplayan tek parça değil, 32 m'lik karelere
// bölünür (tileTo32). Böylece oyunun parça sistemi (uzaktakini çizmeme, bellekte sıkıştırma, uzak görünüm)
// bu yüzeylerde de çalışır. Arazi düz yerlerde seyrek (2 m), yolun / kaldırımın altında hiç çizilmez.
// =============================================================================
import * as THREE from 'three';
import { Kit, M } from '../kit.js';
import { LOT_TYPES } from '../cityPlan.js';
import { VENUE_BUILDERS } from '../world/venues.js';
import { VENUE_SKINS } from './venueSkins.js'; // v239: prototipin yeni dış cepheleri
import { buildWorld, surfaceAt, groundAt, ALL_LOTS } from './world3d.js';
import { BOUNDS } from './plan.js';
import { RD, nearRoads } from './terrain.js';

// v239 — parselin döşemesi (parsel zemini + 0,14): yokuşta parselin ön kenarı kaldırımdan yüksekte kalıyordu,
// zemin ızgarası (2 m) kenarı yumuşattığı için dükkân önlerinde ayak gömülüyordu. Döşemesi düz olmayan / kendi
// zemini olan parseller hariç.
const FLOOR_SKIP = new Set(['park', 'aktivite', 'stadyum', 'ev', 'liman', 'marina', 'konteyner', 'benzinlik', 'otogar', 'otopark2', 'sanayi', 'pazar']);
let LOT_HASH = null;
function lotHash() {
  if (LOT_HASH) return LOT_HASH;
  LOT_HASH = new Map();
  ALL_LOTS.forEach((l) => {
    if (FLOOR_SKIP.has(l.type) || l.pad == null) return;
    const a = (l.face * Math.PI) / 180;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const r = Math.hypot(l.w, l.d) / 2;
    const q = { l, c, s, hw: l.w / 2 - 0.05, hd: l.d / 2 - 0.05 };
    for (let i = Math.floor((l.x - r) / 16); i <= Math.floor((l.x + r) / 16); i++) {
      for (let j = Math.floor((l.z - r) / 16); j <= Math.floor((l.z + r) / 16); j++) {
        const k = i * 4096 + j;
        if (!LOT_HASH.has(k)) LOT_HASH.set(k, []);
        LOT_HASH.get(k).push(q);
      }
    }
  });
  return LOT_HASH;
}
export function lotFloorAt(x, z) {
  const a = lotHash().get(Math.floor(x / 16) * 4096 + Math.floor(z / 16));
  if (!a) return null;
  for (const q of a) {
    const dx = x - q.l.x;
    const dz = z - q.l.z;
    // parsel yereli (kit.group.rotation.y = face): x' = dx·cos − dz·sin, z' = dx·sin + dz·cos
    const lx = dx * q.c - dz * q.s;
    const lz = dx * q.s + dz * q.c;
    if (Math.abs(lx) <= q.hw && Math.abs(lz) <= q.hd) return q.l.pad + 0.14;
  }
  return null;
}

// v239 — aracı çağırınca konacağı şerit adayları (eski ızgara şehirdeki roadsX / roadsZ yerine): en yakın
// yolların sağ şeridi, gidiş yönüne bakar; yakından uzağa sıralı
export function laneCands(x, z) {
  const out = [];
  nearRoads(x, z, 40).sort((a, b) => a.d - b.d).slice(0, 4).forEach((o) => {
    const r = RD[o.ri];
    if (r.id === 'otoyol' || r.walk) return;
    const off = Math.max(1.6, r.half * 0.5);
    for (const dk of [0, 4, -4, 8, -8, 12, -12, 16, -16]) {
      const k = o.k + dk;
      if (k < 0 || k >= r.pts.length) continue;
      const p = r.pts[k];
      const n = Math.hypot(p.dx, p.dz) || 1;
      const dx = p.dx / n;
      const dz = p.dz / n;
      // sağ şerit (sağdan trafik): gidiş yönünün sağı
      out.push({ x: p.x - dz * off, z: p.z + dx * off, yaw: Math.atan2(dx, dz) });
      out.push({ x: p.x + dz * off, z: p.z - dx * off, yaw: Math.atan2(-dx, -dz) });
    }
  });
  return out.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
}

export { surfaceAt, groundAt };
export const ORGANIC = true;

const PI = Math.PI;
// parselin dünya eksenli kutusu (dönük parselin dört köşesinin kapsamı)
function aabb(l) {
  const a = (l.face * PI) / 180;
  const c = Math.abs(Math.cos(a));
  const s = Math.abs(Math.sin(a));
  return { bw: l.w * c + l.d * s, bd: l.w * s + l.d * c };
}
// en yakın ana yön harfi (oyunun eski kodu face harfine bakan yerler için: map, spawn…)
function faceLetter(deg) {
  const k = ((Math.round(deg / 90) % 4) + 4) % 4;
  return ['s', 'e', 'n', 'w'][k];
}

// --- büyük ağları 32 m'lik karelere böl ---------------------------------------------------------------
// Her üçgen ağırlık merkezinin karesine gider. Yeni ağ karenin merkezinde durur (oyunun birleştirmesi
// parçayı nesnenin konumuna göre kareye koyar). Tüm öznitelikler (renk, döşeme ağırlığı…) korunur.
export function tileTo32(mesh, S = 32) {
  const g = mesh.geometry;
  mesh.updateMatrixWorld(true);
  const src = g.clone();
  if (!mesh.matrixWorld.equals(new THREE.Matrix4())) src.applyMatrix4(mesh.matrixWorld);
  const pos = src.attributes.position;
  const names = Object.keys(src.attributes);
  const index = src.index ? src.index.array : null;
  const vi = (t, k) => (index ? index[t * 3 + k] : t * 3 + k);
  const nTri = index ? index.length / 3 : pos.count / 3;
  const cells = new Map();
  for (let t = 0; t < nTri; t++) {
    const a = vi(t, 0), b = vi(t, 1), c = vi(t, 2);
    const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
    const cz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    const key = `${Math.floor(cx / S)},${Math.floor(cz / S)}`;
    let arr = cells.get(key);
    if (!arr) cells.set(key, (arr = []));
    arr.push(t);
  }
  const out = [];
  cells.forEach((tris, key) => {
    const [ix, iz] = key.split(',').map(Number);
    const ox = (ix + 0.5) * S;
    const oz = (iz + 0.5) * S;
    // karede kullanılan köşeler (paylaşım korunur)
    const remap = new Map();
    const list = [];
    const idx = new Uint32Array(tris.length * 3);
    let w = 0;
    for (const t of tris)
      for (let k = 0; k < 3; k++) {
        const v = vi(t, k);
        let n = remap.get(v);
        if (n == null) {
          n = list.length;
          remap.set(v, n);
          list.push(v);
        }
        idx[w++] = n;
      }
    const geo = new THREE.BufferGeometry();
    names.forEach((nm) => {
      const at = src.attributes[nm];
      const sz = at.itemSize;
      const arr = new at.array.constructor(list.length * sz);
      list.forEach((v, j) => {
        for (let q = 0; q < sz; q++) arr[j * sz + q] = at.array[v * sz + q];
      });
      if (nm === 'position') for (let q = 0; q < arr.length; q += 3) {
        arr[q] -= ox;
        arr[q + 2] -= oz;
      }
      geo.setAttribute(nm, new THREE.BufferAttribute(arr, sz, at.normalized));
    });
    geo.setIndex(new THREE.BufferAttribute(list.length > 65535 ? idx : Uint16Array.from(idx), 1));
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, mesh.material);
    m.position.set(ox, 0, oz);
    m.name = `${mesh.name}_${key}`;
    m.castShadow = mesh.castShadow;
    m.receiveShadow = mesh.receiveShadow;
    m.renderOrder = mesh.renderOrder;
    m.userData = { ...mesh.userData, orgCell: key };
    out.push(m);
  });
  src.dispose();
  return out;
}

// --- şehir --------------------------------------------------------------------------------------------
export function buildOrganicCity() {
  const Wd = buildWorld({ game: true });
  const { root } = Wd;
  const kits = [];
  // zemin kiti: kitlere ait olmayan her şey (arazi, yollar, ağaçlar, duraklar, kaideler)
  const ground = new Kit('zemin');
  kits.push(ground);
  // prototipin kitleri kökten ayrılır: oyunun motoru her kiti sahneye kendisi ekler (birleştirme / görünürlük)
  const kitSet = new Set(Wd.kits.map((k) => k.group));
  root.updateMatrixWorld(true);
  [...root.children].forEach((c) => {
    if (kitSet.has(c)) root.remove(c);
  });
  // geniş ağlar 32 m'lik karelere
  const BIG = new Set(['asfalt', 'kaldirim', 'bordur', 'refuj_bordur', 'cizgi', 'refuj', 'kaide']);
  const bigs = [];
  root.traverse((o) => {
    if (o.isMesh && BIG.has(o.name)) bigs.push(o);
  });
  bigs.forEach((m) => {
    const parent = m.parent;
    const tiles = tileTo32(m, 64); // yüzeyler 64 m (çizim çağrısı az)
    parent.remove(m);
    m.geometry.dispose();
    tiles.forEach((t) => {
      t.userData.farSkip = true; // yol / kaldırım / bordür uzak görünüme girmez (uzakta seyrek arazi)
      parent.add(t);
    });
  });
  // arazi kareleri (world3d › buildTerrainTiles): köşe renkli (çim lekeleri) + döşeme ağırlıklı özel
  // gölgelendirici → oyunun genel birleştirmesine girmez; hazır parça olarak "merged" grubuna taşınır
  // (cityEngine › mergeStatic, userData.orgTile). Ağaç yaprakları köşe renkli: kendi aralarında birleşir (mergeVC).
  root.traverse((o) => {
    if (o.isMesh && o.material?.vertexColors && !o.userData.orgTile && o.geometry?.attributes?.color) o.userData.mergeVC = true;
  });
  ground.group.add(root);
  // ağaç + durak engelleri
  (Wd.treeSolids || []).forEach((s) => {
    ground.ellipse(s.x, s.z, s.hw, s.hd);
    ground.solids.at(-1).key = 'tree';
  });
  (Wd.stopSolids || []).forEach((s) => ground.solid(s.x, s.z, s.hw, s.hd, s.yaw || 0));
  (Wd.stopSeats || []).forEach((s) => ground.seats.push(s));
  kits.push(...Wd.kits);

  // oyunun parsel listesi
  const lots = [];
  Wd.lots.forEach((l) => {
    if (!l.kit) return;
    const def = LOT_TYPES[l.type] || null;
    const { bw, bd } = aabb(l);
    const ry = (l.face * PI) / 180;
    const entry = { type: l.type, kit: l.kit, info: l.info || {}, def, mx: l.x, mz: l.z, bw, bd, ry, face: faceLetter(l.face), lot: { w: l.w, d: l.d, ...(VENUE_SKINS[l.type] ? { skin: VENUE_SKINS[l.type] } : {}) }, y: l.pad, org: l, outer: false, afterVenue: l.afterVenue || null };
    lots.push(entry);
    // girilmeyen ama kapısı olan oyun yapıları (park, stadyum, otopark…): kapı bölgesi (eski planla aynı)
    if (l.venue && def && !VENUE_BUILDERS[l.type] && l.info?.door) {
      l.kit.zone({ x: l.info.door.x, z: l.info.door.z, r: 2.6, kind: 'door', type: l.type, region: def.region, title: `${def.icon} ${def.name}`, label: def.label });
    }
    if (l.info?.mapLabel) l.kit.label(l.info.mapLabel.text, l.info.mapLabel.x || 0, l.info.mapLabel.y, l.info.mapLabel.z || 0, 'map');
  });

  // şehrin doğu kenarı: alçak taş duvar (araçlar dışarı çıkmasın) — otoyol ağzında ve hurdalık geçidinde açık
  const edge = new Kit('dis_kenar');
  kits.push(edge);
  const edgeM = M('#a8a294', 0.9);
  const X1 = BOUNDS.x1;
  const openings = [[-146.5, -133.5], [56, 64]];
  for (let z = BOUNDS.z0 - 0.6; z < BOUNDS.z1 + 0.3; z += 4) {
    const z2 = Math.min(z + 4, BOUNDS.z1 + 0.3);
    if (openings.some(([a, b]) => z2 > a && z < b)) continue;
    const y = groundAt(X1 + 0.3, (z + z2) / 2);
    edge.box(0.6, 0.9, z2 - z, edgeM, X1 + 0.3, y - 0.2, (z + z2) / 2);
    edge.solid(X1 + 0.3, (z + z2) / 2, 0.3, (z2 - z) / 2);
  }

  return { kits, lots, organic: true, allLots: ALL_LOTS, laneCands };
}
