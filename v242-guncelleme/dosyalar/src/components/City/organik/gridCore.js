// =============================================================================
// v239 — ORGANİK ŞEHİR ZEMİN IZGARASI (three.js yok — sunucu / düğüm betiği de kullanabilir).
// Parseller + yükseklikler + araç girişleri + 1 m'lik ızgaralar: zemin (G), parsel döşemesi (S),
// asfalt / kaldırım alanları (FA, FS), döşeme ağırlıkları (PV taş, BT beton).
// Izgaralar oyun açılırken HESAPLANMAZ: gridData.js'te hazır (scripts/organik-izgara.mjs üretir;
// tests/city/organik-grid.test.mjs güncel olduğunu denetler). Hazır veri yoksa / uymuyorsa burada hesaplanır.
// =============================================================================
import { LOTS, BOUNDS, APRON, WALKWAYS, PARKLETS, PICNICS } from './plan.js';
import { RD, H0, nearRoads, lotPadHeight, lotSD } from './terrain.js';
import { buildFillers, inSanayi } from './fill.js';

const sstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const rad = (d) => (d * Math.PI) / 180;
const fwd = (l) => {
  const a = rad(l.face);
  return { fx: Math.sin(a), fz: Math.cos(a), rx: Math.cos(a), rz: -Math.sin(a) };
};
// --- yükseklik ızgarası (1 m) ------------------------------------------------------------
export const GRID = { x0: -150, z0: -210, x1: 230, z1: 125, res: 1 };
GRID.W = Math.round((GRID.x1 - GRID.x0) / GRID.res) + 1;
GRID.H = Math.round((GRID.z1 - GRID.z0) / GRID.res) + 1;
export const G = new Float32Array(GRID.W * GRID.H); // zemin
export const S = new Float32Array(GRID.W * GRID.H); // yüzey üstü (kaldırım / parsel döşemesi)
export const CITY = (x, z) => x >= BOUNDS.x0 - 2 && x <= BOUNDS.x1 + 2 && z >= BOUNDS.z0 - 6 && z <= BOUNDS.z1 + 1;

export const ALL_LOTS = [];
export const DRIVES = [];
// sanayi sitesinin zemini: iç caddenin boy kesitini izler (batı kapısı ↔ doğu kapısı, hafif eğimli beton)
let SAN_PROF = null;
export function sanH(x) {
  if (!SAN_PROF) return 7.5;
  const P = SAN_PROF;
  if (x <= P[0][0]) return P[0][1];
  for (let i = 1; i < P.length; i++) if (x <= P[i][0]) {
    const t = (x - P[i - 1][0]) / (P[i][0] - P[i - 1][0]);
    return P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t;
  }
  return P.at(-1)[1];
}
// yürüme yolu (yaya) yüksekliği: iki ucundaki kaldırıma göre doğrusal
function walkH(w, z) {
  const t = Math.max(0, Math.min(1, (z - w.z0) / (w.z1 - w.z0)));
  return w.h0 + (w.h1 - w.h0) * t;
}
export function walkAt(x, z, m = 0) {
  for (const w of WALKWAYS) if (x >= w.x0 - m && x <= w.x1 + m && z >= w.z0 - m && z <= w.z1 + m) return w;
  return null;
}

