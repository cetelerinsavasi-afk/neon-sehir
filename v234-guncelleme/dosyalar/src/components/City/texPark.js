// =============================================================================
// v233 — DOKU PARK ALANI (uzaktaki tabela / cephe dokuları bellekte sıkıştırılmış bekler)
//
// Şehirdeki tabelalar, cepheler, yazılar tuvalle (canvas) çiziliyor: ~640 tuval, ~106 MB (ölçüldü). Bir
// kez çizildikten sonra oyun boyunca bellekte duruyorlardı (telefonda çoğu ekran kartı tarafında).
//
// Burada SADECE birleşik şehir / dış dünya parçalarının kullandığı (başka hiçbir şeyin kullanmadığı,
// sonradan değişmeyen) dokular ele alınır:
//  • kullanan bütün parçalar uzakta ve ekran kartından bırakılmışsa doku PNG olarak sıkıştırılır
//    (yazı / tabela PNG'de çok küçülür), tuval bırakılır, yerine dokunun ortalama renginde 1×1 piksel konur;
//  • parça yeniden görünmeden ÖNCE doku açılır (cull bekler; o sırada uzak şehir silüeti yerini tutar);
//  • beklenmedik bir yerden kullanılırsa (ör. sonradan kurulan bir mekân içi aynı tabelayı kullanırsa)
//    ekran kartına yüklendiği an fark edilir ve hemen açılır (en çok bir-iki kare ortalama renk).
//
// Kayıt modül düzeyindedir: dokular (kit.js önbelleği) motorlar arasında ortaktır; soygun videosu /
// fotoğraf motoru da park edilmiş dokuyu açabilir (warmAll). Acil kapatma: localStorage 'neon.noTexPark'='1'.
// =============================================================================

const parked = new Set(); // park edilmiş dokular
const PK = '__neonPark';

function avgColor(canvas) {
  try {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    const g = c.getContext('2d');
    g.drawImage(canvas, 0, 0, 1, 1);
    return c;
  } catch {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    return c;
  }
}
const toBlob = (c) => new Promise((res) => {
  try {
    c.toBlob((b) => res(b), 'image/png');
  } catch {
    res(null);
  }
});

export const isParked = (t) => Boolean(t?.userData?.[PK]?.blob);

// dokuyu aç (park edilmişse); bitince true
export function warmTex(t) {
  const pk = t?.userData?.[PK];
  if (!pk?.blob) return Promise.resolve(true);
  if (pk.warming) return pk.warming;
  pk.warming = (async () => {
    try {
      const bmp = await createImageBitmap(pk.blob);
      const c = document.createElement('canvas');
      c.width = pk.w;
      c.height = pk.h;
      c.getContext('2d').drawImage(bmp, 0, 0);
      bmp.close?.();
      if (!pk.blob) return true; // bu arada başka yerden açıldı
      t.image = c;
      pk.img = c;
      t.onUpdate = pk.onUpdate || null;
      t.needsUpdate = true;
      pk.ver = t.version;
      pk.blob = null;
      parked.delete(t);
      return true;
    } catch (err) {
      console.warn('[doku park] açılamadı:', err);
      return false;
    } finally {
      pk.warming = null;
    }
  })();
  return pk.warming;
}
export function warmAll() {
  return Promise.all([...parked].map((t) => warmTex(t)));
}
export const parkedCount = () => parked.size;

// dokuyu park et (çağıran: kullanan hiçbir parçanın görünmediğinden emin)
async function parkTex(t, isStillFree) {
  const c = t.image;
  if (!c?.getContext || !c.width || isParked(t)) return false;
  const pk = t.userData[PK] || (t.userData[PK] = {});
  if (pk.busy) return false;
  pk.busy = true;
  try {
    const v0 = t.version;
    const blob = await toBlob(c);
    // bu arada doku değiştiyse / kullanılmaya başlandıysa vazgeç
    if (!blob || t.version !== v0 || t.image !== c || !isStillFree()) return false;
    pk.blob = blob;
    pk.w = c.width;
    pk.h = c.height;
    pk.onUpdate = t.onUpdate || null;
    t.image = avgColor(c);
    // ekran kartına yüklendiyse (beklenmedik kullanım) hemen aç
    t.onUpdate = () => {
      if (isParked(t)) warmTex(t);
    };
    c.width = 0; // tuvalin belleği bırakılır
    c.height = 0;
    parked.add(t);
    return true;
  } catch {
    return false;
  } finally {
    pk.busy = false;
  }
}

const TEX_KEYS = ['map', 'emissiveMap', 'alphaMap', 'roughnessMap', 'metalnessMap', 'bumpMap', 'normalMap', 'aoMap'];
const texOf = (m) => TEX_KEYS.map((k) => m?.[k]).filter(Boolean);

