// =============================================================================
// ARAZİ + YOL YÜKSEKLİKLERİ (three.js yok). Tek kaynak: yürüme / araç / çizim aynı ızgarayı kullanır.
// =============================================================================
import { ROADS, LOTS, BOUNDS, APRON } from './plan.js';
import { roadPoints, lotCorners } from './geom.js';

const sstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// doğal arazi: kıyılar alçak, iç kısım plato, güneybatıda camiinin tepesi, hafif dalgalar
export function H0(x, z) {
  const dW = x - BOUNDS.x0;
  const dS = BOUNDS.z1 - z;
  const d = Math.min(dW, dS);
  let h = 0.25 + 8.2 * sstep(6, 95, d);
  h += 5 * Math.exp(-((x + 46) ** 2) / (2 * 34 ** 2) - (z - 35) ** 2 / (2 * 26 ** 2)) * (1 - 0.65 * sstep(48, 72, z)); // tepe mahallesi (v3: denize bakan güney yamacı daha yumuşak)
  h += 2.2 * sstep(-60, -175, z); // kuzey biraz yüksek
  h += 1.3 * Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.017 - 0.4) * sstep(10, 60, d); // hafif dalga
  // sanayi düzlüğü (doğu) — düz kalsın
  const ind = sstep(95, 110, x) * sstep(-70, -55, z) * (1 - sstep(25, 40, z));
  h = h * (1 - ind) + 7.2 * ind;
  // v3: düzlenmiş alanlar (iki yol arasındaki ada tek düz parsel olsun → zemini havada kalmasın)
  for (const f of FLATS) {
    const dx = Math.max(f.x0 - x, 0, x - f.x1), dz = Math.max(f.z0 - z, 0, z - f.z1);
    const k = 1 - sstep(0, f.b, Math.hypot(dx, dz));
    if (k > 0) h = h * (1 - k) + f.h * k;
  }
  return h;
}
// spor salonu ↔ internet kafe adası (Spor Caddesi ile Lale Sokağı arası)
const FLATS = [{ x0: 24, x1: 90, z0: -6, z1: 30, h: 8.9, b: 22 }];

// --- yollar: örnekler + boy kesiti --------------------------------------------------
export const RD = ROADS.map((r, idx) => {
  const { pts, loop } = roadPoints(r, 1);
  return { ...r, idx, pts, loop, half: r.w / 2, outer: r.w / 2 + r.sw };
});
// mekânsal karma (yol örnekleri)
const CELL = 8;
const hashKey = (i, j) => i * 100003 + j;
const SH = new Map();
RD.forEach((r) => r.pts.forEach((p, k) => {
  const key = hashKey(Math.floor(p.x / CELL), Math.floor(p.z / CELL));
  let a = SH.get(key);
  if (!a) SH.set(key, (a = []));
  a.push([r.idx, k]);
}));
// en yakın örnek (her yol için ayrı) — r: arama yarıçapı
export function nearRoads(x, z, rad = 20) {
  const out = new Map();
  const i0 = Math.floor((x - rad) / CELL), i1 = Math.floor((x + rad) / CELL);
  const j0 = Math.floor((z - rad) / CELL), j1 = Math.floor((z + rad) / CELL);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const a = SH.get(hashKey(i, j));
    if (!a) continue;
    for (const [ri, k] of a) {
      const p = RD[ri].pts[k];
      const d = Math.hypot(p.x - x, p.z - z);
      if (d > rad) continue;
      const o = out.get(ri);
      if (!o || d < o.d) out.set(ri, { ri, k, d });
    }
  }
  // örnekler arası: doğrusal parçaya dik uzaklık (daha düzgün kenar)
  for (const o of out.values()) {
    const r = RD[o.ri];
    const p = r.pts[o.k];
    const lat = (x - p.x) * p.rx + (z - p.z) * p.rz;
    const lon = (x - p.x) * p.dx + (z - p.z) * p.dz;
    o.lat = lat;
    o.d = Math.abs(lon) < 0.75 ? Math.abs(lat) : o.d;
  }
  return [...out.values()];
}

