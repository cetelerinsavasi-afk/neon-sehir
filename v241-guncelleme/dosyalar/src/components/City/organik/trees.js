// Gerçekçi (ama oyunun karikatür tarzına uygun) ağaçlar: çınar, servi, fıstık çamı, palmiye.
// Düşük poligon, düz gölgeli; malzemeler paylaşılır (birleştirme kolay).
import * as THREE from 'three';

const MATS = {};
function mat(key, color, opts = {}) {
  if (!MATS[key]) MATS[key] = new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...opts });
  return MATS[key];
}
// v6: kabuk dokusu (dikey çatlaklı) + yaprak (köşe rengi: üstü açık, altı koyu) + palmiye yaprağı (saydam kenarlı)
function barkTex() {
  if (MATS._bark) return MATS._bark;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#6a5240';
  g.fillRect(0, 0, 128, 256);
  let s = 3;
  const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) {
    g.strokeStyle = R() < 0.5 ? 'rgba(40,28,20,.55)' : 'rgba(150,125,100,.35)';
    g.lineWidth = 1 + R() * 3;
    let x = R() * 128;
    g.beginPath();
    g.moveTo(x, 0);
    for (let y = 0; y < 256; y += 16) {
      x += (R() - 0.5) * 6;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  MATS._bark = t;
  return t;
}
const trunkM = () => mat('trunk', '#ffffff', { map: barkTex(), color: '#9a8270' });
const barkM = () => mat('bark', '#ffffff', { map: barkTex(), color: '#b39478' });
const leafM = () => mat('leafV', '#ffffff', { vertexColors: true, roughness: 0.85 });
const palmT = () => mat('palmT', '#ffffff', { map: barkTex(), color: '#c4a47c' });
function palmLeafTex() {
  if (MATS._pl) return MATS._pl;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 64);
  g.strokeStyle = '#3f6a2a';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, 32);
  g.lineTo(256, 32);
  g.stroke();
  for (let x = 6; x < 250; x += 5) {
    const L = 28 * Math.sin((x / 256) * Math.PI) + 4;
    g.strokeStyle = x % 10 ? '#4f8a36' : '#5f9a42';
    g.lineWidth = 3;
    for (const sy of [-1, 1]) {
      g.beginPath();
      g.moveTo(x, 32);
      g.lineTo(x + 10, 32 + sy * L);
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  MATS._pl = t;
  return t;
}
const palmL = () => mat('palmL2', '#ffffff', { map: palmLeafTex(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 });
const LEAF = ['#4e7a37', '#5b8a3f', '#3f6a2f', '#6a9447', '#557f3a'];
const leafOld = (i) => mat(`leafOld${i}`, LEAF[i % LEAF.length], { flatShading: true });
const serviOld = () => mat('serviOld', '#2f5428', { flatShading: true });
const camOld = () => mat('camOld', '#3d6630', { flatShading: true });
// eski (v2) yaprak kümesi: hafif pürüzlü ikosahedron
function blob(r, detail = 1) {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const k = 1 + Math.sin(p.getX(i) * 3.1 + p.getY(i) * 2.3) * 0.06 + Math.cos(p.getZ(i) * 2.7) * 0.05;
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}
const LEAFC = [[0.29, 0.47, 0.2], [0.34, 0.53, 0.23], [0.25, 0.42, 0.18], [0.38, 0.56, 0.26], [0.31, 0.5, 0.21]];
const SERVI = [0.17, 0.3, 0.14], CAM = [0.22, 0.37, 0.17];

// düzensiz yaprak kümesi: gürültüyle bozulmuş ikosahedron, köşe rengi yüksekliğe göre (alt gölgede koyu)
function cluster(r, base, R, detail = 1, squash = 1) {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.getAttribute('position');
  const col = [];
  const ph = R() * 10;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + Math.sin(x * 2.3 + ph) * 0.12 + Math.cos(z * 2.9 + y * 1.7 + ph) * 0.1 + (R() - 0.5) * 0.12;
    p.setXYZ(i, x * k, y * k * squash, z * k);
    const t = (y / r + 1) / 2; // 0 alt … 1 üst
    const lum = 0.62 + t * 0.55 + (R() - 0.5) * 0.08;
    col.push(base[0] * lum, base[1] * lum, base[2] * lum);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
function cyl(rt, rb, h, m, seg = 9) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg, 3);
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * h * 0.6);
  const o = new THREE.Mesh(g, m);
  o.position.y = h / 2;
  return o;
}

