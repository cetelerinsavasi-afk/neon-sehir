// =============================================================================
// v232 — İNDEKSLİ YUVARLAK KUTU
//
// three.js'in RoundedBoxGeometry'si köşeleri paylaşmaz (indekssiz): 2 parçalı bir yuvarlak kutu
// 900 köşe tutar, aynı şeklin indeksli hâli 216. Şehirde park etmiş arabalar ve mekân eşyaları
// bu kutulardan ~2.700 tane kullanıyordu → birleşik şehir geometrisinin ~%37'si (≈2,5 milyon köşe)
// sadece bunlardı. Burada aynı kutu üretilir, sonra her köşenin TEK kopyası tutulup indeks geri
// konur. Görüntü birebir aynı (köşe konumları / normaller / uv'ler aynı sayılar), bellek ~4 kat az.
//
// Neden birebir aynı: RoundedBoxGeometry her köşeyi sadece (asıl kutudaki konumu, ait olduğu yüz)
// ile hesaplar. Asıl kutuda (BoxGeometry) her köşe tek bir yüze aittir → indekssiz hâldeki bütün
// kopyaları aynı sonucu alır. Kopyalardan birini almak yeterli.
// =============================================================================
import { BoxGeometry, BufferAttribute } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const maps = new Map(); // parça sayısı → { index, first }

function indexMap(s) {
  let m = maps.get(s);
  if (m) return m;
  const box = new BoxGeometry(1, 1, 1, s, s, s);
  const src = box.index.array;
  const n = box.attributes.position.count;
  const first = new Int32Array(n).fill(-1);
  for (let k = 0; k < src.length; k++) if (first[src[k]] < 0) first[src[k]] = k;
  m = { index: n > 65535 ? Uint32Array.from(src) : Uint16Array.from(src), first, n };
  box.dispose();
  maps.set(s, m);
  return m;
}

// new RoundedBoxGeometry(w, h, d, segments, radius) ile aynı imza / aynı nesne türü
export function roundedBoxGeo(w = 1, h = 1, d = 1, segments = 2, radius = 0.1) {
  const g = new RoundedBoxGeometry(w, h, d, segments, radius);
  if (g.index) return g; // tek parçalı: zaten düz kutu (indeksli)
  const s = segments * 2 + 1;
  const m = indexMap(s);
  const pos = g.attributes.position;
  if (!pos || pos.count !== m.index.length) return g; // beklenmeyen yapı: dokunma
  for (const name of Object.keys(g.attributes)) {
    const a = g.attributes[name];
    const k = a.itemSize;
    const src = a.array;
    const out = new src.constructor(m.n * k);
    for (let v = 0; v < m.n; v++) {
      const f = m.first[v];
      if (f < 0) continue;
      for (let c = 0; c < k; c++) out[v * k + c] = src[f * k + c];
    }
    g.setAttribute(name, new BufferAttribute(out, k, a.normalized));
  }
  g.setIndex(new BufferAttribute(m.index.slice(), 1));
  return g;
}
