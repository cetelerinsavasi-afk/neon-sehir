// =============================================================================
// SADECE ÖNİZLEME — Neon Şehir binaları (dış cepheler).
// Her bina haritadaki görüntüsüne ve oyundaki iç mekânına benzesin diye
// iç mekânın duvar/zemin kaplaması ve kapı eşyası dışarıda da kullanılır
// (ör. Camii: mermer kaplama + ahşap kapı; Silahçı: tuğla + metal kapı).
// Yerel koordinat: önü +z. lot = { w, d } parsel iç ölçüsü.
// =============================================================================
import { studioFront, isStudioShop, STUDIO_SHOP_DEPTH } from './world/studios.js'; // v228
import { shopFront, assignShops } from './world/avatarShops.js'; // v219
import { THREE, M, boxGeo, planeGeo, facadeMat, isRealFacade, facadeTrim, facadeKind, FACADE_TILE, glowMat, basicGlow, GLASS, canvasTex, rng, hash, roundRect } from './kit.js';

const PI = Math.PI;

// --- ortak parçalar -----------------------------------------------------------
// Pencereli kule: 4 yan düzlem (UV ölçekli, paylaşılan cephe malzemesi) + çatı
// v177 — hole: ön cephenin (+z) zemin katında içi görünen oyuk (motor galerisi showroom'u):
//   { x0, x1 (kule merkezine göre), h (yükseklik), depth } — cephe, gövde ve subasman oyuğun etrafından kurulur
export function tower(kit, { w, d, h, x = 0, z = 0, style = 'apt_warm', roof = '#16181f', crown = null, seed = 0, base = null, hole = null }) {
  const mat = facadeMat(style);
  const real = isRealFacade(style);
  const ou = (seed % 8) / 8;
  const ov = real ? 0 : ((seed * 3) % 8) / 8; // gerçekçi cephe: katlar zeminden hizalı
  const sides = [
    [w, 0, d / 2, 0],
    [w, 0, -d / 2, PI],
    [d, w / 2, 0, PI / 2],
    [d, -w / 2, 0, -PI / 2],
  ];
  const y0 = base ? base.h : 0;
  const hh = h - y0;
  // cephe parçası: yerel [a,b] × [ya,yb] (desen bütün cepheyle hizalı kalır)
  const facePiece = (a, b, ya, yb, sz) => {
    if (b - a < 0.01 || yb - ya < 0.01) return;
    const g = planeGeo(b - a, yb - ya, (b - a) / FACADE_TILE.w, (yb - ya) / FACADE_TILE.h, ou + (a + w / 2) / FACADE_TILE.w, ov + (ya - y0) / FACADE_TILE.h);
    kit.mesh(g, mat, x + (a + b) / 2, (ya + yb) / 2, z + sz, 0, { cast: false });
  };
  // v219: birden çok oyuk (yan yana dükkânlar) — spans: [[x0, x1], …]
  const spans = hole ? (hole.spans || [[hole.x0, hole.x1]]).slice().sort((a, b) => a[0] - b[0]) : [];
  const gapsOf = (lo, hi) => {
    const g = [];
    let a = lo;
    spans.forEach(([s0, s1]) => {
      g.push([a, s0]);
      a = s1;
    });
    g.push([a, hi]);
    return g.filter(([a0, b0]) => b0 - a0 > 0.001);
  };
  sides.forEach(([sw, sx, sz, ry], si) => {
    if (si === 0 && hole) {
      facePiece(-w / 2, w / 2, Math.max(y0, hole.h), h, sz);
      gapsOf(-w / 2, w / 2).forEach(([a, b]) => facePiece(a, b, y0, hole.h, sz));
      return;
    }
    const g = planeGeo(sw, hh, sw / FACADE_TILE.w, hh / FACADE_TILE.h, ou, ov);
    kit.mesh(g, mat, x + sx, y0 + hh / 2, z + sz, ry, { cast: false });
  });
  // gölge için içi dolu gövde (görünmez değil: koyu, yanlardan biraz içeride)
  const bodyM = M(real ? '#b9b2a6' : '#121319', 0.9);
  if (hole) {
    const dz = hole.depth;
    const zf = z + d / 2 - 0.04;
    kit.box(w - 0.08, h, d - 0.08 - dz, bodyM, x, 0, z - dz / 2, { receive: false });
    kit.box(w - 0.08, h - hole.h, dz, bodyM, x, hole.h, zf - dz / 2, { receive: false });
    gapsOf(-w / 2 + 0.04, w / 2 - 0.04).forEach(([a, b]) => kit.box(b - a, hole.h, dz, bodyM, x + (a + b) / 2, 0, zf - dz / 2, { receive: false }));
  } else kit.box(w - 0.08, h, d - 0.08, bodyM, x, 0, z, { receive: false });
  kit.box(w + 0.3, 0.5, d + 0.3, M(real ? '#d8d1c3' : roof, 0.85), x, h, z); // korkuluk / parapet
  kit.box(w - 0.6, 0.12, d - 0.6, M(real ? '#8e8a83' : '#1d2028', 0.95), x, h + 0.02, z, { cast: false });
  if (real) {
    const trim = M(facadeTrim(style), 0.8);
    // saçak + zemin kat subasman
    kit.box(w + 0.55, 0.28, d + 0.55, trim, x, h - 0.4, z);
    const subM = M('#8f8a80', 0.85);
    if (hole) {
      // subasman oyuğun önünden geçmez (vitrin yere kadar)
      kit.box(w + 0.14, 0.7, d + 0.14 - hole.depth, subM, x, 0, z - hole.depth / 2, { cast: false });
      gapsOf(-w / 2 - 0.07, w / 2 + 0.07).forEach(([a, b]) => kit.box(b - a, 0.7, hole.depth, subM, x + (a + b) / 2, 0, z + d / 2 + 0.07 - hole.depth / 2, { cast: false }));
    } else kit.box(w + 0.14, 0.7, d + 0.14, subM, x, 0, z, { cast: false });
    // kat silmeleri (gölge çizgisi veren çıkıntı) — konutlarda
    if (facadeKind(style) === 'apt' || facadeKind(style) === 'stone') {
      // v221: zemin kattaki oyuğun (dükkân) hizasında silme yok — dükkân tabelasının ortasından geçiyordu
      for (let fy = y0 + 3.2; fy < h - 1.5; fy += 3.2) if (!hole || fy - 0.12 > hole.h) kit.box(w + 0.22, 0.1, d + 0.22, trim, x, fy - 0.12, z, { cast: false });
    }
  }
  const r = rng(hash(`roof${x},${z},${seed}`));
  // çatı ayrıntıları: klima, su deposu
  for (let i = 0; i < 3; i++) {
    const ax = x + (r() - 0.5) * (w - 3);
    const az = z + (r() - 0.5) * (d - 3);
    kit.box(1.2, 0.9, 0.9, M('#3a3e47', 0.6, 0.4), ax, h + 0.1, az, { cast: true });
  }
  if (r() < 0.5) {
    kit.cyl(0.9, 0.9, 1.6, M('#4a4f59', 0.6, 0.3), x + (r() - 0.5) * (w - 4), h + 1.4, z + (r() - 0.5) * (d - 4), 14);
    kit.box(0.1, 1.4, 0.1, M('#2a2d33', 0.6, 0.5), x, h, z);
  }
  // güneş enerjili su ısıtıcıları (şofben) — Türkiye çatısı
  if (real && facadeKind(style) === 'apt') {
    const n = 1 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const sx = x + (i - (n - 1) / 2) * 2.4;
      const sz = z + (r() - 0.5) * Math.max(0, d - 5);
      const panel = kit.box(1.9, 0.08, 1.2, M('#1d3557', 0.25, 0.4), sx, h + 0.9, sz + 0.2);
      panel.rotation.x = -0.6;
      kit.cyl(0.28, 0.28, 1.7, M('#e9e9e6', 0.4, 0.3), sx, h + 1.25, sz - 0.6, 10).rotation.z = Math.PI / 2;
    }
  }
  if (crown && !(real && facadeKind(style) !== 'glass')) {
    // tepe neon şeridi (haritadaki kulelerin ışıklı kenarları)
    const gm = glowMat(crown, 2.4);
    kit.box(w + 0.34, 0.12, 0.12, gm, x, h + 0.5, z + d / 2 + 0.15, { cast: false });
    kit.box(w + 0.34, 0.12, 0.12, gm, x, h + 0.5, z - d / 2 - 0.15, { cast: false });
    kit.box(0.12, 0.12, d + 0.34, gm, x + w / 2 + 0.15, h + 0.5, z, { cast: false });
    kit.box(0.12, 0.12, d + 0.34, gm, x - w / 2 - 0.15, h + 0.5, z, { cast: false });
  }
  if (hole) {
    // v196: zemin kattaki oyuk (motor galerisi) yürünebilir — gövde arkada + iki yan ayak; oyuğun üstü sadece kamera engeli
    const dz = hole.depth;
    const zf = z + d / 2;
    kit.mass(w, h, d - dz, x, z - dz / 2);
    const lw = hole.x0 + w / 2;
    const rw = w / 2 - hole.x1;
    if (lw > 0.05) kit.mass(lw, h, dz, x - w / 2 + lw / 2, zf - dz / 2);
    if (rw > 0.05) kit.mass(rw, h, dz, x + hole.x1 + rw / 2, zf - dz / 2);
    kit.blocker(w, h - hole.h, dz, x, hole.h, zf - dz / 2);
  } else kit.mass(w, h, d, x, z);
  return { top: h };
}

// Zemin kat dükkânı (vitrin + tabela + tente) — kulelerin altını canlandırır
export function shopfront(kit, { x, z, w, ry = 0, text, color = '#ffd38a', awn = '#7a1f2b' }) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  kit.add(g);
  const add = (geo, mat, px, py, pz, cast = false) => {
    const o = new THREE.Mesh(geo, mat);
    o.position.set(px, py, pz);
    o.castShadow = cast;
    o.receiveShadow = true;
    g.add(o);
    return o;
  };
  add(boxGeo(w, 3.2, 0.25), M('#17181d', 0.7), 0, 1.6, 0.05);
  add(new THREE.PlaneGeometry(w - 0.8, 2.3), glowMat(color, 0.55), 0, 1.35, 0.19);
  add(boxGeo(w, 0.18, 1.3), M(awn, 0.7), 0, 3.05, 0.75, true);
  const tex = textCanvas(text, color);
  const sw = Math.min(w - 0.6, 0.62 * tex.userData.aspect);
  add(new THREE.PlaneGeometry(sw, 0.62), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false }), 0, 3.55, 0.25);
  const o = new THREE.Object3D();
  o.position.set(0, 2.6, 1.6);
  g.add(o);
  kit.lights.push({ o, x: 0, y: 0, z: 0, color, intensity: 4, distance: 7 });
  kit.pool(x + Math.sin(ry) * 2.2, z + Math.cos(ry) * 2.2, color, 5, 0.17, 0.35);
}
const tcache = new Map();
function textCanvas(text, color) {
  const k = `${text}|${color}`;
  if (tcache.has(k)) return tcache.get(k);
  const c0 = document.createElement('canvas').getContext('2d');
  const font = '900 92px "Arial Black", Arial, sans-serif';
  c0.font = font;
  const tw = Math.ceil(c0.measureText(text).width) + 70;
  const c = document.createElement('canvas');
  c.width = tw;
  c.height = 140;
  const g = c.getContext('2d');
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = color;
  g.shadowBlur = 26;
  g.fillStyle = color;
  g.fillText(text, tw / 2, 74);
  g.shadowBlur = 0;
  g.fillStyle = '#fff';
  g.globalAlpha = 0.85;
  g.fillText(text, tw / 2, 74);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.userData.aspect = tw / 140;
  tcache.set(k, t);
  return t;
}

// kenar neon şeridi (dikdörtgenin çevresi)
function neonFrame(kit, w, h, x, y, z, color, ry = 0, t = 0.1) {
  const gm = glowMat(color, 2.6);
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  kit.add(g);
  [[w, t, 0, h / 2], [w, t, 0, -h / 2], [t, h, w / 2, 0], [t, h, -w / 2, 0]].forEach(([a, b, px, py]) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(a, b, t), gm);
    o.position.set(px, py, 0);
    g.add(o);
  });
}

