import { useCallback, useSyncExternalStore } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { sharedSubscribe, sharedSnap } from '../lib/sharedLive';

// v238: oyuncu başına TEK paylaşılan dinleyici (eskiden bu kancayı kullanan her bileşen ayrı dinleyici açıyordu)
const EMPTY = [];
const DONE = { data: EMPTY, loading: false };
const openVeh = (uid) => (onData, onErr) =>
  onSnapshot(
    query(collection(db, 'vehicles'), where('ownerId', '==', uid)),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      // galeri sırası (catalogId artan) — her yerde aynı düzen
      list.sort((a, b) => (a.catalogId || 0) - (b.catalogId || 0));
      onData(list);
    },
    (err) => {
      console.error('useVehicles dinleme hatası:', err);
      onErr(err);
    }
  );

export function useVehicles() {
  const { user } = useAuth();
  const uid = user?.uid || null;
  const key = uid ? `vehicles/${uid}` : null;
  const sub = useCallback((fn) => (key ? sharedSubscribe(key, openVeh(uid), EMPTY, fn) : () => {}), [key, uid]);
  const get = useCallback(() => (key ? sharedSnap(key, openVeh(uid), EMPTY) : DONE), [key, uid]);
  const snap = useSyncExternalStore(sub, get, get);
  return { vehicles: snap.data || EMPTY, loading: snap.loading };
}