// araç girişi: parselin (ya da ön döşemesinin) kenarından yola kadar asfalt bağlantı (kaldırım indirilir)
// spec: { x: yanal konum, w: genişlik } — benzinlik gibi iki ağızlı (giriş / çıkış) parseller için birden çok
function makeDrive(l, spec = null) {
  const { fx, fz, rx, rz } = fwd(l);
  let dx = fx, dz = fz, half = l.d / 2, lx = rx, lz = rz, span = l.w;
  if (l.side === 'sag') [dx, dz, half, lx, lz, span] = [rx, rz, l.w / 2, -fx, -fz, l.d];
  if (l.side === 'sol') [dx, dz, half, lx, lz, span] = [-rx, -rz, l.w / 2, fx, fz, l.d];
  const ex = spec ? spec.x : l.entX || 0;
  const hw = Math.min(span / 2, (spec ? spec.w : l.entW || 8) / 2);
  const from = half + (spec ? APRON[l.type] || 0 : 0) - 0.2;
  const x0 = l.x + dx * from + lx * ex, z0 = l.z + dz * from + lz * ex;
  let L = 0, rh = l.pad;
  for (let t = 0; t < 30; t += 0.25) {
    const px = x0 + dx * t, pz = z0 + dz * t;
    const rs = nearRoads(px, pz, 14).filter((o) => o.d <= RD[o.ri].half - 0.4);
    if (rs.length) {
      L = t;
      rh = RD[rs[0].ri].h[rs[0].k];
      break;
    }
  }
  if (!L) return null;
  return { l, x0, z0, dx, dz, lx, lz, hw, L, h0: l.pad, h1: rh, bays: spec ? 0 : l.bays || 0 };
}
export function inDrive(d, x, z) {
  const px = x - d.x0, pz = z - d.z0;
  const t = px * d.dx + pz * d.dz, s = px * d.lx + pz * d.lz;
  if (t < -0.3 || t > d.L + 0.2 || Math.abs(s) > d.hw) return null;
  return t;
}
function driveSD(d, x, z) {
  const px = x - d.x0, pz = z - d.z0;
  const t = px * d.dx + pz * d.dz, s = px * d.lx + pz * d.lz;
  const qx = Math.abs(t - (d.L - 0.05) / 2) - (d.L + 0.55) / 2, qz = Math.abs(s) - d.hw;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
}
export function driveAt(x, z) {
  for (const d of DRIVES) {
    const t = inDrive(d, x, z);
    if (t != null) return { d, t };
  }
  return null;
}

