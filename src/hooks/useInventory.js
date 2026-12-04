import { useCallback, useSyncExternalStore } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { sharedSubscribe, sharedSnap } from '../lib/sharedLive';

/**
 * useInventory — users/{uid}/inventory alt koleksiyonunu canlı dinler.
 * Anahtarlar: tamirMalzemesi, silahUpgrade, arabaGelistirme, yasakliMadde.
 * v238: uid başına TEK paylaşılan dinleyici + iyimser katman (anahtar: `inv/UID`).
 */
const EMPTY = {};
const DONE = { data: EMPTY, loading: false };
const openInv = (uid) => (onData, onErr) =>
  onSnapshot(
    collection(db, 'users', uid, 'inventory'),
    (snap) => {
      const next = {};
      snap.forEach((d) => {
        next[d.id] = d.data().quantity || 0;
      });
      onData(next);
    },
    (err) => {
      console.error('useInventory dinleme hatası:', err);
      onErr(err);
    }
  );

export function useInventory() {
  const { user } = useAuth();
  const uid = user?.uid || null;
  const key = uid ? `inv/${uid}` : null;
  const sub = useCallback((fn) => (key ? sharedSubscribe(key, openInv(uid), EMPTY, fn) : () => {}), [key, uid]);
  const get = useCallback(() => (key ? sharedSnap(key, openInv(uid), EMPTY) : DONE), [key, uid]);
  const snap = useSyncExternalStore(sub, get, get);
  return { inventory: snap.data || EMPTY, loading: snap.loading };
}