// Kemerli pencere (cami / belediye) — ışık saçan
function archWindow(kit, x, y, z, w, h, ry, color = '#ffcf7a', inten = 1.6) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(-w / 2, h - w / 2);
  s.absarc(0, h - w / 2, w / 2, PI, 0, true);
  s.lineTo(w / 2, 0);
  s.closePath();
  const geo = new THREE.ShapeGeometry(s, 12);
  const o = kit.mesh(geo, glowMat(color, inten), x, y, z, ry, { cast: false });
  return o;
}


// =============================================================================
// LANDMARK BİNALAR
// =============================================================================

// --- CAMİİ -------------------------------------------------------------------
export function buildCamii(kit, lot) {
  const { w, d } = lot;
  kit.floor('mermer_beyaz', w, d, 0, 0);
  const wallK = 'mermer_duvar';
  const lead = M('#7f8ea3', 0.35, 0.55);
  const gold = M('#d9a93c', 0.25, 1);
  const stone = M('#d8cdb6', 0.7);
  // ana gövde
  const bw = 15;
  const bd = 12;
  const bz = -d / 2 + bd / 2 + 1;
  kit.wallBox(wallK, bw, 7, bd, 0, 0, bz);
  kit.box(bw + 0.5, 0.45, bd + 0.5, stone, 0, 7, bz); // korniş
  // kemerli pencereler (iki sıra, sıcak ışık)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const zz = bz - bd / 2 + 2 + i * 2.7;
      archWindow(kit, side * (bw / 2 + 0.02), 1.4, zz, 1.1, 2.4, side * PI / 2);
      archWindow(kit, side * (bw / 2 + 0.02), 4.6, zz, 0.8, 1.6, side * PI / 2, '#ffd99a', 1.2);
    }
  }
  for (let i = 0; i < 5; i++) archWindow(kit, -6 + i * 3, 4.6, bz + bd / 2 + 0.02, 0.8, 1.6, 0, '#ffd99a', 1.2);
  // kasnak + ana kubbe
  kit.cyl(4.3, 4.5, 1.6, stone, 0, 7.4, bz, 32);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * PI * 2;
    archWindow(kit, Math.sin(a) * 4.42, 7.6, bz + Math.cos(a) * 4.42, 0.45, 1.0, a, '#ffe2a8', 1.6);
  }
  const dome = kit.mesh(new THREE.SphereGeometry(4.6, 40, 20, 0, PI * 2, 0, PI / 2), lead, 0, 9.0, bz);
  dome.scale.y = 0.92;
  kit.cyl(0.08, 0.12, 1.4, gold, 0, 13.2, bz, 8); // alem
  kit.mesh(new THREE.SphereGeometry(0.22, 12, 10), gold, 0, 14.0, bz);
  // yarım kubbeler
  for (const [px, pz, ry] of [[0, bz + bd / 2 - 1.2, 0], [0, bz - bd / 2 + 1.2, PI], [bw / 2 - 1.2, bz, PI / 2], [-bw / 2 + 1.2, bz, -PI / 2]]) {
    const hd = kit.mesh(new THREE.SphereGeometry(2.6, 24, 12, -PI / 2, PI, 0, PI / 2), lead, px, 7.3, pz, ry + PI / 2); // v219: yarım kubbeler dışa baksın
    hd.scale.y = 0.85;
  }
  // köşe küçük kubbeler
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      kit.cyl(1.0, 1.0, 0.8, stone, sx * 5.6, 7.3, bz + sz * 4.3, 16);
      kit.mesh(new THREE.SphereGeometry(1.0, 16, 8, 0, PI * 2, 0, PI / 2), lead, sx * 5.6, 8.1, bz + sz * 4.3);
    }
  }
  // son cemaat yeri (revak): sütunlar + küçük kubbeler
  const pz = bz + bd / 2 + 1.6;
  kit.box(bw, 0.4, 3.2, stone, 0, 4.6, pz);
  for (let i = 0; i < 6; i++) {
    const px = -bw / 2 + 0.6 + i * ((bw - 1.2) / 5);
    kit.cyl(0.24, 0.28, 4.6, M('#efe8da', 0.4), px, 0, pz + 1.3, 14);
    kit.solid(px, pz + 1.3, 0.3, 0.3);
  }
  for (let i = 0; i < 5; i++) kit.mesh(new THREE.SphereGeometry(1.1, 16, 8, 0, PI * 2, 0, PI / 2), lead, -6 + i * 3, 5.0, pz);
  // ışıklı kemer dizisi (revak içi)
  for (let i = 0; i < 5; i++) archWindow(kit, -6 + i * 3, 0.2, bz + bd / 2 + 0.03, 1.4, 3.2, 0, '#ffcf7a', 0.9);
  // kapı (oyundaki camiinin kapısı: Ahşap Kapı)
  kit.item('doordeco', 0, bz + bd / 2, 0, 0, { solid: false });
  // minareler (4)
  const mins = [[-w / 2 + 1.6, -d / 2 + 1.6], [w / 2 - 1.6, -d / 2 + 1.6], [-w / 2 + 1.6, pz + 1.2], [w / 2 - 1.6, pz + 1.2]];
  mins.forEach(([mx, mz], n) => {
    const H = n < 2 ? 21 : 18;
    kit.box(1.5, 2.2, 1.5, stone, mx, 0, mz);
    kit.cyl(0.5, 0.58, H, M('#ece5d5', 0.5), mx, 2.2, mz, 16);
    for (const sh of [H * 0.62, H * 0.86]) {
      kit.cyl(0.85, 0.6, 0.35, stone, mx, 2.2 + sh, mz, 16);
      const ring = kit.mesh(new THREE.TorusGeometry(0.8, 0.05, 6, 24), glowMat('#ffd27a', 3), mx, 2.2 + sh + 0.45, mz, 0, { rx: PI / 2, cast: false });
      ring.castShadow = false;
    }
    kit.mesh(new THREE.ConeGeometry(0.62, 3.2, 16), lead, mx, 2.2 + H + 1.6, mz);
    kit.cyl(0.04, 0.05, 0.9, gold, mx, 2.2 + H + 3.1, mz, 6);
    kit.mass(1.6, 2.2 + H, 1.6, mx, mz);
    kit.light(mx, 2.2 + H * 0.86, mz, '#ffd27a', 5, 9);
  });
  // avlu: çiçeklik ve aydınlatma
  kit.item('ayakkabilik', 4.6, pz + 2.6, 0, 0);
  kit.item('plantb', -4.2, pz + 2.6);
  kit.item('plantb', 4.2 + 2.2, pz + 2.6);
  kit.item('streetlamp', -w / 2 + 1, d / 2 - 1.2, 0);
  kit.item('streetlamp', w / 2 - 1, d / 2 - 1.2, 4);
  // altın aydınlatma (yerden yukarı)
  for (const sx of [-1, 1]) kit.pool(sx * bw / 2, bz + bd / 2 + 0.5, '#ffbf5a', 7, 0.16, 0.6);
  kit.light(0, 5, bz + bd / 2 + 4, '#ffcf7a', 9, 16);
  kit.light(0, 12, bz, '#ffd99a', 6, 14);
  kit.mass(bw, 9, bd, 0, bz);
  kit.solid(0, pz, bw / 2, 0.4); // revak çatısının arkası (giriş ortadan)
  return { door: { x: 0, z: bz + bd / 2 + 1.0 }, mapLabel: { text: 'CAMİİ', y: 16, z: bz } };
}

// --- BANKA -------------------------------------------------------------------
export function buildBanka(kit, lot) {
  const { w, d } = lot;
  kit.floor('mermer_beyaz', w, d, 0, 0);
  const tw = 14;
  const td = 13;
  const tz = -1.5;
  const H = 46;
  // lobi (çift yükseklik, mermer kaplama + cam)
  kit.wallBox('mermer_duvar', tw, 6, td, 0, 0, tz);
  kit.mesh(new THREE.PlaneGeometry(tw - 2, 4.6), glowMat('#e7f6ff', 0.9), 0, 2.6, tz + td / 2 + 0.02, 0, { cast: false });
  for (let i = 0; i < 5; i++) kit.box(0.5, 6, 0.5, M('#f2efe8', 0.35), -tw / 2 + 1 + i * ((tw - 2) / 4), 0, tz + td / 2 + 0.4);
  // cam kule
  tower(kit, { w: tw - 0.6, d: td - 0.6, h: H, x: 0, z: tz, style: 'glass_cyan', crown: '#2bd2f5', seed: 3, base: { h: 6 } });
  // dikey kanatlar (fins)
  for (let i = 0; i < 7; i++) {
    const fx = -tw / 2 + 0.6 + i * ((tw - 1.2) / 6);
    kit.box(0.18, H - 6, 0.5, M('#2b3c4a', 0.3, 0.8), fx, 6, tz + td / 2 - 0.05, { cast: false });
  }
  // tepe tabela "BANKA" (oyunda Parara Bank)
  kit.sign('banka', 'BANKA', 3.2, 1.2, H - 4.5, tz + td / 2 + 0.3, 0, { color: '#e9fdff', glow: '#19e8ff', font: '900 130px Arial, sans-serif', li: 10, ld: 18 });
  // logo
  const logo = canvasTex('bankalogo', 256, 256, (g, W) => {
    g.strokeStyle = '#19e8ff';
    g.lineWidth = 16;
    g.shadowColor = '#19e8ff';
    g.shadowBlur = 24;
    g.beginPath();
    g.arc(W / 2, W / 2, 90, 0, PI * 2);
    g.stroke();
    g.font = '900 120px Arial';
    g.fillStyle = '#e9fdff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('₺', W / 2, W / 2 + 6);
  }, { repeat: false });
  kit.mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: logo, transparent: true, toneMapped: false, depthWrite: false }), -4.6, H - 4.5, tz + td / 2 + 0.3, 0, { cast: false });
  kit.sign('bankalobi', 'PARARA BANK', 0.7, 0, 5.3, tz + td / 2 + 0.75, 0, { color: '#ffffff', glow: '#5ad8ff', font: '800 100px Arial, sans-serif', li: 5, ld: 9 });
  // kapı: döner kapı + ATM'ler
  kit.item('door_doner', 0, tz + td / 2, 0, 0, { solid: false });
  kit.item('atm', -4.2, tz + td / 2 + 0.35, 0, 0);
  kit.item('atm', 4.2, tz + td / 2 + 0.35, 0, 0);
  kit.zone({ x: -4.2, z: tz + td / 2 + 1.1, r: 1.3, kind: 'atm', title: '🏧 ATM' });
  kit.zone({ x: 4.2, z: tz + td / 2 + 1.1, r: 1.3, kind: 'atm', title: '🏧 ATM' });
  kit.item('stanchion', -2.4, tz + td / 2 + 2.2, 0, 0);
  kit.item('stanchion', 2.4, tz + td / 2 + 2.2, 0, 0);
  kit.item('planter', -w / 2 + 1.2, d / 2 - 0.8, 0);
  kit.item('planter', w / 2 - 1.2, d / 2 - 0.8, 0);
  kit.item('streetlamp', -w / 2 + 0.8, tz + td / 2 + 2.5, 0);
  kit.item('streetlamp', w / 2 - 0.8, tz + td / 2 + 2.5, 4);
  kit.pool(0, tz + td / 2 + 2.5, '#5ad8ff', 9, 0.16, 0.45);
  kit.light(0, 4, tz + td / 2 + 3, '#bfefff', 8, 14);
  return { door: { x: 0, z: tz + td / 2 + 1.2 }, mapLabel: { text: 'BANKA', y: H + 4, z: tz } };
}

