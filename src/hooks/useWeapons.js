import { useCallback, useSyncExternalStore } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { sharedSubscribe, sharedSnap } from '../lib/sharedLive';

// v238: oyuncu başına TEK paylaşılan dinleyici (eskiden bu kancayı kullanan her bileşen ayrı dinleyici açıyordu)
const EMPTY = [];
const DONE = { data: EMPTY, loading: false };
const openWep = (uid) => (onData, onErr) =>
  onSnapshot(
    query(collection(db, 'weapons'), where('ownerId', '==', uid)),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      onData(list);
    },
    (err) => {
      console.error('useWeapons dinleme hatası:', err);
      onErr(err);
    }
  );

export function useWeapons() {
  const { user } = useAuth();
  const uid = user?.uid || null;
  const key = uid ? `weapons/${uid}` : null;
  const sub = useCallback((fn) => (key ? sharedSubscribe(key, openWep(uid), EMPTY, fn) : () => {}), [key, uid]);
  const get = useCallback(() => (key ? sharedSnap(key, openWep(uid), EMPTY) : DONE), [key, uid]);
  const snap = useSyncExternalStore(sub, get, get);
  return { weapons: snap.data || EMPTY, loading: snap.loading };
}
