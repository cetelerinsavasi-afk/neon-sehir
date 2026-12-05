import { useEffect, useRef, useState } from 'react';
import { usePlayer } from '../../hooks/usePlayer';
import { useDailyActions } from '../../hooks/useDailyActions';
import { currentPrayerWindow } from '../../hooks/useMosqueAttendance';
import { WINDOW_HOURS } from '../MosqueScreen/MosqueScreen';
import { fastPray, fastBribe, fastVendorDonate } from '../../lib/fastActions'; // v238: anında düşer, sunucu sırayla işler
import { regionEmojis, regionLabels } from '../../data/regions';
import { msUntilIstanbulMidnight, msUntilNextPrayerWindow, formatCountdown } from '../../lib/istanbulTime';
import GuestOverlay from '../GuestOverlay/GuestOverlay';
import './SuspicionTab.css';
// v154: satıcı listesi tek kaynaktan (6 satıcı)
import { VENDOR_IDS, VENDORS } from '../../../functions/vendorData.js';
// v230: yol kenarı satıcıları (v221, bağış / haraç yok) listede isimsiz kart olarak çıkıyordu
const DONATE_VENDOR_IDS = VENDOR_IDS.filter((id) => !VENDORS[id]?.road);
import { useTaskPass } from '../../hooks/useTaskPass'; // v168.1

const BRIBE_COST = 3000;
const VENDOR_COST = 1000;
const DONE_MS = 2500; // v243: "Tamamlandı" yazısının ekranda kalma süresi
// Kademeli saygınlık kazanımı — functions/index.js reputationGainFor ile
// AYNI olmalı (v170: her zaman +1). Sadece görüntü içindir; asıl hesap sunucuda yapılır.
function reputationGainFor(rep) {
  void rep;
  return 1;
}

