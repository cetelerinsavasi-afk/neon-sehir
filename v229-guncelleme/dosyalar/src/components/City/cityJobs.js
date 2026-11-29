// =============================================================================
// v151 — MESLEK OYNANIŞI (istemci). Ticari aracın sahibi araca binince üstte
// "İşe başla" çıkar; basınca işler art arda gelir (günlük hak dolana / "İşi
// bırak"a basana kadar). İşi sunucu seçer (jobStart), bitince kazanç sunucuda
// hesaplanır (jobDone). Bot yolcular / hasta / şüpheli sadece şoförün cihazında;
// diğer oyuncular aracın "işte" hâlini (tepe lambası, içindeki yolcular) görür.
//   tır     : liman yükleme alanı → (yükleme 4 sn) → depo → (boşaltma 3 sn)
//   otobüs  : 10 durak sırayla; her durakta dur (kapılar 3 sn), yolcular iner/biner
//   taksi   : el sallayan müşteriye git → varış noktasına götür
//   ambulans: vaka yerine git (sedyeye alma 3 sn) → hastane acil girişi
//   polis   : kaçan şüpheliyi kovala (yanında 3 sn kal) ya da 3 noktada devriye
//   kurye   : (v154, her motor) satıcıya git (sipariş hazırlanıyor 2 sn) → mekânın önüne teslim et
// Hız: hedefe yakın + neredeyse durmuş (< 1,4 m/s). Çarpma (> 5 m/s) kazancı düşürür.
// =============================================================================
import { LIMAN_BAY, DEPOTS, HOSPITAL, BUS_STOPS, ROAD_SPOTS, KURYE_PICKUPS, KURYE_DROPS, FAR_DEPOT, OTOGARS, HWY_ENTRY } from '../../../functions/cityJobsData.js';
import { JOBS, jobDailyOf } from '../../../functions/vehicleKinds.js';
import { frameAt, LEN, LANE, TOWN, fromTown, toTown, inTownRect, nearest } from './world/route.js';
import { geo as roadsideGeo, padAt as roadsidePadAt } from './world/roadsideGeo.js';
import { LAYOUT_LOTS, P, BLOCK, COLS, ROWS, cx, cz, ALLEY_X } from './cityLayout.js';

const STOP_V = 1.4;