// R: 0…1 rastgele üreteci
export function makeTree(kind, R, s = 1) {
  const g = new THREE.Group();
  const add = (o) => {
    o.castShadow = true;
    o.receiveShadow = true;
    g.add(o);
    return o;
  };
  if (kind === 'cinar') {
    // gövde (kabuklu) + kök + dallar tek parça gibi: hepsi aynı gruptadır (eğiklik grubun kendisine verilir)
    const h = (3.4 + R() * 1.3) * s;
    const T = new THREE.Group();
    T.rotation.z = (R() - 0.5) * 0.06;
    g.add(T);
    const addT = (o) => {
      o.castShadow = true;
      o.receiveShadow = true;
      T.add(o);
      return o;
    };
    addT(cyl(0.2 * s, 0.34 * s, h, trunkM(), 10));
    const flare = addT(cyl(0.33 * s, 0.5 * s, 0.45 * s, trunkM(), 10));
    flare.position.y = 0.2 * s;
    const nb = 3 + Math.floor(R() * 2);
    for (let k = 0; k < nb; k++) {
      const a = (k / nb) * Math.PI * 2 + R() * 0.6;
      const L = 1.8 * s;
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * s, 0.15 * s, L, 6), trunkM());
      b.geometry.translate(0, L / 2, 0);
      b.position.set(0, h - 0.35 * s, 0);
      b.rotation.set(Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7);
      addT(b);
    }
    // eski yapraklar: 6–8 pürüzlü küme
    const n = 6 + Math.floor(R() * 3);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + R() * 0.6;
      const rr = (1.5 + R() * 0.9) * s;
      const d = (k === 0 ? 0 : 1.3 + R() * 0.8) * s;
      const m = addT(new THREE.Mesh(blob(rr), leafOld(Math.floor(R() * 5))));
      m.position.set(Math.cos(a) * d, h + (1.2 + R() * 1.6) * s, Math.sin(a) * d);
      m.scale.y = 0.8;
    }
    return { g, r: 0.42 * s, h: h + 3.6 * s };
  }
  if (kind === 'servi') {
    add(cyl(0.12 * s, 0.18 * s, 0.9 * s, trunkM(), 8));
    const hh = (6.5 + R() * 2.5) * s;
    const m = add(new THREE.Mesh(blob(1, 1), serviOld()));
    m.scale.set(0.95 * s, hh / 2, 0.95 * s);
    m.position.y = 0.6 * s + hh / 2;
    const top = add(new THREE.Mesh(blob(0.6, 1), serviOld()));
    top.scale.set(0.6 * s, 1.4 * s, 0.6 * s);
    top.position.y = 0.6 * s + hh * 0.92;
    return { g, r: 0.35 * s, h: hh };
  }
  if (kind === 'cam') {
    // fıstık çamı: kabuklu hafif eğik gövde (taç gövdeyle birlikte eğilir), eski yayvan şemsiye taç
    const h = (5 + R() * 2) * s;
    const T = new THREE.Group();
    T.rotation.z = (R() - 0.5) * 0.18;
    g.add(T);
    const t = cyl(0.18 * s, 0.32 * s, h, barkM(), 9);
    t.castShadow = true;
    T.add(t);
    const n = 4 + Math.floor(R() * 3);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + R();
      const d = (k === 0 ? 0 : 1.6 + R() * 0.9) * s;
      const m = new THREE.Mesh(blob(1.6 * s, 1), camOld());
      m.castShadow = true;
      m.scale.set(1.25, 0.42, 1.25);
      m.position.set(Math.cos(a) * d, h + (0.3 + R() * 0.5) * s, Math.sin(a) * d);
      T.add(m);
    }
    return { g, r: 0.4 * s, h: h + 1.2 * s };
  }
  // palmiye: halkalı kıvrık gövde + tüylü (saydam kenarlı) yapraklar
  const segs = 8;
  const H = (7.5 + R() * 3.0) * s; // v7: daha uzun
  const bend = (0.6 + R() * 0.9) * s;
  const ba = R() * Math.PI * 2;
  let topP = new THREE.Vector3();
  for (let k = 0; k < segs; k++) {
    const t0 = k / segs, t1 = (k + 1) / segs;
    const p0 = new THREE.Vector3(Math.cos(ba) * bend * t0 * t0, H * t0, Math.sin(ba) * bend * t0 * t0);
    const p1 = new THREE.Vector3(Math.cos(ba) * bend * t1 * t1, H * t1, Math.sin(ba) * bend * t1 * t1);
    const len = p0.distanceTo(p1);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * s * (1 - t1 * 0.28), 0.3 * s * (1 - t0 * 0.28), len * 1.04, 10), palmT());
    seg.position.copy(p0).add(p1).multiplyScalar(0.5);
    seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize());
    add(seg);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26 * s * (1 - t1 * 0.28), 0.035 * s, 4, 12), palmT());
    ring.position.copy(p1);
    ring.quaternion.copy(seg.quaternion);
    ring.rotateX(Math.PI / 2);
    add(ring);
    topP = p1;
  }
  const nF = 14;
  for (let k = 0; k < nF; k++) {
    const a = (k / nF) * Math.PI * 2 + R() * 0.3;
    const L = (3.4 + R() * 1.0) * s, Wd = 1.0 * s;
    const fg = new THREE.PlaneGeometry(L, Wd, 6, 1);
    fg.translate(L / 2, 0, 0);
    const pos = fg.getAttribute('position');
    const droop = (1.0 + R() * 0.8) * s;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      pos.setZ(i, -((x / L) ** 2) * droop);
    }
    fg.computeVertexNormals();
    const f = add(new THREE.Mesh(fg, palmL()));
    f.position.copy(topP);
    f.rotation.set(-Math.PI / 2 + 0.15 + R() * 0.25, 0, 0);
    f.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), a);
    f.castShadow = true;
  }
  const nut = add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.45 * s, 0), mat('palmN', '#7a5a2a')));
  nut.position.copy(topP);
  return { g, r: 0.42 * s, h: H };
}

