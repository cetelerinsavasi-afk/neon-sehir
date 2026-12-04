// =============================================================================
// DOLGU PARSELLERİ — yolların iki yanına, yola bakan, farklı boylarda bina parselleri.
// Semt: tepe mahallesi → bahçeli evler, merkez → yüksek apartmanlar, sanayi → alçak depolar.
// =============================================================================
import { LOTS, BOUNDS, SANAYI, WALKWAYS } from './plan.js';
import { RD, nearRoads, lotSD, lotCorners } from './terrain.js';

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
export function district(x, z) {
  if (Math.hypot((x + 46) / 1.15, z - 40) < 70 && z > -5) return 'tepe';
  if (x > SANAYI.x0 - 2 && x < SANAYI.x1 + 2 && z > SANAYI.z0 - 2 && z < SANAYI.z1 + 2) return 'sanayi';
  if (x < -75 || z > 60) return 'sahil';
  return 'merkez';
}
const SEA = { x0: BOUNDS.x0 + 10, x1: BOUNDS.x1 - 8, z0: BOUNDS.z0 + 6, z1: BOUNDS.z1 - 8 };

function polyOverlap(A, B) {
  // ayırıcı eksen (dışbükey 4'gen)
  for (const P of [A, B]) {
    for (let i = 0; i < 4; i++) {
      const a = P[i], b = P[(i + 1) % 4];
      const nx = b[1] - a[1], nz = -(b[0] - a[0]);
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const q of A) { const d = q[0] * nx + q[1] * nz; a0 = Math.min(a0, d); a1 = Math.max(a1, d); }
      for (const q of B) { const d = q[0] * nx + q[1] * nz; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
      if (a1 <= b0 || b1 <= a0) return false;
    }
  }
  return true;
}
export const inSanayi = (x, z, m = 3) => x > SANAYI.x0 - m && x < SANAYI.x1 + m && z > SANAYI.z0 - m && z < SANAYI.z1 + m;
const inWalk = (x, z, m = 1) => WALKWAYS.some((w) => x > w.x0 - m && x < w.x1 + m && z > w.z0 - m && z < w.z1 + m);
export function clearOfRoads(l, pad = 0.4) {
  if (lotCorners(l).some(([x, z]) => inSanayi(x, z))) return false;
  // yürüme yollarının üstüne parsel gelmesin (kenarlar + orta)
  {
    const c = lotCorners(l);
    const pts = [...c, [l.x, l.z], ...c.map((p, i) => [(p[0] + c[(i + 1) % 4][0]) / 2, (p[1] + c[(i + 1) % 4][1]) / 2])];
    if (pts.some(([x, z]) => inWalk(x, z))) return false;
    for (const w of WALKWAYS) {
      const xs = c.map((p) => p[0]), zs = c.map((p) => p[1]);
      if (Math.max(...xs) > w.x0 && Math.min(...xs) < w.x1 && Math.max(...zs) > w.z0 && Math.min(...zs) < w.z1) return false;
    }
  }
  // parsel kenarları boyunca örnek: hiçbir yolun kaldırımına girmesin
  const c = lotCorners(l);
  for (let e = 0; e < 4; e++) {
    const a = c[e], b = c[(e + 1) % 4];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const m = Math.ceil(len / 1.5);
    for (let k = 0; k <= m; k++) {
      const x = a[0] + ((b[0] - a[0]) * k) / m, z = a[1] + ((b[1] - a[1]) * k) / m;
      for (const o of nearRoads(x, z, 14)) if (o.d < RD[o.ri].outer + pad) return false;
    }
  }
  // iç noktalar (yol parselin ortasından geçmesin)
  const a = (l.face * Math.PI) / 180, fx = Math.sin(a), fz = Math.cos(a);
  for (let u = -0.35; u <= 0.36; u += 0.35) for (let v = -0.35; v <= 0.36; v += 0.35) {
    const x = l.x + fz * u * l.w + fx * v * l.d, z = l.z - fx * u * l.w + fz * v * l.d;
    for (const o of nearRoads(x, z, 14)) if (o.d < RD[o.ri].outer + pad) return false;
  }
  return true;
}
// bir noktadan (yol kenarı) normal yönünde, başka bir yolun kaldırımına kadar olan serbest derinlik
function freeDepth(x, z, nx, nz, self) {
  for (let t = 1; t <= 60; t += 0.5) {
    const px = x + nx * t, pz = z + nz * t;
    if (px < SEA.x0 || px > SEA.x1 || pz < SEA.z0 || pz > SEA.z1) return 99; // kıyı / şehir kenarı: arkada yol yok
    if (inSanayi(px, pz, 0)) return 99; // sanayi duvarı
    for (const o of nearRoads(px, pz, 14)) if (o.ri !== self && o.d < RD[o.ri].outer) return t;
  }
  return 99;
}
export function buildFillers() {
  const placed = LOTS.map((l) => ({ ...l, c: lotCorners(l, 0.8) }));
  const out = [];
  const R = rng(20261204);
  const order = ['bulvar', 'cevre', 'iskele', 'banka', 'cumhuriyet', 'stadbati', 'arena', 'spor', 'belediyecd', 'tepe', 'lale', 'gul', 'kivrim', 'carsi', 'meydan'];
  order.forEach((id) => {
    const r = RD.find((q) => q.id === id);
    if (!r) return;
    for (const side of [1, -1]) {
      let k = 4;
      while (k < r.pts.length - 4) {
        const p = r.pts[k];
        const dist = district(p.x, p.z);
        const W = dist === 'tepe' ? 13 + R() * 5 : 18 + R() * 8;
        // parselin ön kenarı yolun kirişine paralel: k … k+W arası
        const k2 = Math.min(r.pts.length - 1, k + Math.round(W));
        const q = r.pts[k2];
        let dx = q.x - p.x, dz = q.z - p.z;
        const L = Math.hypot(dx, dz);
        if (L < 6) { k += 3; continue; }
        dx /= L; dz /= L;
        // yola dik, bu tarafa doğru birim (sağ normal * side)
        let nx = -dz * side, nz = dx * side;
        const mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2;
        // kavisin içinde ön kenar yolu kesmesin diye biraz geri çekil
        const sag = Math.max(0, ...r.pts.slice(k, k2 + 1).map((s) => (s.x - mx) * nx + (s.z - mz) * nz));
        const off = r.outer + 0.8 + sag;
        let ok = null;
        // v3: arkadaki boşluk (bir sonraki yolun kaldırımına kadar). İki yol arasındaki ada darsa bina adanın
        // yarısını alır, arkasına karşı yola bakan bina sığar (sırt sırta) → binanın arkasından yol geçmez.
        const T = freeDepth(mx + nx * off, mz + nz * off, nx, nz, r.idx);
        let dMax = Infinity;
        if (T < 21) dMax = 0; // çok dar şerit: bina yok (yeşil alan) — arkası yola bakan bina olmasın
        else if (T < 52) dMax = (T - 1) / 2;
        const depths = (dist === 'tepe' ? [16, 13, 12, 11, 10] : [24, 20, 17, 15, 13, 11, 10]).filter((D) => D <= dMax);
        for (const D of depths) {
          const cx = mx + nx * (off + D / 2), cz = mz + nz * (off + D / 2);
          if (cx < SEA.x0 || cx > SEA.x1 || cz < SEA.z0 || cz > SEA.z1) continue;
          const face = (Math.atan2(-nx, -nz) * 180) / Math.PI; // önü yola bakar
          const l = { type: 'filler', x: cx, z: cz, face, w: L, d: D, dist, seed: Math.floor(R() * 1e6), road: id };
          const c = lotCorners(l);
          if (c.some(([x, z]) => x < SEA.x0 || x > SEA.x1 || z < SEA.z0 || z > SEA.z1)) continue;
          const cp = lotCorners(l, 0.6);
          if (placed.some((o) => polyOverlap(cp, o.c))) continue;
          if (!clearOfRoads(l)) continue;
          ok = l;
          break;
        }
        if (ok) {
          out.push(ok);
          placed.push({ ...ok, c: lotCorners(ok, 0.6) });
          k = k2 + 1 + Math.floor(R() * 3);
        } else k += 1;
      }
    }
  });
  // 2. tur: yola bakmayan iç boşluklar (arka binalar) — en yakın yolun yönüne hizalı
  const sizes = [[24, 20], [20, 18], [18, 16], [16, 15]];
  for (let z = BOUNDS.z0 + 12; z < BOUNDS.z1 - 10; z += 3) {
    for (let x = BOUNDS.x0 + 14; x < BOUNDS.x1 - 10; x += 3) {
      const rs = nearRoads(x, z, 60).sort((p, q) => p.d - q.d);
      if (!rs.length || rs[0].d < RD[rs[0].ri].outer + 2) continue;
      const p = RD[rs[0].ri].pts[rs[0].k];
      // önü en yakın yola baksın
      let nx = x - p.x, nz = z - p.z;
      const nl = Math.hypot(nx, nz) || 1;
      nx /= nl; nz /= nl;
      const face = (Math.atan2(-nx, -nz) * 180) / Math.PI;
      const dist = district(x, z);
      for (const [W, D] of sizes) {
        const l = { type: 'filler', x, z, face, w: W, d: D, dist, seed: Math.floor(R() * 1e6), road: 'ic', back: true };
        const c = lotCorners(l);
        if (c.some(([cx, cz]) => cx < SEA.x0 || cx > SEA.x1 || cz < SEA.z0 || cz > SEA.z1)) continue;
        const cp = lotCorners(l, 0.8);
        if (placed.some((o) => Math.abs(o.x - x) < 60 && Math.abs(o.z - z) < 60 && polyOverlap(cp, o.c))) continue;
        if (!clearOfRoads(l, 1.2)) continue;
        out.push(l);
        placed.push({ ...l, c: lotCorners(l, 0.8) });
        break;
      }
    }
  }
  return out;
}
export { lotSD };