// --- KARAKOL -----------------------------------------------------------------
export function buildKarakol(kit, lot) {
  const { w, d } = lot;
  kit.floor('asfalt', w, d, 0, 0);
  const bw = 17;
  const bd = 11;
  const bz = -d / 2 + bd / 2 + 1;
  kit.wallBox('beton_duvar', bw, 8, bd, 0, 0, bz, { tint: '#b9c3d6' });
  // mavi kuşak ve pencereler
  kit.box(bw + 0.1, 0.5, bd + 0.1, M('#1a2a6c', 0.5), 0, 3.6, bz);
  for (let f = 0; f < 2; f++) {
    for (let i = 0; i < 6; i++) {
      if (f === 0 && (i === 2 || i === 3)) continue;
      const x = -bw / 2 + 1.6 + i * 2.75;
      kit.mesh(new THREE.PlaneGeometry(1.6, 1.6), glowMat(i % 2 ? '#9cc4ff' : '#cfe2ff', 0.9), x, 1.6 + f * 3.8 + 0.4, bz + bd / 2 + 0.02, 0, { cast: false });
    }
  }
  kit.box(bw + 0.4, 0.35, bd + 0.4, M('#2a3140', 0.6), 0, 8, bz);
  // parapette mavi neon
  const gm = glowMat('#3b6bff', 3);
  kit.box(bw + 0.5, 0.12, 0.12, gm, 0, 8.4, bz + bd / 2 + 0.2, { cast: false });
  kit.box(0.12, 0.12, bd + 0.5, gm, bw / 2 + 0.2, 8.4, bz, { cast: false });
  kit.box(0.12, 0.12, bd + 0.5, gm, -bw / 2 - 0.2, 8.4, bz, { cast: false });
  kit.sign('polis', 'POLİS', 1.5, 0, 6.2, bz + bd / 2 + 0.06, 0, { color: '#ffffff', glow: '#3b6bff', font: '900 130px Arial, sans-serif', li: 9, ld: 14 });
  kit.sign('karakol', 'NEON KARAKOLU', 0.55, 0, 4.95, bz + bd / 2 + 0.06, 0, { color: '#dfe8ff', glow: '#3b6bff', font: '800 100px Arial, sans-serif', light: false });
  // giriş saçağı
  kit.box(5, 0.25, 2.2, M('#1b2232', 0.5, 0.3), 0, 3.0, bz + bd / 2 + 1.1);
  kit.item('door_cam', 0, bz + bd / 2, 0, 0, { solid: false });
  kit.item('bayrak', -5.5, bz + bd / 2 + 2.4, 0, 0);
  kit.item('bayrak', 5.5, bz + bd / 2 + 2.4, 0, 0);
  // otopark çizgileri + ekip arabaları
  for (let i = 0; i < 4; i++) kit.box(0.12, 0.02, 4.8, M('#e8e8e8', 0.6), -9 + i * 3, 0.14, d / 2 - 3.2, { cast: false });
  const p1 = kit.item('car_sedan', -7.5, d / 2 - 3.2, 0, 3);
  const p2 = kit.item('car_sedan', -4.5, d / 2 - 3.2, 0, 3);
  [p1, p2].forEach((p) => p && policeBar(kit, p));
  kit.pool(0, bz + bd / 2 + 2, '#3b6bff', 10, 0.16, 0.5);
  kit.item('streetlamp', w / 2 - 1, d / 2 - 1.5, 4);
  kit.mass(bw, 8.4, bd, 0, bz);
  return { door: { x: 0, z: bz + bd / 2 + 1.3 }, mapLabel: { text: 'KARAKOL', y: 11, z: bz } };
}
// ekip arabası tepe lambası (yanıp söner)
function policeBar(kit, car) {
  const r = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.24), new THREE.MeshBasicMaterial({ color: '#ff2a3a', toneMapped: false }));
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.24), new THREE.MeshBasicMaterial({ color: '#2a5bff', toneMapped: false }));
  r.position.set(-0.25, 1.52, -0.2);
  b.position.set(0.25, 1.52, -0.2);
  const g = new THREE.Group();
  g.add(r, b);
  g.position.copy(car.position);
  g.rotation.copy(car.rotation);
  kit.add(g, true);
  kit.ticks.push({ obj: g, ctl: { tick: (t) => {
    const on = Math.floor(t * 5) % 2;
    r.material.color.set(on ? '#ff2a3a' : '#3a0a0e');
    b.material.color.set(on ? '#14183a' : '#2a5bff');
  } } });
}

// --- BELEDİYE ----------------------------------------------------------------
export function buildBelediye(kit, lot) {
  const { w, d } = lot;
  kit.floor('kaldirim', w, d, 0, 0);
  const stone = M('#ddd5c4', 0.75);
  const stone2 = M('#c9c0ad', 0.8);
  const bw = 20;
  const bd = 12;
  const bz = -d / 2 + bd / 2 + 0.8;
  // podyum + ana blok
  kit.box(bw + 1, 1.0, bd + 1, stone2, 0, 0, bz);
  kit.box(bw, 8.5, bd, stone, 0, 1, bz);
  kit.box(bw + 0.6, 0.5, bd + 0.6, stone2, 0, 9.5, bz);
  kit.box(bw - 1, 0.8, bd - 1, stone, 0, 10, bz);
  for (const f of [0, 1]) {
    for (let i = 0; i < 8; i++) {
      const x = -bw / 2 + 1.4 + i * 2.45;
      if (Math.abs(x) < 4.2) continue;
      archWindow(kit, x, 2.2 + f * 3.8, bz + bd / 2 + 0.02, 1.0, 2.2, 0, '#ffe3ae', 1.1);
    }
  }
  // revak: 6 sütun + alınlık
  const pz = bz + bd / 2 + 2.2;
  kit.box(10, 1.0, 4.4, stone2, 0, 0, pz - 0.2);
  for (let i = 0; i < 6; i++) {
    kit.cyl(0.36, 0.42, 7.4, M('#f1ece2', 0.45), -4.2 + i * 1.68, 1.0, pz + 1.4, 18);
    kit.solid(-4.2 + i * 1.68, pz + 1.4, 0.42, 0.42);
  }
  kit.box(10.4, 0.9, 4.6, stone2, 0, 8.4, pz - 0.2);
  const tri = new THREE.Shape();
  tri.moveTo(-5.4, 0);
  tri.lineTo(5.4, 0);
  tri.lineTo(0, 2.6);
  tri.closePath();
  kit.mesh(new THREE.ExtrudeGeometry(tri, { depth: 4.6, bevelEnabled: false }), stone, 0, 9.3, pz - 2.5);
  kit.item('belediyeamblem', 0, pz + 2.12, 0, 0, { solid: false, y: 7.2, scale: 1 });
  // merdivenler
  // merdiven: en yüksek basamak binaya (podyuma) yakın, aşağı inerek yola doğru
  for (let i = 0; i < 4; i++) kit.box(9 - i * 0.2, 0.25 * (4 - i), 0.5, stone2, 0, 0, pz + 2.25 + i * 0.5, { cast: false });
  // saat kulesi
  const cz = bz - 1;
  kit.box(4.2, 8, 4.2, stone, 0, 10.8, cz);
  kit.box(4.8, 0.5, 4.8, stone2, 0, 18.8, cz);
  const clock = canvasTex('saat', 256, 256, (g, W) => {
    g.fillStyle = '#fff4d8';
    g.beginPath();
    g.arc(W / 2, W / 2, 118, 0, PI * 2);
    g.fill();
    g.strokeStyle = '#2a2a2a';
    g.lineWidth = 8;
    g.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * PI * 2;
      g.fillStyle = '#222';
      g.fillRect(W / 2 + Math.sin(a) * 96 - 4, W / 2 - Math.cos(a) * 96 - 10, 8, 20);
    }
    g.lineCap = 'round';
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(W / 2, W / 2);
    g.lineTo(W / 2 + 50, W / 2 - 30);
    g.stroke();
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(W / 2, W / 2);
    g.lineTo(W / 2 - 12, W / 2 - 86);
    g.stroke();
  }, { repeat: false });
  const cm = new THREE.MeshStandardMaterial({ map: clock, emissive: '#fff1c8', emissiveMap: clock, emissiveIntensity: 0.9 });
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2;
    kit.mesh(new THREE.CircleGeometry(1.4, 32), cm, Math.sin(a) * 2.13, 16.4, cz + Math.cos(a) * 2.13, a, { cast: false });
  }
  kit.cyl(1.6, 1.9, 1.6, stone, 0, 19.3, cz, 20);
  const dm = kit.mesh(new THREE.SphereGeometry(1.7, 24, 12, 0, PI * 2, 0, PI / 2), M('#6f7f95', 0.4, 0.5), 0, 20.9, cz);
  dm.scale.y = 1.2;
  kit.cyl(0.05, 0.05, 1.6, M('#d9a93c', 0.25, 1), 0, 22.8, cz, 6);
  kit.light(0, 16.4, cz + 3, '#fff1c8', 5, 8);
  // kapı + bayraklar + çim
  kit.item('door_cift', 0, bz + bd / 2, 0, 0, { solid: false, y: 1.0 });
  kit.floor('cim', 5.5, 5, -w / 2 + 3.2, d / 2 - 3, 0.15);
  kit.floor('cim', 5.5, 5, w / 2 - 3.2, d / 2 - 3, 0.15);
  kit.item('bayrak', -w / 2 + 3.2, d / 2 - 3, 0, 0);
  kit.item('bayrak', w / 2 - 3.2, d / 2 - 3, 0, 0);
  kit.item('streetlamp', -5.6, d / 2 - 1.2, 0);
  kit.item('streetlamp', 5.6, d / 2 - 1.2, 4);
  kit.pool(0, pz + 1.5, '#ffe3ae', 12, 0.16, 0.45);
  kit.light(0, 6, pz + 4, '#ffe9c4', 10, 16);
  kit.mass(bw + 1, 11, bd + 1, 0, bz);
  kit.solid(-3.1, pz, 1.9, 2.2);
  kit.solid(3.1, pz, 1.9, 2.2);
  // podyum yüksekliği: kapıya merdivenden çıkılır (kapı noktası merdiven önü)
  return { door: { x: 0, z: pz + 3.2 }, mapLabel: { text: 'BELEDİYE BİNASI', y: 24, z: bz } };
}

// --- ARABA GALERİSİ ----------------------------------------------------------
export function buildGaleri(kit, lot) {
  const { w, d } = lot;
  kit.floor('beton', w, d, 0, 0);
  const bw = 18;
  const bd = 11;
  const bz = -d / 2 + bd / 2 + 1;
  kit.floor('mermer_beyaz', bw, bd, 0, bz, 0.16);
  // arka duvar (antrasit), çatı, cam cephe
  kit.wallBox('boya_antrasit', bw, 6, 0.4, 0, 0, bz - bd / 2);
  kit.box(bw + 0.6, 0.6, bd + 0.6, M('#1c1f25', 0.5, 0.3), 0, 6, bz);
  kit.box(bw + 0.62, 0.1, 0.1, glowMat('#ffffff', 2), 0, 6.3, bz + bd / 2 + 0.31, { cast: false });
  for (const sx of [-1, 1]) kit.mesh(new THREE.PlaneGeometry(bd, 6), GLASS(), sx * bw / 2, 3, bz, PI / 2, { cast: false });
  kit.mesh(new THREE.PlaneGeometry(bw, 6), GLASS(), 0, 3, bz + bd / 2, 0, { cast: false });
  for (let i = 0; i <= 6; i++) kit.box(0.14, 6, 0.14, M('#262a31', 0.4, 0.7), -bw / 2 + i * (bw / 6), 0, bz + bd / 2);
  // içerideki tavan ışıkları
  for (let i = 0; i < 3; i++) kit.box(3, 0.06, 0.4, glowMat('#ffffff', 2.5), -6 + i * 6, 5.6, bz, { cast: false });
  kit.light(0, 4.6, bz, '#ffffff', 10, 14);
  // vitrindeki arabalar (döner platform)
  kit.item('carplatform', -4, bz - 0.5, 0, 0);
  kit.item('car_super', -4, bz - 0.5, 1, 1, { y: 0.25 });
  kit.item('car_sport', 3.5, bz - 0.5, 7, 4);
  kit.item('plantb', 7.8, bz - 4.3);
  kit.sign('galeri', 'ARABA GALERİSİ', 1.0, 0, 6.95, bz + bd / 2 + 0.36, 0, { color: '#ffffff', glow: '#ff2e5a', font: '900 110px Arial, sans-serif', li: 7, ld: 12 });
  kit.item('door_cam', 0, bz + bd / 2, 0, 0, { solid: false });
  // dışarıdaki satılık arabalar
  const ox = [-7.5, -4.5, 4.5, 7.5];
  const cars = ['car_muscle', 'car_suv', 'car_classic', 'car_sedan'];
  ox.forEach((x, i) => kit.item(cars[i], x, d / 2 - 3.4, 0, (i * 3 + 1) % 7));
  kit.pool(0, bz + bd / 2 + 1.5, '#ffffff', 12, 0.17, 0.32);
  kit.mass(bw, 6.6, bd, 0, bz);
  return { door: { x: 0, z: bz + bd / 2 + 1.2 }, mapLabel: { text: 'ARABA GALERİSİ', y: 9, z: bz } };
}