// yol alanları (işaretli uzaklık, m): FA < 0 asfalt, FS < 0 kaldırım dış kenarının içi. Kavşak köşelerinde
// asfalt yumuşak birleşir (bordür dönüşü yuvarlak), kaldırımlar tek parça olur (üst üste binme yok).
export const FA = new Float32Array(GRID.W * GRID.H);
export const FS = new Float32Array(GRID.W * GRID.H);
const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0);
  return Math.min(a, b) - (h * h) / (4 * k);
};
function roadFields(x, z, rs) {
  // rs: nearRoads sonucu. Paralel uç uca birleşen yollarda (Banka Cd. → Sahil Blv.) şişme olmasın: sert min
  let a = Infinity, s = Infinity, ad = null;
  const list = rs.map((o) => {
    const r = RD[o.ri], p = r.pts[o.k];
    return { v: o.d - r.half, w: o.d - r.outer, dx: p.dx, dz: p.dz };
  }).sort((p, q) => p.v - q.v);
  for (const e of list) {
    if (a === Infinity) {
      a = e.v;
      ad = e;
    } else {
      const par = Math.abs(e.dx * ad.dx + e.dz * ad.dz) > 0.85;
      a = par ? Math.min(a, e.v) : smin(a, e.v, 3.2);
    }
    s = Math.min(s, e.w);
  }
  for (const d of DRIVES) {
    const v = driveSD(d, x, z);
    if (v < 6) a = Math.min(a, v);
  }
  for (const w of WALKWAYS) {
    const qx = Math.abs(x - (w.x0 + w.x1) / 2) - (w.x1 - w.x0) / 2, qz = Math.abs(z - (w.z0 + w.z1) / 2) - (w.z1 - w.z0) / 2;
    s = Math.min(s, Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0));
  }
  return [Math.min(a, 99), Math.min(s, 99)];
}
export function computeGrid(lots) {
  // parsel çevresi: yükseklik farkına göre uzun, yumuşak şev (istinat duvarı yok)
  const LI = lots.map((l) => {
    const diff = Math.abs(l.pad - H0(l.x, l.z));
    const bd = Math.max(6, Math.min(20, diff * 3.2));
    return { l, bd, r: Math.hypot(l.w, l.d) / 2 + bd + 1 };
  });
  for (const w of WALKWAYS) {
    // uçlardaki kaldırım yüksekliği
    const hAt = (x, z) => {
      const rs = nearRoads(x, z, 16).sort((p, q) => p.d - q.d);
      return rs.length ? RD[rs[0].ri].h[rs[0].k] : H0(x, z);
    };
    const cx = (w.x0 + w.x1) / 2;
    w.h0 = hAt(cx, w.z0 - 2);
    const el = w.endLot && lots.find((q) => q.type === w.endLot);
    w.h1 = el ? el.pad : hAt(cx, w.z1 + 2);
  }
  for (let j = 0; j < GRID.H; j++) {
    const z = GRID.z0 + j * GRID.res;
    for (let i = 0; i < GRID.W; i++) {
      const x = GRID.x0 + i * GRID.res;
      let t = H0(Math.max(BOUNDS.x0, Math.min(BOUNDS.x1 + 30, x)), Math.max(BOUNDS.z0 - 30, Math.min(BOUNDS.z1, z)));
      if (x < BOUNDS.x0 || z > BOUNDS.z1) t = 0.25; // kordon / rıhtım
      // sanayi sitesi: iç caddenin boy kesitini izleyen beton
      const sk = inSanayi(x, z, 0) ? 1 : inSanayi(x, z, 6) ? 0.5 : 0;
      if (sk) t = t * (1 - sk) + sanH(x) * sk;
      // parseller: içi düz, dışı yükseklik farkıyla orantılı mesafede araziye iner
      let wl = 0, pad = 0, inLot = false;
      for (const q of LI) {
        if (Math.abs(x - q.l.x) > q.r || Math.abs(z - q.l.z) > q.r) continue;
        const sd = lotSD(q.l, x, z);
        const w = sd <= 0 ? 1 : 1 - sstep(0, q.bd, sd);
        if (w > wl) {
          wl = w;
          pad = q.l.pad;
          inLot = sd <= 0.2;
        }
      }
      const rs = nearRoads(x, z, 24);
      // yollar: asfaltla kaldırım HER ZAMAN yolun yüksekliğinde (araç yola gömülmez)
      let wr = 0, rh = -Infinity, coreH = -Infinity, asH = -Infinity;
      for (const o of rs) {
        const r = RD[o.ri];
        const core = o.d <= r.outer + 0.2;
        const w = core ? 1 : 1 - sstep(0, 8, o.d - r.outer - 0.2);
        if (o.d <= r.half + 0.05) asH = Math.max(asH, r.h[o.k]); // kavşakta: asfaltın yüksekliği önce gelir
        if (core) coreH = Math.max(coreH, r.h[o.k]);
        if (w > wr + 1e-4) {
          wr = w;
          rh = r.h[o.k];
        }
      }
      let h = t * (1 - wl) + pad * wl;
      let s = 0;
      if (coreH > -Infinity) h = asH > -Infinity ? asH : coreH;
      else if (inLot) {
        h = pad;
        s = 0.14;
      } else if (wr > 0) h = h * (1 - wr) + rh * wr;
      // yürüme yolu: iki ucundaki kaldırımı birleştiren düzgün eğim
      const wk = walkAt(x, z, 0.6);
      if (wk && coreH === -Infinity) h = walkH(wk, z);
      // araç girişleri: kaldırım indirilir, parselden yola eğimli asfalt
      const dv = DRIVES.length ? driveAt(x, z) : null;
      if (dv) {
        const k = Math.max(0, Math.min(1, dv.t / dv.d.L));
        const hd = dv.d.h0 + (dv.d.h1 - dv.d.h0) * k;
        // yolun asfaltında yolun yüksekliği kalır
        if (asH === -Infinity) h = hd;
      }
      const kk = j * GRID.W + i;
      const [fa, fs] = roadFields(x, z, rs);
      G[kk] = h;
      S[kk] = s;
      FA[kk] = fa;
      FS[kk] = fs;
    }
  }
}
function gAt(arr, x, z) {
  const fx = (x - GRID.x0) / GRID.res, fz = (z - GRID.z0) / GRID.res;
  const i = Math.max(0, Math.min(GRID.W - 2, Math.floor(fx)));
  const j = Math.max(0, Math.min(GRID.H - 2, Math.floor(fz)));
  const u = Math.max(0, Math.min(1, fx - i)), v = Math.max(0, Math.min(1, fz - j));
  const k = j * GRID.W + i;
  return arr[k] * (1 - u) * (1 - v) + arr[k + 1] * u * (1 - v) + arr[k + GRID.W] * (1 - u) * v + arr[k + GRID.W + 1] * u * v;
}
export const groundAt = (x, z) => gAt(G, x, z);
// v242 — ŞEHİR KENARI DUDAĞI: şehrin zemin kareleri kuzeyde (park) ve doğuda (karargahlar / otoyol) kenardan ~3 m
// dışarı taşar. Eskiden taşan şerit şehrin yüksekliğinde düz devam ediyordu → dış arazinin (park) 15–20 cm üstünde
// kalıp parkın yollarını örtüyor, ucunda basamak bırakıyor, yürürken ayak gömülüyordu. Artık kenardan dışarı doğru
// yumuşakça 1 m iner (dış arazinin altına girer); fizik de aynı yüksekliği kullanır (outerWorld › W.groundAt).
export const LIP_W = 3.2;
export function lipDist(x, z) {
  return Math.max(BOUNDS.z0 - z, x - BOUNDS.x1);
}
export function lipDrop(x, z) {
  const d = lipDist(x, z);
  if (d <= 0) return 0;
  const t = Math.min(1, d / LIP_W);
  return t * t * (3 - 2 * t);
}
// taşan şeridin görünen yüksekliği (şerit dışında null)
export function cityLipH(x, z) {
  const d = lipDist(x, z);
  if (d <= 0 || d > LIP_W + 1.5 || x < BOUNDS.x0 - 2 || z > BOUNDS.z1 + 1) return null;
  return groundAt(x, z) - 0.03 - lipDrop(x, z);
}
export const fieldA = (x, z) => gAt(FA, x, z);
export const fieldS = (x, z) => gAt(FS, x, z);
// yüzey türleri: görünen yol / kaldırım ağıyla birebir aynı (aynı alanlardan) → araç görünmez basamağa takılmaz
export const ASPH_Y = 0.02, WALK_Y = 0.17;
export const STAIRS = [];
function stairsAt(x, z) {
  for (const st of STAIRS) {
    const px = x - st.x, pz = z - st.z;
    const t = px * st.dx + pz * st.dz, s = px * -st.dz + pz * st.dx;
    if (t < 0 || t > st.L || Math.abs(s) > st.width / 2) continue;
    return st.y0 + st.rh * Math.min(st.n, Math.floor(t / st.run) + 1);
  }
  return null;
}
export function surfaceAt(x, z) {
  const sh = STAIRS.length ? stairsAt(x, z) : null;
  if (sh != null) return sh;
  const g = gAt(G, x, z);
  if (gAt(FA, x, z) < 0) return g + ASPH_Y;
  if (gAt(FS, x, z) < 0) return g + WALK_Y;
  const i = Math.round((x - GRID.x0) / GRID.res), j = Math.round((z - GRID.z0) / GRID.res);
  const s = i >= 0 && j >= 0 && i < GRID.W && j < GRID.H ? S[j * GRID.W + i] : 0;
  return g + (s > 0.1 ? s : 0);
}

