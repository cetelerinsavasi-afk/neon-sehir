// =============================================================================
// v5 — OTOBÜS HATTI (prototip): şehrin her bölgesine uğrayan tek halka hat. Sağ şeritten döner (sağdan
// trafik): mekânların çoğu yolun sağında kalır, duraklar seferin sağındaki kaldırımda. Oyunun otobüs
// görevindeki mantık (sıralı duraklar, durakta yolcu iner / biner) aynı; durak yerleri yeni haritaya göre.
// =============================================================================
import * as THREE from 'three';
import { RD } from './terrain.js';
import { shrinkCanvas } from './textures3.js';

// güzergâh: yol parçaları (yol, başlangıç noktası, bitiş noktası) — bir öncekinin bittiği yerden devam eder
const LEGS = [
  ['bulvar', [19.5, -139], [199, -140]], // girişe doğru doğuya: haber ajansı, hastane, otogar sağda
  ['cevre', [199, -140], [-60, -181]], // doğu çevre yolu güneye → marina batıya → sahil bulvarı kuzeye
  ['banka', [-60, -181], [-36, -119]], // banka caddesi güneye: casino sağda, banka solda
  ['meydan', 'arc', 'west'], // göbek: sağdan trafikte saat yönünün tersine (batı yarısından)
  ['cumhuriyet', [-36, -93], [-39, -10]], // belediye, taksi durağı, otopark, karakol
  ['spor', [-39, -10], [100.5, -8]], // spor salonu · internet kafe, stadyum güneyi
  ['arena', [100.5, -8], [19.5, -89]], // sanayi girişi, stadyum doğusu ve kuzeyi
  ['stadbati', [19.5, -89], [19.5, -136]], // stadyum caddesi kuzeye → bulvar (başa döner)
];
// duraklar (sefer sırası). x,z: yaklaşık konum — güzergâhın en yakın noktasına oturur
export const STOP_DEFS = [
  ['Otogar · Şehir Girişi', 128, -146],
  ['Silah Mağazası · Konteyner', 198, 54], // v241: kavşaktaki yaya geçidinin üstünden güneye
  ['Liman', 150, 97.5],
  ['Park · Camii', 44, 97.5],
  ['Neon Marina', -58, 97.5],
  ['Aktivite Parkı', -117.5, 32],
  ['Cafe · Bar · La Marea', -118.5, -124], // v239: barın önünden cafenin önüne
  ['Casino · Banka', -37.5, -150],
  ['Belediye · Meydan', -37.5, -72],
  ['Otopark · Karakol', -37, -42],
  ['Spor Salonu · İnternet Kafe', 57, -7.3],
  ['Stadyum · Neon Arena', 75, -89], // v239: berber–döner arasından eczane–terzi arasına
  ['Haber Ajansı', 52, -144.5],
];

const nearestK = (r, x, z) => {
  let b = 0, bd = Infinity;
  r.pts.forEach((p, k) => {
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < bd) {
      bd = d;
      b = k;
    }
  });
  return b;
};
// güzergâh noktaları: { x, z, road, k } (yolun merkez çizgisinde)
export function buildRoute() {
  const out = [];
  let last = null;
  for (const [id, a, b] of LEGS) {
    const r = RD.find((q) => q.id === id);
    if (!r) continue;
    if (a === 'arc') {
      // meydan: banka caddesinin ucundan cumhuriyet caddesinin başına, doğu yarısından
      const c = r.circle;
      const a0 = Math.atan2(last.z - c.z, last.x - c.x), a1 = Math.atan2(-93 - c.z, -36 - c.x);
      let da = a1 - a0;
      if (b === 'east' && da < 0) da += Math.PI * 2;
      if (b === 'west' && da > 0) da -= Math.PI * 2;
      const n = Math.ceil((Math.abs(da) * c.r) / 1);
      for (let i = 1; i < n; i++) {
        const t = a0 + (da * i) / n;
        out.push({ x: c.x + Math.cos(t) * c.r, z: c.z + Math.sin(t) * c.r, road: id, k: -1 });
      }
      continue;
    }
    const k0 = nearestK(r, a[0], a[1]), k1 = nearestK(r, b[0], b[1]);
    const st = k1 >= k0 ? 1 : -1;
    for (let k = k0; st > 0 ? k <= k1 : k >= k1; k += st) {
      const p = r.pts[k];
      if (last && Math.hypot(p.x - last.x, p.z - last.z) < 0.5) continue;
      last = { x: p.x, z: p.z, road: id, k };
      out.push(last);
    }
    last = out.at(-1);
  }
  // yön + sağ normal + yay uzunluğu
  let s = 0;
  const n = out.length;
  out.forEach((p, i) => {
    const a = out[(i - 1 + n) % n], b = out[(i + 1) % n];
    let dx = b.x - a.x, dz = b.z - a.z;
    const l = Math.hypot(dx, dz) || 1;
    p.dx = dx / l;
    p.dz = dz / l;
    p.rx = -p.dz;
    p.rz = p.dx;
    if (i) s += Math.hypot(p.x - out[i - 1].x, p.z - out[i - 1].z);
    p.s = s;
    const r = RD.find((q) => q.id === p.road);
    p.lane = r ? (r.circle ? r.half / 2 : r.half - 1.7) : 2; // sağ şerit (kaldırıma yakın)
  });
  return out;
}
export const ROUTE = buildRoute();
export const ROUTE_LEN = ROUTE.length ? ROUTE.at(-1).s + Math.hypot(ROUTE[0].x - ROUTE.at(-1).x, ROUTE[0].z - ROUTE.at(-1).z) : 0;