// --- SİLAH MAĞAZASI ----------------------------------------------------------
export function buildSilah(kit, lot) {
  const { w, d } = lot;
  kit.floor('beton', w, d, 0, 0);
  const bw = 15;
  const bd = 12;
  const bz = -d / 2 + bd / 2 + 1.5;
  kit.wallBox('tugla', bw, 7, bd, 0, 0, bz, { tint: '#7a6a66' });
  kit.box(bw + 0.4, 0.4, bd + 0.4, M('#1a1a1d', 0.6), 0, 7, bz);
  // vitrin (parmaklıklı)
  for (const sx of [-1, 1]) {
    kit.mesh(new THREE.PlaneGeometry(3.6, 2.4), glowMat('#3ad6ff', 0.45), sx * 4.5, 1.9, bz + bd / 2 + 0.02, 0, { cast: false });
    for (let i = 0; i < 9; i++) kit.box(0.05, 2.6, 0.05, M('#1b1b1d', 0.4, 0.8), sx * 4.5 - 1.8 + i * 0.45, 0.6, bz + bd / 2 + 0.12, { cast: false });
  }
  // büyük neon tüfek tabelası
  const gun = canvasTex('silahneon', 1024, 420, (g, W, H) => {
    g.strokeStyle = '#3ad6ff';
    g.lineWidth = 10;
    g.shadowColor = '#3ad6ff';
    g.lineJoin = 'round';
    for (const b of [36, 18, 6]) {
      g.shadowBlur = b;
      g.beginPath();
      // stilize tüfek silueti
      g.moveTo(80, 190); g.lineTo(560, 190); g.lineTo(600, 170); g.lineTo(930, 170); g.lineTo(930, 190); g.lineTo(640, 200);
      g.lineTo(620, 240); g.lineTo(520, 240); g.lineTo(500, 330); g.lineTo(440, 330); g.lineTo(450, 240); g.lineTo(360, 240);
      g.lineTo(330, 300); g.lineTo(150, 300); g.lineTo(170, 240); g.lineTo(80, 230); g.closePath();
      g.stroke();
    }
    g.shadowBlur = 0;
    g.strokeStyle = '#ff3fa0';
    g.lineWidth = 8;
    roundRect(g, 20, 20, W - 40, H - 40, 30);
    g.stroke();
  }, { repeat: false });
  kit.mesh(new THREE.PlaneGeometry(7.2, 2.95), new THREE.MeshBasicMaterial({ map: gun, transparent: true, toneMapped: false, depthWrite: false }), 0, 5.2, bz + bd / 2 + 0.05, 0, { cast: false });
  kit.sign('silahyazi', 'SİLAH MAĞAZASI', 0.75, 0, 3.4, bz + bd / 2 + 0.06, 0, { color: '#ffffff', glow: '#ff3fa0', font: '900 110px Arial, sans-serif', li: 7, ld: 12 });
  kit.light(0, 5.2, bz + bd / 2 + 1.5, '#3ad6ff', 8, 14);
  kit.item('door_metal', 0, bz + bd / 2, 0, 0, { solid: false });
  kit.item('barrel', -6.6, bz + bd / 2 + 0.7, 0, 0);
  kit.item('crate', 6.4, bz + bd / 2 + 0.8, 1, 0);
  kit.item('hedef', 6.8, bz + bd / 2 + 0.3, 0, 0, { solid: false });
  kit.pool(0, bz + bd / 2 + 2, '#3ad6ff', 11, 0.16, 0.5);
  kit.mass(bw, 7.4, bd, 0, bz);
  return { door: { x: 0, z: bz + bd / 2 + 1.2 }, mapLabel: { text: 'SİLAH MAĞAZASI', y: 10, z: bz } };
}

// --- MODİFİYE GARAJI ---------------------------------------------------------
export function buildModifiye(kit, lot) {
  const { w, d } = lot;
  kit.floor('epoksi', w, d, 0, 0);
  const bw = 20;
  const bd = 11;
  const bz = -d / 2 + bd / 2 + 1;
  // garaj gövdesi (beton blok), 3 açık bölme
  kit.wallBox('beton_blok', bw, 6.5, 0.4, 0, 0, bz - bd / 2);
  kit.wallBox('beton_blok', 0.4, 6.5, bd, -bw / 2, 0, bz);
  kit.wallBox('beton_blok', 0.4, 6.5, bd, bw / 2, 0, bz);
  kit.box(bw + 0.4, 0.6, bd + 0.4, M('#22252b', 0.6), 0, 6.5, bz);
  kit.floor('epoksi_siyah', bw, bd, 0, bz, 0.16);
  // bölme sütunları + üst kirişte neon
  for (const x of [-bw / 6, bw / 6]) kit.wallBox('beton_blok', 0.8, 6.5, 1.2, x, 0, bz + bd / 2 - 0.6);
  kit.wallBox('beton_blok', bw, 1.8, 0.5, 0, 4.7, bz + bd / 2 - 0.25);
  kit.sign('modifiye', 'MODİFİYE GARAJI', 1.0, 0, 5.6, bz + bd / 2 + 0.02, 0, { color: '#eaffef', glow: '#39ff88', font: '900 110px Arial, sans-serif', li: 8, ld: 14 });
  kit.box(bw, 0.1, 0.1, glowMat('#39ff88', 2.4), 0, 4.6, bz + bd / 2 + 0.02, { cast: false });
  // içeride lift + arabalar + takımlar
  kit.item('carlift', -bw / 3, bz - 0.5, 0, 0);
  kit.item('car_muscle', -bw / 3, bz - 0.5, 0, 2, { y: 0.9 });
  kit.item('car_super', 0, bz, 0, 6);
  kit.item('toolwall', bw / 3, bz - bd / 2 + 0.2, 0, 0, { solid: false });
  kit.item('toolchest', bw / 3 + 2.5, bz - bd / 2 + 0.8, 0, 0);
  kit.item('workbench', bw / 3 - 1.8, bz - bd / 2 + 0.8, 0, 0);
  for (let i = 0; i < 3; i++) kit.box(2.4, 0.06, 0.3, glowMat('#ffffff', 2.4), -bw / 3 + i * (bw / 3), 6.2, bz, { cast: false });
  kit.light(-bw / 3, 4.5, bz + 2, '#e8fff0', 7, 10);
  kit.light(bw / 3, 4.5, bz + 2, '#e8fff0', 7, 10);
  // önde lastik, koni ve bekleyen araba
  kit.item('tires', -bw / 2 + 1.2, d / 2 - 1.5, 0, 0);
  kit.item('tires', -bw / 2 + 2.0, d / 2 - 1.2, 0, 0);
  kit.item('cone', -2, d / 2 - 2.2, 0, 0);
  kit.item('cone', 2, d / 2 - 2.2, 0, 0);
  kit.item('car_sport', bw / 2 - 3, d / 2 - 3.4, 2, 2);
  // v196: sağ duvardaki işlevsiz metal kapı kaldırıldı
  kit.pool(0, bz + bd / 2 + 1.5, '#39ff88', 13, 0.17, 0.42);
  kit.solid(0, bz - bd / 2, bw / 2, 0.3);
  kit.solid(-bw / 2, bz, 0.3, bd / 2);
  kit.solid(bw / 2, bz, 0.3, bd / 2);
  kit.solid(-bw / 3, bz - 0.5, 1.6, 2.8);
  // v157.4: içine girilebilir — dokunuş kapıya yönlendirilmez, dokunulan yere (garajın içine) yürünür
  kit.blocker(bw, 6.5, bd, 0, 0, bz).userData.venueShell = true;
  // v157: garajın içi (açık bölmeler) = mekân → üstte "🔧 Modifiye garajları" düğmesi
  kit.area(0, bz + 0.5, bw / 2 + 0.6, bd / 2 + 1.2, 'modifiye');
  return { door: { x: 0, z: bz + bd / 2 + 1.0 }, mapLabel: { text: 'MODİFİYE GARAJI', y: 9, z: bz } };
}

// --- CASINO (Neon Gazino) ----------------------------------------------------
export function buildCasino(kit, lot) {
  const { w, d } = lot;
  kit.floor('hali_bordo', 3.2, d / 2 + 1, 0, d / 4 - 0.5, 0.16); // kırmızı halı
  kit.floor('mermer_siyah', w, d, 0, 0, 0.14);
  const bw = 20;
  const bd = 12;
  const bz = -d / 2 + bd / 2 + 1;
  kit.wallBox('damask', bw, 9, bd, 0, 0, bz);
  // kavisli pembe cephe şeritleri
  const pink = glowMat('#ff3fa0', 2.2);
  const gold = glowMat('#ffcf5a', 2.4);
  for (let i = 0; i < 11; i++) {
    const x = -bw / 2 + 0.9 + i * ((bw - 1.8) / 10);
    kit.box(0.35, 8.4, 0.2, i % 2 ? pink : M('#2a0b1c', 0.4), x, 0.3, bz + bd / 2 + 0.1, { cast: false });
  }
  // marki + ampuller
  kit.box(bw + 1, 1.2, 1.6, M('#1a0710', 0.4), 0, 8.8, bz + bd / 2 + 0.6);
  for (let i = 0; i < 26; i++) kit.mesh(new THREE.SphereGeometry(0.1, 8, 6), gold, -bw / 2 + i * (bw / 25), 8.85, bz + bd / 2 + 1.45, 0, { cast: false });
  kit.sign('casino', 'CASINO', 2.6, 0, 11.3, bz + bd / 2 + 0.2, 0, { color: '#fff3c4', glow: '#ff3fa0', font: 'italic 900 140px Georgia, serif', stroke: '#ffcf5a', li: 12, ld: 18 });
  // taç
  const crown = kit.mesh(new THREE.ConeGeometry(0.9, 1.4, 5), gold, 0, 13.6, bz + bd / 2 + 0.2, 0, { cast: false });
  crown.rotation.x = PI;
  // giriş saçağı (ampullü)
  kit.box(7, 0.4, 3.4, M('#220914', 0.4, 0.3), 0, 3.6, bz + bd / 2 + 1.7);
  for (let i = 0; i < 14; i++) kit.mesh(new THREE.SphereGeometry(0.08, 8, 6), gold, -3.4 + i * (6.8 / 13), 3.55, bz + bd / 2 + 3.42, 0, { cast: false });
  kit.sign('neongazino', 'NEON GAZİNO', 0.6, 0, 4.25, bz + bd / 2 + 3.42, 0, { color: '#ffe9a8', glow: '#ffcf5a', font: '900 100px Arial, sans-serif', light: false });
  kit.item('door_cift', 0, bz + bd / 2, 0, 0, { solid: false });
  kit.item('stanchion', -1.8, bz + bd / 2 + 2.6, 2, 0);
  kit.item('stanchion', 1.8, bz + bd / 2 + 2.6, 2, 0);
  kit.item('palm', -5.5, bz + bd / 2 + 1.6, 0, 0);
  kit.item('palm', 5.5, bz + bd / 2 + 1.6, 0, 0);
  kit.pool(0, bz + bd / 2 + 2.4, '#ff3fa0', 16, 0.16, 0.55);
  kit.pool(0, bz + bd / 2 + 3, '#ffcf5a', 8, 0.17, 0.4);
  kit.light(-6, 6, bz + bd / 2 + 2, '#ff3fa0', 9, 14);
  kit.light(6, 6, bz + bd / 2 + 2, '#ff3fa0', 9, 14);
  kit.mass(bw, 9.5, bd, 0, bz);
  return { door: { x: 0, z: bz + bd / 2 + 1.4 }, mapLabel: { text: 'CASINO', y: 15, z: bz } };
}