export function walkPad(l) {
  const w = WALKWAYS.find((q) => q.id === l.walk);
  const rs = (x, z) => nearRoads(x, z, 16).sort((p, q) => p.d - q.d);
  const hAt = (x, z) => {
    const r = rs(x, z);
    return r.length ? RD[r[0].ri].h[r[0].k] : H0(x, z);
  };
  const cx = (w.x0 + w.x1) / 2;
  const h0 = hAt(cx, w.z0 - 2), h1 = hAt(cx, w.z1 + 2);
  const t = (l.z - w.z0) / (w.z1 - w.z0);
  return h0 + (h1 - h0) * t;
}
// v5: camlı ofis tarzı binalar (banka, haber ajansı, resim atölyesi + müzik stüdyosu) ve mağaza binaları

export function pavedWeight(x, z, lots) {
  let best = 0;
  for (const o of nearRoads(x, z, 14)) {
    const d = o.d - RD[o.ri].outer;
    best = Math.max(best, 1 - sstep(2.5, 5, d));
  }
  for (const l of lots) {
    if (Math.abs(l.x - x) > 40 || Math.abs(l.z - z) > 40) continue;
    const d = lotSD(l, x, z);
    best = Math.max(best, 1 - sstep(2.5, 5, d));
  }
  return best;
}

