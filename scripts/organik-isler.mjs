// v239 — organik şehrin meslek noktaları + gerçek yol mesafeleri → functions/cityOrganicData.js, functions/cityRoadDist.js
// Sunucu (functions) src'yi içe aktaramaz: noktalar ve mesafeler burada, organik planın kendisinden üretilir.
// Plan (yollar / parseller / duraklar) değişince çalıştırın:  node scripts/organik-isler.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareLots, DRIVES, fieldA, ensureGrids } from '../src/components/City/organik/gridCore.js';
import { BAKED } from '../src/components/City/organik/gridData.js';
import { district } from '../src/components/City/organik/fill.js';
import { RD, nearRoads } from '../src/components/City/organik/terrain.js';
import { APRON, BOUNDS, SANAYI } from '../src/components/City/organik/plan.js';
import { STOPS, ROUTE, ROUTE_LEN } from '../src/components/City/organik/busline.js';
import { findPath } from '../src/components/City/organik/nav.js';
import { VENDOR_SPOTS } from '../functions/cityJobsData.js';

const here = path.dirname(fileURLToPath(import.meta.url));
ensureGrids(BAKED, district);
const { lots } = prepareLots();
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;
const rad = (d) => (d * Math.PI) / 180;
const fwd = (l) => {
  const a = rad(l.face);
  return { fx: Math.sin(a), fz: Math.cos(a), rx: Math.cos(a), rz: -Math.sin(a) };
};
const toW = (l, u, v) => {
  const { fx, fz, rx, rz } = fwd(l);
  return { x: l.x + rx * u + fx * v, z: l.z + rz * u + fz * v };
};
const lotOf = (t) => lots.find((l) => l.venue && l.type === t);
const NAMES = { camii: 'Camii', banka: 'Banka', karakol: 'Karakol', belediye: 'Belediye', galeri: 'Araba Galerisi', silah: 'Silah Mağazası', modifiye: 'Modifiye Garajı', casino: 'Casino', spor: 'Spor Salonu', fabrika: 'Fabrika', netkafe: 'İnternet Kafe', bar: 'Bar', cafe: 'Cafe', ev: 'Evler', stadyum: 'Stadyum', park: 'Park', liman: 'Liman', hastane: 'Hastane', benzinlik: 'Benzinlik', otogar: 'Otogar', taksi_duragi: 'Taksi Durağı', restoran: 'La Marea', haber: 'Haber Ajansı', otopark2: 'Otopark', aktivite: 'Aktivite Parkı', motor: 'Motor Galerisi', tamir: 'Oto Tamirci', konteyner: 'Konteyner Sahası', shops2: 'Stüdyolar', shops3a: 'Berber · Butik', shops3b: 'Kostümcü', bos: 'İnşaat Alanı' };

// lotun önündeki yol şeridi (ön kenardan yola doğru yürü, asfaltın kaldırıma yakın şeridi)
function lotFront(l) {
  const { fx, fz } = fwd(l);
  const from = l.d / 2 + (APRON[l.type] || 0);
  for (let t = 0; t < 30; t += 0.25) {
    const x = l.x + fx * (from + t), z = l.z + fz * (from + t);
    const rs = nearRoads(x, z, 14).filter((o) => o.d <= RD[o.ri].half - 1.6);
    if (rs.length) return { x: r1(x), z: r1(z) };
  }
  // önü yaya yoluna bakan mekân (spor salonu, internet kafe): en yakın yolun mekâna bakan şeridi
  const rs = nearRoads(l.x, l.z, 60).filter((o) => RD[o.ri].id !== 'otoyol').sort((a, b) => a.d - RD[a.ri].half - (b.d - RD[b.ri].half));
  const o = rs[0];
  const r = RD[o.ri];
  const p = r.pts[o.k];
  const side = (l.x - p.x) * p.rx + (l.z - p.z) * p.rz >= 0 ? 1 : -1;
  return { x: r1(p.x + p.rx * side * (r.half - 1.6)), z: r1(p.z + p.rz * side * (r.half - 1.6)) };
}