// --- SPOR SALONU (cam kutu, içi görünen) --------------------------------------
export function buildSpor(kit, lot) {
  const { w, d } = lot;
  kit.floor('beton', w, d, 0, 0);
  const bw = 20;
  const bd = 13;
  const bz = -d / 2 + bd / 2 + 1;
  kit.floor('spor_zemin', bw, bd, 0, bz, 0.16);
  kit.box(bw, 0.3, bd, M('#222630', 0.6), 0, 4.2, bz);
  kit.box(bw + 0.5, 0.6, bd + 0.5, M('#1a1d24', 0.5, 0.3), 0, 8.4, bz);
  for (const sx of [-1, 1]) kit.mesh(new THREE.PlaneGeometry(bd, 8.4), GLASS(), sx * bw / 2, 4.2, bz, PI / 2, { cast: false });
  kit.mesh(new THREE.PlaneGeometry(bw, 8.4), GLASS(), 0, 4.2, bz + bd / 2, 0, { cast: false });
  kit.wallBox('beton_duvar', bw, 8.4, 0.4, 0, 0, bz - bd / 2);
  for (let i = 0; i <= 5; i++) kit.box(0.16, 8.4, 0.16, M('#2a2e36', 0.4, 0.7), -bw / 2 + i * (bw / 5), 0, bz + bd / 2);
  for (let i = 0; i < 4; i++) kit.item('treadmill', -7 + i * 2.2, bz - 3.5, 0, 0);
  kit.item('bench', 5, bz - 3.3, 0, 0);
  kit.item('bag', 7.5, bz + 1.5, 0, 0);
  kit.item('dumbbells', 3, bz + 1.5, 0, 0);
  // üst kat: havuz (haritadaki mavi havuz)
  kit.box(9, 0.5, 6, M('#cfe6f2', 0.2), 4.5, 4.5, bz - 2.5);
  kit.mesh(new THREE.PlaneGeometry(8, 5), new THREE.MeshStandardMaterial({ color: '#1c8fd8', emissive: '#0d6bb0', emissiveIntensity: 1.3, roughness: 0.05 }), 4.5, 5.02, bz - 2.5, 0, { rx: -PI / 2, cast: false });
  for (let i = 0; i < 3; i++) kit.box(5, 0.06, 0.4, glowMat('#e9fbff', 2.5), -6 + i * 6, 8.0, bz, { cast: false });
  kit.light(-4, 3.5, bz, '#dff6ff', 9, 12);
  kit.light(4, 6.8, bz - 2, '#5ad8ff', 6, 9);
  kit.sign('spor', 'SPOR SALONU', 1.1, -3, 9.4, bz + bd / 2 + 0.3, 0, { color: '#ffffff', glow: '#5ad8ff', font: '900 110px Arial, sans-serif', li: 7, ld: 12 });
  kit.item('door_cam', 0, bz + bd / 2, 0, 0, { solid: false });
  kit.pool(0, bz + bd / 2 + 1.5, '#9fe6ff', 14, 0.17, 0.4);
  kit.mass(bw, 8.8, bd, 0, bz);
  return { door: { x: 0, z: bz + bd / 2 + 1.2 }, mapLabel: { text: 'SPOR SALONU', y: 12, z: bz } };
}

// --- FABRİKA (tuğla, testere çatı, bacalar) -----------------------------------
export function buildFabrika(kit, lot) {
  const { w, d } = lot;
  kit.floor('asfalt', w, d, 0, 0);
  const bw = 18;
  const bd = 13;
  const bz = -d / 2 + bd / 2 + 1;
  kit.wallBox('tugla', bw, 7, bd, 0, 0, bz);
  // testere çatı
  const tri = new THREE.Shape();
  tri.moveTo(0, 0);
  tri.lineTo(bd / 4, 0);
  tri.lineTo(0, 2.2);
  tri.closePath();
  for (let i = 0; i < 4; i++) {
    const m = kit.mesh(new THREE.ExtrudeGeometry(tri, { depth: bw, bevelEnabled: false }), M('#3a3f48', 0.6, 0.4), -bw / 2, 7, bz - bd / 2 + i * (bd / 4), PI / 2);
    m.rotation.y = -PI / 2;
    m.position.set(bw / 2, 7, bz - bd / 2 + i * (bd / 4));
    kit.mesh(new THREE.PlaneGeometry(bw - 0.4, 2), glowMat('#ffb15a', 0.9), 0, 8.0, bz - bd / 2 + i * (bd / 4) + 0.02, 0, { cast: false });
  }
  // pencereler (sıcak, endüstriyel)
  for (let i = 0; i < 5; i++) kit.mesh(new THREE.PlaneGeometry(2.4, 1.6), glowMat('#ff9f45', 1.1), -7 + i * 3.5, 4.6, bz + bd / 2 + 0.02, 0, { cast: false });
  // bacalar (kırmızı-beyaz)
  for (const [cx, cz] of [[-5, bz - 3], [-1.5, bz - 4.5]]) {
    for (let s = 0; s < 6; s++) kit.cyl(0.8 - s * 0.04, 0.84 - s * 0.04, 3.4, M(s % 2 ? '#e9e6df' : '#b3261e', 0.7), cx, s * 3.4, cz, 18);
    kit.cyl(0.9, 0.9, 0.4, M('#222', 0.8), cx, 20.4, cz, 18);
    kit.label('__smoke', cx, 21, cz, 'smoke');
    kit.light(cx, 20.6, cz, '#ff3a2a', 2, 5);
  }
  kit.sign('fabrika', 'FABRİKA', 1.2, 0, 6.2, bz + bd / 2 + 0.06, 0, { color: '#ffe2c4', glow: '#ff7a2a', font: '900 120px Arial, sans-serif', li: 7, ld: 12 });
  // yükleme rampası
  kit.item('garagedoor', 5, bz + bd / 2, 0, 0, { solid: false });
  kit.item('door_metal', -3, bz + bd / 2, 0, 0, { solid: false });
  kit.item('pallets', -7.5, bz + bd / 2 + 1.4, 0, 0);
  kit.item('barrel', -8.6, bz + bd / 2 + 2.6, 0, 0);
  kit.item('barrel', -8.0, bz + bd / 2 + 3.0, 0, 0);
  kit.item('crate', 8.2, d / 2 - 2.4, 1, 0);
  kit.item('forklift', 2, d / 2 - 2.6, 2, 0);
  kit.item('portlight', w / 2 - 1, bz + bd / 2 + 1, 6, 0);
  kit.pool(0, bz + bd / 2 + 2, '#ff9f45', 12, 0.16, 0.4);
  kit.mass(bw, 9, bd, 0, bz);
  return { door: { x: -3, z: bz + bd / 2 + 1.2 }, mapLabel: { text: 'FABRİKA', y: 12, z: bz } };
}

// --- İNTERNET KAFE ----------------------------------------------------------
export function buildNetKafe(kit, lot) {
  const { w, d } = lot;
  kit.floor('kaldirim', w, d, 0, 0);
  const bw = 16;
  const bd = 12;
  const bz = -d / 2 + bd / 2 + 2;
  kit.floor('neon_grid', bw, bd, 0, bz, 0.16);
  kit.wallBox('boya_mor', bw, 7, 0.4, 0, 0, bz - bd / 2);
  kit.wallBox('boya_mor', 0.4, 7, bd, -bw / 2, 0, bz);
  kit.box(bw + 0.4, 0.5, bd + 0.4, M('#181226', 0.5), 0, 7, bz);
  kit.mesh(new THREE.PlaneGeometry(bw, 7), GLASS(), 0, 3.5, bz + bd / 2, 0, { cast: false });
  kit.mesh(new THREE.PlaneGeometry(bd, 7), GLASS(), bw / 2, 3.5, bz, PI / 2, { cast: false });
  // içeride bilgisayar istasyonları (oyundaki İnternet Kafe İstasyonu)
  for (let i = 0; i < 3; i++) kit.item('pcstation', -5 + i * 4.2, bz - bd / 2 + 1.2, 0, i);
  for (let i = 0; i < 3; i++) kit.item('pcstation', -5 + i * 4.2, bz + 0.6, 4, i + 2);
  kit.item('arcade', 6.6, bz + 3.4, 6, 0);
  kit.light(0, 5, bz, '#c58bff', 9, 14);
  // köşe neon çerçeveleri (haritadaki pembe-mor kenarlar)
  neonFrame(kit, bw + 0.4, 7.4, 0, 3.6, bz + bd / 2 + 0.05, '#ff3fd1');
  neonFrame(kit, bd + 0.4, 7.4, bw / 2 + 0.05, 3.6, bz, '#7a5bff', PI / 2);
  kit.sign('netcafe1', 'NET CAFE', 1.6, -3.5, 8.6, bz + bd / 2 + 0.25, 0, { color: '#fff6d0', glow: '#ff7a2a', font: '900 120px Arial, sans-serif', li: 8, ld: 12 });
  kit.sign('netcafe2', 'NET CAFE', 1.2, bw / 2 + 0.25, 8.4, bz - 1, PI / 2, { color: '#e9f6ff', glow: '#3ad6ff', font: '900 120px Arial, sans-serif', li: 6, ld: 10 });
  kit.sign('internetkafe', 'İNTERNET KAFE', 0.55, 3.5, 6.2, bz + bd / 2 + 0.06, 0, { color: '#ffd6f4', glow: '#ff3fd1', font: '800 100px Arial, sans-serif', light: false });
  kit.item('door_cam', 3.5, bz + bd / 2, 0, 0, { solid: false });
  kit.pool(0, bz + bd / 2 + 1.5, '#ff3fd1', 13, 0.17, 0.5);
  kit.mass(bw, 7.4, bd, 0, bz);
  return { door: { x: 3.5, z: bz + bd / 2 + 1.2 }, mapLabel: { text: 'İNTERNET KAFE', y: 11, z: bz } };
}

// --- BAR ---------------------------------------------------------------------
export function buildBar(kit, lot) {
  const { w, d } = lot;
  kit.floor('kaldirim', w, d, 0, 0);
  kit.floor('parke_ceviz', w - 4, 7.5, 0, d / 2 - 3.9, 0.16);
  kit.box(w - 4, 0.1, 7.5, M('#3a2418', 0.8), 0, 0.02, d / 2 - 3.9, { cast: false });
  const bw = 16;
  const bd = 11;
  const bz = -d / 2 + bd / 2 + 1;
  kit.wallBox('tugla', bw, 8, bd, 0, 0, bz);
  kit.box(bw + 0.5, 0.5, bd + 0.5, M('#2a1a12', 0.7), 0, 8, bz);
  kit.wallBox('ahsap_panel', bw + 0.1, 3.4, 0.2, 0, 0, bz + bd / 2 + 0.05);
  for (let i = 0; i < 4; i++) {
    kit.mesh(new THREE.PlaneGeometry(2.6, 2.2), glowMat('#ffab4a', 1.3), -5.6 + i * 3.73 + (i > 1 ? 0.0 : 0), 1.6, bz + bd / 2 + 0.17, 0, { cast: false });
    kit.mesh(new THREE.PlaneGeometry(2.2, 1.8), glowMat('#ffc06a', 1.0), -5.6 + i * 3.73, 5.4, bz + bd / 2 + 0.02, 0, { cast: false });
  }
  // tente + tabela
  kit.box(bw, 0.2, 2.2, M('#3a1610', 0.7), 0, 3.6, bz + bd / 2 + 1.1);
  kit.sign('bar', 'BAR', 1.8, 0, 6.9, bz + bd / 2 + 0.12, 0, { color: '#fff1d0', glow: '#ff9a2a', font: '900 140px Georgia, serif', li: 8, ld: 14 });
  kit.item('door_salon', 0, bz + bd / 2 + 0.15, 0, 0, { solid: false });
  // teras: bar masaları + şemsiyeler + ip ışıklar
  for (const [x, z] of [[-6, d / 2 - 4.5], [-2.5, d / 2 - 2.2], [3, d / 2 - 4.2], [6.4, d / 2 - 2]]) {
    kit.item('barreltable', x, z, 0, 0);
    kit.item('stool', x - 0.85, z, 0, 0);
    kit.item('stool', x + 0.85, z, 0, 0);
  }
  stringLights(kit, [[-bw / 2, 3.4, bz + bd / 2 + 2.2], [-bw / 2, 3.0, d / 2 - 0.5], [bw / 2, 3.0, d / 2 - 0.5], [bw / 2, 3.4, bz + bd / 2 + 2.2]], '#ffcf7a');
  kit.pool(0, d / 2 - 3, '#ffab4a', 14, 0.15, 0.45);
  kit.light(0, 3, d / 2 - 3, '#ffbf6a', 8, 12);
  kit.mass(bw, 8.5, bd, 0, bz);
  return { door: { x: 0, z: bz + bd / 2 + 1.2 }, mapLabel: { text: 'BAR', y: 11, z: bz } };
}
function stringLights(kit, pts, color) {
  const gm = basicGlow(color);
  const pole = M('#1c1c1e', 0.5, 0.6);
  pts.forEach(([x, y, z]) => kit.cyl(0.05, 0.05, y, pole, x, 0, z, 6));
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay, az] = pts[i];
    const [bx, by, bz] = pts[i + 1];
    for (let k = 0; k <= 12; k++) {
      const t = k / 12;
      const sag = Math.sin(t * PI) * 0.45;
      kit.mesh(new THREE.SphereGeometry(0.06, 6, 5), gm, ax + (bx - ax) * t, ay + (by - ay) * t - sag, az + (bz - az) * t, 0, { cast: false });
    }
  }
}