// duraklar: güzergâhın sağındaki kaldırımda sığınak, şeritte sarı otobüs cebi
export const STOPS = STOP_DEFS.map(([name, x, z], i) => {
  let bi = 0, bd = Infinity;
  ROUTE.forEach((p, k) => {
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < bd) {
      bd = d;
      bi = k;
    }
  });
  const p = ROUTE[bi];
  const r = RD.find((q) => q.id === p.road);
  const half = r ? r.half : 4, sw = r ? r.sw : 2.5;
  const lane = half - 1.7; // sağ şerit (kaldırıma yakın)
  return {
    n: i + 1,
    name,
    ri: bi,
    s: p.s,
    dx: p.dx,
    dz: p.dz,
    rx: p.rx,
    rz: p.rz,
    half,
    sw,
    // otobüsün duracağı nokta (şerit) ve sığınak (kaldırım)
    x: p.x + p.rx * lane,
    z: p.z + p.rz * lane,
    sx: p.x + p.rx * (half + Math.min(sw, 3) * 0.55),
    sz: p.z + p.rz * (half + Math.min(sw, 3) * 0.55),
    r: 7.5,
  };
});
export const nearStop = (x, z, m = 5) => STOPS.some((s) => Math.hypot(s.sx - x, s.sz - z) < m);

