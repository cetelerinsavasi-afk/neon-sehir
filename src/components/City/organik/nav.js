// =============================================================================
// v6 — YOL TARİFİ (navigasyon): yol ağı üzerinde en kısa yol (Dijkstra). Düğümler = yolların 2 m'lik örnekleri,
// kenarlar = aynı yolda ardışık örnekler + kavşakta asfaltları üst üste gelen yolların en yakın örnekleri.
// Sadece asfalt: kaldırım / çim / araç girişleri yola dahil değil.
// =============================================================================
import { RD, nearRoads } from './terrain.js';

const STEP = 2;
const NODES = []; // { x, z, ri, k }
const ADJ = []; // [[j, cost], ...]
const IDX = new Map(); // ri → [düğüm sırası] (örnek k/STEP)
(function build() {
  RD.forEach((r) => {
    const list = [];
    for (let k = 0; k < r.pts.length; k += STEP) {
      const p = r.pts[k];
      list.push(NODES.length);
      NODES.push({ x: p.x, z: p.z, ri: r.idx, k });
      ADJ.push([]);
    }
    const link = (a, b) => {
      const d = Math.hypot(NODES[a].x - NODES[b].x, NODES[a].z - NODES[b].z);
      ADJ[a].push([b, d]);
      ADJ[b].push([a, d]);
    };
    for (let i = 1; i < list.length; i++) link(list[i - 1], list[i]);
    if (r.loop && list.length > 2) link(list.at(-1), list[0]);
    IDX.set(r.idx, list);
  });
  // kavşaklar: bir yolun örneği başka yolun asfaltının içindeyse o yolun en yakın düğümüne bağla
  NODES.forEach((n, a) => {
    for (const o of nearRoads(n.x, n.z, 14)) {
      if (o.ri === n.ri || o.d > RD[o.ri].half + 0.3) continue;
      const list = IDX.get(o.ri);
      const b = list[Math.min(list.length - 1, Math.round(o.k / STEP))];
      const d = Math.hypot(NODES[b].x - n.x, NODES[b].z - n.z) + 0.5;
      ADJ[a].push([b, d]);
      ADJ[b].push([a, d]);
    }
  });
})();
function nearestNode(x, z) {
  const rs = nearRoads(x, z, 40).sort((p, q) => p.d - q.d);
  if (rs.length) {
    const list = IDX.get(rs[0].ri);
    return list[Math.min(list.length - 1, Math.round(rs[0].k / STEP))];
  }
  let b = 0, bd = Infinity;
  NODES.forEach((n, i) => {
    const d = Math.hypot(n.x - x, n.z - z);
    if (d < bd) {
      bd = d;
      b = i;
    }
  });
  return b;
}
// basit ikili yığın
function heap() {
  const a = [];
  return {
    size: () => a.length,
    push(v, p) {
      a.push([v, p]);
      let i = a.length - 1;
      while (i > 0) {
        const j = (i - 1) >> 1;
        if (a[j][1] <= a[i][1]) break;
        [a[i], a[j]] = [a[j], a[i]];
        i = j;
      }
    },
    pop() {
      const top = a[0], last = a.pop();
      if (a.length) {
        a[0] = last;
        let i = 0;
        for (;;) {
          const l = i * 2 + 1, r = l + 1;
          let m = i;
          if (l < a.length && a[l][1] < a[m][1]) m = l;
          if (r < a.length && a[r][1] < a[m][1]) m = r;
          if (m === i) break;
          [a[i], a[m]] = [a[m], a[i]];
          i = m;
        }
      }
      return top;
    },
  };
}
// (x0,z0) → (x1,z1): yol boyunca nokta listesi + uzunluk
export function findPath(x0, z0, x1, z1) {
  const s = nearestNode(x0, z0), t = nearestNode(x1, z1);
  const dist = new Float64Array(NODES.length).fill(Infinity);
  const prev = new Int32Array(NODES.length).fill(-1);
  dist[s] = 0;
  const h = heap();
  h.push(s, 0);
  while (h.size()) {
    const [u, du] = h.pop();
    if (du > dist[u]) continue;
    if (u === t) break;
    for (const [v, c] of ADJ[u]) {
      const nd = du + c;
      if (nd < dist[v]) {
        dist[v] = nd;
        prev[v] = u;
        h.push(v, nd);
      }
    }
  }
  const pts = [];
  for (let u = t; u !== -1; u = prev[u]) pts.push({ x: NODES[u].x, z: NODES[u].z, ri: NODES[u].ri });
  pts.reverse();
  pts.push({ x: x1, z: z1 });
  return { pts, len: dist[t] };
}
// bir sonraki dönüş: yol boyunca ilk belirgin yön değişimi (> 35°) → { dist, dir: 'sağa' | 'sola' }
export function nextTurn(path, x, z) {
  const P = path.pts;
  if (P.length < 3) return null;
  // aracın yolun neresinde olduğu
  let k = 0, bd = Infinity;
  P.forEach((p, i) => {
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < bd) {
      bd = d;
      k = i;
    }
  });
  let acc = Math.hypot(P[k].x - x, P[k].z - z);
  for (let i = k + 1; i < P.length - 4; i++) {
    acc += Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z);
    const a = Math.atan2(P[i].x - P[i - 3 < k ? k : i - 3].x, P[i].z - P[i - 3 < k ? k : i - 3].z);
    const b = Math.atan2(P[i + 4].x - P[i].x, P[i + 4].z - P[i].z);
    let da = Math.atan2(Math.sin(b - a), Math.cos(b - a));
    if (Math.abs(da) > 0.6) return { dist: acc, dir: da < 0 ? 'sağa' : 'sola', k: i };
    if (acc > 400) break;
  }
  return null;
}
export const NAV_NODES = NODES;
