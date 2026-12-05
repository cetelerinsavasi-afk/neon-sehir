// =============================================================================
// v238 — İYİMSER İŞLEM ALTYAPISI (borsadaki "bas → hemen değişsin" davranışının tüm oyuna açılmış hali)
//
// Sorun: oyunun çoğu düğmesi sunucu fonksiyonunu (callable) çağırıyor, sonra sonucun Firestore'dan geri
// gelmesini (1–4 sn) bekliyordu. O sürede düğme "…" kalıyor, değer değişmiyor, ikinci basış ya kilitli
// ya da "zaten yaptın" hatası veriyordu.
//
// Çözüm (iki parça):
//  1) KATMAN (overlay): bir işlem başlarken beklenen değişiklik (altın +2.500, mal −1, şüphe −5…) canlı
//     belgenin ÜSTÜNE yerel olarak uygulanır. Ekranlar katmanlı görüntüyü okur → anında değişir.
//     Sunucunun yazdığı değer belgeye gelince katman kendiliğinden düşer (beklenen değer görüldü ya da
//     işlem bittikten sonra yeni bir anlık görüntü geldi). Sunucu reddederse katman geri alınır.
//  2) SIRA (serial queue): oyuncunun bu altyapıdan geçen tüm işlemleri TEK SIRADA, basış sırasıyla
//     sunucuya gider. Örn. şüphe düşür → riskli sat: sunucu önce şüpheyi düşürür, sonra risk hesaplar.
//     Bir işlem hata verse de sıradaki çalışır (hata o işlemin sahibine döner).
//
// Sunucu her zaman son sözdür: katman sadece görüntüdür, hiçbir değer buradan yazılmaz.
// =============================================================================

const stores = new Map(); // key → { ops: [], subs: Set, base, baseAt }
let seq = 0;

function storeOf(key) {
  let st = stores.get(key);
  if (!st) {
    st = { ops: [], subs: new Set(), base: undefined, baseAt: 0 };
    stores.set(key, st);
  }
  return st;
}
const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
function setPath(o, p, v) {
  const ks = p.split('.');
  const root = { ...(o || {}) };
  let cur = root;
  for (let i = 0; i < ks.length - 1; i++) {
    const k = ks[i];
    cur[k] = cur[k] && typeof cur[k] === 'object' ? { ...cur[k] } : {};
    cur = cur[k];
  }
  cur[ks[ks.length - 1]] = typeof v === 'function' ? v(getPath(o, p)) : v;
  return root;
}
function applyOp(doc, p) {
  let out = doc;
  for (const [path, d] of Object.entries(p.add || {})) {
    const cur = Number(getPath(out, path)) || 0;
    let v = cur + d;
    if (p.min && p.min[path] != null) v = Math.max(p.min[path], v);
    if (p.max && p.max[path] != null) v = Math.min(p.max[path], v);
    out = setPath(out, path, v);
  }
  for (const [path, v] of Object.entries(p.set || {})) out = setPath(out, path, v);
  return out;
}

/** Katmanlı görüntü (base: Firestore'dan gelen gerçek belge). Katman yoksa base'in kendisi döner. */
export function overlayView(key, base) {
  const st = stores.get(key);
  if (!st || !st.ops.length) return base;
  let out = base || {};
  for (const op of st.ops) out = applyOp(out, op.p);
  return out;
}

/** v244: basış anındaki katmanlı değer (aynı karede art arda basışlarda bayat ekran değeri kullanılmasın). */
export function overlayNumber(key, path) {
  const st = stores.get(key);
  if (!st || st.base === undefined) return null;
  const v = Number(getPath(overlayView(key, st.base), path));
  return Number.isFinite(v) ? v : 0;
}

/** Firestore'dan yeni gerçek belge geldi: sunucunun yazdıkları görüldüyse katmanı düşür. */
export function overlayBase(key, base) {
  const st = storeOf(key); // gerçek belge her zaman bilinsin (beklenen değer hesabı için)
  st.base = base;
  st.baseAt = Date.now();
  if (!st.ops.length) return;
  // beklenen değer görüldü → bu işlem ve öncekiler gerçek belgeye yansımış
  let cut = -1;
  st.ops.forEach((op, i) => {
    const paths = Object.keys(op.expect || {});
    if (paths.length && paths.every((p) => Number(getPath(base, p) ?? 0) === op.expect[p])) cut = i;
  });
  const now = st.baseAt;
  const before = st.ops.length;
  st.ops = st.ops.filter((op, i) => i > cut && !(op.doneAt && now - op.doneAt > 30) && !(op.doneAt && now - op.doneAt > 8000));
  if (st.ops.length !== before) st.subs.forEach((f) => f());
}

/** Katman değişince (işlem eklendi / geri alındı) haber al. */
export function onOverlay(key, fn) {
  const st = storeOf(key);
  st.subs.add(fn);
  return () => st.subs.delete(fn);
}

function emitKey(key) {
  stores.get(key)?.subs.forEach((f) => f());
}

// --- sıra ---------------------------------------------------------------------------------
let chain = Promise.resolve();
let depth = 0;
export const queueDepth = () => depth;

/**
 * İyimser işlem.
 *   patches: [{ key: 'users/UID', add: { gold: 2500 }, min: { suspicion: 0 }, set: { 'x.y': 1 } }, …]
 *   run: () => Promise   (sunucu çağrısı; SIRAYLA çalışır)
 * Dönen söz sunucunun cevabıyla çözülür / reddedilir (hata durumunda katman geri alınır).
 */
export function optimistic(patches, run) {
  const id = ++seq;
  const ops = [];
  for (const p of patches || []) {
    if (!p?.key) continue;
    const st = storeOf(p.key);
    // beklenen sunucu değeri = şu anki katmanlı değer + bu işlemin farkı (sadece sınırsız toplamalarda)
    const cur = overlayView(p.key, st.base);
    const expect = {};
    for (const [path, d] of Object.entries(p.add || {})) {
      if (p.min?.[path] != null || p.max?.[path] != null) continue;
      if (st.base === undefined) continue;
      expect[path] = (Number(getPath(cur, path)) || 0) + d;
    }
    const op = { id, p, expect, doneAt: 0 };
    st.ops.push(op);
    ops.push([p.key, op]);
    emitKey(p.key);
  }
  depth++;
  const job = chain.then(() => run());
  // takılan bir çağrı sırayı sonsuza dek kilitlemesin: 20 sn sonra sıradaki işlem yine başlar
  const done = job.catch(() => {}).finally(() => {
    depth--;
  });
  chain = Promise.race([done, new Promise((r) => setTimeout(r, 20_000))]);
  return job.then(
    (res) => {
      const t = Date.now();
      ops.forEach(([, op]) => (op.doneAt = t));
      // güvenlik: belge 8 sn içinde gelmezse katman kendiliğinden düşer
      setTimeout(() => ops.forEach(([k, op]) => drop(k, op)), 8000);
      return res;
    },
    (err) => {
      ops.forEach(([k, op]) => drop(k, op));
      throw err;
    }
  );
}
function drop(key, op) {
  const st = stores.get(key);
  if (!st) return;
  const i = st.ops.indexOf(op);
  if (i < 0) return;
  st.ops.splice(i, 1);
  emitKey(key);
}

/** Katmansız, sadece sıraya giren işlem (sonucu sunucuya bağlı olanlar: riskli satış gibi). */
export function serial(run) {
  return optimistic([], run);
}