// --- durak modeli: camlı sığınak + bank + hat levhası + şeritte sarı cep ---------------------------------
// v239: "OTOBÜS" yazısı tek doku (her durakta ayrı 512×128 doku vardı)
let OTOBUS_TEX = null;
function otobusTex() {
  if (OTOBUS_TEX) return OTOBUS_TEX;
  const tc = document.createElement('canvas');
  tc.width = 256;
  tc.height = 64;
  const tg = tc.getContext('2d');
  tg.fillStyle = '#ffd23f';
  tg.font = '900 50px Arial, sans-serif';
  tg.textAlign = 'center';
  tg.textBaseline = 'middle';
  tg.fillText('OTOBÜS', 128, 33);
  OTOBUS_TEX = new THREE.CanvasTexture(tc);
  OTOBUS_TEX.colorSpace = THREE.SRGBColorSpace;
  return OTOBUS_TEX;
}
function stopSignTex(st) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 256, 320);
  g.fillStyle = '#1d6fd0';
  g.fillRect(0, 0, 256, 92);
  g.fillStyle = '#ffffff';
  g.font = '900 64px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('🚌 DURAK', 128, 48);
  g.fillStyle = '#ffd23f';
  g.beginPath();
  g.arc(128, 150, 44, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#14161b';
  g.font = '900 54px Arial, sans-serif';
  g.fillText(String(st.n), 128, 152);
  g.fillStyle = '#14161b';
  g.font = '800 26px Arial, sans-serif';
  const words = st.name.split(' · ');
  words.slice(0, 2).forEach((w, i) => g.fillText(w, 128, 222 + i * 32));
  g.fillStyle = '#1d6fd0';
  g.font = '800 22px Arial, sans-serif';
  g.fillText('HAT 1 · ŞEHİR TURU', 128, 298);
  const t = new THREE.CanvasTexture(shrinkCanvas(c, 0.5)); // v239: yarı boy (1 m'lik levha; bellek ¼)
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// v243: blocked(x, z) → o nokta bir araç girişinin (otopark / taksi durağı / liman ağzı) asfaltında mı.
// Sarı cep (çizgiler, zikzak, yazı) girişin üstüne boyanmaz: durak noktasından iki yana, girişe 0,5 m
// kalana kadar uzanır (eskiden 14 m'lik cep otoparkın bariyerli girişinin önünü boydan boya kesiyordu).
// Durağın yeri değişmez (sunucudaki otobüs görevi verisi aynı kalır).
export function bayExtent(st, blocked, L = 14, W = 3.0) {
  if (!blocked) return [-L / 2, L / 2];
  const clear = (t) => {
    for (const dt of [-0.5, 0, 0.5]) {
      for (const w of [-W / 2 - 0.2, 0, W / 2 + 0.2]) {
        if (blocked(st.x + st.dx * (t + dt) + st.rx * w, st.z + st.dz * (t + dt) + st.rz * w)) return false;
      }
    }
    return true;
  };
  let t0 = 0;
  let t1 = 0;
  while (t0 - 0.25 >= -L / 2 && clear(t0 - 0.25)) t0 -= 0.25;
  while (t1 + 0.25 <= L / 2 && clear(t1 + 0.25)) t1 += 0.25;
  return [t0, t1];
}
export function buildStops(group, groundAt, WALK_Y, ASPH_Y, seats = null, blocked = null) {
  const frame = new THREE.MeshStandardMaterial({ color: '#2a2f3a', roughness: 0.5, metalness: 0.5 });
  const roofM = new THREE.MeshStandardMaterial({ color: '#e8eef4', roughness: 0.5 });
  const glow = new THREE.MeshStandardMaterial({ color: '#19e8ff', emissive: '#19e8ff', emissiveIntensity: 1.6 });
  const glass = new THREE.MeshStandardMaterial({ color: '#bfe4ff', roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
  const wood = new THREE.MeshStandardMaterial({ color: '#6b4423', roughness: 0.7 });
  const yel = new THREE.MeshStandardMaterial({ color: '#ffd23f', roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const solids = [];
  STOPS.forEach((st) => {
    const g = new THREE.Group();
    const y = groundAt(st.sx, st.sz) + WALK_Y;
    g.position.set(st.sx, y, st.sz);
    // açık yüz yola dönük: yerel +z → yol (sağ normalin tersi)
    g.rotation.y = Math.atan2(-st.rx, -st.rz);
    group.add(g);
    const add = (geo, mat, x, yy, z) => {
      const o = new THREE.Mesh(geo, mat);
      o.position.set(x, yy, z);
      o.castShadow = true;
      o.receiveShadow = true;
      g.add(o);
      return o;
    };
    add(new THREE.BoxGeometry(4.2, 0.12, 1.7), roofM, 0, 2.5, -0.15);
    add(new THREE.BoxGeometry(4.2, 0.06, 1.72), glow, 0, 2.43, -0.15);
    add(new THREE.BoxGeometry(4.0, 2.2, 0.04), glass, 0, 1.25, -0.9);
    for (const x of [-2.0, 2.0]) {
      add(new THREE.BoxGeometry(0.08, 2.5, 0.08), frame, x, 1.25, -0.9);
      add(new THREE.BoxGeometry(0.08, 2.5, 0.08), frame, x, 1.25, 0.6);
      add(new THREE.BoxGeometry(0.04, 2.0, 1.4), glass, x, 1.2, -0.2);
    }
    add(new THREE.BoxGeometry(3.0, 0.08, 0.45), wood, 0, 0.5, -0.6);
    // oyun: banka oturulur (3 kişilik, sadece önden — oyunun durağındaki gibi)
    if (seats) for (const x of [-0.9, 0, 0.9]) seats.push({ o: g, x, y: 0.54, z: -0.62, reach: 2.1, front: true });
    add(new THREE.BoxGeometry(3.0, 0.45, 0.06), wood, 0, 0.75, -0.85);
    add(new THREE.CylinderGeometry(0.05, 0.05, 3.1, 8), frame, 2.45, 1.55, 0.55);
    const sm = new THREE.MeshBasicMaterial({ map: stopSignTex(st), toneMapped: false, side: THREE.DoubleSide });
    add(new THREE.PlaneGeometry(0.8, 1.0), sm, 2.45, 2.6, 0.6);
    // şeritte sarı otobüs cebi (14 m) + "OTOBÜS" yazısı
    const L = 14, W = 3.0;
    const bay = new THREE.Group();
    bay.position.set(st.x, groundAt(st.x, st.z) + ASPH_Y + 0.02, st.z);
    bay.rotation.y = Math.atan2(st.dx, st.dz); // yerel +z = yol yönü
    group.add(bay);
    const bar = (w, d, x, z, ry = 0) => {
      const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), yel);
      o.rotation.set(-Math.PI / 2, 0, ry);
      o.position.set(x, 0, z);
      bay.add(o);
    };
    const [t0, t1] = bayExtent(st, blocked, L, W); // v243: araç girişinin üstüne taşmaz
    if (t1 - t0 >= 2) {
      bar(0.18, t1 - t0, -W / 2, (t0 + t1) / 2);
      bar(0.18, t1 - t0, W / 2, (t0 + t1) / 2);
      for (let k = 0; k < 7; k++) {
        const z = -L / 2 + 1 + k * 2;
        if (z - 0.8 >= t0 && z + 0.8 <= t1) bar(0.16, 2.2, 0, z, k % 2 ? 0.85 : -0.85);
      }
      const tz = Math.min(L / 2 - 1.2, t1 - 0.6);
      if (tz - 0.6 >= t0) {
        const tt = otobusTex();
        const tx = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65), new THREE.MeshBasicMaterial({ map: tt, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
        tx.rotation.set(-Math.PI / 2, 0, Math.PI);
        tx.position.set(0, 0.01, tz);
        bay.add(tx);
      }
    }
    // katılar: direkler + arka cam (yaya / araç)
    const yaw = g.rotation.y;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const w2 = (lx, lz) => [st.sx + lx * c + lz * s, st.sz - lx * s + lz * c];
    const [bx, bz] = w2(0, -0.9);
    solids.push({ x: bx, z: bz, hw: 2.05, hd: 0.08, yaw });
    for (const lx of [-2.0, 2.0]) {
      const [px, pz] = w2(lx, 0.6);
      solids.push({ x: px, z: pz, hw: 0.1, hd: 0.1, yaw });
    }
  });
  return solids;
}