// motor başına: hangi dokular park edilebilir, hangi parça hangilerini kullanıyor
// items: cull öğeleri (o: Mesh), isMergedItem(c): birleşik parça mı
export function createTexPark(scene, items, isMergedItem, renderer = null) {
  let off = false;
  try {
    off = localStorage.getItem('neon.noTexPark') === '1';
  } catch {
    off = false;
  }
  const users = new Map(); // doku → [öğe]
  const bad = new Set(); // birleşik olmayan bir şey de kullanıyor
  const bySource = new Map(); // aynı resmi (source) paylaşan dokular — paylaşılan resim park edilmez
  scene.traverse((o) => {
    const mats = [].concat(o.material || []);
    for (const m of mats) {
      for (const t of texOf(m)) {
        let ss = bySource.get(t.source);
        if (!ss) bySource.set(t.source, (ss = new Set()));
        ss.add(t);
        if (!t.image?.getContext || t.isRenderTargetTexture) {
          bad.add(t);
          continue;
        }
        if (!o.isMesh || !o.parent || !isMergedItem(o)) bad.add(t);
      }
    }
  });
  bySource.forEach((ss) => {
    if (ss.size > 1) ss.forEach((t) => bad.add(t));
  });
  for (const c of items) {
    if (!isMergedItem(c.o)) continue;
    const ts = [].concat(c.o.material || []).flatMap(texOf).filter((t) => !bad.has(t) && t.image?.getContext);
    if (!ts.length) continue;
    c.ptex = ts;
    ts.forEach((t) => {
      let u = users.get(t);
      if (!u) users.set(t, (u = []));
      u.push(c);
    });
  }
  const cands = [...users.keys()].filter((t) => t.image.width * t.image.height >= 64 * 64);
  const ver = new Map(cands.map((t) => [t, t.version]));
  const imgOf = new Map(cands.map((t) => [t, t.image])); // planlandığı andaki tuval
  let busy = 0;
  const st = { cands: cands.length, saved: 0 };

  const free = (t) => (users.get(t) || []).every((c) => (c.gone || c.cold) && !c.o.visible);
  // ekran kartında güncel kopyası var mı: varsa tuvale gerek yok (görüntü ekran kartından çizilir;
  // doku ancak yeniden yüklenmesi gerekirse PNG'den açılır)
  const onGpu = (t) => {
    if (!renderer) return false;
    try {
      const p = renderer.properties.get(t);
      return Boolean(p.__webglTexture) && p.__version === t.version;
    } catch {
      return false;
    }
  };
  const parkable = (t) => free(t) || onGpu(t);

  return {
    stats: () => {
      let neg = 0;
      let can = 0;
      let gpu = 0;
      for (const t of cands) {
        if (ver.get(t) === -1) neg += 1;
        else if (!isParked(t) && parkable(t)) can += 1;
        if (onGpu(t)) gpu += 1;
      }
      return { ...st, parked: parked.size, off, changed: neg, waiting: can, onGpu: gpu };
    },
    // cull'dan (≈0,2 sn) — uygunsa birkaç doku park edilir
    tick(paused) {
      if (off || paused) return;
      if (busy >= 4) return;
      for (const t of cands) {
        if (busy >= 4) break;
        if (isParked(t) || t.userData?.[PK]?.busy) continue;
        // resmi (tuvali) değiştirilen doku bir daha denenmez. Sürüm artışı tek başına değişiklik sayılmaz:
        // motorun kendisi ekran kartından boşaltırken de sürümü artırır (yeniden yüklensin diye).
        const pk0 = t.userData?.[PK];
        if (pk0?.img && pk0.img === t.image) imgOf.set(t, t.image); // kendi açtığımız tuval
        if (ver.get(t) !== -1 && t.image !== imgOf.get(t) && !isParked(t)) {
          ver.set(t, -1);
          continue;
        }
        if (ver.get(t) === -1 || !parkable(t)) continue;
        busy += 1;
        const size = t.image.width * t.image.height * 4;
        parkTex(t, () => parkable(t))
          .then((ok) => {
            if (ok) st.saved += size;
          })
          .finally(() => {
            busy -= 1;
          });
      }
    },
    // parça görünmeden önce: dokuları hazır mı (değilse açmaya başlar, false döner)
    ready(c) {
      if (!c.ptex) return true;
      let ok = true;
      for (const t of c.ptex) {
        if (isParked(t)) {
          ok = false;
          warmTex(t);
        }
      }
      return ok;
    },
    // (x, z) çevresindeki parçaların dokularını aç (fotoğraf)
    async ensureNear(x, z, R) {
      const list = [];
      for (const c of items) if (c.ptex && Math.hypot(c.x - x, c.z - z) < R + (c.r || 0)) c.ptex.forEach((t) => isParked(t) && list.push(t));
      await Promise.all(list.map((t) => warmTex(t)));
    },
  };
}
