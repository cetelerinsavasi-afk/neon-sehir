// =============================================================================
// v233 — UYUYAN NESNELER (matris uykusu)
//
// three.js her karede sahnedeki BÜTÜN nesnelerin konumunu (yerel + dünya matrisi) baştan hesaplar.
// Şehirde ~34.000 nesne var, 3 saniyede sadece ~50'si hareket ediyor (ölçüldü). Bu hesap tek başına
// kare başına 15-20 ms (masaüstü) — telefonda kare hızını en çok düşüren iş buydu.
//
// Burada:
//  1. Bir nesne STILL_MS boyunca hiç kıpırdamazsa (konum / dönüş / ölçek / elle yazılan matris /
//     çocuk sayısı aynı) "uyur": yerel matrisi bir daha hesaplanmaz (matrixAutoUpdate = false).
//  2. Kendisi ve bütün alt nesneleri uyuyan bir grup "budanır": three.js o grubun içine hiç girmez.
//     (Üstündeki bir nesne hareket ederse — ör. araba gövdesi — grup yine güncellenir: three.js
//     'force' ile iner, budanmış grup da bunu dinler.)
//  3. Uyuyan nesneler sürekli denetlenir: oyuncunun yakınındakiler HER KARE (çizimden hemen önce →
//     gecikme yok), uzaktakiler sırayla (~0,3 sn'de bir tur). Kıpırdayan / çocuğu eklenen nesne anında
//     uyanır, üstündeki budanmış gruplar açılır ve aynı karede doğru yerde çizilir.
//
// Görüntü birebir aynıdır (sadece gereksiz hesap yapılmaz). Acil kapatma: localStorage 'neon.noSleep'='1'.
// =============================================================================
import * as THREE from 'three';

const PROTO_UMW = THREE.Object3D.prototype.updateMatrixWorld;
// budanmış grubun güncellemesi: sadece üstünden zorlanırsa (üst nesne hareket etti) iner
function SLEEP_UMW(force) {
  if (force) PROTO_UMW.call(this, true);
}

const AWAKE = 0;
const ASLEEP = 1;
const K_TRS = 0; // konum / dönüş / ölçek (matrixAutoUpdate = true olanlar)
const K_MAT = 1; // matrisi elle yazılanlar (matrixAutoUpdate = false olanlar)
const SNAP = 17; // 16 matris (ya da 10 TRS) + çocuk sayısı

// uyuyabilecek tür mü (kamera, ışık, kemik… asla)
function sleepable(o) {
  if (o.isScene || o.isCamera || o.isLight || o.isBone || o.isSkinnedMesh || o.isLOD) return false;
  if (o.updateMatrixWorld !== PROTO_UMW && o.updateMatrixWorld !== SLEEP_UMW) return false; // kendi güncellemesi olan özel nesne
  if (o.userData?.noSleep) return false;
  return true;
}