// --- v152: YOL BULMA (yol ızgarası üzerinde en kısa yol) — yol çizgisi için --------------
// v198: ızgara şehrin GERÇEK yollarından (cityLayout) türetilir. Eskiden elle yazılmıştı ve v196'da
// stadyum (6,3)–(7,4) köşesine taşınınca eski yeri (4,2)–(5,3) kapalı, yeni yeri açık kalmıştı →
// yol tarifi stadyumun içinden geçiyordu; batıdaki x = −160 (v155'ten beri deniz) da ızgaradaydı,
// doğu (x = 200) ve kuzey (z = −180) servis yolları eksikti.
const RX = Array.from({ length: COLS + 3 }, (_, k) => cx(k) - P / 2); // −120 … 200
const RZ = Array.from({ length: ROWS + 3 }, (_, k) => cz(k - 2) - P / 2); // −180 … 100
// birden çok hücreyi kaplayan lotlar (park, pist, liman, otogar, stadyum) aradaki yolları kapatır
const BIG = LAYOUT_LOTS.filter((l) => l.x1 - l.x0 > BLOCK + 1 || l.z1 - l.z0 > BLOCK + 1).map((l) => [l.x0, l.x1, l.z0, l.z1]);
// v219: dar ara sokaklar (x = −80 pazar sokağı, x = 160 sanayi) araçlara kapalı — iki yanındaki bloklar yolu kaplar
const alleyClosed = (x, z) => ALLEY_X.some((ax) => Math.abs(x - ax) < 1) && z > RZ[0] + 1 && z < RZ[RZ.length - 1] - 1;
const coveredRoad = (x, z) => alleyClosed(x, z) || BIG.some(([x0, x1, z0, z1]) => x > x0 + 1 && x < x1 - 1 && z > z0 + 1 && z < z1 - 1);
const NODES = [];
RX.forEach((x, i) => RZ.forEach((z, j) => NODES.push({ i, j, x, z, id: i * RZ.length + j })));
const nodeAt = (i, j) => (i >= 0 && j >= 0 && i < RX.length && j < RZ.length ? NODES[i * RZ.length + j] : null);
const EDGES = [];
NODES.forEach((n) => {
  [[1, 0], [0, 1]].forEach(([di, dj]) => {
    const m = nodeAt(n.i + di, n.j + dj);
    if (m && !coveredRoad((n.x + m.x) / 2, (n.z + m.z) / 2)) EDGES.push([n, m]);
  });
});
const ADJ = new Map(NODES.map((n) => [n.id, []]));
EDGES.forEach(([a, b]) => {
  const L = Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
  ADJ.get(a.id).push([b, L]);
  ADJ.get(b.id).push([a, L]);
});
// noktayı en yakın yol kenarına izdüşür
function snapRoad(p) {
  let best = null;
  EDGES.forEach(([a, b]) => {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
    const x = a.x + dx * t;
    const z = a.z + dz * t;
    const d = Math.hypot(p.x - x, p.z - z);
    if (!best || d < best.d) best = { a, b, x, z, d };
  });
  return best;
}
export function roadRoute(from, to) {
  const s = snapRoad(from);
  const e = snapRoad(to);
  if (!s || !e) return [from, to];
  const pts = [{ x: s.x, z: s.z }];
  // aynı yol parçasındaysa doğrudan
  if ((s.a === e.a && s.b === e.b) || (s.a === e.b && s.b === e.a)) {
    pts.push({ x: e.x, z: e.z });
  } else {
    // Dijkstra: başlangıç parçanın iki ucu → bitiş parçanın iki ucu
    const dist = new Map();
    const prev = new Map();
    const q = [];
    [s.a, s.b].forEach((n) => {
      const d = Math.hypot(n.x - s.x, n.z - s.z);
      if (d < (dist.get(n.id) ?? Infinity)) {
        dist.set(n.id, d);
        q.push(n);
      }
    });
    while (q.length) {
      q.sort((m, n) => dist.get(m.id) - dist.get(n.id));
      const n = q.shift();
      ADJ.get(n.id).forEach(([m, L]) => {
        const nd = dist.get(n.id) + L;
        if (nd < (dist.get(m.id) ?? Infinity)) {
          dist.set(m.id, nd);
          prev.set(m.id, n);
          if (!q.includes(m)) q.push(m);
        }
      });
    }
    const ends = [e.a, e.b].map((n) => ({ n, d: (dist.get(n.id) ?? Infinity) + Math.hypot(n.x - e.x, n.z - e.z) }));
    ends.sort((m, n) => m.d - n.d);
    const chain = [];
    for (let n = ends[0].n; n; n = prev.get(n.id)) chain.unshift(n);
    chain.forEach((n) => pts.push({ x: n.x, z: n.z }));
    pts.push({ x: e.x, z: e.z });
  }
  if (Math.hypot(to.x - e.x, to.z - e.z) > 1) pts.push({ x: to.x, z: to.z });
  return pts;
}
// --- v157: UZAK MESAFE ROTASI (şehir yolu → O-77 otoyolu → Kervankent) -------------------------
const isFar = (p) => p.x > 260 || p.z < -400 || inTownRect(p.x, p.z, 8);
// otoyolun sağ şeridi (k = +1 Kervankent yönü, −1 şehir yönü)
function hwyLane(s0, s1) {
  const k = s1 >= s0 ? 1 : -1;
  const out = [];
  for (let s = s0; k > 0 ? s < s1 : s > s1; s += 10 * k) {
    const f = frameAt(s);
    out.push({ x: f.x + f.rx * LANE * k, z: f.z + f.rz * LANE * k });
  }
  const f = frameAt(s1);
  out.push({ x: f.x + f.rx * LANE * k, z: f.z + f.rz * LANE * k });
  return out;
}
// kasaba içi: otoyol ağzından hedefe (tır terminali / otogar) giden cadde noktaları
// v157: Kervankent otogarı kasaba girişinin hemen yanında — cadde üstünden (ızgarada aranmış, engelsiz)
const KK_OTOGAR_PATH = [[2, TOWN.zb + 2], [2, 91], [-29, 91], [-29, 83], [-36, 83]];
function townPath(to, inbound) {
  const T = toTown(to.x, to.z);
  const kk = OTOGARS[1] && Math.hypot(to.x - OTOGARS[1].x, to.z - OTOGARS[1].z) < 12;
  const pts = (kk ? [...KK_OTOGAR_PATH, [T.x, T.z]] : [[2, TOWN.zb + 2], [2, 13], [Math.sign(T.x || 1) * 13, 3], [T.x, 3], [T.x, T.z]]).map(([a, b]) => fromTown(a, b));
  return inbound ? pts : pts.slice().reverse();
}
const hwyS = (p) => {
  const n = nearest(p.x, p.z);
  return n && n.dist < 40 ? n.s : null;
};
// şehirde roadRoute, dışarıda otoyol + kasaba; çizilen kısım kısaltılır (yol çizgisi ağır olmasın)
// v160.4 — çete karargahları bölgesi (şehrin doğusu, x≈330): şehre çakıllı yolla bağlı. Önceden
// "uzak" sayıldığı için yol tarifi otoyoldan Kervankent'e gidiyordu.
const CETE_ROAD = [[201, 60], [214, 60], [232, 57], [248, 42], [258, 31], [262, 30]].map(([x, z]) => ({ x, z }));
const inCete = (p) => p.x > 256 && p.x < 406 && p.z > -12 && p.z < 72;
function trimRoute(pts, maxLen) {
  const out = [pts[0]];
  let L = 0;
  for (let i = 1; i < pts.length && L < maxLen; i++) {
    L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    out.push(pts[i]);
  }
  return out;
}
export function worldRoute(from, to, maxLen = 900) {
  const cF = inCete(from);
  const cT = inCete(to);
  if (cF || cT) {
    if (cF && cT) return [from, to];
    const gate = CETE_ROAD[0];
    if (cT) return trimRoute([...worldRoute(from, gate, Infinity), ...CETE_ROAD.slice(1), to], maxLen);
    return trimRoute([from, ...CETE_ROAD.slice().reverse(), ...worldRoute(gate, to, Infinity).slice(1)], maxLen);
  }
  let pts;
  const fFar = isFar(from);
  const tFar = isFar(to);
  if (!fFar && !tFar) return roadRoute(from, to);
  const inTownF = inTownRect(from.x, from.z, 4);
  if (tFar && !fFar) {
    pts = [...roadRoute(from, HWY_ENTRY), { x: 178, z: -140 }, { x: 198, z: -140 }, ...hwyLane(12, LEN), ...townPath(to, true)];
  } else if (tFar && fFar) {
    if (inTownRect(to.x, to.z, 4) && inTownRect(from.x, from.z, 4)) pts = [from, to];
    else {
      const s = hwyS(from) ?? 12;
      pts = [from, ...hwyLane(Math.max(12, s + 6), LEN), ...townPath(to, true)];
    }
  } else {
    // dönüş: kasaba / otoyol → şehir
    const s = inTownF ? LEN : hwyS(from) ?? LEN;
    pts = [from, ...(inTownF ? townPath({ x: from.x, z: from.z }, false).slice(1) : []), ...hwyLane(Math.min(LEN, Math.max(12, s - 6)), 12), { x: 198, z: -141 }, { x: 178, z: -141 }, ...roadRoute(HWY_ENTRY, to)];
  }
  // baştan maxLen kadarı
  return trimRoute(pts, maxLen);
}
// =============================================================================
// v160.5 — YOL TARİFİ (iğne): GERÇEK EN KISA YOL. worldRoute "uzak" her hedefi Kervankent'e
// gidiş sanıyordu: Gölyaka / Kuğu Gölü gibi otoyol dışı bir iğne için rota önce Kervankent'e
// çıkıp oradan yolsuz düz çizgilerle geri iniyordu. Artık dış dünyanın bütün yolları (O-77
// otoyolu, köy sapakları, Akçay vadisi yolu, Kuğu Gölü yolu, maden yolu, köy meydanları) tek
// bir ağ; şehir içi eskisi gibi yol ızgarası. Ağ bir kez kurulur, Dijkstra ile en kısa rota.
// (Meslek rotaları worldRoute'u kullanmaya devam eder — dokunulmadı.)
// =============================================================================
const NAV_CITY = { x0: -215, x1: 236, z0: -372, z1: 200 }; // şehir + Neon Kent Ormanı (yol ızgarası)
const inNavCity = (p) => p.x >= NAV_CITY.x0 && p.x <= NAV_CITY.x1 && p.z >= NAV_CITY.z0 && p.z <= NAV_CITY.z1;
const CITY_LINK = [{ x: 178, z: -140 }, { x: 198, z: -140 }];
const HWY_S0 = 12;
let NAV = null;
function navGraph() {
  if (NAV) return NAV;
  const nodes = []; // { x, z }
  const adj = [];
  const add = (x, z) => {
    nodes.push({ x, z });
    adj.push([]);
    return nodes.length - 1;
  };
  const link = (a, b) => {
    if (a === b) return;
    const L = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z);
    adj[a].push([b, L]);
    adj[b].push([a, L]);
  };
  const lines = []; // her yol: düğüm dizisi (yakın nokta araması için)
  // O-77: ~10 m'de bir düğüm (orta çizgi)
  const hw = [];
  for (let s = HWY_S0; s < LEN; s += 10) {
    const f = frameAt(s);
    hw.push(add(f.x, f.z));
  }
  const fe = frameAt(LEN);
  hw.push(add(fe.x, fe.z));
  for (let i = 1; i < hw.length; i++) link(hw[i - 1], hw[i]);
  lines.push(hw);
  // yan yollar (çete yolu hariç — o şehre bağlı ayrı bir çıkmaz, aşağıda ayrıca ele alınır)
  const G = roadsideGeo();
  const brLines = [];
  G.branches.forEach((b) => {
    if (b.key === 'cete_yol' || !b.pts?.length) return;
    const ids = [];
    b.pts.forEach(([x, z], i) => {
      if (i % 3 === 0 || i === b.pts.length - 1) ids.push(add(x, z));
    });
    for (let i = 1; i < ids.length; i++) link(ids[i - 1], ids[i]);
    lines.push(ids);
    brLines.push({ b, ids });
  });
  // en yakın düğüm (verilen yollar arasında)
  const nearestOn = (x, z, cand) => {
    let best = -1;
    let bd = Infinity;
    cand.forEach((ids) =>
      ids.forEach((id) => {
        const d = (nodes[id].x - x) ** 2 + (nodes[id].z - z) ** 2;
        if (d < bd) {
          bd = d;
          best = id;
        }
      })
    );
    return { id: best, d: Math.sqrt(bd) };
  };
  // kavşaklar: yan yolun uçları (ve otoyola değen noktaları) en yakın başka yola bağlanır
  const padNodes = new Map(); // köy meydanı → merkez düğüm
  brLines.forEach(({ b, ids }) => {
    [ids[0], ids.at(-1)].forEach((end) => {
      const others = lines.filter((l) => !l.includes(end));
      const n = nearestOn(nodes[end].x, nodes[end].z, others);
      // v219: pist yolu benzinlik cebinden (otoyolun yanı) başlar → otoyola daha uzaktan bağlanır
      if (n.id >= 0 && (n.d < 16 || (b.key === 'pist_yolu' && end === ids[0] && n.d < 60))) {
        link(end, n.id);
        return;
      }
      // köy yolu köy meydanında biter: meydanın ortasından diğer uçlara bağlanır (Gölyaka ↔ vadi yolu)
      const pad = roadsidePadAt(nodes[end].x, nodes[end].z, 8);
      if (pad?.village) {
        let c = padNodes.get(pad.key);
        if (c == null) {
          c = add(pad.mx, pad.mz);
          padNodes.set(pad.key, c);
          lines.push([c]);
        }
        link(end, c);
      }
    });
  });
  // parça listesi (yakın nokta → kenara izdüşüm)
  const segs = [];
  adj.forEach((arr, a) => arr.forEach(([b]) => a < b && segs.push([a, b])));
  NAV = { nodes, adj, segs, hwStart: hw[0], hwEnd: hw.at(-1) };
  return NAV;
}
function navSnap(p) {
  const { nodes, segs } = navGraph();
  let best = null;
  for (const [a, b] of segs) {
    const A = nodes[a];
    const B = nodes[b];
    const dx = B.x - A.x;
    const dz = B.z - A.z;
    const l2 = dx * dx + dz * dz || 1e-6;
    const t = Math.max(0, Math.min(1, ((p.x - A.x) * dx + (p.z - A.z) * dz) / l2));
    const x = A.x + dx * t;
    const z = A.z + dz * t;
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (!best || d < best.d) best = { a, b, t, x, z, d };
  }
  return best;
}
const plen = (pts) => {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  return L;
};
// uç noktanın ağa bağlanışı: [{ id, cost, pts (uçtan düğüme) }]
function navAttach(p) {
  const N = navGraph();
  if (inNavCity(p)) {
    const pts = [...roadRoute(p, HWY_ENTRY), ...CITY_LINK, N.nodes[N.hwStart]];
    if (Math.hypot(pts[0].x - p.x, pts[0].z - p.z) > 0.5) pts.unshift({ x: p.x, z: p.z });
    return [{ id: N.hwStart, cost: plen(pts), pts }];
  }
  if (inTownRect(p.x, p.z, 4)) {
    const pts = [p, ...townPath(p, false).slice(1), N.nodes[N.hwEnd]];
    return [{ id: N.hwEnd, cost: plen(pts), pts }];
  }
  const s = navSnap(p);
  if (!s) return [];
  const off = Math.sqrt(s.d);
  const q = { x: s.x, z: s.z };
  const A = N.nodes[s.a];
  const B = N.nodes[s.b];
  return [
    { id: s.a, cost: off + Math.hypot(q.x - A.x, q.z - A.z), pts: [p, q, A], snap: s },
    { id: s.b, cost: off + Math.hypot(q.x - B.x, q.z - B.z), pts: [p, q, B], snap: s },
  ];
}
function navDijkstra(starts, goals) {
  const { nodes, adj } = navGraph();
  const dist = new Float64Array(nodes.length).fill(Infinity);
  const prev = new Int32Array(nodes.length).fill(-1);
  // ikili yığın
  const heap = [];
  const push = (id, d) => {
    heap.push([d, id]);
    let i = heap.length - 1;
    while (i > 0) {
      const pi = (i - 1) >> 1;
      if (heap[pi][0] <= heap[i][0]) break;
      [heap[pi], heap[i]] = [heap[i], heap[pi]];
      i = pi;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  starts.forEach((s) => {
    if (s.cost < dist[s.id]) {
      dist[s.id] = s.cost;
      push(s.id, s.cost);
    }
  });
  while (heap.length) {
    const [d, n] = pop();
    if (d > dist[n]) continue;
    for (const [m, L] of adj[n]) {
      const nd = d + L;
      if (nd < dist[m]) {
        dist[m] = nd;
        prev[m] = n;
        push(m, nd);
      }
    }
  }
  let best = null;
  goals.forEach((g) => {
    const c = dist[g.id] + g.cost;
    if (Number.isFinite(c) && (!best || c < best.c)) best = { c, g };
  });
  if (!best) return null;
  const chain = [];
  for (let n = best.g.id; n >= 0; n = prev[n]) chain.unshift(n);
  const start = starts.find((s) => s.id === chain[0]);
  return { len: best.c, chain, start, goal: best.g };
}
export function navRoute(from, to) {
  // çete karargahları: şehre çakıllı yolla bağlı çıkmaz (worldRoute'taki gibi)
  const cF = inCete(from);
  const cT = inCete(to);
  if (cF || cT) {
    if (cF && cT) return [from, to];
    const gate = CETE_ROAD[0];
    if (cT) return [...navRoute(from, gate), ...CETE_ROAD.slice(1), to];
    return [from, ...CETE_ROAD.slice().reverse(), ...navRoute(gate, to).slice(1)];
  }
  if (inNavCity(from) && inNavCity(to)) return roadRoute(from, to);
  if (inTownRect(from.x, from.z, 4) && inTownRect(to.x, to.z, 4)) return [from, to];
  const S = navAttach(from);
  const T = navAttach(to);
  if (!S.length || !T.length) return worldRoute(from, to, Infinity);
  // ikisi de aynı yol parçasındaysa doğrudan (ağa çıkmadan)
  const sS = S[0].snap;
  const tS = T[0].snap;
  let direct = null;
  if (sS && tS && ((sS.a === tS.a && sS.b === tS.b) || (sS.a === tS.b && sS.b === tS.a))) {
    const pts = [from, { x: sS.x, z: sS.z }, { x: tS.x, z: tS.z }, to];
    direct = { len: plen(pts), pts };
  }
  const r = navDijkstra(S, T);
  if (!r) return direct ? direct.pts : worldRoute(from, to, Infinity);
  if (direct && direct.len <= r.len) return direct.pts;
  const { nodes } = navGraph();
  const mid = r.chain.map((id) => ({ x: nodes[id].x, z: nodes[id].z }));
  const head = r.start.pts.slice(0, -1);
  const tail = r.goal.pts.slice(0, -1).reverse();
  return [...head, ...mid, ...tail];
}
const spot = (i) => ROAD_SPOTS[i] || ROAD_SPOTS[0];
const ERR = {
  'job-limit': 'Bugünkü iş hakkın doldu. Yarın tekrar çalışabilirsin.',
  'too-fast': 'Bu iş o kadar kısa sürede bitemez — sayılmadı.',
  'no-run': 'İş zaman aşımına uğradı, yeni iş başlatılıyor.',
  'not-work-vehicle': 'Bu araçla meslek yapılmaz.',
  listed: 'Araç ilanda — önce ilandan kaldır.',
  life0: 'Aracın ömrü bitti.',
  retired: 'Bu araçla görev yapılamaz.',
  seized: 'Araca bankaca el konulmuş.',
};

export function createJobRunner({ engine, call, onUi, onToast, onPaid }) {
  let veh = null; // { id, catalogId }
  let job = null; // tir | otobus | taksi | polis | ambulans | kurye
  let run = null; // sunucunun işi
  let st = null; // yerel durum
  let active = false;
  let busy = false;
  let left = null;
  let daily = null;
  let lastHitAt = 0;
  let range = 'near'; // v157: tır / otobüs için yakın ya da uzak mesafe
  // v154: duvar saati (sayfa yenilenip iş kaldığı yerden sürerse süre ölçümü bozulmasın)
  const now = () => Date.now() / 1000;
  const E = () => engine();

  // --- v154: yarım kalan iş cihazda saklanır (oyun kapanır / yenilenirse kaldığı yerden) ---------
  // Sunucu işi araç belgesinde zaten tutuyor (yeni iş başlatılana kadar); burada sadece ilerleme.
  // Firestore'a ek okuma / yazma yok.
  const SAVE_KEY = 'ns_jobRun_v1';
  const SAVE_MAX_S = 45 * 60; // 45 dk'dan eski kayıt devam ettirilmez
  let savedAt = 0;
  let savedSig = '';
  function save(force = false) {
    if (!run || !st || !veh) return;
    const t = now();
    // aşama / durak / kontrol noktası değişince HEMEN, yoksa 2 sn'de bir
    const sig = `${run.id}|${st.phase}|${st.idx ?? ''}|${st.pi ?? ''}|${st.hits || 0}`;
    if (!force && sig === savedSig && t - savedAt < 2) return;
    savedAt = t;
    savedSig = sig;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ vid: veh.id, at: t, run, st }));
    } catch {
      /* depolama kapalı olabilir */
    }
  }
  function clearSave() {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      /* yoksay */
    }
  }
  function loadSave() {
    try {
      const v = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      if (!v || v.vid !== veh?.id || !v.run?.id || !v.st || now() - Number(v.at) > SAVE_MAX_S) return null;
      return v;
    } catch {
      return null;
    }
  }

  // v192 — GÖREVDE KASMA (tır görevini art arda yapınca): bu fonksiyon görev sürerken her 100 ms'de
  // çağrılıyor ve her seferinde YENİ bir nesne gönderiyordu → koca şehir ekranı (CityScreen) saniyede 10
  // kez baştan çiziliyordu. Telefon zorlanınca oyun çözünürlüğü / kaliteyi düşürüyordu (pikselleşme).
  // Artık yalnızca ekranda görünen bir şey değişince gönderilir: yazılar / çubuk hemen, pusula oku 6°,
  // mesafe yazısı ekranda değişince (5 m · 1 km üstünde 100 m) ve en sık ~4 kez/sn.
  let uiLast = null;
  let uiKey = '';
  let uiAt = 0;
  const roundDist = (d) => (d == null ? null : d >= 1000 ? Math.round(d / 100) * 100 : Math.round(d / 5) * 5);
  function ui(extra = {}) {
    const c = active && run ? compass() : {};
    const out = {
      active,
      busy,
      job,
      left,
      daily,
      title: st?.title || '',
      sub: st?.sub || '',
      bar: st?.bar != null ? Math.round(st.bar * 50) / 50 : null,
      hits: st?.hits || 0,
      ...(c.dist != null ? { dir: Math.round(c.dir / 6) * 6, dist: roundDist(c.dist) } : {}),
      ...extra,
    };
    const key = JSON.stringify(out);
    if (key === uiKey) return;
    const t = performance.now();
    const textSame = uiLast && ['active', 'busy', 'job', 'left', 'daily', 'title', 'sub', 'bar', 'hits'].every((k) => uiLast[k] === out[k]);
    if (textSame && t - uiAt < 250) return; // sadece pusula / mesafe değişti: en sık ~4 kez/sn
    uiKey = key;
    uiLast = out;
    uiAt = t;
    onUi?.(out);
  }
  let tgt = null; // pusula için: şu anki hedef
  let routeAt = 0;
  let routeFrom = null;
  let routeAir = false; // v229: son rota helikopterde mi çizildi
  function target(t) {
    tgt = t ? { ...t } : null;
    E()?.jobTarget(t);
    routeAt = 0; // yol hemen yeniden çizilsin
    if (!t) E()?.jobRoute(null);
  }
  // v152: hedefe giden yol (araç yer değiştirdikçe / şüpheli kaçtıkça yenilenir)
  function refreshRoute() {
    const p = E()?.jobProbe();
    if (!p || !tgt) return;
    const t = performance.now();
    const moved = !routeFrom || Math.hypot(p.x - routeFrom.x, p.z - routeFrom.z) > 6;
    const farR = isFar(p) || isFar(tgt);
    // v229: helikopterdeyken rota dümdüz; binince / inince hemen yenilenir
    const air = Boolean(E()?.inAir?.());
    const flip = air !== routeAir;
    if (!flip && t - routeAt < (tgt.follow ? 700 : farR ? 3000 : 1500) && !moved) return;
    if (!flip && t - routeAt < (farR ? 1200 : 350)) return;
    routeAir = air;
    routeAt = t;
    routeFrom = { x: p.x, z: p.z };
    let to = { x: tgt.x, z: tgt.z };
    if (tgt.follow) to = E()?.jobSuspectPos() || to;
    // v221: şehir dışı hedeflerde de gerçek en kısa yol (navRoute). worldRoute şehir dışındaki her hedefi
    // Kervankent'e gidiş sanıyordu: madene giden tır rotası Kervankent'e çıkıp oradan düz çizgiyle geri iniyordu.
    const pts = air ? [{ x: p.x, z: p.z }, to] : farR ? trimRoute(navRoute({ x: p.x, z: p.z }, to), 900) : roadRoute({ x: p.x, z: p.z }, to);
    // v153: şerit aracın tam altından başlar, hedefin kendisinde biter
    if (pts.length && Math.hypot(pts[0].x - p.x, pts[0].z - p.z) > 0.5) pts.unshift({ x: p.x, z: p.z });
    E()?.jobRoute(pts, tgt.color || '#19e8ff');
  }
  function compass() {
    const p = E()?.jobProbe();
    if (!p || !tgt) return {};
    let tx = tgt.x;
    let tz = tgt.z;
    if (tgt.follow) {
      const s = E()?.jobSuspectPos();
      if (s) {
        tx = s.x;
        tz = s.z;
      }
    }
    // aracın yönüne göre hedefin açısı (0 = tam önde, + sağda)
    let a = Math.atan2(tx - p.x, tz - p.z) - p.yaw;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    return { dir: Math.round((-a * 180) / Math.PI), dist: Math.round(Math.hypot(tx - p.x, tz - p.z)) };
  }
  function people(list) {
    E()?.jobPeople(list);
  }
  function setPax(n) {
    E()?.setJob({ on: active, pax: n });
  }
  function clearWorld() {
    target(null);
    E()?.jobRoute(null);
    people([]);
    E()?.jobSuspect(null);
  }
  const near = (p, pt, r) => Math.hypot(pt.x - p.x, pt.z - p.z) < (pt.r || r) && p.speed < STOP_V;

  // --- iş başlat -----------------------------------------------------------------------
  async function begin() {
    if (!active || !veh || busy) return;
    // v154: yarım kalan iş varsa kaldığı yerden (sunucu aynı işi bekliyor)
    const sv = loadSave();
    if (sv) {
      run = sv.run;
      st = sv.st;
      restore();
      onToast?.('↩️ Yarım kalan iş kaldığı yerden devam ediyor');
      return;
    }
    const p = E()?.jobProbe();
    busy = true;
    st = { title: 'İş aranıyor…', sub: '', hits: 0 };
    ui();
    try {
      const r = await call({ op: 'jobStart', vehicleId: veh.id, x: p?.x, z: p?.z, ...(range === 'far' ? { range: 'far' } : {}) });
      run = r.run;
      left = r.left;
      daily = r.daily;
      busy = false;
      setup();
    } catch (e) {
      busy = false;
      const m = String(e?.message || '');
      onToast?.(ERR[m] || m || 'İş alınamadı.');
      stop(true);
    }
  }

  function setup() {
    const T = run.task;
    st = { hits: 0, t0: null, phaseT: 0, title: '', sub: '' };
    setPax(0);
    if (T.type === 'tir') {
      st.phase = 'pickup';
      // v158: Kervankent'e yakınken uzak iş ters yönde — Kervankent terminalinden Neon Şehir'e
      const back = T.far && T.from === 1;
      st.pick = back ? { ...FAR_DEPOT, name: 'Kervankent Terminali — Yükleme', icon: '🏗️' } : { ...LIMAN_BAY, name: 'Liman — Yükleme', icon: '⚓' };
      st.depot = back ? DEPOTS[0] : T.far ? FAR_DEPOT : DEPOTS[T.depot] || DEPOTS[0];
      st.title = `📦 ${T.cargo}`; // v161.2: sade başlık
      st.sub = back ? '🏗️ Terminalin yükleme alanında dur' : '⚓ Limandaki sarı alanda dur';
      target({ ...st.pick, color: '#ffd23f', r: 6 });
    } else if (T.type === 'otobus' && T.far) {
      // v157: şehirlerarası sefer — kalkış otogarında yolcu al, öbür otogarda indir
      st.phase = 'toOrigin';
      st.from = OTOGARS[T.from] || OTOGARS[0];
      st.to = OTOGARS[1 - (T.from || 0)] || OTOGARS[1];
      st.onboard = 0;
      st.title = `🚌 Şehirlerarası: ${st.from.name} → ${st.to.name}`;
      st.sub = `${st.from.name} peronunda dur`;
      target({ ...st.from, icon: '🚏', color: '#19e8ff' });
    } else if (T.type === 'otobus') {
      st.phase = 'drive';
      st.route = BUS_STOPS.map((_, k) => BUS_STOPS[(T.start + k) % BUS_STOPS.length]);
      st.waiting = st.route.map((s) => T.waiting?.[s.n - 1] ?? 2);
      st.idx = 0;
      st.onboard = 0;
      busPeople();
      busTarget();
    } else if (T.type === 'taksi') {
      st.phase = 'toCustomer';
      st.from = spot(T.from);
      st.to = spot(T.to);
      st.title = `🚕 Çağrı: ${T.pax}${T.rush ? ' · ⚡ acil' : ''}`;
      st.sub = `🧍 ${st.from.name} — kaldırımda el sallıyor`;
      people([{ id: 'pax', x: st.from.sx, z: st.from.sz, wave: true, seed: T.from * 3.1 }]);
      target({ x: st.from.x, z: st.from.z, name: T.pax, icon: '🧍', color: '#3ad07a', r: 7 });
    } else if (T.type === 'kurye') {
      st.phase = 'toVendor';
      st.from = KURYE_PICKUPS[T.from] || KURYE_PICKUPS[0];
      st.to = KURYE_DROPS[T.to] || KURYE_DROPS[0];
      st.title = `🛵 Sipariş: ${T.food} · ${st.from.name}`;
      st.sub = `${st.from.name} tezgâhına git`;
      target({ x: st.from.x, z: st.from.z, name: `${st.from.name} — siparişi al`, icon: '🥡', color: '#ffd23f', r: 8 });
    } else if (T.type === 'ambulans') {
      st.phase = 'toPatient';
      st.from = spot(T.from);
      st.title = `🚨 112: ${T.title}`;
      st.sub = `${T.desc} — ${st.from.name}`;
      st.t0 = now();
      people([
        { id: 'hasta', x: st.from.sx, z: st.from.sz, lie: true, seed: T.from * 1.7 },
        { id: 'yakin', x: st.from.sx + st.from.fz * 1.4, z: st.from.sz - st.from.fx * 1.4, wave: true, seed: T.from * 2.9 },
      ]);
      target({ x: st.from.x, z: st.from.z, name: `Vaka: ${T.title}`, icon: '🚨', color: '#ff3b3b', r: 7 });
    } else if (T.type === 'polis' && T.mode === 'chase') {
      st.phase = 'chase';
      const s = spot(T.from);
      st.title = `🚨 İhbar: ${T.crime}`;
      st.sub = `${s.name} · sirenle yanında 3 sn kal`;
      st.catchT = 0;
      st.t0 = now();
      E()?.jobSuspect({ car: T.car, x: s.x, z: s.z, yaw: Math.atan2(-s.fz, s.fx) });
      target({ x: s.x, z: s.z, name: 'Şüpheli', icon: '🚗', color: '#ff2e8c', r: 4, follow: true });
    } else if (T.type === 'polis') {
      st.phase = 'patrol';
      st.pts = (T.pts || []).map(spot);
      st.pi = 0;
      st.t0 = null;
      st.title = '🚓 Devriye';
      patrolTarget();
    }
    save(true);
    ui();
  }

  // v154: kaydedilen aşamaya göre dünyayı (hedef, yolcular, dorse) yeniden kur
  function restore() {
    const T = run.task;
    clearWorld();
    setPax(0);
    if (T.type === 'tir') {
      if (st.phase === 'pickup' || st.phase === 'loading') {
        st.phase = 'pickup';
        target({ ...(st.pick || { ...LIMAN_BAY, name: 'Liman — Yükleme', icon: '⚓' }), color: '#ffd23f', r: 6 });
      } else {
        setPax(1);
        if (st.phase === 'deliver') target({ ...st.depot, icon: '📦', color: '#19e8ff' });
      }
    } else if (T.type === 'otobus' && T.far) {
      setPax(st.onboard || 0);
      if (st.phase === 'toOrigin' || st.phase === 'boarding') {
        st.phase = 'toOrigin';
        target({ ...st.from, icon: '🚏', color: '#19e8ff' });
      } else if (st.phase === 'drive') target({ ...st.to, icon: '🏁', color: '#ff2e8c' });
    } else if (T.type === 'otobus') {
      setPax(st.onboard || 0);
      busPeople();
      if (st.phase === 'drive') busTarget();
    } else if (T.type === 'taksi') {
      if (st.phase === 'toCustomer') {
        people([{ id: 'pax', x: st.from.sx, z: st.from.sz, wave: true, seed: T.from * 3.1 }]);
        target({ x: st.from.x, z: st.from.z, name: T.pax, icon: '🧍', color: '#3ad07a', r: 7 });
      } else {
        setPax(1);
        target({ x: st.to.x, z: st.to.z, name: `${st.to.name} (varış)`, icon: '🏁', color: '#ff2e8c', r: 7 });
      }
    } else if (T.type === 'kurye') {
      if (st.phase === 'toVendor' || st.phase === 'pickup') {
        st.phase = 'toVendor';
        target({ x: st.from.x, z: st.from.z, name: `${st.from.name} — siparişi al`, icon: '🥡', color: '#ffd23f', r: 8 });
      } else {
        setPax(1); // arkadaki kurye çantası
        target({ x: st.to.x, z: st.to.z, name: `${st.to.name} — teslimat`, icon: '📦', color: '#ff2e8c', r: 8 });
      }
    } else if (T.type === 'ambulans') {
      if (st.phase === 'toPatient' || st.phase === 'loading') {
        st.phase = 'toPatient';
        people([
          { id: 'hasta', x: st.from.sx, z: st.from.sz, lie: true, seed: T.from * 1.7 },
          { id: 'yakin', x: st.from.sx + st.from.fz * 1.4, z: st.from.sz - st.from.fx * 1.4, wave: true, seed: T.from * 2.9 },
        ]);
        target({ x: st.from.x, z: st.from.z, name: `Vaka: ${T.title}`, icon: '🚨', color: '#ff3b3b', r: 7 });
      } else {
        setPax(1);
        if (st.phase === 'toHospital') target({ ...HOSPITAL, icon: '🏥', color: '#ff3b3b' });
      }
    } else if (T.type === 'polis' && T.mode === 'chase') {
      // kovalamaca baştan (şüpheli ilk görüldüğü yerden), süre devam eder
      const sp = spot(T.from);
      st.catchT = 0;
      E()?.jobSuspect({ car: T.car, x: sp.x, z: sp.z, yaw: Math.atan2(-sp.fz, sp.fx) });
      target({ x: sp.x, z: sp.z, name: 'Şüpheli', icon: '🚗', color: '#ff2e8c', r: 4, follow: true });
    } else if (T.type === 'polis') {
      patrolTarget();
    }
    save(true);
    ui();
  }
  function busPeople() {
    const list = [];
    st.route.forEach((s, k) => {
      if (k < st.idx) return;
      const n = st.waiting[k] || 0;
      for (let i = 0; i < n; i++) {
        const a = (i - (n - 1) / 2) * 0.8;
        list.push({ id: `d${s.n}_${i}`, x: s.sx + s.fz * a, z: s.sz - s.fx * a, seed: s.n * 13 + i * 7 });
      }
    });
    people(list);
  }
  function busTarget() {
    const s = st.route[st.idx];
    st.title = `🚌 Sıradaki: ${s.name}`;
    st.sub = `Durak ${st.idx + 1}/${st.route.length}`;
    target({ x: s.x, z: s.z, name: `Durak ${s.n}: ${s.name}`, icon: '🚏', color: '#19e8ff', r: 7.5 });
  }
  function patrolTarget() {
    const p = st.pts[st.pi];
    st.sub = `Kontrol noktası ${st.pi + 1}/${st.pts.length} — ${p.name}`;
    target({ x: p.x, z: p.z, name: `Devriye ${st.pi + 1}/${st.pts.length}`, icon: '🚓', color: '#1e5bff', r: 9 });
  }

  // --- iş bitti → sunucu öder ----------------------------------------------------------------
  async function finish(t) {
    if (!run || busy) return;
    busy = true;
    clearSave(); // v154
    const runId = run.id;
    const hits = st.hits;
    clearWorld();
    setPax(0);
    st = { title: 'Ödeme alınıyor…', sub: '', hits };
    ui();
    try {
      const r = await call({ op: 'jobDone', vehicleId: veh.id, runId, t: Math.round(t * 10) / 10, hits });
      left = r.left;
      daily = r.daily;
      onPaid?.({ job, total: r.net ?? r.total, gross: r.gross ?? r.total, tax: r.tax || 0, share: r.share || 0, perf: r.perf, t: r.t, hits: r.hits, left: r.left, daily: r.daily, toDebt: r.toDebt });
      run = null;
      busy = false;
      if (!active) return;
      if (r.left <= 0) {
        onToast?.(`✅ Bugünkü ${JOBS[job]?.unit || 'iş'} hakkın doldu (${r.daily}/${r.daily}).`);
        stop(true);
        return;
      }
      st = { title: 'Sıradaki iş geliyor…', sub: `Bugün kalan: ${r.left}/${r.daily}`, hits: 0 };
      ui();
      setTimeout(() => active && !run && begin(), 3500);
    } catch (e) {
      busy = false;
      run = null;
      const m = String(e?.message || '');
      onToast?.(ERR[m] || m || 'Ödeme alınamadı.');
      if (m === 'job-limit') stop(true);
      else if (active) setTimeout(() => active && !run && begin(), 2500);
    }
  }

  // --- her 100 ms -------------------------------------------------------------------------
  function tick(dt) {
    if (!active || !run || busy || !st) return;
    const p = E()?.jobProbe();
    if (!p) return;
    refreshRoute();
    const T = run.task;
    const tnow = now();
    if (T.type === 'tir') {
      if (st.phase === 'pickup' && near(p, st.pick || LIMAN_BAY, 6)) {
        st.phase = 'loading';
        st.phaseT = 0;
        target(null);
      } else if (st.phase === 'loading') {
        if (p.speed > STOP_V) st.phaseT = Math.max(0, st.phaseT - dt);
        else st.phaseT += dt;
        st.sub = '🏗️ Yükleniyor… aracı oynatma';
        st.bar = st.phaseT / 4;
        if (st.phaseT >= 4) {
          setPax(1); // v152: dorse takılır (diğer oyuncular da görür)
          st.phase = 'deliver';
          st.t0 = tnow;
          st.bar = null;
          target({ ...st.depot, icon: '📦', color: '#19e8ff' });
          onToast?.(`✅ Yüklendi! ${st.depot.name}'na götür`);
        }
      } else if (st.phase === 'deliver') {
        st.sub = `🏁 ${st.depot.name}`;
        if (near(p, st.depot, 7)) {
          st.phase = 'unloading';
          st.phaseT = 0;
          st.dt = tnow - st.t0;
          target(null);
        }
      } else if (st.phase === 'unloading') {
        st.phaseT += p.speed < STOP_V ? dt : 0;
        st.sub = '📤 Boşaltılıyor…';
        st.bar = st.phaseT / 3;
        if (st.phaseT >= 3) {
          setPax(0); // dorse depoda kalır
          return finish(st.dt);
        }
      }
    } else if (T.type === 'otobus' && T.far) {
      if (st.phase === 'toOrigin' && near(p, st.from, 6)) {
        st.phase = 'boarding';
        st.phaseT = 0;
        target(null);
      } else if (st.phase === 'boarding') {
        if (p.speed > STOP_V) st.phaseT = Math.max(0, st.phaseT - dt);
        else st.phaseT += dt;
        st.sub = `🚪 Yolcular biniyor… (${T.pax})`;
        st.bar = st.phaseT / 4;
        if (st.phaseT >= 4) {
          st.onboard = T.pax;
          setPax(Math.min(27, T.pax));
          st.phase = 'drive';
          st.t0 = tnow;
          st.bar = null;
          target({ ...st.to, icon: '🏁', color: '#ff2e8c' });
          onToast?.(`🚌 ${T.pax} yolcu bindi — ${st.to.name} seferi başladı`);
        }
      } else if (st.phase === 'drive') {
        st.sub = `🏁 ${st.to.name}`;
        if (near(p, st.to, 6)) {
          st.phase = 'alighting';
          st.phaseT = 0;
          st.dt = tnow - st.t0;
          target(null);
        }
      } else if (st.phase === 'alighting') {
        st.phaseT += p.speed < STOP_V ? dt : 0;
        st.sub = '🚪 Yolcular iniyor…';
        st.bar = st.phaseT / 3;
        if (st.phaseT >= 3) {
          setPax(0);
          return finish(st.dt);
        }
      }
    } else if (T.type === 'otobus') {
      const s = st.route[st.idx];
      if (st.phase === 'drive') {
        if (near(p, s, 7.5)) {
          st.phase = 'doors';
          st.phaseT = 0;
          const last = st.idx === st.route.length - 1;
          st.off = last ? st.onboard : Math.floor(Math.random() * (st.onboard + 1));
          st.on = last ? 0 : st.waiting[st.idx] || 0;
          if (st.idx === 0) st.t0 = tnow;
          target(null);
        } else busTarget();
      } else if (st.phase === 'doors') {
        if (p.speed > STOP_V) st.phaseT = Math.max(0, st.phaseT - dt);
        else st.phaseT += dt;
        st.title = `🚏 ${s.name}`;
        st.sub = `🚪 Kapılar açık · ⬇️ ${st.off} iniyor · ⬆️ ${st.on} biniyor`;
        st.bar = st.phaseT / 3;
        if (st.phaseT >= 3) {
          st.onboard = Math.max(0, st.onboard - st.off + st.on);
          st.waiting[st.idx] = 0;
          st.bar = null;
          setPax(st.onboard);
          st.idx += 1;
          if (st.idx >= st.route.length) return finish(tnow - (st.t0 ?? tnow));
          st.phase = 'drive';
          busPeople();
          busTarget();
        }
      }
    } else if (T.type === 'taksi') {
      if (st.phase === 'toCustomer' && near(p, st.from, 7)) {
        people([]);
        setPax(1);
        st.phase = 'ride';
        st.t0 = tnow;
        st.title = `🚕 ${T.pax}`;
        target({ x: st.to.x, z: st.to.z, name: `${st.to.name} (varış)`, icon: '🏁', color: '#ff2e8c', r: 7 });
        onToast?.(`💬 ${T.pax}: “${st.to.name}, lütfen.”`);
      } else if (st.phase === 'ride') {
        st.sub = `🏁 ${st.to.name}${T.rush ? ' · ⚡ acil' : ''}`;
        if (near(p, st.to, 7)) return finish(tnow - st.t0);
      }
    } else if (T.type === 'kurye') {
      if (st.phase === 'toVendor') {
        if (near(p, st.from, 8)) {
          st.phase = 'pickup';
          st.phaseT = 0;
          target(null);
        }
      } else if (st.phase === 'pickup') {
        if (p.speed > STOP_V) st.phaseT = Math.max(0, st.phaseT - dt);
        else st.phaseT += dt;
        st.sub = `🥡 ${st.from.name}: “${T.food} hazırlanıyor…”`;
        st.bar = st.phaseT / 2;
        if (st.phaseT >= 2) {
          setPax(1);
          st.phase = 'deliver';
          st.t0 = tnow;
          st.bar = null;
          st.title = `📦 ${T.food} → ${st.to.name}`;
          target({ x: st.to.x, z: st.to.z, name: `${st.to.name} — teslimat`, icon: '📦', color: '#ff2e8c', r: 8 });
          onToast?.(`✅ Sipariş çantada! ${st.to.name}'a götür — sıcak kalsın 🔥`);
        }
      } else if (st.phase === 'deliver') {
        st.sub = `🏁 ${st.to.name}`;
        if (near(p, st.to, 8)) return finish(tnow - st.t0);
      }
    } else if (T.type === 'ambulans') {
      if (st.phase === 'toPatient') {
        st.sub = `${st.from.name}`;
        if (near(p, st.from, 7)) {
          st.phase = 'loading';
          st.phaseT = 0;
          target(null);
        }
      } else if (st.phase === 'loading') {
        if (p.speed > STOP_V) st.phaseT = Math.max(0, st.phaseT - dt);
        else st.phaseT += dt;
        st.sub = '🩺 Hasta sedyeye alınıyor…';
        st.bar = st.phaseT / 3;
        if (st.phaseT >= 3) {
          people([]);
          setPax(1);
          st.phase = 'toHospital';
          st.t1 = tnow;
          st.bar = null;
          target({ ...HOSPITAL, icon: '🏥', color: '#ff3b3b' });
          onToast?.('✅ Hasta araçta — hastaneye, ACİL girişine!');
        }
      } else if (st.phase === 'toHospital') {
        st.title = '🏥 Hastaneye yetiştir';
        st.sub = '';
        if (near(p, HOSPITAL, 7)) {
          st.phase = 'unloading';
          st.phaseT = 0;
          st.dt = tnow - st.t1;
          target(null);
        }
      } else if (st.phase === 'unloading') {
        st.phaseT += p.speed < STOP_V ? dt : 0;
        st.sub = '🏥 Hasta acile teslim ediliyor…';
        st.bar = st.phaseT / 3;
        if (st.phaseT >= 3) return finish(st.dt);
      }
    } else if (T.type === 'polis' && T.mode === 'chase') {
      const s = E()?.jobSuspectPos();
      if (s) {
        const d = Math.hypot(s.x - p.x, s.z - p.z);
        if (d < 10) st.catchT += dt;
        else st.catchT = Math.max(0, st.catchT - dt * 0.5);
        st.bar = st.catchT / 3;
        st.sub = 'Yanında 3 sn kal';
        if (st.catchT >= 3) {
          E()?.jobStopSuspect();
          onToast?.('🚔 Şüpheli kenara çekti — yakalandı!');
          return finish(tnow - st.t0);
        }
        if (d > 330) {
          onToast?.('😤 Şüpheli kaçtı… merkez yeni ihbar gönderiyor');
          call({ op: 'jobCancel', vehicleId: veh.id }).catch(() => {});
          clearSave();
          clearWorld();
          run = null;
          setTimeout(() => active && !run && begin(), 2500);
          return undefined;
        }
      }
    } else if (T.type === 'polis') {
      const pt = st.pts[st.pi];
      if (Math.hypot(pt.x - p.x, pt.z - p.z) < 9) {
        if (st.pi === 0) st.t0 = tnow;
        st.pi += 1;
        if (st.pi >= st.pts.length) return finish(tnow - (st.t0 ?? tnow));
        onToast?.(`✔️ Kontrol noktası ${st.pi}/${st.pts.length}`);
        patrolTarget();
      }
    }
    save();
    ui();
    return undefined;
  }

  function crash(speed) {
    if (!active || !run || !st || speed < 5) return;
    const t = now();
    if (t - lastHitAt < 1.2) return;
    lastHitAt = t;
    st.hits = (st.hits || 0) + 1;
    onToast?.(`💥 Çarptın (${st.hits}) — kazançtan düşülecek`);
  }

  function stop(silent = false) {
    const had = Boolean(run);
    clearSave(); // v154: oyuncu işi bıraktı
    active = false;
    clearWorld();
    E()?.setJob({ on: false });
    if (had && veh) call({ op: 'jobCancel', vehicleId: veh.id }).catch(() => {});
    run = null;
    st = null;
    busy = false;
    if (!silent && had) onToast?.('İş bırakıldı (hak harcanmadı).');
    ui();
  }

  return {
    // vehicle: { id, catalogId, job }
    setVehicle(v) {
      if (veh?.id !== v?.id && active) stop(true);
      veh = v || null;
      job = v?.job || null;
      left = null;
      daily = null;
      ui();
    },
    // v157: r = 'near' | 'far' (tır / otobüs)
    start(r = 'near') {
      if (!veh || !job) return;
      range = r === 'far' && jobDailyOf(job, true) > 0 ? 'far' : 'near';
      active = true;
      E()?.setJob({ on: true, pax: 0 });
      begin();
    },
    stop,
    tick,
    crash,
    get active() {
      return active;
    },
  };
}