// --- 1) parseller (mekânlar + dolgular), parsel zeminleri, araç girişleri ----------------------------
let PREP = null;
// bakedFillers: hazır dolgu parselleri (gridData.js) — yerleştirme hesabı (~0,7 sn) açılışta yapılmaz
export function prepareLots(bakedFillers = null) {
  if (PREP) return PREP;
  const fillers = bakedFillers ? bakedFillers.map((l) => ({ ...l })) : buildFillers();
  const lots = [...LOTS.map((l) => ({ ...l, venue: true })), ...fillers];
  // belediyenin yanındaki küçük dolgu → çardaklı küçük park
  PARKLETS.forEach((q) => {
    const f = fillers.filter((l) => Math.hypot(l.x - q.x, l.z - q.z) < q.r).sort((a, b) => Math.hypot(a.x - q.x, a.z - q.z) - Math.hypot(b.x - q.x, b.z - q.z))[0];
    if (f) f.parklet = true;
  });
  PICNICS.forEach((q) => {
    const f = fillers.filter((l) => l.dist === 'tepe' && Math.hypot(l.x - q.x, l.z - q.z) < q.r).sort((a, b) => Math.hypot(a.x - q.x, a.z - q.z) - Math.hypot(b.x - q.x, b.z - q.z))[0];
    if (f) f.picnic = true;
  });
  // sanayi sitesinin zemini: iç caddenin (batı kapısı → doğu kapısı) boy kesiti
  const si = RD.find((r) => r.id === 'sanayiic');
  SAN_PROF = si ? si.pts.filter((_, i) => i % 4 === 0).map((p, i) => [p.x, si.h[i * 4]]) : null;
  lots.forEach((l) => (l.pad = l.sanayi ? sanH(l.x) : l.walk ? walkPad(l) : lotPadHeight(l)));
  ALL_LOTS.length = 0;
  ALL_LOTS.push(...lots);
  DRIVES.length = 0;
  lots.filter((l) => l.ent === 'arac').forEach((l) => {
    for (const spec of l.drives || [null]) {
      const d = makeDrive(l, spec);
      if (d) DRIVES.push(d);
    }
  });
  // yürüme yollarının uç yükseklikleri (computeGrid de yazar; hazır veriyle gelince burada gerekir)
  for (const w of WALKWAYS) {
    const hAt = (x, z) => {
      const rs = nearRoads(x, z, 16).sort((p, q) => p.d - q.d);
      return rs.length ? RD[rs[0].ri].h[rs[0].k] : H0(x, z);
    };
    const cx = (w.x0 + w.x1) / 2;
    w.h0 = hAt(cx, w.z0 - 2);
    const el = w.endLot && lots.find((q) => q.type === w.endLot);
    w.h1 = el ? el.pad : hAt(cx, w.z1 + 2);
  }
  PREP = { lots, fillers };
  return PREP;
}

// --- döşeme ağırlıkları (arazinin taş döşeme / beton karışımı), bir kez yumuşatılmış -----------------
export const PV = new Float32Array(GRID.W * GRID.H);
export const BT = new Float32Array(GRID.W * GRID.H);
// arazi ağı ve döşeme için semt bilgisi (fill.js) dışarıdan verilir (döngüsel içe aktarma olmasın)
export function computePave(lots, district) {
  const nx = GRID.W, nz = GRID.H;
  const pvA = new Float32Array(nx * nz), btA = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = GRID.x0 + i, z = GRID.z0 + j;
    const k = j * nx + i;
    if (inSanayi(x, z, 0.5)) {
      btA[k] = 1;
      continue;
    }
    if (!CITY(x, z) || x < BOUNDS.x0 + 6 || z > BOUNDS.z1 - 5 || z < BOUNDS.z0 + 4 || x > BOUNDS.x1 - 4) continue;
    if (district(x, z) === 'tepe') continue;
    const sl = Math.abs(groundAt(x + 1, z) - groundAt(x - 1, z)) / 2 + Math.abs(groundAt(x, z + 1) - groundAt(x, z - 1)) / 2;
    if (sl > 0.14) continue;
    pvA[k] = pavedWeight(x, z, lots);
  }
  const blur = (A, B) => {
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      let s = 0, c = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
        s += A[jj * nx + ii];
        c++;
      }
      B[j * nx + i] = s / c;
    }
  };
  blur(pvA, PV);
  blur(btA, BT);
}

