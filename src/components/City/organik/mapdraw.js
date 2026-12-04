// Harita çizimi (mini harita + büyük harita): yeni planın gerçek verisinden.
import { BOUNDS, SANAYI, WALKWAYS } from './plan.js';
import { RD } from './terrain.js';
import { lotCorners } from './geom.js';
import { groundAt } from './world3d.js';
import { ROUTE, STOPS } from './busline.js';

export const MAP = { x0: -150, x1: 225, z0: -205, z1: 128 };
export const VENUE_INFO = {
  camii: ['Camii', '#2d8a7a'], banka: ['Banka', '#2f6fd0'], karakol: ['Karakol', '#1d3f8a'], belediye: ['Belediye', '#a8792a'],
  galeri: ['Araba Galerisi', '#7d3fa8'], silah: ['Silah Mağazası', '#8a2b2b'], modifiye: ['Modifiye Garajı', '#5a5f68'], casino: ['Casino', '#a8318a'],
  spor: ['Spor Salonu', '#2f8ac2'], fabrika: ['Fabrika', '#6b5a3a'], netkafe: ['İnternet Kafe', '#2a7ab8'], bar: ['Bar', '#c23a6a'], cafe: ['Cafe', '#a8682a'],
  ev: ['Ev', '#c2702a'], stadyum: ['Stadyum', '#2f9e44'], park: ['Park', '#2f9e44'], liman: ['Liman & Depo', '#1d6fa8'], hastane: ['Hastane', '#d0302a'],
  benzinlik: ['Benzinlik', '#2f9e5a'], taksi_duragi: ['Taksi Durağı', '#d9a400'], otogar: ['Otogar', '#c8141e'], motor: ['Motor Galerisi', '#5a5f68'],
  tamir: ['Oto Tamirci', '#5a5f68'], konteyner: ['Konteyner Sahası', '#6b5a3a'], bos: ['İnşaat Alanı', '#c8941e'], aktivite: ['Aktivite Parkı', '#2f8ac2'],
  restoran: ['La Marea Restoran', '#b8862a'], otopark2: ['Otopark', '#1d4f9a'], haber: ['Haber Ajansı', '#c8141e'], shops2: ['Resim · Müzik', '#7a2ad0'],
  shops3a: ['Berber · Giyim · Petshop', '#c2562a'], shops3b: ['Kostüm · Aksesuar', '#c2562a'],
};
export const ZONES = [
  { name: 'Cumhuriyet Meydanı', x: -36, z: -106, r: 34 },
  { name: 'Merkez', x: 10, z: -125, r: 70 },
  { name: 'Sahil', x: -100, z: -70, r: 60 },
  { name: 'Stadyum', x: 61, z: -50, r: 42 },
  { name: 'Oto Sanayi Sitesi', x: 144, z: -50, r: 46 },
  { name: 'Şehir Girişi', x: 150, z: -165, r: 42 },
  { name: 'Hastane', x: 113, z: -116, r: 28 },
  { name: 'Mahalle', x: 55, z: 15, r: 40 },
  { name: 'Tepe Mahallesi', x: -40, z: 45, r: 62 },
  { name: 'Çarşı', x: 88, z: 55, r: 35 },
  { name: 'Liman', x: 150, z: 75, r: 40 },
  { name: 'Marina', x: 0, z: 95, r: 35 },
];
export function zoneName(x, z) {
  let best = 'Neon Şehir', bd = Infinity;
  for (const q of ZONES) {
    const d = Math.hypot(x - q.x, z - q.z) / q.r;
    if (d < bd) {
      bd = d;
      best = q.name;
    }
  }
  return bd < 1.6 ? best : 'Neon Şehir';
}
export function cevreName(x, z) {
  if (z < -160) return 'Kuzey Sahil Yolu';
  if (x < -100) return 'Sahil Bulvarı';
  if (z > 80) return 'Marina Caddesi';
  return 'Doğu Çevre Yolu';
}