// --- gerçekçi çim dokusu (çok tonlu, ot çizgili) ------------------------------------------------
let GRASS_TEX = null;
export function grassTexture() {
  if (GRASS_TEX) return GRASS_TEX; // v239: tek doku (şehir + dış dünya + çim zeminler paylaşır)
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#6b8a43';
  g.fillRect(0, 0, S, S);
  let seed = 7;
  const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // büyük lekeler
  for (let i = 0; i < 90; i++) {
    const x = R() * S, y = R() * S, r = 20 + R() * 60;
    const cols = ['rgba(120,140,70,.25)', 'rgba(80,110,50,.25)', 'rgba(140,140,80,.18)', 'rgba(70,100,45,.22)'];
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, cols[i % 4]);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
      g.save();
      g.translate(dx, dy);
      g.fillRect(x - r, y - r, r * 2, r * 2);
      g.restore();
    }
  }
  // ot çizgileri
  for (let i = 0; i < 9000; i++) {
    const x = R() * S, y = R() * S, l = 3 + R() * 6;
    const t = R();
    g.strokeStyle = t < 0.33 ? 'rgba(150,175,90,.55)' : t < 0.66 ? 'rgba(70,100,40,.5)' : 'rgba(110,140,60,.5)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (R() - 0.5) * 2.5, y - l);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  GRASS_TEX = t;
  return t;
}
