// =============================================================================
// v227 — BÖLGE AKIŞI (bellek): uzaktaki şehir / dış dünya parçalarını bellekten bırak, yaklaşınca geri aç
//
// Şehir ve dış dünyanın sabit binaları, yolları, ağaçları "birleşik parçalar" hâlinde (32–96 m'lik
// kareler) durur. Ekran kartı tarafında uzak parçalar zaten bırakılıyordu (v157.1) ama telefonun normal
// belleğinde HEPSİ oyun boyunca duruyordu (~190 MB — telefonda "oyundan atma"nın büyük sebebi).
//
// Artık uzaktaki bir parça:
//   • SOĞUK: geometrisi sıkıştırılıp (gzip, ~4-5 kat küçük) bir Blob'a konur, ham dizileri bırakılır;
//     parça sahneden çıkarılır (çizilmez, ışın atılmaz).
//   • yaklaşınca SICAK: Blob açılır, aynı diziler geri gelir, parça yerine konur — görüntü birebir aynı
//     (kayıpsız sıkıştırma).
// Bu dosya three.js sahnesine dokunmaz: sadece bir geometriyi paketler / açar (test edilebilir).
// Okuma / yazma yok — tamamen cihazda.
// =============================================================================

// Tarayıcı destekliyor mu? (eski Android WebView / iOS < 16.4: hayır → akış kapalı, eskisi gibi)
export function streamSupported() {
  try {
    return typeof CompressionStream === 'function' && typeof DecompressionStream === 'function' && typeof Blob === 'function' && typeof Response === 'function' && Boolean(new CompressionStream('gzip'));
  } catch {
    return false;
  }
}

const CTORS = {
  Float32Array,
  Uint32Array,
  Uint16Array,
  Uint8Array,
  Int8Array,
  Int16Array,
  Int32Array,
  Uint8ClampedArray,
};
const pad4 = (n) => (n + 3) & ~3;

// Geometri paketlenebilir mi? (iç içe tampon / morf / paylaşılan geometri: hayır)
export function packable(geo) {
  if (!geo?.attributes?.position) return false;
  if (geo.userData?.shared || geo.userData?.noStream) return false;
  if (geo.morphAttributes && Object.keys(geo.morphAttributes).length) return false;
  for (const k of Object.keys(geo.attributes)) {
    const a = geo.attributes[k];
    if (!a || a.isInterleavedBufferAttribute || !a.array || !CTORS[a.array.constructor.name]) return false;
  }
  if (geo.index && (!geo.index.array || !CTORS[geo.index.array.constructor.name])) return false;
  return true;
}

// Geometrinin dizilerini tek bir bayt dizisine yerleştirir. Döner: { bytes, meta }
export function flatten(geo) {
  const parts = [];
  for (const name of Object.keys(geo.attributes)) {
    const a = geo.attributes[name];
    parts.push({ name, ctor: a.array.constructor.name, itemSize: a.itemSize, normalized: Boolean(a.normalized), arr: a.array });
  }
  if (geo.index) parts.push({ name: '__index', ctor: geo.index.array.constructor.name, itemSize: 1, normalized: false, arr: geo.index.array });
  let total = 0;
  const meta = parts.map((p) => {
    const m = { name: p.name, ctor: p.ctor, itemSize: p.itemSize, normalized: p.normalized, offset: total, length: p.arr.length };
    total = pad4(total + p.arr.byteLength);
    return m;
  });
  const bytes = new Uint8Array(total);
  parts.forEach((p, i) => bytes.set(new Uint8Array(p.arr.buffer, p.arr.byteOffset, p.arr.byteLength), meta[i].offset));
  return { bytes, meta };
}

// Bayt dizisinden tipli dizileri geri kurar (kopyasız: hepsi aynı tamponun görünümleri)
export function unflatten(buffer, meta) {
  return meta.map((m) => ({ ...m, array: new CTORS[m.ctor](buffer, m.offset, m.length) }));
}

// Sıkıştır → Blob (büyük veri tarayıcının ayrı deposuna gider; oyunun belleğinden çıkar)
export async function packGeometry(geo) {
  const { bytes, meta } = flatten(geo);
  const raw = bytes.byteLength;
  const blob = await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
  return { blob, meta, raw };
}

// Blob → tipli diziler
export async function unpackGeometry(pack) {
  const buf = await new Response(pack.blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  if (buf.byteLength < (pack.raw || 0)) throw new Error('chunk: eksik veri');
  return unflatten(buf, pack.meta);
}

// --- karar (saf işlevler: test edilir) ----------------------------------------------------------
// Bir parçanın SICAK tutulması gereken mesafe (m): görünür sınır + önden yükleme payı (hıza göre).
//   lim   : o parçanın görünür olduğu en uzak mesafe (görüş / LOD)
//   speed : oyuncunun yatay hızı (m/sn) — arabada / helikopterde ileriye daha erken açılır
export function hotRange(lim, speed) {
  const v = Math.max(0, Math.min(90, Number(speed) || 0));
  return lim + 150 + v * 7;
}
// Bu mesafenin ötesindeyse SOĞUTULABİLİR (sıcak sınırından en az 200 m dışarıda: sınırda gidip gelme olmaz)
export function coldRange(lim, speed) {
  return hotRange(lim, speed) + 200;
}
