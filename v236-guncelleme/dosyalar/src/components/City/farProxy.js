// =============================================================================
// v232 → v234 — UZAK ŞEHİR KATMANI (binaların KENDİ modelinin sadeleştirilmiş hâli)
//
// Telefonda gerçek binalar (birleşik parçalar) sadece ~100 m'ye kadar çizilir; ötesi sisle kapanıyordu.
// v232'de uzak binalar kutu bloklarına çevriliyordu — stadyum gibi yuvarlak / özel binalar "küp küp"
// görünüyor, oyunun havasına uymuyordu.
//
// v234: uzak görünüm binanın KENDİ modelinden çıkarılır, kutuya çevrilmez:
//  • aynı üçgenler, aynı yerde (stadyum yuvarlak, belediyenin kulesi, çatılar… birebir aynı şekil),
//  • sadece uzaktan seçilemeyen küçük parçalar atılır (tabela yazısı, korkuluk, lamba, eşya, vida…),
//    yer seviyesindeki yüzeyler (yol, kaldırım, döşeme) atılır (zemin zaten var),
//  • renk: parçanın gerçek rengi (dokusu varsa dokunun ortalama rengi), ışık gerçek binalarla aynı,
//  • pencere deseni SADECE gerçekten pencereli cephe dokusu olan duvarlarda (gece bir kısmı yanar).
// Bölge bölge (128 m) ayrı parçalar: kamera dışındakiler ve gerçek binası tam çizilenler hiç çizilmez.
//
// GÖRÜNÜRLÜK: her parça, ait olduğu GERÇEK parça ekranda tam çiziliyorsa gizlenir (küçük bir doku
// üzerinden, ekran kartında). Gerçek parça uzakta, ekran kartından bırakılmış, bellekte sıkıştırılmış ya da
// henüz yükleniyorsa sadeleştirilmiş hâli yerini tutar → bina "yok olmaz", birden belirmez.
//
// Firestore / RTDB ile hiçbir ilgisi yok; tamamen telefonun içinde. Oyuncu verisine dokunmaz.
// =============================================================================
import * as THREE from 'three';

const MIN_AREA = 0.6; // m² — bundan küçük üçgenler uzaktan seçilmez (atılır)
const MIN_AREA_BIG = 0.25; // büyük binalarda (yüksek) biraz daha ayrıntı kalır
const GROUND_SKIP = 0.6; // grubun zemininden bu kadar yükseğe kadar yukarı bakan yüzeyler (yol, döşeme) atılır
const TILE = 128; // parça boyu (m): kamera dışı / tamamen gerçeği çizilen parça hiç çizilmez

const texAvg = new Map();
// dokunun ortalama rengi (doğrusal). v235: yarıya yarıya küçültülür (her adım 2×2'nin tam ortalaması) — eskiden
// tek seferde 8×8'e küçültülüyordu: tarayıcı birkaç noktadan örnekleyip pencere çerçevesine / çizgiye denk
// geliyor, renk griye ya da koyuya kayıyordu (şeftali bina gri, cam kule siyah görünüyordu)
function avgTex(map) {
  const src = map?.source;
  if (!src) return null;
  if (texAvg.has(src)) return texAvg.get(src);
  let out = null;
  try {
    const img = map.image;
    let w = img?.width || img?.videoWidth || 0;
    let h = img?.height || img?.videoHeight || 0;
    if (w && h && typeof document !== 'undefined') {
      let cur = img;
      // önce en çok 256'ya (tek adım, tam bölünür değilse de çok az fark), sonra yarıya yarıya 4'e kadar
      const fit = Math.min(1, 256 / Math.max(w, h));
      if (fit < 1) {
        const c0 = document.createElement('canvas');
        c0.width = Math.max(1, Math.round(w * fit));
        c0.height = Math.max(1, Math.round(h * fit));
        const g0 = c0.getContext('2d');
        g0.imageSmoothingQuality = 'high';
        g0.drawImage(cur, 0, 0, c0.width, c0.height);
        cur = c0;
        w = c0.width;
        h = c0.height;
      }
      while (w > 4 || h > 4) {
        const nw = Math.max(1, w >> 1);
        const nh = Math.max(1, h >> 1);
        const c1 = document.createElement('canvas');
        c1.width = nw;
        c1.height = nh;
        const g1 = c1.getContext('2d');
        g1.imageSmoothingQuality = 'high';
        g1.drawImage(cur, 0, 0, w, h, 0, 0, nw, nh);
        cur = c1;
        w = nw;
        h = nh;
      }
      const d = cur.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
      let r = 0;
      let gg = 0;
      let b = 0;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) {
        const a = d[i + 3] / 255;
        if (a < 0.15) continue;
        r += d[i] / a;
        gg += d[i + 1] / a;
        b += d[i + 2] / a;
        n += 1;
      }
      if (n) {
        const col = new THREE.Color().setRGB(Math.min(1, r / n / 255), Math.min(1, gg / n / 255), Math.min(1, b / n / 255), THREE.SRGBColorSpace);
        out = [col.r, col.g, col.b];
      }
    }
  } catch {
    out = null;
  }
  texAvg.set(src, out);
  return out;
}