// --- otobüs durakları (organik hat, sıra = sefer) ---------------------------------------------------
const BUS_STOPS = STOPS.map((s) => ({ n: s.n, key: `durak${s.n}`, name: s.name, x: r2(s.x), z: r2(s.z), fx: r2(s.rx), fz: r2(s.rz), sx: r2(s.sx), sz: r2(s.sz), r: 7.5 }));
// ardışık duraklar arası güzergâh uzunluğu (hat boyunca)
const BUS_LEGS = STOPS.map((s, i) => {
  const t = STOPS[(i + 1) % STOPS.length];
  let d = t.s - s.s;
  if (d <= 0) d += ROUTE_LEN;
  return Math.round(d);
});

// --- yol kenarı noktaları (taksi yolcusu, 112 vakası, polis) ----------------------------------------
const venues = lots.filter((l) => l.venue);
const nearName = (x, z) => {
  let best = null;
  let bd = Infinity;
  venues.forEach((l) => {
    const d = Math.hypot(l.x - x, l.z - z) - Math.max(l.w, l.d) / 2;
    if (d < bd && NAMES[l.type]) {
      bd = d;
      best = l;
    }
  });
  return best && bd < 22 ? `${NAMES[best.type]} önü` : null;
};
const inDriveAny = (x, z) =>
  DRIVES.some((d) => {
    const px = x - d.x0, pz = z - d.z0;
    const t = px * d.dx + pz * d.dz, s = px * d.lx + pz * d.lz;
    return t > -2 && t < d.L + 2 && Math.abs(s) < d.hw + 2;
  });
const SPOTS = [];
RD.forEach((r) => {
  if (r.id === 'otoyol' || r.circle) return;
  const n = r.pts.length;
  for (let k = 10; k < n - 10; k += 26) {
    const p = r.pts[k];
    for (const side of [1, -1]) {
      // sağdan trafik: yolun bu yanındaki şerit, kaldırım
      const lane = side * (r.half - 1.7);
      const walk = side * (r.half + Math.min(r.sw, 3) * 0.55);
      const x = p.x + p.rx * lane, z = p.z + p.rz * lane;
      const sx = p.x + p.rx * walk, sz = p.z + p.rz * walk;
      if (sx < BOUNDS.x0 + 4 || sx > BOUNDS.x1 - 3 || sz < BOUNDS.z0 + 3 || sz > BOUNDS.z1 - 1) continue;
      if (r.id !== 'sanayiic' && sx > SANAYI.x0 - 1 && sx < SANAYI.x1 + 1 && sz > SANAYI.z0 - 1 && sz < SANAYI.z1 + 1) continue;
      // kavşağa yakın değil (başka yolun asfaltı 9 m içinde)
      if (nearRoads(x, z, 16).some((o) => o.ri !== r.idx && o.d < RD[o.ri].half + 9)) continue;
      if (inDriveAny(sx, sz) || inDriveAny(x, z)) continue;
      if (fieldA(sx, sz) < 0) continue; // kaldırımı olmayan yer
      if (BUS_STOPS.some((b) => Math.hypot(b.sx - sx, b.sz - sz) < 10)) continue;
      SPOTS.push({ i: SPOTS.length, x: r2(x), z: r2(z), fx: r2(p.rx * side), fz: r2(p.rz * side), sx: r2(sx), sz: r2(sz), name: nearName(sx, sz) || r.name, r: 7 });
    }
  }
});

// --- hastane acil girişi (hastanenin önündeki cepler), liman, benzinlik, otogar ----------------------
const hd = DRIVES.find((d) => d.l.type === 'hastane');
const HOSPITAL = hd ? { key: 'hastane', name: 'Hastane — Acil Girişi', x: r1(hd.x0 + hd.dx * Math.min(hd.L, 4) * 0.5), z: r1(hd.z0 + hd.dz * Math.min(hd.L, 4) * 0.5), r: 7 } : null;
const lim = lotOf('liman');
const LIMAN_BAY = { key: 'liman', name: 'Liman Yükleme Alanı', x: Math.round(lim.x + 8), z: 112, r: 7 };
const bz = lotOf('benzinlik');
const bzC = toW(bz, 0, (bz.d / 2 + (6.6 + 11.9) / 2) / 1 - bz.d / 2); // pompa adalarının ortası (lot yerel z ≈ 9,25)
const GAS_STATION = { key: 'benzinlik', name: 'Benzinlik', x: r1(bzC.x), z: r1(bzC.z - 3) }; // istemci pompa alanı = z + 3
const og = lotOf('otogar');
const ogC = toW(og, -6, og.d / 2 - 4);
const OTOGAR_NEON = { key: 'neon', name: 'Neon Şehir Otogarı', x: r1(ogC.x), z: r1(ogC.z), r: 8 };