// --- hazır veri (gridData.js) → ızgaralar ---------------------------------------------------------------
// Biçim: her ızgara satır satır; G/S/FA/FS satır içinde bir öncekine göre fark (Int16, cm), PV/BT 0…255 (Uint8)
export const GRID_FIELDS = [
  ['G', 100, 2],
  ['S', 100, 2],
  ['FA', 100, 2],
  ['FS', 100, 2],
  ['PV', 255, 1],
  ['BT', 255, 1],
];
const ARR = { G, S, FA, FS, PV, BT };
export function encodeGrids() {
  const n = GRID.W * GRID.H;
  const parts = [];
  for (const [name, k, bytes] of GRID_FIELDS) {
    const src = ARR[name];
    const out = bytes === 2 ? new Int16Array(n) : new Uint8Array(n);
    for (let j = 0; j < GRID.H; j++) {
      let prev = 0;
      for (let i = 0; i < GRID.W; i++) {
        if (bytes === 1) {
          out[j * GRID.W + i] = Math.round(Math.max(0, Math.min(1, src[j * GRID.W + i])) * k);
          continue;
        }
        const q = Math.round(Math.max(-327, Math.min(327, src[j * GRID.W + i])) * k);
        out[j * GRID.W + i] = q - prev;
        prev = q;
      }
    }
    parts.push(new Uint8Array(out.buffer));
  }
  const total = parts.reduce((a, p) => a + p.length, 0);
  const all = new Uint8Array(total);
  let o = 0;
  parts.forEach((p) => {
    all.set(p, o);
    o += p.length;
  });
  return all;
}
export function decodeGrids(bytes) {
  const n = GRID.W * GRID.H;
  let o = 0;
  for (const [name, k, nb] of GRID_FIELDS) {
    const dst = ARR[name];
    if (nb === 1) {
      for (let i = 0; i < n; i++) dst[i] = bytes[o + i] / k;
      o += n;
      continue;
    }
    const view = new Int16Array(bytes.buffer.slice(bytes.byteOffset + o, bytes.byteOffset + o + n * 2));
    for (let j = 0; j < GRID.H; j++) {
      let q = 0;
      for (let i = 0; i < GRID.W; i++) {
        q += view[j * GRID.W + i];
        dst[j * GRID.W + i] = q / k;
      }
    }
    o += n * nb;
  }
}
// planın parmak izi (yol / parsel / boyut değişirse hazır veri geçersiz olur → hesaplanır)
export function planString() {
  return JSON.stringify([GRID, BOUNDS, RD.map((r) => [r.id, r.w, r.sw, r.pts.length, Math.round(r.h.reduce((a, b) => a + b, 0) * 100)]), ALL_LOTS.map((l) => [l.type, Math.round(l.x * 100), Math.round(l.z * 100), Math.round(l.face * 100), Math.round(l.w * 100), Math.round(l.d * 100), Math.round(l.pad * 100)]), DRIVES.length]);
}
export function planHash() {
  const s = planString();
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
let READY = false;
// ızgaraları hazırla: hazır veri (b64 + parmak izi) uyuyorsa çöz, yoksa hesapla
export function ensureGrids(baked, district) {
  if (READY) return prepareLots().lots.map((l) => ({ ...l })); // her kurulumda taze parsel nesneleri
  prepareLots(baked?.fillers || null);
  let ph = planHash();
  if (baked && baked.hash !== ph && PREP) {
    // plan değişmiş: hazır dolgular da geçersiz → baştan hesapla
    PREP = null;
    prepareLots();
    ph = planHash();
  }
  let ok = false;
  if (baked && baked.hash === ph) {
    try {
      decodeGrids(b64ToBytes(baked.b64));
      ok = true;
    } catch {
      ok = false;
    }
  }
  if (!ok) {
    computeGrid(PREP.lots);
    computePave(PREP.lots, district);
  }
  READY = true;
  return PREP.lots.map((l) => ({ ...l }));
}
function b64ToBytes(b64) {
  if (typeof atob === 'function') {
    const s = atob(b64);
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(b64, 'base64'));
}