export function createMatrixSleep(scene, { stillMs = 3000, budget = 2500, nearR = 60, now = () => performance.now() } = {}) {
  let cap = 4096;
  let objs = new Array(cap);
  let snap = new Float64Array(cap * SNAP);
  let still = new Float64Array(cap);
  let state = new Uint8Array(cap);
  let kind = new Uint8Array(cap);
  let n = 0;
  const free = [];
  const SID = new WeakMap(); // nesne → yuva
  let near = [];
  let nearAt = -1e9;
  let cursor = 0;
  const st = { woke: 0, slept: 0, pruned: 0 };

  function grow() {
    cap *= 2;
    const o2 = new Array(cap);
    for (let i = 0; i < n; i++) o2[i] = objs[i];
    objs = o2;
    const s2 = new Float64Array(cap * SNAP);
    s2.set(snap);
    snap = s2;
    const t2 = new Float64Array(cap);
    t2.set(still);
    still = t2;
    const a2 = new Uint8Array(cap);
    a2.set(state);
    state = a2;
    const k2 = new Uint8Array(cap);
    k2.set(kind);
    kind = k2;
  }
  function write(i, o) {
    const b = i * SNAP;
    if (kind[i] === K_TRS) {
      const p = o.position;
      const q = o.quaternion;
      const s = o.scale;
      snap[b] = p.x;
      snap[b + 1] = p.y;
      snap[b + 2] = p.z;
      snap[b + 3] = q.x;
      snap[b + 4] = q.y;
      snap[b + 5] = q.z;
      snap[b + 6] = q.w;
      snap[b + 7] = s.x;
      snap[b + 8] = s.y;
      snap[b + 9] = s.z;
    } else {
      const e = o.matrix.elements;
      for (let k = 0; k < 16; k++) snap[b + k] = e[k];
    }
    snap[b + 16] = o.children.length;
  }
  // kıpırdadı mı (son kayıttan beri)
  function changed(i, o) {
    const b = i * SNAP;
    if (snap[b + 16] !== o.children.length) return true;
    if (kind[i] === K_TRS) {
      const p = o.position;
      const q = o.quaternion;
      const s = o.scale;
      return snap[b] !== p.x || snap[b + 1] !== p.y || snap[b + 2] !== p.z || snap[b + 3] !== q.x || snap[b + 4] !== q.y || snap[b + 5] !== q.z || snap[b + 6] !== q.w || snap[b + 7] !== s.x || snap[b + 8] !== s.y || snap[b + 9] !== s.z;
    }
    const e = o.matrix.elements;
    for (let k = 0; k < 16; k++) if (snap[b + k] !== e[k]) return true;
    return false;
  }
  function add(o, t) {
    if (SID.has(o) || !sleepable(o)) return;
    let i;
    if (free.length) i = free.pop();
    else {
      if (n >= cap) grow();
      i = n++;
    }
    objs[i] = o;
    SID.set(o, i);
    state[i] = AWAKE;
    kind[i] = o.matrixAutoUpdate ? K_TRS : K_MAT;
    still[i] = t;
    write(i, o);
  }
  function drop(i) {
    const o = objs[i];
    if (o) {
      if (state[i] === ASLEEP && kind[i] === K_TRS) o.matrixAutoUpdate = true;
      if (Object.prototype.hasOwnProperty.call(o, 'updateMatrixWorld')) delete o.updateMatrixWorld;
      SID.delete(o);
    }
    objs[i] = null;
    state[i] = AWAKE;
    free.push(i);
  }
  // budanmış atalar açılır (three.js bu nesneye yeniden ulaşır)
  function unprune(o) {
    for (let p = o; p; p = p.parent) {
      if (Object.prototype.hasOwnProperty.call(p, 'updateMatrixWorld')) delete p.updateMatrixWorld;
    }
  }
  function wake(i, o, t) {
    if (state[i] === ASLEEP) {
      if (kind[i] === K_TRS) o.matrixAutoUpdate = true;
      st.woke += 1;
    }
    state[i] = AWAKE;
    still[i] = t;
    o.matrixWorldNeedsUpdate = true;
    unprune(o);
    write(i, o);
  }
  const inScene = (o) => {
    let p = o;
    while (p.parent) p = p.parent;
    return p === scene;
  };
  function check(i, t, deep = false) {
    const o = objs[i];
    if (!o) return;
    if (!o.parent || (deep && !inScene(o))) {
      drop(i); // sahneden çıktı (yeniden eklenirse tarama yeniden kaydeder)
      return;
    }
    if (changed(i, o) || (state[i] === ASLEEP && o.matrixWorldNeedsUpdate && kind[i] === K_MAT)) {
      wake(i, o, t);
      return;
    }
    if (state[i] === AWAKE && t - still[i] >= stillMs) {
      if (kind[i] === K_TRS) {
        o.updateMatrix(); // son hâli matrise yazılsın
        o.matrixAutoUpdate = false;
      }
      state[i] = ASLEEP;
      st.slept += 1;
    }
  }

  const api = {
    // yeni nesneleri kaydet (budanmış grupların içine girmez — onlar zaten kayıtlı)
    scan() {
      const t = now();
      const walk = (o) => {
        if (o !== scene) add(o, t);
        if (Object.prototype.hasOwnProperty.call(o, 'updateMatrixWorld')) return;
        const ch = o.children;
        for (let k = 0; k < ch.length; k++) walk(ch[k]);
      };
      walk(scene);
    },
    // çizimden HEMEN önce: yakındakiler her kare, uzaktakiler sırayla
    tick(px, pz) {
      const t = now();
      if (t - nearAt > 400) {
        nearAt = t;
        near = [];
        const r2 = nearR * nearR;
        // güncel dünya konumu (hareket eden bir oyuncunun / aracın üstündeki parçalar onunla birlikte gelir)
        for (let i = 0; i < n; i++) {
          const o = objs[i];
          if (!o) continue;
          const e = o.matrixWorld.elements;
          if ((e[12] - px) ** 2 + (e[14] - pz) ** 2 < r2) near.push(i);
        }
      }
      for (let k = 0; k < near.length; k++) check(near[k], t);
      const m = Math.min(budget, n);
      for (let k = 0; k < m; k++) {
        if (cursor >= n) cursor = 0;
        check(cursor++, t, true); // sırayla gezilenlerde: bağlı olduğu grup sahneden çıkmış mı
      }
    },
    // tamamen uyuyan alt ağaçları buda (≈ saniyede bir)
    prune() {
      const rec = (o) => {
        if (Object.prototype.hasOwnProperty.call(o, 'updateMatrixWorld')) return true; // zaten budanmış, değişmedi
        let all = o === scene ? false : SID.has(o) && state[SID.get(o)] === ASLEEP && !o.matrixWorldNeedsUpdate;
        const ch = o.children;
        const ok = new Array(ch.length);
        for (let k = 0; k < ch.length; k++) {
          ok[k] = rec(ch[k]);
          if (!ok[k]) all = false;
        }
        if (!all) {
          // bu düğüm budanamaz → tamamen uyuyan çocukları budanır
          for (let k = 0; k < ch.length; k++) {
            if (ok[k] && !Object.prototype.hasOwnProperty.call(ch[k], 'updateMatrixWorld')) {
              ch[k].updateMatrixWorld = SLEEP_UMW;
              st.pruned += 1;
            }
          }
        }
        return all;
      };
      rec(scene);
    },
    wakeAll() {
      const t = now();
      for (let i = 0; i < n; i++) if (objs[i]) wake(i, objs[i], t);
    },
    stats() {
      let asleep = 0;
      let live = 0;
      for (let i = 0; i < n; i++) {
        if (!objs[i]) continue;
        live += 1;
        if (state[i] === ASLEEP) asleep += 1;
      }
      return { objs: live, asleep, near: near.length, ...st };
    },
    dispose() {
      for (let i = 0; i < n; i++) if (objs[i]) drop(i);
      n = 0;
    },
  };
  return api;
}