// malzemenin (doğrusal) taban rengi + pencereli cephe mi; 'skip' → çizilmez (cam, ışık, gizli)
function matInfo(m) {
  if (!m || m.visible === false) return null;
  if (m.transparent && (m.opacity < 0.5 || m.depthWrite === false)) return null; // cam, ışık hüzmesi, parlama
  if (m.blending !== THREE.NormalBlending) return null; // ışık ekleyen parlama / gölge lekesi
  if (m.alphaMap || (m.map && m.alphaTest > 0)) return null; // kesik desenli (yaprak, tel örgü): düz renkte kare olur
  if (m.isShaderMaterial || m.isPointsMaterial || m.isLineBasicMaterial || m.isSpriteMaterial) return null;
  const c = m.color ? [m.color.r, m.color.g, m.color.b] : [0.7, 0.7, 0.7];
  if (m.map) {
    const a = avgTex(m.map);
    if (a) {
      c[0] *= a[0];
      c[1] *= a[1];
      c[2] *= a[2];
    }
  }
  // ışıyan (neon / tabela) malzeme: kendi ışık rengi
  let glow = 0;
  if (m.emissive && !m.emissiveMap) {
    const e = m.emissive.r + m.emissive.g + m.emissive.b;
    if (e > 0.05 && (m.emissiveIntensity ?? 1) > 0.3) glow = 1;
    if (c[0] + c[1] + c[2] < 0.05) {
      c[0] = m.emissive.r;
      c[1] = m.emissive.g;
      c[2] = m.emissive.b;
    }
  }
  if (m.isMeshBasicMaterial && !m.map) glow = 1; // ışık almayan düz renk (neon şerit)
  // pencereli cephe dokusu (kit.facadeMat: doku + gece ışık haritası)
  const win = Boolean(m.emissiveMap && m.map) || Boolean(m.userData?.facade);
  // v235: gündüz de kendi ışığı olan cephe (cam kuleler: ışık haritası × şiddet) — taban rengin katı olarak
  let em = 0;
  if (m.emissiveMap && m.emissive && !glow) {
    const a = avgTex(m.emissiveMap);
    const k = m.emissiveIntensity ?? 1;
    if (a) {
      const le = (a[0] * m.emissive.r + a[1] * m.emissive.g + a[2] * m.emissive.b) * k;
      const lc = c[0] + c[1] + c[2];
      if (lc > 0.01) em = Math.min(3, le / lc);
    }
  }
  return { c, win, glow, em };
}
const normK = (arr, normalized) => {
  if (!normalized) return 1;
  if (arr instanceof Uint16Array) return 1 / 65535;
  if (arr instanceof Uint8Array) return 1 / 255;
  if (arr instanceof Int16Array) return 1 / 32767;
  if (arr instanceof Int8Array) return 1 / 127;
  return 1;
};
function isIdentity(m) {
  const e = m.elements;
  return e[0] === 1 && e[5] === 1 && e[10] === 1 && e[15] === 1 && !e[12] && !e[13] && !e[14] && !e[1] && !e[2] && !e[4] && !e[6] && !e[8] && !e[9];
}