// SuspicionTab (Şüphe) — yeni istek: "şüphe düşürebileceğimiz mekanlar
// olacak, buradan o mekanlara gitmeden şüphemizi düşürebileceğiz... camii
// kısmında sonraki vakit için bi sayaç olacak, ya da rüşveti direkt
// oradan tıklayarak verebileceğiz." Üç mevcut şüphe-düşürme mekaniği
// (Camii ibadet, Karakol rüşvet, Seyyar Satıcı alışverişi — bkz.
// functions/index.js prayAtMosque/bribePolice/buyFromVendor) burada
// DOĞRUDAN, mekana hiç girmeden tetiklenebiliyor. Sıralama: hâlâ
// kullanılabilenler üstte, kullanım dışı olanlar sayaçları en yakın
// (kalan süresi en az) olandan başlayarak sıralı.
export default function SuspicionTab() {
  const { player } = usePlayer();
  const taskPass = useTaskPass(); // v168.1
  const { actions } = useDailyActions();
  const [tick, setTick] = useState(0);
  const [busyKey, setBusyKey] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);
  // v243: basılan kart hemen kaybolmasın — 2,5 sn "✓ Tamamlandı" yazar (tekrar basılamaz), sonra kendi yerine geçer.
  const [doneKeys, setDoneKeys] = useState({});
  const doneTimers = useRef({});
  useEffect(() => () => Object.values(doneTimers.current).forEach(clearTimeout), []);

  // Sayaçların canlı (saniyede bir) akması için — her tick'te ms-kalan
  // yeniden hesaplanır (Date.now() render anında okunuyor).
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);
  void tick;

  const win = currentPrayerWindow();

  // v238: şüphe / altın / hak basınca HEMEN değişir (iyimser katman), kart anında "kullanıldı"ya geçer;
  // sunucu çağrısı oyuncunun işlem sırasına girer (ardından gelen riskli satıştan ÖNCE işlenir).
  // Hata olursa değişiklik geri alınır ve mesaj gösterilir. busyKey artık kullanılmıyor (bekleme yok).
  void busyKey;
  void setBusyKey;
  const clearDone = (key) => {
    clearTimeout(doneTimers.current[key]);
    delete doneTimers.current[key];
    setDoneKeys((d) => {
      if (!d[key]) return d;
      const n = { ...d };
      delete n[key];
      return n;
    });
  };
  const runAction = (key, fn) => {
    if (doneKeys[key] || doneTimers.current[key]) return; // aynı karta ikinci basış yok (çift dokunuş dahil)
    setErrorMsg(null);
    setDoneKeys((d) => ({ ...d, [key]: true }));
    clearTimeout(doneTimers.current[key]);
    doneTimers.current[key] = setTimeout(() => clearDone(key), DONE_MS);
    fn().catch((err) => {
      clearDone(key); // işlem geri alındı → kart eski hâline döner
      setErrorMsg(err?.message || 'İşlem başarısız.');
    });
  };
  const uid = player?.id;

  const nextWindowHour = WINDOW_HOURS[(win % 5) + 1]?.split('-')[0] || '';

  const items = [
    {
      key: 'camii',
      emoji: regionEmojis.camii,
      name: regionLabels.camii,
      actionLabel: 'İbadet Et',
      costLabel: 'Ücretsiz',
      suspicionDelta: 5,
      reputationDelta: reputationGainFor(player?.reputation || 0),
      available: !actions.prayedWindows?.[win] || taskPass.pray,
      unavailableNote: `Sıradaki vakit ${nextWindowHour ? `(${nextWindowHour})` : ''}`,
      msRemaining: msUntilNextPrayerWindow(win),
      onAction: () => uid && runAction('camii', () => fastPray(uid, win)),
    },
    {
      key: 'karakol',
      emoji: regionEmojis.karakol,
      name: regionLabels.karakol,
      actionLabel: `Rüşvet Ver (${BRIBE_COST.toLocaleString('tr-TR')} altın)`,
      costLabel: `${BRIBE_COST.toLocaleString('tr-TR')} altın`,
      cost: BRIBE_COST,
      suspicionDelta: 20,
      available: !actions.bribed || taskPass.rusvet,
      unavailableNote: 'Bugün zaten rüşvet verdin',
      msRemaining: msUntilIstanbulMidnight(),
      onAction: () => uid && runAction('karakol', () => fastBribe(uid, BRIBE_COST)),
    },
    ...DONATE_VENDOR_IDS.map((vendorId) => {
      const alreadyBought = Boolean(actions.vendorPurchases?.[vendorId]) && !taskPass.bagis; // v168.1
      const blockedByHeist = !alreadyBought && Boolean(actions.heist?.[vendorId]);
      return {
        key: vendorId,
        emoji: regionEmojis[vendorId],
        name: regionLabels[vendorId],
        actionLabel: `Bağış Yap (${VENDOR_COST.toLocaleString('tr-TR')} altın)`,
        costLabel: `${VENDOR_COST.toLocaleString('tr-TR')} altın`,
        cost: VENDOR_COST,
        suspicionDelta: 5,
        reputationDelta: reputationGainFor(player?.reputation || 0),
        available: !alreadyBought && !blockedByHeist,
        unavailableNote: blockedByHeist ? 'Bugün buradan haraç kestin' : 'Bugün zaten bağış yaptın',
        msRemaining: msUntilIstanbulMidnight(),
        onAction: () => uid && runAction(vendorId, () => fastVendorDonate(uid, vendorId, VENDOR_COST)),
      };
    }),
  ];

  // "en üstte hala kullanabileceklerimiz, kullanım dışı olanlarda ise
  // vakti en yakın olan" — önce kullanılabilirlik, sonra (kullanılamayanlar
  // arasında) kalan süre artan sırada.
  // v243: "Tamamlandı" yazan kart, yazı sönene kadar üst grupta (bulunduğu yerde) kalır.
  const shown = items.map((i) => (doneKeys[i.key] ? { ...i, done: true } : i));
  const isTop = (i) => i.available || i.done;
  const sorted = [...shown].sort((a, b) => {
    if (isTop(a) !== isTop(b)) return isTop(a) ? -1 : 1;
    if (!isTop(a)) return a.msRemaining - b.msRemaining;
    return 0;
  });

  const renderItem = (item) => (
            <div key={item.key} className={`suspicion-card ${item.available || item.done ? 'available' : ''} ${item.done ? 'done' : ''}`}>
              <div className="suspicion-card-main">
                <span className="suspicion-card-emoji">{item.emoji}</span>
                <div className="suspicion-card-info">
                  <span className="suspicion-card-name">{item.name}</span>
                  <span className="suspicion-card-meta">
                    Şüphe -{item.suspicionDelta}{item.reputationDelta ? ` · Saygınlık +${item.reputationDelta}` : ''} · {item.costLabel}
                  </span>
                </div>
              </div>
              {item.done ? (
                <button className="suspicion-card-btn done" disabled aria-live="polite">
                  ✓ Tamamlandı
                </button>
              ) : item.available && item.cost && Number(player?.gold || 0) < item.cost ? (
                // v67 — altını yetmeyen oyuncuya buton yerine açık uyarı
                <button className="suspicion-card-btn poor" disabled>
                  Yetersiz altın
                </button>
              ) : item.available ? (
                <button
                  className="suspicion-card-btn"
                  disabled={busyKey === item.key}
                  onClick={item.onAction}
                >
                  {busyKey === item.key ? '…' : item.actionLabel}
                </button>
              ) : (
                <div className="suspicion-card-cooldown">
                  <span className="suspicion-card-countdown">⏳ {formatCountdown(item.msRemaining)}</span>
                  <span className="suspicion-card-note">{item.unavailableNote}</span>
                </div>
              )}
            </div>
  );
  // v154 — Kafe & Bar kartı kaldırıldı (2000 altın harcayıp -10 şüphe).
  return (
    <div className="suspicion-tab">
      <p className="suspicion-current">
        🕵️ Şüphe Puanın: <strong>%{player?.suspicion ?? 0}</strong>
      </p>
      <p className="suspicion-hint">
        Aşağıdaki mekanlara hiç gitmeden, doğrudan buradan şüpheni düşürebilirsin.
      </p>
      <GuestOverlay>
        <div className="suspicion-list">
          {sorted.filter(isTop).map(renderItem)}
          {sorted.filter((i) => !isTop(i)).map(renderItem)}
        </div>
      </GuestOverlay>
      {errorMsg && <p className="suspicion-error">{errorMsg}</p>}
    </div>
  );
}
