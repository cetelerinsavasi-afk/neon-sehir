// =============================================================================
// v238 — PAYLAŞILAN CANLI DİNLEYİCİ + İYİMSER KATMAN
// Eskiden useInventory / useDailyActions her bileşende AYRI onSnapshot kuruyordu (aynı ekranda 3–5 kopya →
// her değişiklikte o kadar Firestore okuması ve ilk açılışta her biri ayrı ayrı "yükleniyor").
// Artık anahtar başına tek dinleyici (usePlayer'daki gibi); son abone ayrılınca 5 sn sonra kapanır.
// Görüntü lib/optimistic katmanından geçer (basınca hemen değişir).
// =============================================================================
import { overlayView, overlayBase, onOverlay } from './optimistic';

const stores = new Map();

function storeOf(key, openFn, empty) {
  let st = stores.get(key);
  if (!st) {
    st = { key, snap: { data: empty, loading: true }, base: null, subs: new Set(), unsub: null, closeTimer: null, openFn };
    st.offOverlay = onOverlay(key, () => {
      if (st.base == null) return;
      st.snap = { ...st.snap, data: overlayView(key, st.base) };
      st.subs.forEach((f) => f());
    });
    stores.set(key, st);
  }
  return st;
}

export function sharedSubscribe(key, openFn, empty, fn) {
  const st = storeOf(key, openFn, empty);
  st.subs.add(fn);
  if (st.closeTimer) {
    clearTimeout(st.closeTimer);
    st.closeTimer = null;
  }
  if (!st.unsub) {
    st.unsub = openFn(
      (data) => {
        st.base = data;
        overlayBase(key, data);
        st.snap = { data: overlayView(key, data), loading: false };
        st.subs.forEach((f) => f());
      },
      () => {
        st.snap = { ...st.snap, loading: false };
        st.subs.forEach((f) => f());
      }
    );
  }
  return () => {
    st.subs.delete(fn);
    if (st.subs.size === 0) {
      st.closeTimer = setTimeout(() => {
        if (st.subs.size) return;
        st.unsub?.();
        st.unsub = null;
        st.offOverlay?.();
        stores.delete(key);
      }, 5000);
    }
  };
}
export function sharedSnap(key, openFn, empty) {
  return storeOf(key, openFn, empty).snap;
}