// --- kurye: satıcılar → mekânların önü ----------------------------------------------------------------
const KURYE_PICKUPS = VENDOR_SPOTS.map((v, i) => {
  const l = lotOf(v.lot);
  const lx = Math.max(-l.w / 2 + 2, Math.min(l.w / 2 - 2, v.x));
  const lz = Math.min(l.d / 2 - 1.5, v.z);
  const p = toW(l, lx, lz);
  return { i, key: v.key, name: v.name, food: v.food, x: r1(p.x), z: r1(p.z), r: 8 };
});
const DROP_KEYS = ['camii', 'banka', 'karakol', 'belediye', 'galeri', 'silah', 'modifiye', 'casino', 'spor', 'fabrika', 'netkafe', 'bar', 'cafe', 'ev', 'stadyum', 'park', 'liman', 'hastane', 'benzinlik', 'taksi_duragi', 'restoran', 'haber'];
const KURYE_DROPS = DROP_KEYS.map((k, i) => ({ i, key: k, name: NAMES[k], ...lotFront(lotOf(k)), r: 8 }));

// --- yol mesafeleri (m): noktalar arası en kısa yol (organik yol ağı) -----------------------------------
const POI = [...SPOTS.map((s) => [`r${s.i}`, s.x, s.z]), ['h', HOSPITAL.x, HOSPITAL.z], ...KURYE_PICKUPS.map((p) => [`k${p.i}`, p.x, p.z]), ...KURYE_DROPS.map((p) => [`d${p.i}`, p.x, p.z])];
const N = POI.length;
const M = new Uint16Array(N * N);
for (let a = 0; a < N; a++)
  for (let b = a + 1; b < N; b++) {
    const r = findPath(POI[a][1], POI[a][2], POI[b][1], POI[b][2]);
    // yolun başına / sonuna en yakın düğümle noktanın arası
    const st = r.pts[0];
    const add = st ? Math.hypot(st.x - POI[a][1], st.z - POI[a][2]) : 0;
    const L = Math.min(65000, Math.round((Number.isFinite(r.len) ? r.len : Math.hypot(POI[a][1] - POI[b][1], POI[a][2] - POI[b][2]) * 1.3) + add));
    M[a * N + b] = L;
    M[b * N + a] = L;
  }

