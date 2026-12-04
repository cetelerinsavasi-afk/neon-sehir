// =============================================================================
// v5 — prototipin kendi dokuları (tuvalde üretilir, dosya yok): gerçekçi asfalt, kilitli parke kaldırım,
// gökyüzünü / güneşi yansıtan cam (yansıma ortamı). Oyunun malzemeleri değişmez.
// =============================================================================
import * as THREE from 'three';

function rnd(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
function tex(c, rep = true) {
  const t = new THREE.CanvasTexture(c);
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// --- ASFALT: iki ölçek — (1) 4 m'lik ince agrega (taş taneleri, bitüm parlaklığı), (2) 53 m'lik yumuşak ton
// farkı (aşınma / yama izlenimi). Tekrar aralıkları birbirinin katı olmadığından kare kare desen oluşmaz.
function smoothNoise(S, R, oct = 4) {
  const out = new Float32Array(S * S);
  for (let o = 0; o < oct; o++) {
    const n = 4 << o, amp = 1 / (1 << o);
    const grid = Array.from({ length: n * n }, () => R());
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const fx = (x / S) * n, fy = (y / S) * n;
      const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      const g = (i, j) => grid[((j % n) + n) % n * n + (((i % n) + n) % n)];
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const v = (g(x0, y0) * (1 - sx) + g(x0 + 1, y0) * sx) * (1 - sy) + (g(x0, y0 + 1) * (1 - sx) + g(x0 + 1, y0 + 1) * sx) * sy;
      out[y * S + x] += v * amp;
    }
  }
  return out;
}
let ASPH_TEX = null;
export function asphaltTextures() {
  if (ASPH_TEX) return ASPH_TEX; // v239: tek doku (şehir + otoyol geçişi)
  ASPH_TEX = asphaltTextures0();
  return ASPH_TEX;
}
function asphaltTextures0() {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const R = rnd(31);
  const img = g.createImageData(S, S);
  const d = img.data;
  const fine = smoothNoise(S, R, 3);
  for (let i = 0; i < S * S; i++) {
    let v = 62 + (fine[i] - 0.9) * 10 + (R() - 0.5) * 22;
    const n = R();
    if (n > 0.985) v += 30 + R() * 30; // açık taş tanesi
    else if (n > 0.97) v += 14;
    else if (n < 0.015) v -= 22; // boşluk
    d[i * 4] = v;
    d[i * 4 + 1] = v + 1;
    d[i * 4 + 2] = v + 4;
    d[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const map = tex(c);
  // büyük ölçekli ton haritası (gri tonlu, ortalama 1)
  const L = 256;
  const c2 = document.createElement('canvas');
  c2.width = c2.height = L;
  const g2 = c2.getContext('2d');
  const im2 = g2.createImageData(L, L);
  const big = smoothNoise(L, rnd(57), 5);
  let mn = Infinity, mx = -Infinity;
  big.forEach((v) => ((mn = Math.min(mn, v)), (mx = Math.max(mx, v))));
  for (let i = 0; i < L * L; i++) {
    const v = Math.round(105 + ((big[i] - mn) / (mx - mn)) * 50);
    im2.data[i * 4] = im2.data[i * 4 + 1] = im2.data[i * 4 + 2] = v;
    im2.data[i * 4 + 3] = 255;
  }
  g2.putImageData(im2, 0, 0);
  const vari = new THREE.CanvasTexture(c2);
  vari.wrapS = vari.wrapT = THREE.RepeatWrapping;
  return { map, vari, rep: 4, bigRep: 53 };
}
// asfalt malzemesi: ince doku × büyük ölçekli ton
export function asphaltMaterial() {
  const t = asphaltTextures();
  const m = new THREE.MeshStandardMaterial({ map: t.map, roughness: 0.92, metalness: 0 });
  m.userData.rep = t.rep;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.variMap = { value: t.vari };
    sh.uniforms.variK = { value: t.rep / t.bigRep };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D variMap;\nuniform float variK;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n  float vv = texture2D(variMap, vMapUv * variK).r / 0.5;\n  diffuseColor.rgb *= mix(0.82, 1.12, clamp(vv - 0.6, 0.0, 1.0));');
  };
  m.customProgramCacheKey = () => 'asfalt_iki_olcek';
  return m;
}

// --- KALDIRIM: kilitli parke (20 × 10 cm, balık sırtı değil — şaşırtmalı sıra), tuğla tuğla ton farkı, derz ---------
export function paverTextures() {
  const S = 1024; // 2 m
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const b = document.createElement('canvas'); // kabartma (derzler çukur)
  b.width = b.height = S;
  const gb = b.getContext('2d');
  const R = rnd(77);
  g.fillStyle = '#7d776d';
  g.fillRect(0, 0, S, S);
  gb.fillStyle = '#000';
  gb.fillRect(0, 0, S, S);
  const bw = S / 10, bh = S / 20; // 20 cm × 10 cm
  const pal = [[184, 177, 165], [170, 163, 152], [196, 189, 177], [160, 154, 145], [178, 168, 150], [190, 182, 168]];
  for (let row = 0; row < 20; row++) {
    const off = row % 2 ? bw / 2 : 0;
    for (let col = -1; col < 11; col++) {
      const x = col * bw + off, y = row * bh;
      const p = pal[Math.floor(R() * pal.length)];
      const k = (R() - 0.5) * 14;
      g.fillStyle = `rgb(${p[0] + k},${p[1] + k},${p[2] + k})`;
      g.fillRect(x + 3, y + 3, bw - 6, bh - 6);
      // yüzeyde ince doku / aşınma
      for (let q = 0; q < 14; q++) {
        g.fillStyle = `rgba(${R() < 0.5 ? '255,255,255' : '0,0,0'},${0.04 + R() * 0.05})`;
        g.fillRect(x + 3 + R() * (bw - 10), y + 3 + R() * (bh - 10), 2 + R() * 5, 2 + R() * 4);
      }
      // kenar pahı (üst açık, alt koyu)
      g.fillStyle = 'rgba(255,255,255,.10)';
      g.fillRect(x + 3, y + 3, bw - 6, 3);
      g.fillStyle = 'rgba(0,0,0,.12)';
      g.fillRect(x + 3, y + bh - 6, bw - 6, 3);
      gb.fillStyle = '#fff';
      gb.fillRect(x + 4, y + 4, bw - 8, bh - 8);
    }
  }
  // kir / leke
  for (let i = 0; i < 26; i++) {
    const x = R() * S, y = R() * S, r = 30 + R() * 90;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(60,55,45,.10)');
    gr.addColorStop(1, 'rgba(60,55,45,0)');
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const map = tex(c);
  const bump = new THREE.CanvasTexture(b);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  return { map, bump, rep: 2 };
}

// --- CAM YANSIMA ORTAMI: gök degrade + güneş parlaması + ufukta şehir silueti (eşdikdörtgen) ------------------------
let ENV = null;
// tuvali küçült (çizim tam boyda yapılır — oranlar bozulmaz)
export function shrinkCanvas(c, k) {
  if (k >= 1 || typeof document === 'undefined') return c;
  const o = document.createElement('canvas');
  o.width = Math.max(1, Math.round(c.width * k));
  o.height = Math.max(1, Math.round(c.height * k));
  const g = o.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(c, 0, 0, o.width, o.height);
  return o;
}
export function skyEnv() {
  if (ENV) return ENV;
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#3f7fc8');
  gr.addColorStop(0.42, '#a9d3f2');
  gr.addColorStop(0.5, '#e8f3fb');
  gr.addColorStop(0.52, '#8c9196');
  gr.addColorStop(1, '#4a4d50');
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  // bulutlar
  const R = rnd(5);
  for (let i = 0; i < 40; i++) {
    const x = R() * W, y = 60 + R() * 150, r = 20 + R() * 60;
    const cg = g.createRadialGradient(x, y, 0, x, y, r);
    cg.addColorStop(0, 'rgba(255,255,255,.55)');
    cg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = cg;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // ufukta şehir silueti (yansımada bina görünsün)
  for (let x = 0; x < W; ) {
    const w = 10 + R() * 26, h = 8 + R() * 38;
    g.fillStyle = `rgb(${110 + R() * 40},${118 + R() * 40},${128 + R() * 40})`;
    g.fillRect(x, H * 0.51 - h, w, h);
    x += w + R() * 4;
  }
  // güneş (yansımada parlasın)
  const sx = W * 0.62, sy = H * 0.2;
  const sg = g.createRadialGradient(sx, sy, 0, sx, sy, 90);
  sg.addColorStop(0, 'rgba(255,255,240,1)');
  sg.addColorStop(0.15, 'rgba(255,250,220,.9)');
  sg.addColorStop(1, 'rgba(255,240,200,0)');
  g.fillStyle = sg;
  g.fillRect(sx - 90, sy - 90, 180, 180);
  // v239: yansıma ortamı yarı boyda (yansımalar bulanık; ekran kartı belleği ve açılıştaki ön hesap ¼)
  const t = new THREE.CanvasTexture(shrinkCanvas(c, 0.5));
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  ENV = t;
  return t;
}
const GLASS = new Map();
// gerçek cam: hafif mavi-yeşil, çok düzgün, gökyüzünü ve güneşi yansıtır
export function glassMat(tint = '#6f8fa6', k = 1) {
  const key = tint + k;
  let m = GLASS.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: tint, metalness: 0.85, roughness: 0.06, envMap: skyEnv(), envMapIntensity: 1.25 * k });
    m.userData.shared = true;
    GLASS.set(key, m);
  }
  return m;
}

// dükkân vitrini: saydam (içi görünür), hafif gök yansıması
let CLEAR = null;
export function clearGlass() {
  if (!CLEAR) {
    CLEAR = new THREE.MeshStandardMaterial({ color: '#d8ecf4', metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.22, envMap: skyEnv(), envMapIntensity: 0.6, depthWrite: false });
    CLEAR.userData.shared = true;
  }
  return CLEAR;
}

// --- su: küçük dalgacık normal haritası (kayar) + gök yansıması — park havuzu
export const WATER = [];
export function waterMaterial() {
  const S = 256;
  const R = rnd(91);
  const h = smoothNoise(S, R, 4);
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const im = g.createImageData(S, S);
  const at = (x, y) => h[((y + S) % S) * S + ((x + S) % S)];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * 6, dy = (at(x, y + 1) - at(x, y - 1)) * 6;
    const l = Math.hypot(dx, dy, 1);
    const i = (y * S + x) * 4;
    im.data[i] = ((-dx / l) * 0.5 + 0.5) * 255;
    im.data[i + 1] = ((-dy / l) * 0.5 + 0.5) * 255;
    im.data[i + 2] = (1 / l) * 255;
    im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const n = new THREE.CanvasTexture(c);
  n.wrapS = n.wrapT = THREE.RepeatWrapping;
  n.repeat.set(3, 3);
  const m = new THREE.MeshStandardMaterial({ color: '#1d6f8c', roughness: 0.06, metalness: 0.3, envMap: skyEnv(), envMapIntensity: 1.1, normalMap: n, normalScale: new THREE.Vector2(0.45, 0.45), transparent: true, opacity: 0.93 });
  WATER.push(n);
  return m;
}
