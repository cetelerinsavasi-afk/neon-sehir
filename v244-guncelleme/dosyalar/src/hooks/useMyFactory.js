import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { collection, doc, getCountFromServer, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { sharedSubscribe, sharedSnap } from '../lib/sharedLive';

/**
 * useMyFactory — giriş yapan oyuncunun KENDİ fabrikası (doküman ID = uid).
 * v238 HIZ + MALİYET:
 *   • Fabrika belgesi uid başına TEK paylaşılan dinleyiciden (lib/sharedLive) + iyimser katman
 *     (anahtar `factory/UID`): makine al / çalıştır basınca ekran hemen değişir.
 *   • Son bilinen fabrika bellekte tutulur → ekran tekrar açılınca "Fabrikanı kur" kartı 2–3 sn
 *     görünüp sonra "Fabrikam"a dönmez (ilk açılışta yükleniyor gösterilir, kur kartı DEĞİL).
 *   • Eskiden tüm makineler (fabrika başına ~200 belge) canlı dinleniyordu → her açılışta ~200 okuma
 *     ve her makine değişikliğinde yeniden. Artık kripto makinesi SAYISI tek sayım sorgusuyla
 *     (getCountFromServer, ~1 okuma) alınır, bellekte tutulur; makine alınınca yerelde +1.
 *     "Bugün çalıştı mı" bilgisi zaten fabrika belgesinde: minTrig (kripto) ve dm.trig (elmas).
 */
const lastFactory = new Map(); // uid → son bilinen fabrika (null = yok)
const minCount = new Map(); // uid → kripto makinesi sayısı
const openFactory = (uid) => (onData, onErr) =>
  onSnapshot(
    doc(db, 'factories', uid),
    (snap) => {
      const f = snap.exists() ? { id: snap.id, ...snap.data() } : null;
      lastFactory.set(uid, f);
      onData(f || { __none: true });
    },
    (err) => {
      console.error('useMyFactory (factory) dinleme hatası:', err);
      onErr(err);
    }
  );
// v244 — KRİPTO MAKİNESİ SAYACI DÜZELTMESİ
// Eskiden sayı basınca +1, sunucu reddedince −1 yapılıyordu: art arda basınca ekranda 87 gibi olmayan
// makineler görünüyor, sayfa yenilenince gerçek sayıya (ör. 20) "düşüyordu" — makine gitmiyordu,
// hiç alınmamışlardı. Artık:
//   • minCount = sunucunun onayladığı sayı (sadece başarılı alımda +1),
//   • bekleyen alımlar ayrı sayılır (ekranda gerçek + bekleyen),
//   • bekleyen alımlar bitince sayı sunucudan bir kez tazelenir (~1 okuma) → ekran her zaman gerçeğe döner.
const pendingMin = new Map(); // uid → bekleyen kripto alımı sayısı
const countSubs = new Set();
const emitCount = () => countSubs.forEach((f) => f());
function refetchMiningCount(uid) {
  getCountFromServer(query(collection(db, 'factories', uid, 'machines'), where('type', '==', 'mining')))
    .then((r) => {
      if ((pendingMin.get(uid) || 0) > 0) return; // bu arada yeni alım başladı: o da bitince tazelenir
      minCount.set(uid, Number(r.data().count || 0));
      emitCount();
    })
    .catch(() => {});
}
/** Ekrandaki sayı (onaylı + bekleyen). Sayı henüz bilinmiyorsa null. */
export function miningCountNow(uid) {
  if (!minCount.has(uid)) return null;
  return minCount.get(uid) + (pendingMin.get(uid) || 0);
}
/** Kripto alımı başladı / bitti (ok = sunucu onayladı mı). */
export function miningBuyStart(uid) {
  pendingMin.set(uid, (pendingMin.get(uid) || 0) + 1);
  emitCount();
}
export function miningBuyEnd(uid, ok) {
  pendingMin.set(uid, Math.max(0, (pendingMin.get(uid) || 0) - 1));
  if (ok && minCount.has(uid)) minCount.set(uid, minCount.get(uid) + 1);
  emitCount();
  if (!pendingMin.get(uid)) refetchMiningCount(uid);
}
export function useMyFactory() {
  const { user } = useAuth();
  const uid = user?.uid || null;
  const key = uid ? `factory/${uid}` : null;
  const sub = useCallback((fn) => (key ? sharedSubscribe(key, openFactory(uid), null, fn) : () => {}), [key, uid]);
  const get = useCallback(() => (key ? sharedSnap(key, openFactory(uid), null) : NO_FACTORY), [key, uid]);
  const snap = useSyncExternalStore(sub, get, get);
  const live = snap.data && !snap.data.__none ? snap.data : null;
  const known = !snap.loading || (uid && lastFactory.has(uid));
  const factory = !snap.loading ? live : uid ? lastFactory.get(uid) || null : null;
  const [mc, setMc] = useState(() => (uid && minCount.has(uid) ? minCount.get(uid) : null));
  const hasFactory = Boolean(factory);
  useEffect(() => {
    if (!uid || !hasFactory) return undefined;
    if (minCount.has(uid)) {
      setMc(minCount.get(uid));
      return undefined;
    }
    let alive = true;
    getCountFromServer(query(collection(db, 'factories', uid, 'machines'), where('type', '==', 'mining')))
      .then((r) => {
        const n = Number(r.data().count || 0);
        minCount.set(uid, n);
        if (alive) setMc(n);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [uid, hasFactory]);
  // alım başlayınca / bitince yeniden çizim
  const [, setTick] = useState(0);
  useEffect(() => {
    const f = () => setTick((t) => t + 1);
    countSubs.add(f);
    return () => countSubs.delete(f);
  }, []);
  const cur = uid && minCount.has(uid) ? miningCountNow(uid) : mc;
  return { factory, loading: !known, miningCount: cur, machines: [] };
}
const NO_FACTORY = { data: null, loading: false };

// =============================================================================
// v204 MALİYET — ana sayfa "⚙️ Makineleri çalıştır" hatırlatması için hafif yol.
// Eskiden useOnboarding tüm makineleri (fabrika başına ~200 belge) CANLI dinliyordu; her makine
// değişikliği açık her oturuma okuma yazıyordu (oyuncu okumalarının ~%7'si). Artık:
//   • sadece fabrika belgesi dinlenir (1 belge),
//   • sunucu "Makineleri Çalıştır"dan sonra factories/{uid}.minTrig = bugün yazar,
//   • minTrig bugün değilse (yeni makine alındı / eski kayıt) cihaz 2 SAYIM sorgusu yapar
//     (toplam kripto makinesi + bugün tetiklenen) → ~2 okuma; sonuç gün boyu bellekte kalır.
// =============================================================================

const countCache = new Map(); // `${uid}|${day}|${minTrig}` → boolean (kripto makinelerinin hepsi tetiklendi mi)

export function useMyFactoryRunNeeded(todayKey) {
  const { user } = useAuth();
  const uid = user?.uid || null;
  const [factory, setFactory] = useState(undefined); // undefined = yükleniyor, null = yok
  const [miningDone, setMiningDone] = useState(null);

  useEffect(() => {
    if (!uid) {
      setFactory(null);
      return undefined;
    }
    return onSnapshot(
      doc(db, 'factories', uid),
      (snap) => setFactory(snap.exists() ? snap.data() : null),
      () => setFactory(null)
    );
  }, [uid]);

  const minTrig = factory?.minTrig || null;
  const hasFactory = Boolean(factory);
  useEffect(() => {
    if (!uid || !hasFactory) {
      setMiningDone(null);
      return undefined;
    }
    if (minTrig === todayKey) {
      setMiningDone(true);
      return undefined;
    }
    const key = `${uid}|${todayKey}|${minTrig}`;
    if (countCache.has(key)) {
      setMiningDone(countCache.get(key));
      return undefined;
    }
    let alive = true;
    const base = query(collection(db, 'factories', uid, 'machines'), where('type', '==', 'mining'));
    Promise.all([getCountFromServer(base), getCountFromServer(query(base, where('miningTriggeredDateKey', '==', todayKey)))])
      .then(([all, done]) => {
        const total = Number(all.data().count || 0);
        const ok = total === 0 || Number(done.data().count || 0) >= total;
        countCache.set(key, ok);
        if (alive) setMiningDone(ok);
      })
      .catch(() => {
        if (alive) setMiningDone(true); // okunamazsa hatırlatma gösterme (yanlış uyarı vermeyelim)
      });
    return () => {
      alive = false;
    };
  }, [uid, hasFactory, minTrig, todayKey]);

  if (!factory || miningDone === null) return false;
  const dmN = Math.max(0, Math.floor(Number(factory.dm?.n) || 0));
  const dmDone = dmN === 0 || factory.dm?.trig === todayKey;
  return !(miningDone && dmDone);
}