// --- CAFE --------------------------------------------------------------------
export function buildCafe(kit, lot) {
  const { w, d } = lot;
  kit.floor('kaldirim', w, d, 0, 0);
  kit.floor('parke_mese', w - 3, 7.5, 0, d / 2 - 3.9, 0.16);
  const bw = 15;
  const bd = 11;
  const bz = -d / 2 + bd / 2 + 1;
  kit.wallBox('tugla_beyaz', bw, 7.5, bd, 0, 0, bz);
  kit.box(bw + 0.4, 0.4, bd + 0.4, M('#23262c', 0.6), 0, 7.5, bz);
  kit.wallBox('ahsap_panel', bw, 3.6, 0.3, 0, 0, bz + bd / 2 + 0.1);
  kit.mesh(new THREE.PlaneGeometry(bw - 2, 2.8), glowMat('#ffd59a', 1.2), 0, 1.7, bz + bd / 2 + 0.26, 0, { cast: false });
  for (let i = 0; i < 4; i++) kit.mesh(new THREE.PlaneGeometry(2.4, 2.0), glowMat('#ffe3b8', 1.0), -5 + i * 3.33, 5.4, bz + bd / 2 + 0.02, 0, { cast: false });
  kit.box(bw, 0.2, 2.0, M('#2f4a3a', 0.7), 0, 3.7, bz + bd / 2 + 1.0);
  kit.sign('cafe', 'CAFE', 1.4, 0, 6.4, bz + bd / 2 + 0.06, 0, { color: '#ffffff', glow: '#ffd59a', font: '900 130px Georgia, serif', li: 7, ld: 12 });
  kit.item('door_cam', 0, bz + bd / 2 + 0.25, 0, 0, { solid: false });
  for (const [x, z] of [[-5.5, d / 2 - 2.8], [-1.8, d / 2 - 5], [2.2, d / 2 - 2.6], [5.8, d / 2 - 4.8]]) {
    kit.item('cafetable', x, z, 0, 2);
  }
  kit.item('plantb', -bw / 2 + 0.6, bz + bd / 2 + 0.8);
  kit.item('plantb', bw / 2 - 0.6, bz + bd / 2 + 0.8);
  kit.item('menuboard', 3.2, bz + bd / 2 + 0.6, 0, 0);
  kit.pool(0, d / 2 - 3.5, '#ffd59a', 14, 0.15, 0.45);
  kit.light(0, 3, d / 2 - 3.5, '#ffe3b8', 8, 12);
  kit.mass(bw, 8, bd, 0, bz);
  return { door: { x: 0, z: bz + bd / 2 + 1.3 }, mapLabel: { text: 'CAFE', y: 10, z: bz } };
}

// --- EV ----------------------------------------------------------------------
export function buildEv(kit, lot) {
  const { w, d } = lot;
  kit.floor('cim', w, d, 0, 0);
  const bw = 11;
  const bd = 8;
  const bx = -w / 2 + bw / 2 + 1.5;
  const bz = -d / 2 + bd / 2 + 2;
  kit.floor('kaldirim', 1.6, d / 2 - bz - bd / 2, bx, (bz + bd / 2 + d / 2) / 2, 0.15);
  kit.wallBox('boya_krem', bw, 6, bd, bx, 0, bz);
  // beşik çatı
  const roof = new THREE.Shape();
  roof.moveTo(-bw / 2 - 0.5, 0);
  roof.lineTo(bw / 2 + 0.5, 0);
  roof.lineTo(0, 3.2);
  roof.closePath();
  const rf = kit.mesh(new THREE.ExtrudeGeometry(roof, { depth: bd + 1, bevelEnabled: false }), M('#3b2a26', 0.8), bx, 6, bz - bd / 2 - 0.5);
  rf.castShadow = true;
  kit.box(0.9, 2.2, 0.9, M('#5a4a44', 0.8), bx + 3, 7.5, bz - 1.5);
  for (const f of [0, 1]) {
    for (let i = 0; i < 3; i++) {
      if (f === 0 && i === 1) continue;
      kit.mesh(new THREE.PlaneGeometry(1.5, 1.5), glowMat('#ffcf8a', 1.2), bx - 3.5 + i * 3.5, 1.9 + f * 2.8, bz + bd / 2 + 0.02, 0, { cast: false });
      kit.box(1.8, 0.12, 0.3, M('#e8e1d4', 0.6), bx - 3.5 + i * 3.5, 1.05 + f * 2.8, bz + bd / 2 + 0.15, { cast: false });
    }
  }
  kit.item('doordeco', bx, bz + bd / 2, 0, 0, { solid: false });
  kit.box(2.6, 0.2, 1.4, M('#3b2a26', 0.8), bx, 2.7, bz + bd / 2 + 0.7);
  kit.light(bx, 2.5, bz + bd / 2 + 1.2, '#ffcf8a', 5, 8);
  // bahçe çiti + ağaç + mangal
  for (let i = 0; i < 4; i++) {
    if (i === 1) continue;
    kit.item('fence', -w / 2 + 1 + i * 2.2, d / 2 - 0.4, 0, 0);
  }
  kit.item('tree', bx + bw / 2 + 2.2, bz + 2, 0, 0);
  kit.item('mangal', bx + bw / 2 + 1.5, d / 2 - 3, 0, 0);
  kit.item('car_classic', bx + bw / 2 + 2.6, bz - 1.5, 0, 6);
  kit.mass(bw, 9, bd, bx, bz);
  return { door: { x: bx, z: bz + bd / 2 + 1.2 }, mapLabel: { text: 'EV', y: 11, z: bz, x: bx } };
}

// --- v157.4 MÜSTAKİL EVLER MAHALLESİ: 4 bahçeli ev (ön sıra güneye, arka sıra evin tarafına bakar) ---
const MUSTAKIL = [
  { wall: '#f1e6d2', roof: '#8a3a2a', floors: 2, car: 'car_sedan' },
  { wall: '#dfe8ee', roof: '#3a4a5c', floors: 1, car: null },
  { wall: '#f4d9c6', roof: '#5a3a2e', floors: 2, car: 'car_classic' },
  { wall: '#e6ead8', roof: '#7a2a24', floors: 1, car: 'car_sedan' },
];
export function buildMustakil(kit, lot) {
  const { w, d } = lot;
  kit.floor('kaldirim', w, d, 0, 0);
  const cw = w / 2;
  const cd = d / 2;
  [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([sx, sz], i) => {
    const st = MUSTAKIL[(i + (lot.alt || 0)) % MUSTAKIL.length]; // v157.9: ikinci mahallede farklı sıra
    const cx = (sx * cw) / 2;
    const cz = (sz * cd) / 2;
    // bahçe (çim) + yürüme yolu
    kit.floor('cim', cw - 1, cd - 1, cx, cz, 0.15);
    const bw = 7.4;
    const bd = 6;
    const bx = cx - sx * 1.2;
    const bz = cz - sz * 1.4; // ev bahçenin arkasında, ön bahçe sokak tarafında
    const H = st.floors === 2 ? 5.6 : 3.2;
    const fz = bz + (sz * bd) / 2; // ön cephe (sokağa bakan)
    kit.floor('kaldirim', 1.4, Math.abs(cz + (sz * cd) / 2 - fz), bx, (fz + cz + (sz * cd) / 2) / 2, 0.16);
    kit.wallBox('boya_beyaz', bw, H, bd, bx, 0, bz, { tint: st.wall });
    // beşik çatı (mahya sokağa paralel)
    const sh = new THREE.Shape();
    sh.moveTo(-bd / 2 - 0.45, 0);
    sh.lineTo(bd / 2 + 0.45, 0);
    sh.lineTo(0, 2.3);
    sh.closePath();
    const rf = kit.mesh(new THREE.ExtrudeGeometry(sh, { depth: bw + 0.8, bevelEnabled: false }), M(st.roof, 0.8), bx - bw / 2 - 0.4, H, bz, Math.PI / 2);
    rf.castShadow = true;
    kit.box(0.7, 1.6, 0.7, M('#6a5a52', 0.85), bx + bw / 4, H + 0.9, bz);
    // pencereler + kapı + saçak (ön cephe)
    const ry = sz > 0 ? 0 : Math.PI;
    for (let f = 0; f < st.floors; f++) {
      for (const ox of [-2.4, 2.4]) {
        if (f === 0 && ox < 0 && false) continue;
        kit.mesh(new THREE.PlaneGeometry(1.3, 1.25), glowMat('#ffd9a0', 0.9), bx + ox, 1.7 + f * 2.6, fz + sz * 0.02, ry, { cast: false });
        kit.box(1.5, 0.1, 0.25, M('#f4efe6', 0.6), bx + ox, 1.0 + f * 2.6, fz + sz * 0.12, { cast: false });
      }
    }
    kit.box(1.15, 2.2, 0.08, M('#5a3a2a', 0.7), bx, 0.15, fz + sz * 0.04, { cast: false });
    kit.box(2.2, 0.16, 1.1, M(st.roof, 0.8), bx, 2.55, fz + sz * 0.55, { cast: false });
    kit.light(bx, 2.4, fz + sz * 1.0, '#ffcf8a', 4, 7);
    kit.mass(bw, H + 2.3, bd, bx, bz);
    // bahçe çiti (sokak tarafı, ortada giriş boşluğu) + ağaç + araba / bank
    const ez = cz + (sz * cd) / 2 - sz * 0.45;
    for (const ox of [-4.6, -2.4, 2.4, 4.6]) kit.item('fence', bx + ox, ez, sz > 0 ? 0 : 4, 0);
    kit.item('tree', cx + sx * (cw / 2 - 1.6), cz + sz * 1.2, 0, 0);
    if (st.car) kit.item(st.car, cx + sx * (cw / 2 - 1.8), cz - sz * 2.6, sz > 0 ? 0 : 4, i % 3);
    else kit.item('parkbench', cx + sx * (cw / 2 - 1.8), cz + sz * 2.2, sz > 0 ? 0 : 4, 0);
    kit.item('plantb', bx - sx * 2.6, fz + sz * 0.8);
  });
  kit.item('streetlamp', w / 2 - 0.6, d / 2 - 0.6, 4);
  kit.item('streetlamp', -w / 2 + 0.6, -d / 2 + 0.6, 0);
  return { mapLabel: { text: 'MÜSTAKİL EVLER', y: 8, z: 0 } };
}

// --- v157.4 OFİS BİNASI (dış görünüş — şehirde girilebilir mekân kabuğu world/venues.js'te) ---
export function buildOfisDis(kit, lot) {
  const { w, d } = lot;
  kit.floor('kaldirim', w, d, 0, 0);
  tower(kit, { w: w - 4, d: d - 6, h: 30, x: 0, z: -2, style: 'cam_ofis', crown: '#19e8ff', seed: 4404 });
  return { door: { x: 0, z: d / 2 - 1.5 }, mapLabel: { text: 'OFİSLER', y: 34, z: 0 } };
}

// --- STADYUM -----------------------------------------------------------------
// v149 — Stadyum artık içine yürünerek girilen, haritaya gömülü yapı (bkz. stadium.js)
export { buildStadyum } from './stadium.js';