// groups: [{ items: [...], meshes: [Mesh], cx, cz, half }]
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

  // parça (128 m) başına çıktı
  const tiles = new Map(); // anahtar → { P, C, A, F, n, groups:Set }
  const tileOf = new Array(G); // grup → parça
  function tileFor(gi) {
    const g = groups[gi];
    const key = `${Math.floor(g.cx / TILE)},${Math.floor(g.cz / TILE)}`;
    let t = tiles.get(key);
    if (!t) tiles.set(key, (t = { key, P: new Float32Array(1 << 14), C: new Uint8Array(1 << 14), F: new Uint8Array(1 << 12), A: new Uint16Array(1 << 12), n: 0, groups: new Set(), hidden: 0, mesh: null }));
    t.groups.add(gi);
    tileOf[gi] = t;
    return t;
  }
  function grow(t) {
    const p2 = new Float32Array(t.P.length * 2);
    p2.set(t.P);
    t.P = p2;
    const c2 = new Uint8Array(t.C.length * 2);
    c2.set(t.C);
    t.C = c2;
    const f2 = new Uint8Array(t.F.length * 2);
    f2.set(t.F);
    t.F = f2;
    const a2 = new Uint16Array(t.A.length * 2);
    a2.set(t.A);
    t.A = a2;
  }
  const lin2b = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  let tris = 0;
  function tri(t, ax, ay, az, bx, by, bz, cx, cy, cz, r, g, b, flag, gi) {
    while ((t.n + 3) * 3 > t.P.length) grow(t);
    const o = t.n * 3;
    t.P[o] = ax;
    t.P[o + 1] = ay;
    t.P[o + 2] = az;
    t.P[o + 3] = bx;
    t.P[o + 4] = by;
    t.P[o + 5] = bz;
    t.P[o + 6] = cx;
    t.P[o + 7] = cy;
    t.P[o + 8] = cz;
    const rr = lin2b(r);
    const gg = lin2b(g);
    const bb = lin2b(b);
    for (let k = 0; k < 3; k++) {
      t.C[o + k * 3] = rr;
      t.C[o + k * 3 + 1] = gg;
      t.C[o + k * 3 + 2] = bb;
      t.F[t.n + k] = flag;
      t.A[t.n + k] = gi;
    }
    t.n += 3;
    tris += 1;
  }

  const tA = new THREE.Vector3();
  const tB = new THREE.Vector3();
  const tC = new THREE.Vector3();
  // bir grubu işleyen üretici: her ~15.000 üçgende bir durur (iş karelere yayılsın)
  function* doGroup(grp, gi) {
    const t = tileFor(gi);
    // grubun zemini ve yüksekliği (yol / döşeme ayıklama, büyük bina ayrıntı eşiği)
    let gy0 = Infinity;
    let gy1 = -Infinity;
    for (const m of grp.meshes) {
      const g = m.geometry;
      if (!g?.attributes?.position?.count) continue;
      if (!g.boundingBox) g.computeBoundingBox();
      const bb = g.boundingBox;
      if (m.matrixWorld && !isIdentity(m.matrixWorld)) {
        tA.copy(bb.min).applyMatrix4(m.matrixWorld);
        tB.copy(bb.max).applyMatrix4(m.matrixWorld);
        gy0 = Math.min(gy0, tA.y, tB.y);
        gy1 = Math.max(gy1, tA.y, tB.y);
      } else {
        gy0 = Math.min(gy0, bb.min.y);
        gy1 = Math.max(gy1, bb.max.y);
      }
    }
    if (!Number.isFinite(gy0)) return;
    const minA = gy1 - gy0 > 14 ? MIN_AREA_BIG : MIN_AREA;
    const minLen2 = minA * 4; // çapraz çarpım uzunluğunun karesi (alan·2)²
    let work = 0;
    for (const m of grp.meshes) {
      const g = m.geometry;
      const pa = g?.attributes?.position;
      if (!pa || !pa.count || pa.isInterleavedBufferAttribute) continue;
      if (m.userData?.farSkip) continue;
      const keepAll = Boolean(m.userData?.farKeep); // uzak görünüm için hazırlanmış sade model (ör. tribün koltukları)
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const info = matInfo(mats[0]);
      if (!info) continue;
      const base = info.c;
      // bayraklar: 1 pencere, 2 ışıyan; 4'ün katları = kendi ışığı (taban rengin em katı, 0.05 adımla)
      const flag = (info.win ? 1 : 0) | (info.glow ? 2 : 0) | (Math.min(60, Math.round((info.em || 0) * 20)) << 2);
      const ca = mats[0]?.vertexColors ? g.attributes.color : null;
      const cArr = ca && !ca.isInterleavedBufferAttribute ? ca.array : null;
      const cK = cArr ? normK(cArr, ca.normalized) : 1;
      const cS = ca?.itemSize || 3;
      const mc = mats[0].color || { r: 1, g: 1, b: 1 };
      const pos = pa.array;
      const idx = g.index ? g.index.array : null;
      const nTri = idx ? (g.index.count / 3) | 0 : (pa.count / 3) | 0;
      const mw = m.matrixWorld && !isIdentity(m.matrixWorld) ? m.matrixWorld : null;
      for (let q = 0; q < nTri; q++) {
        const i0 = idx ? idx[q * 3] : q * 3;
        const i1 = idx ? idx[q * 3 + 1] : q * 3 + 1;
        const i2 = idx ? idx[q * 3 + 2] : q * 3 + 2;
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
          tA.set(ax, ay, az).applyMatrix4(mw);
          tB.set(bx, by, bz).applyMatrix4(mw);
          tC.set(cx, cy, cz).applyMatrix4(mw);
          ax = tA.x;
          ay = tA.y;
          az = tA.z;
          bx = tB.x;
          by = tB.y;
          bz = tB.z;
          cx = tC.x;
          cy = tC.y;
          cz = tC.z;
        }
        const ux = bx - ax;
        const uy = by - ay;
        const uz = bz - az;
        const vx = cx - ax;
        const vy = cy - ay;
        const vz = cz - az;
        const nx = uy * vz - uz * vy;
        const ny = uz * vx - ux * vz;
        const nz = ux * vy - uy * vx;
        const len2 = nx * nx + ny * ny + nz * nz;
        if (len2 < minLen2 && !keepAll) continue; // küçük parça
        // yer seviyesindeki yukarı bakan yüzey (kaldırım, döşeme): zemin zaten var. Büyükleri (saha, meydan)
        // kalır, zeminle çakışmasın diye 10 cm yukarıda çizilir
        let lift = 0;
        if (ny > 0 && ny * ny > len2 * 0.8 && Math.max(ay, by, cy) < gy0 + GROUND_SKIP) {
          if (len2 < 1600) continue; // < 20 m²
          lift = 0.1;
        }
        // aşağı bakan yüzeyler (taban, saçak altı) uzaktan görünmez
        if (ny < 0 && ny * ny > len2 * 0.8) continue;
        let r = base[0];
        let gg = base[1];
        let bb = base[2];
        if (cArr) {
          r = ((cArr[i0 * cS] + cArr[i1 * cS] + cArr[i2 * cS]) / 3) * cK * mc.r;
          gg = ((cArr[i0 * cS + 1] + cArr[i1 * cS + 1] + cArr[i2 * cS + 1]) / 3) * cK * mc.g;
          bb = ((cArr[i0 * cS + 2] + cArr[i1 * cS + 2] + cArr[i2 * cS + 2]) / 3) * cK * mc.b;
        }
        tri(t, ax, ay + lift, az, bx, by + lift, bz, cx, cy + lift, cz, r, gg, bb, flag, gi);
        if (++work >= 15000) {
          work = 0;
          yield;
        }
      }
    }
  }

  let root = null;
  const uni = { uCov: { value: covTex }, uNight: { value: 0 } };
  function finish() {
    // iki yüz de: oyunun birçok parçası (stadyum duvarı gibi) iki yüzü çizilen malzemeyle, üçgenleri içe dönük
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, flatShading: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uni);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aGrp;\nattribute float aFlag;\nuniform sampler2D uCov;\nvarying vec3 vPW;\nvarying float vFlag;')
        .replace(
          '#include <fog_vertex>',
          `#include <fog_vertex>
          vPW = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vFlag = aFlag;
          if (texelFetch(uCov, ivec2(int(mod(aGrp, 256.0)), int(aGrp / 256.0)), 0).r > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`,
        );
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPW;\nvarying float vFlag;\nuniform float uNight;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 selfEm = vec3(0.0);
          {
            float fl = floor(vFlag + 0.5);
            float emK = floor(fl / 4.0);
            fl -= emK * 4.0;
            selfEm = diffuseColor.rgb * (emK * 0.05);
            // ışıyan parça (neon, tabela): gece kendi rengiyle parlar
            if (fl >= 2.0) {
              totalEmissiveRadiance += diffuseColor.rgb * (0.35 + 0.65 * uNight);
              fl -= 2.0;
            }
            // pencereli cephe: pencere deseni (sadece bu duvarlarda), gece bir kısmı yanar
            if (fl >= 1.0) {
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
                // v235: ortalama renk pencereleri zaten içeriyor → duvar biraz açılır, pencere koyulaşır (ortalama korunur)
                diffuseColor.rgb *= mix(vec3(1.07), vec3(0.7, 0.74, 0.82), win);
                vec2 cid = floor(q);
                float on = step(0.58, fract(sin(dot(cid, vec2(12.9898, 78.233))) * 43758.5453));
                totalEmissiveRadiance += vec3(1.0, 0.74, 0.42) * (win * on * uNight * 0.9);
              }
            }
            totalEmissiveRadiance += selfEm;
          }`,
        );
    };
    mat.customProgramCacheKey = () => 'farProxy-v4';
    root = new THREE.Group();
    root.name = 'far_proxy';
    root.matrixAutoUpdate = false;
    root.userData.noEvict = true;
    root.userData.noMerge = true;
    tiles.forEach((t) => {
      if (!t.n) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(t.P.slice(0, t.n * 3), 3));
      geo.setAttribute('color', new THREE.BufferAttribute(t.C.slice(0, t.n * 3), 3, true));
      geo.setAttribute('aGrp', new THREE.BufferAttribute(t.A.slice(0, t.n), 1));
      geo.setAttribute('aFlag', new THREE.BufferAttribute(t.F.slice(0, t.n), 1));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = `far_proxy_${t.key}`;
      mesh.matrixAutoUpdate = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.userData.noEvict = true;
      mesh.userData.noMerge = true;
      t.mesh = mesh;
      t.P = null;
      t.C = null;
      t.A = null;
      t.F = null;
      root.add(mesh);
    });
    root.updateMatrixWorld(true);
    return root;
  }

  // dışarıya: adım adım kurulum
  let gi = 0;
  let cur = null;
  const api = {
    get mesh() {
      return root;
    },
    groups: G,
    // budgetMs boyunca çalışır; bitince true
    step(budgetMs) {
      const t0 = performance.now();
      while (gi < G) {
        if (!cur) cur = doGroup(groups[gi], gi);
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
      if (!root) finish();
      return true;
    },
    // gerçek parçası tam çizilen grup gizlenir; bir parçadaki bütün gruplar gizliyse parça hiç çizilmez
    setHidden(i, hide) {
      const v = hide ? 255 : 0;
      if (cov[i] === v) return;
      cov[i] = v;
      covTex.needsUpdate = true;
      const t = tileOf[i];
      if (!t) return;
      t.hidden += hide ? 1 : -1;
      if (t.mesh) t.mesh.visible = t.hidden < t.groups.size;
    },
    setNight(k) {
      uni.uNight.value = k;
    },
    stats: () => ({ tris, groups: G, built: gi, tiles: tiles.size }),
    dispose() {
      if (root) {
        let mat = null;
        root.traverse((o) => {
          if (o.isMesh) {
            o.geometry.dispose();
            mat = o.material;
          }
        });
        mat?.dispose();
        root.removeFromParent();
      }
      covTex.dispose();
    },
  };
  return api;
}
