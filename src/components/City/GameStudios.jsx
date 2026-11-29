import { useImperativeHandle, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { shopAction } from '../../services/gameActions';
import { GAME_STUDIOS } from '../../../functions/v196Shared.js';
import NetCreditRing from '../Venue/NetCreditRing';

// =============================================================================
// v228 — OYUNUN STÜDYOLARI (şehirde): Neon Haber Ajansı (röportaj), Neon Resim Atölyesi (tuval),
// Neon Müzik Stüdyosu (mikser). İstasyona yaklaşınca CityScreen'in düğmesi apiRef.open(zone) çağırır:
// ilk dakika peşin (netStart), sonra panel açık kaldıkça her dakika (MinuteStudios / StudioScreen netTick),
// panel kapanınca istasyondan kalkılır (netLeave). Ödenen altın oyundan çıkar.
// Firestore: sadece kullanılırken (internet kafedeki gibi dakikada 1 işlem). Açılışta hiçbir şey okunmaz.
// =============================================================================
// Paneller ilk kullanımda yüklenir (Suspense yerine: şehir sürekli yeniden çizilirken askıda kalıyordu)
const PANELS = {};
async function loadPanel(studio) {
  if (PANELS[studio]) return PANELS[studio];
  if (studio === 'muzik') PANELS.muzik = (await import('../HomeOffice/StudioScreen')).default;
  else {
    const m = await import('../HomeOffice/MinuteStudios');
    PANELS.resim = m.PaintStudio;
    PANELS.haber = m.InterviewStudio;
  }
  return PANELS[studio];
}

const fmt = (n) => Math.round(Number(n) || 0).toLocaleString('tr-TR');
export const STUDIO_ACT = {
  haber: '🎙️ Röportaj ver',
  resim: '🎨 Resim çiz',
  muzik: '🎛️ Müzik yap',
};
export const studioLabel = (studio) => {
  const g = GAME_STUDIOS[studio];
  return g ? `${STUDIO_ACT[studio]} · ${fmt(g.price)}/dk` : STUDIO_ACT[studio] || '🎬 Başla';
};

// belgeler (houses/game_haber…) oturumda bir kez, sadece "bulunamadı" alınırsa kurulur
let ensured = false;
async function startOnce(houseId, itemId, price) {
  return shopAction({ op: 'netStart', houseId, itemId, expect: price });
}

export default function GameStudios({ apiRef, flash, onSeat }) {
  const [open, setOpen] = useState(null); // { studio, houseId, price, name }
  const busyRef = useRef(false);
  useImperativeHandle(
    apiRef,
    () => ({
      isOpen: () => Boolean(open),
      async open(z) {
        const g = GAME_STUDIOS[z?.studio];
        if (!g || busyRef.current || open) return;
        busyRef.current = true;
        try {
          await loadPanel(z.studio);
          let r;
          try {
            r = await startOnce(g.id, z.itemId, g.price);
          } catch (e) {
            const m = String(e?.message || '');
            if (ensured || !/bulunamad|not-found/i.test(m + String(e?.code || ''))) throw e;
            ensured = true;
            await shopAction({ op: 'venueEnsureGame', studios: true });
            r = await startOnce(g.id, z.itemId, g.price);
          }
          if (r?.charged) flash?.(`${STUDIO_ACT[z.studio].split(' ')[0]} −${fmt(r.charged)} altın (1 dk)`);
          setOpen({ studio: z.studio, houseId: g.id, price: g.price, name: g.name });
          onSeat?.(true); // v229: panel açıkken koltuktan kalkılmaz
        } catch (e) {
          const m = String(e?.message || '');
          flash?.(/device-full/.test(m) ? 'Dolu — yandakine geç.' : /gold/.test(m) ? `Altının yetmiyor (${fmt(g.price)}/dk).` : /price-changed/.test(m) ? 'Fiyat değişti, tekrar dene.' : m || 'Olmadı, tekrar dene.');
        } finally {
          busyRef.current = false;
        }
      },
    }),
    [open, flash]
  );
  if (!open) return null;
  const close = () => {
    setOpen(null);
    onSeat?.(false);
  };
  const houseDoc = { id: open.houseId, name: open.name, ownerUid: '__game__', bizGame: true };
  const Panel = PANELS[open.studio];
  if (!Panel) return null;
  // v229: internet kafedeki gibi dakika sayacı (panelin üstünde)
  return (
    <>
      <Panel houseId={open.houseId} houseDoc={houseDoc} price={open.price} isOwner={false} flash={flash} onClose={close} />
      {createPortal(<NetCreditRing houseId={open.houseId} className="vn-fixed gs-ring" />, document.body)}
    </>
  );
}