// boy kesiti: doğal araziyi yumuşat, öncekilerle kesişimde sabitle, eğimi sınırla
const MAXG = 0.115; // v3: en dik %11,5 (eskiden %13) — araba takılmadan çıkar
function profile(r) {
  const n = r.pts.length;
  const raw = r.pts.map((p) => H0(p.x, p.z));
  const W = 14;
  const sm = raw.map((_, i) => {
    let s = 0, c = 0;
    for (let k = -W; k <= W; k++) {
      const j = i + k;
      if (r.loop) { s += raw[(j + n) % n]; c++; } else if (j >= 0 && j < n) { s += raw[j]; c++; }
    }
    return s / c;
  });
  // sabitleme: daha önce işlenen yolların asfaltı içindeki örnekler
  const pin = new Array(n).fill(null);
  r.pts.forEach((p, i) => {
    for (const o of nearRoads(p.x, p.z, 12)) {
      if (o.ri >= r.idx || !RD[o.ri].h) continue;
      const q = RD[o.ri];
      if (o.d <= q.half + 0.5) {
        pin[i] = q.h[o.k];
        break;
      }
    }
  });
  const idx = pin.map((v, i) => (v == null ? -1 : i)).filter((i) => i >= 0);
  const h = sm.slice();
  if (idx.length) {
    const delta = (i) => pin[i] - sm[i];
    for (let i = 0; i < n; i++) {
      if (pin[i] != null) { h[i] = pin[i]; continue; }
      // en yakın sabitler (yay boyunca)
      let a = -1, b = -1;
      for (const j of idx) { if (j < i) a = j; else if (j > i && b < 0) b = j; }
      if (r.loop) {
        if (a < 0) a = idx.at(-1);
        if (b < 0) b = idx[0];
        const da = (i - a + n) % n, db = (b - i + n) % n;
        const t = da / (da + db || 1);
        h[i] = sm[i] + delta(a) * (1 - t) + delta(b) * t;
      } else if (a >= 0 && b >= 0) {
        const t = (i - a) / (b - a);
        h[i] = sm[i] + delta(a) * (1 - t) + delta(b) * t;
      } else {
        const j = a >= 0 ? a : b;
        const fall = Math.max(0, 1 - Math.abs(i - j) / 60);
        h[i] = sm[i] + delta(j) * fall;
      }
    }
  }
  // v3: iki sabit arası belirgin iniş / çıkışsa (eğim > %6) yol araziyi değil düzgün bir rampayı izler:
  // ortası sabit eğimli, uçları (kavşağa giriş / çıkış) 9 m'lik yumuşak geçişli. Önce tırmanıp sonra
  // dik inen (hörgüçlü) yokuş kalmaz.
  if (idx.length > 1) {
    const segs = r.loop ? idx.map((a, t) => [a, idx[(t + 1) % idx.length]]) : idx.slice(0, -1).map((a, t) => [a, idx[t + 1]]);
    segs.forEach(([a, b]) => {
      const len = r.loop ? (b - a + n) % n || n : b - a;
      if (len < 6) return;
      const need = Math.abs(pin[b] - pin[a]) / len;
      if (need < 0.06) return;
      const q = Math.min(0.3, 9 / len);
      const wts = [];
      for (let k = 0; k < len; k++) {
        const t = (k + 0.5) / len;
        wts.push(Math.min(1, t / q, (1 - t) / q));
      }
      const tot = wts.reduce((x, y) => x + y, 0);
      let acc = 0;
      for (let k = 1; k < len; k++) {
        acc += wts[k - 1];
        h[(a + k) % n] = pin[a] + (pin[b] - pin[a]) * (acc / tot);
      }
    });
  }
  // eğim sınırı (ileri / geri), sabitler korunur. İki sabit arası gerekenden dikse sınır o aralıkta
  // gerektiği kadar gevşer (basamak oluşmasın, eğim aralığa eşit yayılsın)
  const gl = new Array(n).fill(MAXG);
  if (idx.length) {
    const segs = r.loop ? idx.map((a, t) => [a, idx[(t + 1) % idx.length]]) : idx.slice(0, -1).map((a, t) => [a, idx[t + 1]]);
    segs.forEach(([a, b]) => {
      const len = r.loop ? (b - a + n) % n || n : b - a;
      if (len < 2) return;
      const need = (Math.abs(pin[b] - pin[a]) / len) * 1.03;
      if (need > MAXG) for (let k = 1; k < len; k++) gl[(a + k) % n] = need;
    });
  }
  for (let pass = 0; pass < 8; pass++) {
    for (let i = 1; i < n; i++) if (pin[i] == null) h[i] = Math.max(h[i - 1] - gl[i], Math.min(h[i - 1] + gl[i], h[i]));
    for (let i = n - 2; i >= 0; i--) if (pin[i] == null) h[i] = Math.max(h[i + 1] - gl[i], Math.min(h[i + 1] + gl[i], h[i]));
  }
  // v3: dikey kurplar — eğim değişimi yumuşasın (tepede / dipte ani kırılma olmasın). Geniş pencereli
  // ortalama, sabitlere yaklaştıkça etkisi azalır (kavşak yüksekliği bozulmaz)
  const pinDist = new Array(n).fill(1e9);
  idx.forEach((j) => { for (let i = 0; i < n; i++) { const d = r.loop ? Math.min((i - j + n) % n, (j - i + n) % n) : Math.abs(i - j); if (d < pinDist[i]) pinDist[i] = d; } });
  for (let pass = 0; pass < 4; pass++) {
    const c = h.slice();
    const R = 9;
    for (let i = 0; i < n; i++) {
      if (pin[i] != null) continue;
      let s = 0, cnt = 0;
      for (let k = -R; k <= R; k++) {
        const j = i + k;
        if (r.loop) { s += c[(j + n) % n]; cnt++; } else if (j >= 0 && j < n) { s += c[j]; cnt++; }
      }
      const wgt = Math.min(1, pinDist[i] / 10);
      h[i] = c[i] * (1 - wgt) + (s / cnt) * wgt;
    }
  }
  // dikey kurp sonrası eğim sınırı tekrar (kavşak ucunda yığılma olmasın)
  for (let pass = 0; pass < 8; pass++) {
    for (let i = 1; i < n; i++) if (pin[i] == null) h[i] = Math.max(h[i - 1] - gl[i], Math.min(h[i - 1] + gl[i], h[i]));
    for (let i = n - 2; i >= 0; i--) if (pin[i] == null) h[i] = Math.max(h[i + 1] - gl[i], Math.min(h[i + 1] + gl[i], h[i]));
  }
  // son yumuşatma (sabitler hariç)
  for (let pass = 0; pass < 3; pass++) {
    const c = h.slice();
    for (let i = 0; i < n; i++) {
      if (pin[i] != null) continue;
      const a = r.loop ? c[(i - 1 + n) % n] : c[Math.max(0, i - 1)];
      const b = r.loop ? c[(i + 1) % n] : c[Math.min(n - 1, i + 1)];
      h[i] = (a + 2 * c[i] + b) / 4;
    }
  }
  return h;
}
RD.forEach((r) => (r.h = profile(r)));
// --- parselleri önlerindeki yola yasla ve yolun kıvrımına göre döndür ---------------------------
// Girişin baktığı yön (ön ya da yan) en yakın yola dik olur; ön kenar (+ ön döşeme) kaldırımdan 'gap' m geride durur.
const SIDEWALK_APRON = new Set(); // v3: benzinliğin pist alanı kaldırımdan önce biter (kaldırım kesintisiz, iki araç ağzı)
function entryDir(l) {
  const a = (l.face * Math.PI) / 180, fx = Math.sin(a), fz = Math.cos(a);
  if (l.side === 'sag') return { dx: fz, dz: -fx, half: l.w / 2, span: l.d };
  if (l.side === 'sol') return { dx: -fz, dz: fx, half: l.w / 2, span: l.d };
  return { dx: fx, dz: fz, half: l.d / 2, span: l.w };
}
export function frontGap(l) {
  const e = entryDir(l);
  const px = -e.dz, pz = e.dx; // girişe dik (kenar boyunca)
  let g = Infinity;
  for (let u = -e.span / 2 + 2; u <= e.span / 2 - 2 + 1e-6; u += 1) {
    const x = l.x + px * u + e.dx * (e.half + 0.01), z = l.z + pz * u + e.dz * (e.half + 0.01);
    for (let t = 0; t <= 30; t += 0.25) {
      const hx = x + e.dx * t, hz = z + e.dz * t;
      if (nearRoads(hx, hz, 14).some((o) => o.d <= RD[o.ri].outer)) {
        g = Math.min(g, t);
        break;
      }
    }
  }
  return g;
}
function alignLot(l) {
  const e = entryDir(l);
  const x = l.x + e.dx * (e.half + 6), z = l.z + e.dz * (e.half + 6);
  const rs = nearRoads(x, z, 24).sort((p, q) => p.d - RD[p.ri].outer - (q.d - RD[q.ri].outer));
  if (!rs.length) return;
  const p = RD[rs[0].ri].pts[rs[0].k];
  // yoldan parsele doğru normal → giriş yönü bunun tersi
  const sgn = (l.x - p.x) * p.rx + (l.z - p.z) * p.rz >= 0 ? 1 : -1;
  const Dx = -p.rx * sgn, Dz = -p.rz * sgn;
  let a;
  if (l.side === 'sag') a = Math.atan2(-Dz, Dx);
  else if (l.side === 'sol') a = Math.atan2(Dz, -Dx);
  else a = Math.atan2(Dx, Dz);
  const old = (l.face * Math.PI) / 180;
  const diff = Math.atan2(Math.sin(a - old), Math.cos(a - old));
  if (Math.abs(diff) < 0.6) l.face = Math.round(((old + diff) * 180) / Math.PI * 10) / 10;
}
export function snapLot(l) {
  if (!l.noAlign) alignLot(l);
  const e = entryDir(l);
  const ap = APRON[l.type] || 0;
  const target = Math.max(0.5, SIDEWALK_APRON.has(l.type) ? ap - 2.5 : ap, l.bays || 0);
  let moved = 0;
  for (let it = 0; it < 6; it++) {
    const g = frontGap(l);
    if (!Number.isFinite(g)) break;
    const s = g - target;
    if (Math.abs(s) < 0.15) break;
    const step = Math.max(-8 - moved, Math.min(8 - moved, s));
    l.x += e.dx * step;
    l.z += e.dz * step;
    moved += step;
  }
  l.snap = Math.round(moved * 10) / 10;
  return l;
}
if (!LOTS.__snapped) {
  LOTS.forEach((l) => !l.noSnap && snapLot(l));
  LOTS.__snapped = true;
}
export function roadH(ri, k) {
  return RD[ri].h[k];
}

