// =============================================================================
// v232 — UZAK ŞEHİR KATMANI (düşük ayrıntılı silüet)
//
// Telefonda gerçek binalar (birleşik parçalar) sadece ~100 m'ye kadar çizilir; ötesi sisle
// kapanıyordu. Helikopterle / uçakla / hızlı araçla giderken şehrin büyük kısmı görünmüyor,
// parçalar yaklaştıkça "takılarak" beliriyordu.
//
// Burada her parçanın (32 m'lik şehir karesi, 96 m'lik dış dünya karesi, mekân binası, stadyum…)
// geometrisinden bir kez, oyun açıldıktan sonra boşta, çok ucuz bir "kutu silüeti" çıkarılır:
//  • parçanın yukarı bakan yüzeyleri (çatılar) küçük karelere (şehir 4 m, dışarı 6 m) dökülür,
//  • karenin ~%40'ını kaplayan en yüksek çatı o karenin yüksekliği olur (lamba direği, tabela,
//    ağaç gibi ince şeyler sayılmaz),
//  • renk: çatının ve duvarların gerçek renklerinin ortalaması (doku varsa dokunun ortalama rengi).
// Sonuç tek bir model (tek çizim çağrısı). Gölgelendiricide (shader) duvarlara pencere deseni
// çizilir, gece pencerelerin bir kısmı yanar.
//
// GÖRÜNÜRLÜK: her silüet parçası, ait olduğu GERÇEK parça ekranda tam çiziliyorsa gizlenir (küçük bir
// doku üzerinden, ekran kartında; işlemciye yük yok). Gerçek parça uzakta, ekran kartından bırakılmış,
// bellekte sıkıştırılmış ya da henüz yükleniyorsa silüet onun yerini tutar → bina "yok olmaz".
//
// Firestore / RTDB ile hiçbir ilgisi yok; tamamen telefonun içinde. Oyuncu verisine dokunmaz.
// =============================================================================
import * as THREE from 'three';

const BINS = 32; // yükseklik dilimleri
const BIN_H = 3; // m → 96 m'ye kadar (üstü son dilim)
const COVER = 0.4; // karenin en az bu kadarı çatıyla kaplıysa sütun olur
const MIN_H = 2.4; // zeminden bu kadar yüksek değilse sütun yok (yol, kaldırım, çim)
const STRIDE = BINS * 5; // alan, alan·y, alan·r, alan·g, alan·b

const texAvg = new Map();
// dokunun ortalama rengi (doğrusal) — 8×8'e küçültülerek
function avgTex(map) {
  const src = map?.source;
  if (!src) return null;
  if (texAvg.has(src)) return texAvg.get(src);
  let out = null;
  try {
    const img = map.image;
    if (img && (img.width || img.videoWidth)) {
      const c = document.createElement('canvas');
      c.width = 8;
      c.height = 8;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, 8, 8);
      const d = g.getImageData(0, 0, 8, 8).data;
      let r = 0;
      let gg = 0;
      let b = 0;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 40) continue;
        r += d[i];
        gg += d[i + 1];
        b += d[i + 2];
        n += 1;
      }
      if (n) {
        const col = new THREE.Color().setRGB(r / n / 255, gg / n / 255, b / n / 255, THREE.SRGBColorSpace);
        out = [col.r, col.g, col.b];
      }
    }
  } catch {
    out = null;
  }
  texAvg.set(src, out);
  return out;
}

// malzemenin (doğrusal) taban rengi; vertexColors ise null (köşe renkleri kullanılır)
function matColor(m) {
  if (!m || m.visible === false) return 'skip';
  if (m.transparent && m.opacity < 0.5) return 'skip';
  if (m.isShaderMaterial || m.isPointsMaterial || m.isLineBasicMaterial || m.isSpriteMaterial) return 'skip';
  const c = m.color ? [m.color.r, m.color.g, m.color.b] : [0.7, 0.7, 0.7];
  if (m.map) {
    const a = avgTex(m.map);
    if (a) {
      c[0] *= a[0];
      c[1] *= a[1];
      c[2] *= a[2];
    }
  }
  if (m.emissive && c[0] + c[1] + c[2] < 0.03) {
    c[0] = m.emissive.r * 0.6;
    c[1] = m.emissive.g * 0.6;
    c[2] = m.emissive.b * 0.6;
  }
  return c;
}
const normK = (arr, normalized) => {
  if (!normalized) return 1;
  if (arr instanceof Uint16Array) return 1 / 65535;
  if (arr instanceof Uint8Array) return 1 / 255;
  if (arr instanceof Int16Array) return 1 / 32767;
  if (arr instanceof Int8Array) return 1 / 127;
  return 1;
};