// kurye ücret çarpanının referansı: 70 m'den uzun teslimlerin ortalama yol uzunluğu
let kS = 0, kN = 0;
KURYE_PICKUPS.forEach((a) => KURYE_DROPS.forEach((b) => {
  const L = M[POI.findIndex((p) => p[0] === `k${a.i}`) * N + POI.findIndex((p) => p[0] === `d${b.i}`)];
  if (Math.hypot(a.x - b.x, a.z - b.z) >= 70) {
    kS += L;
    kN += 1;
  }
}));
const KURYE_REF_LEN = Math.round(kS / Math.max(1, kN));
// --- Rıza Amca hikâyesi: kapı önü (at) + Amca'nın arabasını bıraktığı şerit (park) ---------------------
function nearLane(x, z) {
  const rs = nearRoads(x, z, 60).filter((o) => RD[o.ri].id !== 'otoyol').sort((a, b) => a.d - RD[a.ri].half - (b.d - RD[b.ri].half));
  const o = rs[0];
  const r = RD[o.ri];
  const k = Math.min(r.pts.length - 1, o.k + 6); // biraz ileride (kapının tam önünü kapatmasın)
  const p = r.pts[k];
  const side = (x - p.x) * p.rx + (z - p.z) * p.rz >= 0 ? 1 : -1;
  return { x: r1(p.x + p.rx * side * (r.half - 1.7)), z: r1(p.z + p.rz * side * (r.half - 1.7)) };
}
const storyAt = (type) => {
  const l = lotOf(type);
  const { fx, fz } = fwd(l);
  const t0 = l.d / 2 + (APRON[l.type] || 0) + 1.2;
  return { x: r1(l.x + fx * t0), z: r1(l.z + fz * t0) };
};
const STORY_PLACES = {};
for (const [key, type, name] of [['karakol', 'karakol', 'Karakol'], ['fabrika', 'fabrika', 'Fabrika'], ['liman', 'liman', 'Liman & Depo'], ['park', 'park', 'Park'], ['camii', 'camii', 'Camii'], ['silah', 'silah', 'Silahçı'], ['galeri', 'galeri', 'Galeri'], ['banka', 'banka', 'Banka'], ['berber', 'shops3a', 'Berber']]) {
  const at = storyAt(type);
  STORY_PLACES[key] = { at, park: nearLane(at.x, at.z), name };
}
for (const [key, name] of [['kofteci', 'Köfteci'], ['kokorecci', 'Kokoreççi']]) {
  const p = KURYE_PICKUPS.find((q) => q.key === key);
  STORY_PLACES[key === 'kokorecci' ? 'kokorec' : key] = { at: { x: p.x, z: p.z }, park: nearLane(p.x, p.z), name };
}
const AMCA_ARRIVE = nearLane(-118, -40); // sahil bulvarı, karakola bir sokak
const data = { STORY_PLACES, AMCA_ARRIVE, KURYE_REF_LEN, BUS_STOPS, BUS_LEGS, ROAD_SPOTS: SPOTS, HOSPITAL, LIMAN_BAY, GAS_STATION, OTOGAR_NEON, KURYE_PICKUPS, KURYE_DROPS };
const hdr = '// v239 — ORGANİK ŞEHİR meslek noktaları. ÜRETİLİR: node scripts/organik-isler.mjs — elle değiştirmeyin.\n// (src/components/City/organik planından; sunucu + istemci ortak, saf veri)\n';
fs.writeFileSync(path.join(here, '../functions/cityOrganicData.js'), hdr + Object.entries(data).map(([k, v]) => `export const ${k} = ${JSON.stringify(v)};`).join('\n') + '\n');
const b64 = Buffer.from(M.buffer).toString('base64');
fs.writeFileSync(path.join(here, '../functions/cityRoadDist.js'), `// v239 — organik şehirde noktalar arası yol mesafesi (m). ÜRETİLİR: node scripts/organik-isler.mjs\nconst KEYS = ${JSON.stringify(POI.map((p) => p[0]))};\nconst B64 = '${b64}';\nlet M = null;\nconst IDX = new Map(KEYS.map((k, i) => [k, i]));\nfunction mat() {\n  if (!M) {\n    const b = Buffer.from(B64, 'base64');\n    M = new Uint16Array(b.buffer, b.byteOffset, b.length / 2);\n  }\n  return M;\n}\n// a, b: 'r<yol kenarı>' · 'h' (hastane) · 'k<kurye alma>' · 'd<kurye teslim>' — yoksa null\nexport function roadDist(a, b) {\n  const i = IDX.get(a);\n  const j = IDX.get(b);\n  if (i == null || j == null) return null;\n  return i === j ? 0 : mat()[i * KEYS.length + j];\n}\n`);
console.log(`duraklar ${BUS_STOPS.length}, hat ${Math.round(ROUTE_LEN)} m, yol kenarı ${SPOTS.length}, kurye ${KURYE_PICKUPS.length}×${KURYE_DROPS.length}, mesafe tablosu ${N}×${N} (${b64.length} b64)`);
console.log('hastane', HOSPITAL, 'liman', LIMAN_BAY, 'benzinlik', GAS_STATION, 'otogar', OTOGAR_NEON);
void ROUTE;