// haritayı bir kez büyük bir tuvale çiz (px / m = s)
export function drawCityMap(lots, s = 4) {
  const W = Math.round((MAP.x1 - MAP.x0) * s), H = Math.round((MAP.z1 - MAP.z0) * s);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const X = (x) => (x - MAP.x0) * s, Z = (z) => (z - MAP.z0) * s;
  // deniz + kara
  g.fillStyle = '#a5d1f0';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#efe3c2';
  g.fillRect(0, 0, X(BOUNDS.x0), Z(BOUNDS.z1 + 2));
  g.fillStyle = '#dfe7cf';
  g.fillRect(X(BOUNDS.x0), 0, W, Z(BOUNDS.z1));
  // yükseklik gölgesi (tepeler)
  const step = 4;
  for (let z = BOUNDS.z0 - 20; z < BOUNDS.z1; z += step) {
    for (let x = BOUNDS.x0; x < MAP.x1; x += step) {
      const h = groundAt(x, z);
      const dx = groundAt(x + 2, z) - groundAt(x - 2, z);
      const k = Math.max(0, Math.min(1, h / 16));
      const shade = Math.max(-0.25, Math.min(0.25, -dx * 0.15));
      const r = Math.round(223 - k * 30 + shade * 120), gg = Math.round(231 - k * 22 + shade * 120), b = Math.round(207 - k * 40 + shade * 120);
      g.fillStyle = `rgb(${r},${gg},${b})`;
      g.fillRect(X(x), Z(z), step * s + 1, step * s + 1);
    }
  }
  // yollar: kaldırım → asfalt → çizgi
  const strokeRoad = (r, wid, col) => {
    g.strokeStyle = col;
    g.lineWidth = wid * s;
    g.lineJoin = 'round';
    g.lineCap = r.loop ? 'butt' : 'round';
    g.beginPath();
    r.pts.forEach((p, i) => (i ? g.lineTo(X(p.x), Z(p.z)) : g.moveTo(X(p.x), Z(p.z))));
    if (r.loop) g.closePath();
    g.stroke();
  };
  RD.forEach((r) => strokeRoad(r, r.w + r.sw * 2, '#cfc8ba'));
  RD.forEach((r) => strokeRoad(r, r.w, '#ffffff'));
  RD.forEach((r) => r.median && strokeRoad(r, r.median, '#b9d7a2'));
  // döner kavşak adası
  RD.filter((r) => r.circle).forEach((r) => {
    g.fillStyle = '#b9d7a2';
    g.beginPath();
    g.arc(X(r.circle.x), Z(r.circle.z), (r.circle.r - r.half) * s, 0, Math.PI * 2);
    g.fill();
  });
  // sanayi sitesi zemini + duvar
  g.fillStyle = '#d6d3cb';
  g.fillRect(X(SANAYI.x0), Z(SANAYI.z0), (SANAYI.x1 - SANAYI.x0) * s, (SANAYI.z1 - SANAYI.z0) * s);
  // iç yollar sitenin zemininde tekrar çizilir
  RD.filter((r) => r.inner).forEach((r) => strokeRoad(r, r.w, '#ffffff'));
  g.strokeStyle = '#5a5f68';
  g.lineWidth = 0.6 * s;
  const { x0, x1, z0, z1, gateZ, gateW } = SANAYI;
  [[[x0, gateZ - gateW], [x0, z0], [x1, z0], [x1, gateZ - gateW]], [[x0, gateZ + gateW], [x0, z1 - 3.5], [x0 + 3.5, z1], [x1, z1], [x1, gateZ + gateW]]].forEach((L) => {
    g.beginPath();
    L.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
    g.stroke();
  });
  // kapı adları
  g.fillStyle = '#c8941e';
  g.font = `800 ${Math.round(2.4 * s)}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.fillText('GİRİŞ', X(x0 + 6), Z(gateZ - gateW - 1.5));
  g.fillText('ÇIKIŞ', X(x1 - 6), Z(gateZ - gateW - 1.5));
  // yürüme yolları
  WALKWAYS.forEach((w) => {
    g.fillStyle = '#e8e1d2';
    g.fillRect(X(w.x0), Z(w.z0), (w.x1 - w.x0) * s, (w.z1 - w.z0) * s);
  });
  // parseller
  lots.forEach((l) => {
    const c4 = lotCorners(l);
    g.beginPath();
    c4.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
    g.closePath();
    const info = VENUE_INFO[l.type];
    g.fillStyle = l.venue ? (info ? info[1] + '55' : '#e6d6b8') : l.dist === 'tepe' ? '#e4e9d2' : '#e2ddd2';
    if (l.type === 'park' || l.parklet) g.fillStyle = '#b9dca0';
    if (l.type === 'stadyum') g.fillStyle = '#c8e3b6';
    g.fill();
    g.strokeStyle = l.venue ? (info ? info[1] : '#a89060') : '#c9c0b0';
    g.lineWidth = l.venue ? 1.5 : 1;
    g.stroke();
  });
  // otobüs hattı: güzergâh (sağ şerit) + duraklar
  g.strokeStyle = 'rgba(29, 111, 208, .55)';
  g.lineWidth = 1.3 * s;
  g.lineJoin = 'round';
  g.beginPath();
  ROUTE.forEach((p, i) => {
    const x = X(p.x + p.rx * 1.6), z = Z(p.z + p.rz * 1.6);
    i ? g.lineTo(x, z) : g.moveTo(x, z);
  });
  g.closePath();
  g.stroke();
  // yön okları
  g.fillStyle = 'rgba(29, 111, 208, .85)';
  for (let i = 20; i < ROUTE.length; i += 45) {
    const p = ROUTE[i];
    const a = Math.atan2(p.dz, p.dx);
    g.save();
    g.translate(X(p.x + p.rx * 1.6), Z(p.z + p.rz * 1.6));
    g.rotate(a);
    g.beginPath();
    g.moveTo(2.2 * s, 0);
    g.lineTo(-1.2 * s, 1.4 * s);
    g.lineTo(-1.2 * s, -1.4 * s);
    g.closePath();
    g.fill();
    g.restore();
  }
  STOPS.forEach((st) => {
    g.fillStyle = '#1d6fd0';
    g.strokeStyle = '#ffffff';
    g.lineWidth = 0.5 * s;
    g.beginPath();
    g.arc(X(st.sx), Z(st.sz), 1.9 * s, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = '#ffffff';
    g.font = `900 ${Math.round(2.1 * s)}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(st.n), X(st.sx), Z(st.sz) + 0.1 * s);
  });
  return c;
}
// sokak adları + mekân ikonları (büyük harita)
export function drawLabels(g, lots, s, ox = 0, oy = 0) {
  const X = (x) => (x - MAP.x0) * s + ox, Z = (z) => (z - MAP.z0) * s + oy;
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // semt adları
  g.font = `800 ${Math.round(4.2 * s)}px system-ui, sans-serif`;
  g.fillStyle = 'rgba(60, 55, 45, .35)';
  ZONES.forEach((q) => {
    if (q.name === 'Cumhuriyet Meydanı') return;
    g.fillText(q.name.toUpperCase(), X(q.x), Z(q.z + (q.name === 'Stadyum' ? 0 : 0)));
  });
  // sokak adları (yolun ortasında, yola paralel)
  g.font = `700 ${Math.round(2.6 * s)}px system-ui, sans-serif`;
  RD.forEach((r) => {
    const marks = r.id === 'cevre' ? [0.06, 0.3, 0.55, 0.82] : [0.5];
    marks.forEach((t) => {
      const i = Math.floor(r.pts.length * t);
      const p = r.pts[i];
      let a = Math.atan2(p.dz, p.dx);
      if (a > Math.PI / 2) a -= Math.PI;
      if (a < -Math.PI / 2) a += Math.PI;
      const nm = r.id === 'cevre' ? cevreName(p.x, p.z) : r.name;
      g.save();
      g.translate(X(p.x), Z(p.z));
      g.rotate(a);
      g.fillStyle = '#5a6472';
      g.fillText(nm, 0, 0);
      g.restore();
    });
  });
  // mekân iğneleri
  lots.filter((l) => l.venue).forEach((l) => {
    const info = VENUE_INFO[l.type];
    if (!info) return;
    const x = X(l.x), y = Z(l.z);
    const r = 3.2 * s;
    g.fillStyle = info[1];
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#fff';
    g.lineWidth = Math.max(1.5, 0.6 * s);
    g.stroke();
    g.fillStyle = '#fff';
    g.font = `800 ${Math.round(3 * s)}px system-ui, sans-serif`;
    g.fillText(info[0][0], x, y + 0.2 * s);
    g.fillStyle = '#2a2d33';
    g.font = `700 ${Math.round(2.4 * s)}px system-ui, sans-serif`;
    g.strokeStyle = 'rgba(255,255,255,.85)';
    g.lineWidth = 3;
    g.strokeText(info[0], x, y + r + 2.4 * s);
    g.fillText(info[0], x, y + r + 2.4 * s);
  });
  g.restore();
}
