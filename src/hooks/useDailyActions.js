import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { istanbulDateKey } from '../lib/istanbulTime';
import { sharedSubscribe, sharedSnap } from '../lib/sharedLive';

// v137: gün anahtarı İSTANBUL saatiyle (sunucunun dailyReset'i gibi) — eskiden telefonun
// saat dilimiyle hesaplanıyordu; yurtdışındaki oyuncu 00:00'dan sonra dünkü belgeye bakıyordu.
function todayKey() {
  return istanbulDateKey(new Date(Date.now()));
}
export const dailyKey = (uid, day = todayKey()) => `daily/${uid}_${day}`;
const EMPTY = {};
const DONE = { data: EMPTY, loading: false };
const openDaily = (uid, day) => (onData, onErr) =>
  onSnapshot(
    doc(db, 'dailyActions', `${uid}_${day}`),
    (snap) => onData(snap.exists() ? snap.data() : {}),
    (err) => {
      console.error('useDailyActions dinleme hatası:', err);
      onErr(err);
    }
  );
/**
 * useDailyActions — dailyActions/{uid}_{YYYY-MM-DD} dokümanını canlı dinler.
 * Doküman yoksa (o gün hiç aksiyon alınmamışsa) tüm haklar kullanılabilir
 * kabul edilir (boş obje döner).
 * v238: uid+gün başına TEK paylaşılan dinleyici + iyimser katman (anahtar: dailyKey(uid)).
 */
export function useDailyActions() {
  const { user } = useAuth();
  const uid = user?.uid || null;
  // v137: 00:00 (İstanbul) geçince yeni günün belgesine geç (ekran açık kalsa da)
  const [day, setDay] = useState(todayKey);
  useEffect(() => {
    const t = setInterval(() => setDay(todayKey()), 30_000);
    return () => clearInterval(t);
  }, []);
  const key = uid ? dailyKey(uid, day) : null;
  const sub = useCallback((fn) => (key ? sharedSubscribe(key, openDaily(uid, day), EMPTY, fn) : () => {}), [key, uid, day]);
  const get = useCallback(() => (key ? sharedSnap(key, openDaily(uid, day), EMPTY) : DONE), [key, uid, day]);
  const snap = useSyncExternalStore(sub, get, get);
  return { actions: snap.data || EMPTY, loading: snap.loading };
}