// --- parseller: zemin yüksekliği = önündeki yolun yüksekliği --------------------------
export const LOT_H = new Map();
export function lotPadHeight(l) {
  // girişin baktığı yoldaki yükseklik (yan girişli otoparkta yan yol)
  const e = entryDir(l);
  const px = l.x + e.dx * (e.half + 3), pz = l.z + e.dz * (e.half + 3);
  const rs = nearRoads(px, pz, 16).sort((p, q) => p.d - RD[p.ri].outer - (q.d - RD[q.ri].outer));
  if (rs.length) return RD[rs[0].ri].h[rs[0].k];
  return H0(l.x, l.z);
}
// nokta dönmüş dikdörtgenin içinde mi (pay: m) → içerideyse dış kenara uzaklık negatif
export function lotSD(l, x, z) {
  const a = (l.face * Math.PI) / 180;
  const fx = Math.sin(a), fz = Math.cos(a);
  const dx = x - l.x, dz = z - l.z;
  const v = dx * fx + dz * fz; // ileri
  const u = dx * fz - dz * fx; // sağ
  const qx = Math.abs(u) - l.w / 2, qz = Math.abs(v) - l.d / 2;
  const ox = Math.max(qx, 0), oz = Math.max(qz, 0);
  return Math.hypot(ox, oz) + Math.min(Math.max(qx, qz), 0);
}
export { lotCorners };