// --- FİLLER: şehir blokları (kuleler + zemin kat dükkânları) ------------------
const SHOPS = [
  ['ECZANE', '#39ff88', '#1d5c3a'], ['MARKET', '#ffd23f', '#7a1f2b'], ['BERBER', '#5ad8ff', '#1d3d5c'], ['OTEL', '#ff7ad9', '#4a1d5c'],
  ['DÖNER', '#ff9f45', '#7a1f2b'], ['TEKEL', '#ffe3ae', '#3a2f1d'], ['PİDE', '#ffbf6a', '#5c1a24'], ['KUAFÖR', '#ff7ad9', '#4a1d5c'],
  ['BÜFE', '#ffd23f', '#1d5c3a'], ['OPTİK', '#bfe3ff', '#1d3d5c'], ['ÇAY OCAĞI', '#ffcf7a', '#5c1a24'], ['TERZİ', '#e8e6df', '#22262f'],
];
// v154 (prototip): açık renkli, gerçekçi cepheler (eski koyu neon cepheler: apt_warm, apt_cool, office, brick, purple)
const STYLES = ['beyaz', 'bej', 'krem', 'tas', 'cam_ofis', 'somon', 'beyaz', 'tugla_acik', 'bej', 'yesil', 'cam_yesil', 'krem'];
const CROWNS = [null, null, null, '#19e8ff', null, null, null, null];
// v177 — motoShop: camiinin arkasındaki bloğun (0,0) caddeye bakan ECZANE'si NEON MOTOR GALERİSİ olur:
// camlı vitrinden içi görünen showroom (içine girilmez; kapıda motor galerileri listesi). rng sırası
// değişmez (önce tüm hücreler hesaplanır, sonra çizilir) → diğer binalar aynı kalır.
const MOTO_SHOW = ['moto_sport', 'moto_chopper', 'moto_scooter', 'moto_cross'];
export const SHOW_DEPTH = 5.4;
const SHOW_H = 3.0;
export function buildFiller(kit, lot, seed, { tall = 1, plaza = false, motoShop = false, tamirShop = false, shops = null } = {}) {
  const { w, d } = lot;
  const r = rng(seed * 7919 + 13);
  kit.floor('kaldirim', w, d, 0, 0);
  const n = plaza ? 1 : r() < 0.4 ? 2 : r() < 0.6 ? 4 : 1;
  const cells = n === 1 ? [[0, plaza ? -d / 4 : 0, w - 2, plaza ? d / 2 - 1 : d - 2]] : n === 2 ? [[-w / 4, 0, w / 2 - 1.4, d - 2], [w / 4, 0, w / 2 - 1.4, d - 2]] : [[-w / 4, -d / 4, w / 2 - 1.4, d / 2 - 1.4], [w / 4, -d / 4, w / 2 - 1.4, d / 2 - 1.4], [-w / 4, d / 4, w / 2 - 1.4, d / 2 - 1.4], [w / 4, d / 4, w / 2 - 1.4, d / 2 - 1.4]];
  const plan = cells.map(([x, z, cw, cd], i) => {
    const tw = cw - r() * 2;
    const td = cd - r() * 2;
    const h = (12 + Math.floor(r() * 10) * 3.2) * tall;
    const style = STYLES[Math.floor(r() * STYLES.length)];
    const crown = CROWNS[Math.floor(r() * CROWNS.length)];
    // ön yüzde dükkân (yola bakan taraf: +z)
    let front = null;
    if (z + td / 2 > d / 2 - 4 || n === 1 || r() < 0.4) {
      const sh = SHOPS[Math.floor(r() * SHOPS.length)];
      front = { x, z: z + td / 2 + 0.05, w: Math.min(tw - 1, 8), sh, street: z + td / 2 > d / 2 - 4 };
    }
    return { x, z, tw, td, h, style, crown, seed: seed + i * 5, front };
  });
  // v198: tamirci bloğunda caddeye bakan dükkân yoksa en öndeki hücreye dükkân açılır (rng sırası değişmez)
  if (tamirShop && !plan.some((c) => c.front?.street)) {
    const c = plan.reduce((a, b) => (b.z + b.td / 2 > a.z + a.td / 2 ? b : a));
    c.front = { x: c.x, z: c.z + c.td / 2 + 0.05, w: Math.min(c.tw - 1, 8), sh: SHOPS[0], street: true };
  }
  // v177: motor galerisi = caddeye bakan ilk ECZANE (yoksa caddeye bakan ilk dükkân)
  const fronts = plan.filter((c) => c.front);
  const mc = motoShop ? fronts.find((c) => c.front.street && c.front.sh[0] === 'ECZANE') || fronts.find((c) => c.front.street) || null : null;
  // v198: oto tamirci = caddeye bakan ilk dükkân (en geniş olanı)
  const tc = tamirShop ? fronts.filter((c) => c.front.street).sort((a, b) => b.front.w - a.front.w)[0] || null : null;
  // v219: berber / giyim / aksesuar / kostümcü — caddeye bakan dükkânlara soldan sağa yerleşir
  // 3+ dükkân: blok caddeye bakan TEK geniş bina olur, zemin katında yan yana dükkânlar (dükkânlar sokağı)
  if (shops && (shops.length > 2 || shops.some(isStudioShop))) {
    const tw = w - 2;
    const td = d - 2;
    const c0 = plan[0];
    // v228: stüdyo dükkânları (resim atölyesi · büfe · müzik stüdyosu) daha geniş ve derin
    const studio = shops.some(isStudioShop);
    const sw = studio ? tw / shops.length - 0.5 : Math.min(7.2, tw / shops.length - 1.4);
    const row = shops.map((K, i) => ({ K, x: -tw / 2 + (tw / shops.length) * (i + 0.5) }));
    tower(kit, { w: tw, d: td, h: Math.max(c0.h, 15), x: 0, z: 0, style: c0.style, crown: c0.crown, seed: c0.seed, hole: { h: 3.4, depth: studio ? STUDIO_SHOP_DEPTH : 6.2, spans: row.map((q) => [q.x - sw / 2, q.x + sw / 2]) } });
    row.forEach((q) => (isStudioShop(q.K) ? studioFront : shopFront)(kit, { x: q.x, z: 0, td, front: { x: q.x, w: sw }, avShop: q.K }));
    kit.item('streetlamp', w / 2 - 0.6, d / 2 - 0.6, 4);
    return;
  }
  if (shops) assignShops(plan, shops);
  plan.forEach((c) => {
    const hole = c.avShop ? { x0: -c.front.w / 2, x1: c.front.w / 2, h: 3.4, depth: 6.2 } : c === mc && c.td > SHOW_DEPTH + 2 ? { x0: -c.front.w / 2, x1: c.front.w / 2, h: SHOW_H, depth: SHOW_DEPTH } : c === tc && c.td > TAMIR_DEPTH + 2 ? { x0: -c.front.w / 2, x1: c.front.w / 2, h: TAMIR_H, depth: TAMIR_DEPTH } : null;
    tower(kit, { w: c.tw, d: c.td, h: c.h, x: c.x, z: c.z, style: c.style, crown: c.crown, seed: c.seed, hole });
    if (!c.front) return;
    if (c.avShop) shopFront(kit, c);
    else if (c === tc) tamirGarage(kit, { x: c.front.x, zf: c.z + c.td / 2, w: c.front.w, inside: Boolean(hole) });
    else if (c === mc) motoShowroom(kit, { x: c.front.x, zf: c.z + c.td / 2, w: c.front.w, inside: Boolean(hole) });
    else shopfront(kit, { x: c.front.x, z: c.front.z, w: c.front.w, text: c.front.sh[0], color: c.front.sh[1], awn: c.front.sh[2] });
  });
  if (!plaza) {
    kit.item('streetlamp', w / 2 - 0.6, d / 2 - 0.6, 4);
    if (r() < 0.6) kit.item('trash', -w / 2 + 0.8, d / 2 - 0.8, 0, 0);
  }
}

// v177 — NEON MOTOR GALERİSİ: kulenin zemin katındaki oyukta camlı showroom (dışarıdan görünür)
const SIDEWALK_Y = 0.14; // kit.floor('kaldirim') yüksekliği — eşyalar kaldırıma gömülmesin
export function motoShowroom(kit, { x, zf, w, inside }) {
  const hw = w / 2;
  const zb = zf - SHOW_DEPTH;
  const zm = (zf + zb) / 2;
  const ORANGE = '#ff8a3d';
  const FY = 0.18; // showroom zemini (kaldırımdan bir tık yukarıda)
  if (inside) {
    // zemin (parlak koyu karo), duvarlar, tavan
    kit.box(w, FY, SHOW_DEPTH, M('#14161b', 0.18, 0.55), x, 0, zm, { cast: false });
    kit.box(w - 0.2, 0.01, SHOW_DEPTH - 0.4, M('#22252d', 0.12, 0.6), x, FY, zm, { cast: false });
    kit.box(w, SHOW_H, 0.12, M('#191b21', 0.6), x, 0, zb + 0.06, { cast: false });
    for (const sx of [-1, 1]) {
      kit.box(0.12, SHOW_H, SHOW_DEPTH, M('#1d2027', 0.6), x + sx * (hw - 0.06), 0, zm, { cast: false });
      kit.box(0.05, 0.05, SHOW_DEPTH - 0.3, glowMat(ORANGE, 2.2), x + sx * (hw - 0.14), 0.32, zm, { cast: false });
    }
    kit.box(w, 0.1, SHOW_DEPTH, M('#101216', 0.7), x, SHOW_H - 0.1, zm, { cast: false });
    // tavanda iki ışık şeridi + arka duvarda neon çerçeve ve yazı
    for (const lx of [-hw / 2, hw / 2]) kit.box(0.12, 0.04, SHOW_DEPTH - 1, glowMat('#fff4e6', 2.6), x + lx, SHOW_H - 0.15, zm, { cast: false });
    kit.box(w - 1, 0.06, 0.04, glowMat(ORANGE, 2.6), x, 2.55, zb + 0.14, { cast: false });
    kit.box(w - 1, 0.06, 0.04, glowMat(ORANGE, 2.6), x, 0.75, zb + 0.14, { cast: false });
    const tex = textCanvas('NEON MOTO', ORANGE);
    const sw = Math.min(w - 2, 0.7 * tex.userData.aspect);
    kit.mesh(new THREE.PlaneGeometry(sw, 0.7), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false }), x, 1.65, zb + 0.14, 0, { cast: false, receive: false });
    // 4 motor döner platformlarda (ışıklı halka), arka köşede tezgâh
    const spots = [[-hw + 1.3, zf - 1.7, 1], [-hw / 2 + 0.2, zb + 1.6, 0], [hw / 2 - 0.2, zb + 1.6, 0], [hw - 1.3, zf - 1.7, 7]];
    spots.forEach(([px, pz, rot], i) => {
      kit.cyl(0.95, 1.0, 0.1, M('#2a2d35', 0.25, 0.7), x + px, FY, pz, 28, { cast: false });
      kit.cyl(1.0, 1.0, 0.02, glowMat(ORANGE, 1.8), x + px, FY + 0.1, pz, 28, { cast: false, open: true });
      kit.item(MOTO_SHOW[i], x + px, pz, rot, i, { y: FY + 0.1, solid: false });
    });
    kit.box(1.6, 1.0, 0.6, M('#2b2e36', 0.35, 0.4), x, FY, zb + 0.55, { cast: false });
    kit.solid(x, zb + 0.55, 0.85, 0.35); // tezgâh
    spots.forEach(([px, pz]) => kit.solid(x + px, pz, 0.75, 0.75)); // motorlu platformlar
    kit.box(1.7, 0.06, 0.7, glowMat(ORANGE, 1.6), x, FY + 1.0, zb + 0.55, { cast: false });
    kit.light(x, 2.3, zm, '#ffd2a8', 7, 9);
  }
  // camlı cephe: yere kadar cam, ince kayıtlar, ortada cam kapı
  const frame = M('#1a1c22', 0.35, 0.7);
  // v239: kapı boşluğu camsız; kapı market kapısı gibi yaklaşınca açılır (eskiden camın içinden geçiliyordu)
  for (const sx of [-1, 1]) kit.mesh(new THREE.PlaneGeometry(hw - 0.7, SHOW_H), GLASS(), x + sx * (hw + 0.7) / 2, SHOW_H / 2, zf + 0.03, 0, { cast: false });
  kit.mesh(new THREE.PlaneGeometry(1.4, SHOW_H - 2.35), GLASS(), x, (SHOW_H + 2.35) / 2, zf + 0.03, 0, { cast: false });
  const door = kit.item('door_salon', x, zf + 0.04, 0, 0, { solid: false, y: 0.02 });
  if (door) {
    door.traverse((o) => {
      if (o.userData.doorVoid) o.visible = false;
    });
    door.userData.autoDoor = true;
  }
  for (const fx of [-hw, -hw / 2, -0.7, 0.7, hw / 2, hw]) kit.box(0.1, SHOW_H, 0.1, frame, x + fx, 0, zf + 0.05);
  kit.box(w + 0.1, 0.12, 0.12, frame, x, SHOW_H - 0.06, zf + 0.05);
  kit.box(1.4, 0.08, 0.1, frame, x, 2.35, zf + 0.06, { cast: false });
  // tente + neon tabela (eski dükkân tabelasıyla aynı dil)
  kit.box(w, 0.18, 1.3, M('#3a1d0e', 0.7), x, SHOW_H + 0.05, zf + 0.75);
  kit.box(w, 0.05, 0.05, glowMat(ORANGE, 2.4), x, SHOW_H + 0.05, zf + 1.4, { cast: false });
  const tex = textCanvas('MOTOR GALERİSİ', ORANGE);
  const sw = Math.min(w - 0.6, 0.62 * tex.userData.aspect);
  kit.mesh(new THREE.PlaneGeometry(sw, 0.62), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false }), x, SHOW_H + 0.55, zf + 0.2, 0, { cast: false, receive: false });
  kit.pool(x, zf + 2.2, ORANGE, 6, 0.17, 0.4);
  // kapının iki yanında kaldırımda sergi motoru (tekerler kaldırımın üstünde)
  kit.item('moto_sport', x - 3.0, zf + 1.55, 7, 3, { y: SIDEWALK_Y });
  kit.item('moto_cross', x + 3.0, zf + 1.55, 1, 2, { y: SIDEWALK_Y });
  // v196: cam cephe yürünmez, ortadaki kapıdan (1,4 m) girilir; satış düğmesi İÇERİDE
  kit.solid(x - (hw + 0.7) / 2, zf + 0.03, (hw - 0.7) / 2, 0.08);
  kit.solid(x + (hw + 0.7) / 2, zf + 0.03, (hw - 0.7) / 2, 0.08);
  kit.zone({ kind: 'shopDoor', venue: 'motogaleri', title: '🏍️ Neon Motor Galerisi', x, z: inside ? zm + 0.6 : zf + 1.65, r: inside ? 2.6 : 2.4, inside });
}