// groups: [{ items: [...], meshes: [Mesh], cx, cz, half, fine }]
//   half: parçanın kare yarı genişliği (sınır payı için), fine: kare boyu (m)
export function createFarProxy(groups) {
  const G = groups.length;
  const covW = 256;
  const covH = Math.max(1, Math.ceil(G / covW));
  const cov = new Uint8Array(covW * covH);
  const covTex = new THREE.DataTexture(cov, covW, covH, THREE.RedFormat, THREE.UnsignedByteType);
  covTex.magFilter = THREE.NearestFilter;
  covTex.minFilter = THREE.NearestFilter;
  covTex.generateMipmaps = false;
  covTex.needsUpdate = true;

  // çıktı (sütun yüzleri) — büyüyen diziler
  let P = new Float32Array(1 << 16);
  let C = new Uint8Array(1 << 16);
  let A = new Uint16Array(1 << 15);
  let nV = 0;
  const grow = () => {
    const p2 = new Float32Array(P.length * 2);
    p2.set(P);
    P = p2;
    const c2 = new Uint8Array(C.length * 2);
    c2.set(C);
    C = c2;
    const a2 = new Uint16Array(A.length * 2);
    a2.set(A);
    A = a2;
  };
  const lin2b = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  // dörtgen (iki üçgen, indekssiz) — k: gölgelendirme katsayısı (yüzün yönü)
  function quad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, r, g, b, k, gi) {
    while ((nV + 6) * 3 > P.length) grow();
    const pts = [ax, ay, az, bx, by, bz, cx, cy, cz, ax, ay, az, cx, cy, cz, dx, dy, dz];
    const rr = lin2b(r * k);
    const gg = lin2b(g * k);
    const bb = lin2b(b * k);
    for (let i = 0; i < 6; i++) {
      P[(nV + i) * 3] = pts[i * 3];
      P[(nV + i) * 3 + 1] = pts[i * 3 + 1];
      P[(nV + i) * 3 + 2] = pts[i * 3 + 2];
      C[(nV + i) * 3] = rr;
      C[(nV + i) * 3 + 1] = gg;
      C[(nV + i) * 3 + 2] = bb;
      A[nV + i] = gi;
    }
    nV += 6;
  }

  // yerel ızgara (yeniden kullanılır)
  let buf = new Float32Array(0);
  let minY = new Float32Array(0);
  let wall = new Float32Array(0);
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  const tmpC = new THREE.Vector3();

  // bir grubu işleyen üretici: her ~12.000 üçgende bir durur (iş karelere yayılsın)
  function* doGroup(grp, gi) {
    const fine = grp.fine;
    const pad = Math.max(grp.half, 16);
    const x0 = grp.cx - grp.half - pad;
    const z0 = grp.cz - grp.half - pad;
    const nx = Math.ceil((grp.half * 2 + pad * 2) / fine);
    const nz = nx;
    const N = nx * nz;
    if (buf.length < N * STRIDE) buf = new Float32Array(N * STRIDE);
    else buf.fill(0, 0, N * STRIDE);
    if (minY.length < N) {
      minY = new Float32Array(N);
      wall = new Float32Array(N * 4);
    }
    minY.fill(Infinity, 0, N);
    wall.fill(0, 0, N * 4);
    // grubun en alçak noktası (yükseklik dilimleri buna göre)
    let gy0 = Infinity;
    for (const m of grp.meshes) {
      const g = m.geometry;
      if (!g?.attributes?.position?.count) continue;
      if (!g.boundingBox) g.computeBoundingBox();
      const bb = g.boundingBox;
      if (m.matrixWorld && !isIdentity(m.matrixWorld)) {
        tmpA.copy(bb.min).applyMatrix4(m.matrixWorld);
        tmpB.copy(bb.max).applyMatrix4(m.matrixWorld);
        gy0 = Math.min(gy0, tmpA.y, tmpB.y);
      } else gy0 = Math.min(gy0, bb.min.y);
    }
    if (!Number.isFinite(gy0)) return;
    const cell2 = fine * fine;
    let work = 0;
    for (const m of grp.meshes) {
      const g = m.geometry;
      const pa = g?.attributes?.position;
      if (!pa || !pa.count || pa.isInterleavedBufferAttribute) continue;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const base = matColor(mats[0]);
      if (base === 'skip') continue;
      const ca = mats[0]?.vertexColors ? g.attributes.color : null;
      const cArr = ca && !ca.isInterleavedBufferAttribute ? ca.array : null;
      const cK = cArr ? normK(cArr, ca.normalized) : 1;
      const cS = ca?.itemSize || 3;
      const pos = pa.array;
      const idx = g.index ? g.index.array : null;
      const nTri = idx ? (g.index.count / 3) | 0 : (pa.count / 3) | 0;
      const mw = m.matrixWorld && !isIdentity(m.matrixWorld) ? m.matrixWorld : null;
      for (let t = 0; t < nTri; t++) {
        const i0 = idx ? idx[t * 3] : t * 3;
        const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
        const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
        let ax = pos[i0 * 3];
        let ay = pos[i0 * 3 + 1];
        let az = pos[i0 * 3 + 2];
        let bx = pos[i1 * 3];
        let by = pos[i1 * 3 + 1];
        let bz = pos[i1 * 3 + 2];
        let cx = pos[i2 * 3];
        let cy = pos[i2 * 3 + 1];
        let cz = pos[i2 * 3 + 2];
        if (mw) {
          tmpA.set(ax, ay, az).applyMatrix4(mw);
          tmpB.set(bx, by, bz).applyMatrix4(mw);
          tmpC.set(cx, cy, cz).applyMatrix4(mw);
          ax = tmpA.x;
          ay = tmpA.y;
          az = tmpA.z;
          bx = tmpB.x;
          by = tmpB.y;
          bz = tmpB.z;
          cx = tmpC.x;
          cy = tmpC.y;
          cz = tmpC.z;
        }
        const ux = bx - ax;
        const uy = by - ay;
        const uz = bz - az;
        const vx = cx - ax;
        const vy = cy - ay;
        const vz = cz - az;
        const nxx = uy * vz - uz * vy;
        const nyy = uz * vx - ux * vz;
        const nzz = ux * vy - uy * vx;
        const len = Math.sqrt(nxx * nxx + nyy * nyy + nzz * nzz);
        if (len < 0.04) continue; // < 0,02 m²: vida, kulp, yazı… silüete katkısı yok
        const area = len / 2;
        const ny = nyy / len;
        const wallT = ny < 0.35 && ny > -0.35;
        if (!wallT && ny <= 0.55) continue; // aşağı bakan / eğik alt yüzler
        if (wallT && area < 0.25) continue; // küçük duvar parçaları renge katkı vermez
        const mx = (ax + bx + cx) / 3;
        const my = (ay + by + cy) / 3;
        const mz = (az + bz + cz) / 3;
        // renk
        let r = base[0];
        let gg = base[1];
        let bb = base[2];
        if (cArr) {
          r = ((cArr[i0 * cS] + cArr[i1 * cS] + cArr[i2 * cS]) / 3) * cK * (mats[0].color?.r ?? 1);
          gg = ((cArr[i0 * cS + 1] + cArr[i1 * cS + 1] + cArr[i2 * cS + 1]) / 3) * cK * (mats[0].color?.g ?? 1);
          bb = ((cArr[i0 * cS + 2] + cArr[i1 * cS + 2] + cArr[i2 * cS + 2]) / 3) * cK * (mats[0].color?.b ?? 1);
        }
        const ci = Math.floor((mx - x0) / fine);
        const cj = Math.floor((mz - z0) / fine);
        if (ci >= 0 && cj >= 0 && ci < nx && cj < nz) {
          const c = cj * nx + ci;
          if (wallT) {
            // duvarın alt ucu: bu karedeki binanın oturduğu zemin (eğimli arazide kare kare farklı)
            const ylo = Math.min(ay, by, cy);
            if (ylo < minY[c]) minY[c] = ylo;
            wall[c * 4] += area;
            wall[c * 4 + 1] += area * r;
            wall[c * 4 + 2] += area * gg;
            wall[c * 4 + 3] += area * bb;
          }
        }
        if (ny > 0.55) {
          // çatı: büyük üçgen birden çok kareyi kaplar → kapladığı karelere (kare merkezi içerideyse) dökülür
          const bi = Math.max(0, Math.min(BINS - 1, Math.floor((my - gy0) / BIN_H)));
          const fx0 = Math.floor((Math.min(ax, bx, cx) - x0) / fine);
          const fx1 = Math.floor((Math.max(ax, bx, cx) - x0) / fine);
          const fz0 = Math.floor((Math.min(az, bz, cz) - z0) / fine);
          const fz1 = Math.floor((Math.max(az, bz, cz) - z0) / fine);
          if (fx0 === fx1 && fz0 === fz1) {
            if (ci >= 0 && cj >= 0 && ci < nx && cj < nz) deposit(cj * nx + ci, bi, area, my, r, gg, bb);
          } else {
            let hit = 0;
            for (let j = Math.max(0, fz0); j <= Math.min(nz - 1, fz1); j++) {
              for (let i = Math.max(0, fx0); i <= Math.min(nx - 1, fx1); i++) {
                const px = x0 + (i + 0.5) * fine;
                const pz = z0 + (j + 0.5) * fine;
                if (!inTri(px, pz, ax, az, bx, bz, cx, cz)) continue;
                // eğik çatıda o noktadaki yükseklik
                const py = planeY(px, pz, ax, ay, az, nxx, nyy, nzz);
                const pb = Math.max(0, Math.min(BINS - 1, Math.floor((py - gy0) / BIN_H)));
                deposit(j * nx + i, pb, cell2, py, r, gg, bb);
                hit += 1;
              }
            }
            if (!hit && ci >= 0 && cj >= 0 && ci < nx && cj < nz) deposit(cj * nx + ci, bi, area, my, r, gg, bb);
          }
        }
        if (++work >= 12000) {
          work = 0;
          yield;
        }
      }
    }
    // sütunlar
    const H = new Float32Array(N);
    const B = new Float32Array(N);
    const RGB = new Float32Array(N * 3);
    for (let c = 0; c < N; c++) {
      let a = 0;
      let ay = 0;
      let ar = 0;
      let ag = 0;
      let ab = 0;
      const o = c * STRIDE;
      const floor = minY[c];
      for (let b = BINS - 1; b >= 0; b--) {
        const k = o + b * 5;
        if (!buf[k]) continue;
        a += buf[k];
        ay += buf[k + 1];
        ar += buf[k + 2];
        ag += buf[k + 3];
        ab += buf[k + 4];
        if (a >= cell2 * COVER) break;
      }
      if (a < cell2 * COVER) continue;
      const h = ay / a;
      // zemin: düz şehirde grubun en alçak noktası; dışarıda (eğim) çevredeki duvarların en alçak ucu
      let f = gy0;
      if (!grp.flat) {
        let lo = floor;
        const ci = c % nx;
        const cj = (c / nx) | 0;
        for (let dj = -2; dj <= 2; dj++) {
          for (let di = -2; di <= 2; di++) {
            const ii = ci + di;
            const jj = cj + dj;
            if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
            if (minY[jj * nx + ii] < lo) lo = minY[jj * nx + ii];
          }
        }
        if (Number.isFinite(lo)) f = lo;
      }
      if (h - f < MIN_H) continue;
      H[c] = h;
      B[c] = f;
      RGB[c * 3] = ar / a;
      RGB[c * 3 + 1] = ag / a;
      RGB[c * 3 + 2] = ab / a;
    }
    // aynı binanın kareleri tek bloğa: komşu karelerin yükseklik farkı küçükse (çatı ayrıntısı, eğim)
    // hepsi kümenin ortalama yüksekliğini ve rengini alır → "küp küp" basamaklı tepe olmaz
    {
      const lab = new Int32Array(N).fill(-1);
      const stack = [];
      const members = [];
      for (let c0 = 0; c0 < N; c0++) {
        if (!H[c0] || lab[c0] >= 0) continue;
        lab[c0] = c0;
        stack.length = 0;
        members.length = 0;
        stack.push(c0);
        while (stack.length) {
          const c = stack.pop();
          members.push(c);
          const ci = c % nx;
          const cj = (c / nx) | 0;
          const nbs = [ci > 0 ? c - 1 : -1, ci < nx - 1 ? c + 1 : -1, cj > 0 ? c - nx : -1, cj < nz - 1 ? c + nx : -1];
          for (const d of nbs) {
            if (d < 0 || !H[d] || lab[d] >= 0) continue;
            if (Math.abs(H[d] - H[c]) > 1.8) continue;
            lab[d] = c0;
            stack.push(d);
          }
        }
        if (members.length < 2) continue;
        let sh = 0;
        let sb = Infinity;
        let r = 0;
        let g = 0;
        let b = 0;
        for (const c of members) {
          sh += H[c];
          sb = Math.min(sb, B[c]);
          r += RGB[c * 3];
          g += RGB[c * 3 + 1];
          b += RGB[c * 3 + 2];
        }
        const k = members.length;
        for (const c of members) {
          H[c] = sh / k;
          if (grp.flat) B[c] = sb;
          RGB[c * 3] = r / k;
          RGB[c * 3 + 1] = g / k;
          RGB[c * 3 + 2] = b / k;
        }
      }
    }
    const ins = Math.min(0.35, fine * 0.08);
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const c = j * nx + i;
        const h = H[c];
        if (!h) continue;
        const b0 = B[c] - 0.6; // zemine biraz göm (eğimde boşluk kalmasın)
        const top = h - 0.12;
        const nb = (ii, jj) => (ii < 0 || jj < 0 || ii >= nx || jj >= nz ? 0 : H[jj * nx + ii]);
        // içeri çekme sadece dış kenarlarda (komşu aynı boydaysa aralık kalmasın)
        const xa = x0 + i * fine + (nb(i - 1, j) >= h - 0.01 ? 0 : ins);
        const xb = x0 + (i + 1) * fine - (nb(i + 1, j) >= h - 0.01 ? 0 : ins);
        const za = z0 + j * fine + (nb(i, j - 1) >= h - 0.01 ? 0 : ins);
        const zb = z0 + (j + 1) * fine - (nb(i, j + 1) >= h - 0.01 ? 0 : ins);
        const r = RGB[c * 3];
        const g = RGB[c * 3 + 1];
        const b = RGB[c * 3 + 2];
        // duvar rengi: bu karenin duvarları; yoksa çatının biraz koyusu
        let wr = r * 0.85;
        let wg = g * 0.85;
        let wb = b * 0.85;
        if (wall[c * 4] > 1) {
          wr = wall[c * 4 + 1] / wall[c * 4];
          wg = wall[c * 4 + 2] / wall[c * 4];
          wb = wall[c * 4 + 3] / wall[c * 4];
        }
        quad(xa, top, za, xa, top, zb, xb, top, zb, xb, top, za, r, g, b, 1, gi);
        // yan yüzler: komşu sütun en az bu kadar yüksekse görünmez → çizilmez
        if (nb(i, j - 1) < h - 0.01) quad(xa, b0, za, xa, top, za, xb, top, za, xb, b0, za, wr, wg, wb, 0.78, gi); // -z
        if (nb(i, j + 1) < h - 0.01) quad(xb, b0, zb, xb, top, zb, xa, top, zb, xa, b0, zb, wr, wg, wb, 0.9, gi); // +z
        if (nb(i - 1, j) < h - 0.01) quad(xa, b0, zb, xa, top, zb, xa, top, za, xa, b0, za, wr, wg, wb, 0.7, gi); // -x
        if (nb(i + 1, j) < h - 0.01) quad(xb, b0, za, xb, top, za, xb, top, zb, xb, b0, zb, wr, wg, wb, 0.95, gi); // +x
      }
    }
  }
  function deposit(c, bi, a, y, r, g, b) {
    const k = c * STRIDE + bi * 5;
    buf[k] += a;
    buf[k + 1] += a * y;
    buf[k + 2] += a * r;
    buf[k + 3] += a * g;
    buf[k + 4] += a * b;
  }

  let mesh = null;
  const uni = { uCov: { value: covTex }, uNight: { value: 0 } };
  function finish() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(P.slice(0, nV * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(C.slice(0, nV * 3), 3, true));
    geo.setAttribute('aGrp', new THREE.BufferAttribute(A.slice(0, nV), 1));
    P = null;
    C = null;
    A = null;
    buf = new Float32Array(0);
    minY = new Float32Array(0);
    wall = new Float32Array(0);
    geo.computeBoundingSphere();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, flatShading: true });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uni);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aGrp;\nuniform sampler2D uCov;\nvarying vec3 vPW;')
        .replace(
          '#include <fog_vertex>',
          `#include <fog_vertex>
          vPW = (modelMatrix * vec4(transformed, 1.0)).xyz;
          if (texelFetch(uCov, ivec2(int(mod(aGrp, 256.0)), int(aGrp / 256.0)), 0).r > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`,
        );
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPW;\nuniform float uNight;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          {
            vec3 wn = normalize(cross(dFdx(vPW), dFdy(vPW)));
            if (abs(wn.y) < 0.5) {
              float al = abs(wn.x) > abs(wn.z) ? vPW.z : vPW.x;
              vec2 q = vec2(al / 2.8, vPW.y / 3.1);
              vec2 fw = fwidth(q);
              vec2 f = abs(fract(q) - 0.5);
              float wx = 1.0 - smoothstep(0.24 - fw.x, 0.24 + fw.x, f.x);
              float wy = 1.0 - smoothstep(0.2 - fw.y, 0.2 + fw.y, f.y);
              float fade = 1.0 - clamp(max(fw.x, fw.y) * 2.2 - 0.3, 0.0, 1.0);
              float win = wx * wy * fade;
              diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.42, 0.48, 0.58), win * 0.85);
              vec2 cid = floor(q);
              float on = step(0.58, fract(sin(dot(cid, vec2(12.9898, 78.233))) * 43758.5453));
              totalEmissiveRadiance += vec3(1.0, 0.74, 0.42) * (win * on * uNight * 0.9);
            }
          }`,
        );
    };
    mat.customProgramCacheKey = () => 'farProxy-v1';
    mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'far_proxy';
    mesh.matrixAutoUpdate = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false; // tek parça, sınır küresi şehri kapsar
    mesh.userData.noEvict = true;
    mesh.userData.noMerge = true;
    return mesh;
  }

  // dışarıya: adım adım kurulum
  let gi = 0;
  let cur = null;
  const api = {
    get mesh() {
      return mesh;
    },
    groups: G,
    // budgetMs boyunca çalışır; bitince true
    step(budgetMs) {
      const t0 = performance.now();
      while (gi < G) {
        if (!cur) {
          try {
            cur = doGroup(groups[gi], gi);
          } catch {
            cur = null;
            gi += 1;
            continue;
          }
        }
        let r;
        try {
          r = cur.next();
        } catch (err) {
          console.warn('[uzak şehir] parça atlandı:', err);
          r = { done: true };
        }
        if (r.done) {
          cur = null;
          gi += 1;
        }
        if (performance.now() - t0 > budgetMs) return false;
      }
      if (!mesh) finish();
      return true;
    },
    // gerçek parçası tam çizilen grupları gizle (on[i] = true → gizli)
    setHidden(i, hide) {
      const v = hide ? 255 : 0;
      if (cov[i] !== v) {
        cov[i] = v;
        covTex.needsUpdate = true;
      }
    },
    setNight(k) {
      uni.uNight.value = k;
    },
    stats: () => ({ tris: nV / 3, groups: G, built: gi }),
    dispose() {
      if (mesh) {
        mesh.geometry.dispose();
        mesh.material.dispose();
        mesh.removeFromParent();
      }
      covTex.dispose();
    },
  };
  return api;
}

function isIdentity(m) {
  const e = m.elements;
  return e[0] === 1 && e[5] === 1 && e[10] === 1 && e[15] === 1 && !e[12] && !e[13] && !e[14] && !e[1] && !e[2] && !e[4] && !e[6] && !e[8] && !e[9];
}
function inTri(px, pz, ax, az, bx, bz, cx, cz) {
  const d1 = (px - bx) * (az - bz) - (ax - bx) * (pz - bz);
  const d2 = (px - cx) * (bz - cz) - (bx - cx) * (pz - cz);
  const d3 = (px - ax) * (cz - az) - (cx - ax) * (pz - az);
  const neg = d1 < 0 || d2 < 0 || d3 < 0;
  const pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}
// (ax,ay,az) noktasından geçen, normali n olan düzlemin (px,pz)'deki yüksekliği
function planeY(px, pz, ax, ay, az, nx, ny, nz) {
  if (Math.abs(ny) < 1e-6) return ay;
  return ay - (nx * (px - ax) + nz * (pz - az)) / ny;
}