// v198 — OTO TAMİRCİ: hastane ile belediyenin yanındaki binanın (6,0) zemin katı. Kepenkleri açık bir
// tamir atölyesi (lift, alet panosu, tezgâh, lastikler, usta). İçine yürünür; içeride "🔧 Araba tamiri".
export const TAMIR_DEPTH = 6.2;
export const TAMIR_H = 3.4;
export function tamirGarage(kit, { x, zf, w, inside }) {
  const hw = w / 2;
  const zb = zf - TAMIR_DEPTH;
  const zm = (zf + zb) / 2;
  const YEL = '#ffc21a';
  const FY = 0.16;
  if (inside) {
    // beton zemin (yağ lekeli), sarı-siyah şeritli çalışma alanı, duvarlar, tavan
    kit.box(w, FY, TAMIR_DEPTH, M('#5d6066', 0.9), x, 0, zm, { cast: false });
    kit.box(3.6, 0.01, 4.4, M('#4a4d52', 0.85), x, FY, zm - 0.3, { cast: false });
    for (const sx of [-1, 1]) kit.box(0.12, 0.012, 4.4, M(YEL, 0.6), x + sx * 1.85, FY + 0.002, zm - 0.3, { cast: false });
    kit.box(w, TAMIR_H, 0.12, M('#d9d4c8', 0.85), x, 0, zb + 0.06, { cast: false });
    for (const sx of [-1, 1]) kit.box(0.12, TAMIR_H, TAMIR_DEPTH, M('#cfc9bc', 0.85), x + sx * (hw - 0.06), 0, zm, { cast: false });
    kit.box(w, 0.1, TAMIR_DEPTH, M('#3a3d42', 0.8), x, TAMIR_H - 0.1, zm, { cast: false });
    for (const lx of [-hw / 2, hw / 2]) kit.box(0.14, 0.05, TAMIR_DEPTH - 1, glowMat('#f4fbff', 2.4), x + lx, TAMIR_H - 0.16, zm, { cast: false });
    // arka duvar: lift ortada, iki yanında alet panosu + takım dolabı; yan duvarda tezgâh ve lastikler
    kit.item('carlift', x, zb + 1.2, 0, 0, { y: FY, solid: false });
    kit.solid(x - 1.45, zb + 1.2, 0.2, 0.2);
    kit.solid(x + 1.45, zb + 1.2, 0.2, 0.2);
    kit.item('toolwall', x - hw + 1.6, zb + 0.14, 0, 0, { y: FY + 0.4, solid: false });
    kit.item('toolwall', x + hw - 1.6, zb + 0.14, 0, 0, { y: FY + 0.4, solid: false });
    kit.item('toolchest', x - hw + 0.6, zb + 0.5, 0, 0, { y: FY });
    kit.item('workbench', x + hw - 0.5, zm + 0.4, 6, 0, { y: FY });
    kit.item('tires', x - hw + 0.55, zf - 1.3, 0, 0, { y: FY });
    kit.item('tires', x - hw + 0.55, zf - 2.0, 0, 0, { y: FY });
    kit.item('extinguisher', x - hw + 0.14, zm, 2, 0, { y: FY, solid: false });
    const tex = textCanvas('OTO TAMİR', YEL);
    const sw = Math.min(w - 2, 0.55 * tex.userData.aspect);
    kit.mesh(new THREE.PlaneGeometry(sw, 0.55), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false }), x, TAMIR_H - 0.55, zb + 0.14, 0, { cast: false, receive: false });
    kit.light(x, TAMIR_H - 0.6, zm, '#fff1d6', 7, 10);
    // usta (tezgâhın önünde)
    kit.npcs.push({
      id: 'npc_tamirci',
      name: 'Usta Rıfat',
      av: { gender: 'erkek', build: 'standart', skin: '#d9a066', hairStyle: 'short', hairColor: '#2a2018', facialHair: 'mustache', clothing: 'vest', clothColor: '#2c4a7a', neckAcc: 'none', pantsColor: '#2c4a7a' },
      x: x + hw - 1.5,
      z: zm + 0.4,
      lines: ['Hoş geldin usta, neyi var arabanın?', 'Yağı da kontrol edelim.', 'Bir tamirle gıcır gibi olur.', 'Lastikler de yenilenmeli bak.'],
    });
  }
  // kepenk (yukarı sarılmış) + çerçeve + tabela
  const frame = M('#2b2e34', 0.5, 0.6);
  kit.box(w + 0.1, 0.5, 0.3, M('#8d9096', 0.5, 0.6), x, TAMIR_H - 0.5, zf + 0.08);
  for (const fx of [-hw, hw]) kit.box(0.16, TAMIR_H, 0.16, frame, x + fx, 0, zf + 0.05);
  kit.box(w, 0.06, 0.06, M(YEL, 0.5), x, 0.02, zf + 0.05, { cast: false });
  kit.box(w, 0.7, 0.14, M('#1d2a44', 0.6), x, TAMIR_H + 0.05, zf + 0.12);
  kit.box(w, 0.05, 0.05, glowMat(YEL, 2.2), x, TAMIR_H + 0.05, zf + 0.22, { cast: false });
  const tex = textCanvas('OTO TAMİRCİ', YEL);
  const sw = Math.min(w - 0.6, 0.6 * tex.userData.aspect);
  kit.mesh(new THREE.PlaneGeometry(sw, 0.6), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false }), x, TAMIR_H + 0.4, zf + 0.2, 0, { cast: false, receive: false });
  kit.pool(x, zf + 2.0, YEL, 6, 0.17, 0.35);
  kit.item('airpump', x + hw + 0.9, zf + 1.2, 0, 0, { y: SIDEWALK_Y });
  kit.zone({ kind: 'shopDoor', venue: 'tamirci', title: '🔧 Oto Tamirci', x, z: inside ? zm + 0.6 : zf + 1.65, r: inside ? 3.0 : 2.4, inside });
}

// =============================================================================
// SEYYAR SATICI — kendi mekânı yok, doğrudan sokakta (v145 düzeninin özü)
// =============================================================================
export const VENDOR_STYLE = {
  kokorecci: { cart: 'kokorecarabasi', neon: 'neon_kokorec', glow: '#ff9f45', npc: 'npc_kokorecci' },
  simitci: { cart: 'simittezgahi', neon: 'neon_simit', glow: '#ffcf7a', npc: 'npc_simitci' },
  donerci: { cart: 'balikekmekarabasi', neon: 'neon_balik', glow: '#5aa8ff', npc: 'npc_donerci' }, // v154: Balık Ekmekçi
  kofteci: { cart: 'koftearabasi', neon: 'neon_kofte', glow: '#ff7ad9', npc: 'npc_kofteci' },
  midyeci: { cart: 'midyetezgahi', neon: 'neon_midye', glow: '#2dd4bf', npc: 'npc_midyeci' }, // v154
  dondurmaci: { cart: 'dondurmaarabasi', neon: 'neon_dondurma', glow: '#ff7aa8', npc: 'npc_dondurmaci' }, // v154
};
export function buildVendor(kit, key, venue, { compact = false, along = false, nolamp = false } = {}) {
  const st = VENDOR_STYLE[key];
  // v157.9: arkadaki siyah tabela (direk + neon) kalktı — tezgâhın kendisi neci olduğunu gösteriyor
  kit.item(st.cart, 0, 0, 0, 0);
  if (along) {
    // v157.9: kaldırım boyunca dizilmiş masalar (yola taşmaz) — kaldırımın lambaları yeter
    kit.item('copkutusu', 2.3, -0.9, 0, 0);
    for (const mx of [-4.2, 4.4]) {
      kit.item('plastikmasa', mx, 0.3, 0, 0);
      kit.item('plastiktabure', mx - 0.75, 0.3, 0, 1);
      kit.item('plastiktabure', mx + 0.75, 0.3, 0, 1);
      kit.item('plastiktabure', mx, -0.45, 0, 1);
    }
    kit.item('umbrella', -4.2, 0.3, 0, 0, { solid: false });
  } else if (!nolamp) {
    kit.item('streetlamp', -3.4, 0.2, 0, 0);
    kit.item('copkutusu', 3.2, -0.6, 0, 0);
  }
  // v219: dar kaldırımdaki (compact) satıcının yanında da tek masa
  if (compact && !along) {
    kit.item('plastikmasa', 2.7, 1.9, 0, 0);
    kit.item('plastiktabure', 1.95, 1.9, 0, 1);
    kit.item('plastiktabure', 3.45, 1.9, 0, 1);
    kit.item('plastiktabure', 2.7, 2.65, 0, 1);
  }
  // plastik masalar (v157.4: dar kaldırımda masa yok — yola taşıyordu)
  if (!compact && !along) for (const [mx, mz] of [[-2.2, 2.6], [1.8, 3.0]]) {
    kit.item('plastikmasa', mx, mz, 0, 0);
    kit.item('plastiktabure', mx - 0.75, mz, 0, 1);
    kit.item('plastiktabure', mx + 0.75, mz, 0, 1);
    kit.item('plastiktabure', mx, mz + 0.75, 0, 1);
  }
  if (!compact && !along) kit.item('umbrella', -2.2, 2.6, 0, 0, { solid: false });
  kit.pool(0, 1, st.glow, 8, 0.17, 0.55);
  kit.light(0, 2.4, 0.8, st.glow, 6, 9);
  const npc = venue.npcs?.[0];
  if (npc) kit.npcs.push({ id: npc.id, name: npc.name, av: npc.av, x: 0.5, z: -0.7, yaw: 0, lines: npc.lines, vendor: key }); // v222: tezgâha / müşteriye dönük
  kit.zone({ x: 0, z: 1.2, r: 2.6, kind: 'vendor', vendor: key, title: venue.name, icon: venue.icon });
}
