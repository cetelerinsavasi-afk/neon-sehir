// =============================================================================
// v238 — ANINDA YANIT VEREN OYUN İŞLEMLERİ (lib/optimistic üstünde)
// Her işlem: (1) beklenen sonucu ekrana hemen uygular, (2) sunucu çağrısını oyuncunun TEK SIRASINA koyar.
// Sıra sayesinde "şüphe düşür → riskli sat" gibi ardışık basışlar sunucuda da aynı sırayla işlenir
// (sunucu önce şüpheyi düşürür, sonra riski hesaplar). Değerlerin doğrusu yine sunucudadır.
// =============================================================================
import { optimistic, serial } from './optimistic';
import { rawSellContrabandAtPark as sellContrabandAtPark, rawPrayAtMosque as prayAtMosque, rawBribePolice as bribePolice, rawBuyFromVendor as buyFromVendor } from '../services/gameActions';
import { istanbulDateKey } from './istanbulTime';
import { dailyKey } from '../hooks/useDailyActions';
import { SAFE_PRICE } from '../components/ShadyDeal/shadyDeal';

const U = (uid) => `users/${uid}`;
const INV = (uid) => `inv/${uid}`;

// functions/index.js splitIncomeForDebt ile aynı
function splitIncomeForDebt(debt, amount) {
  const d = Number(debt) || 0;
  if (d <= 0 || amount <= 0) return { goldDelta: amount, debtDelta: 0 };
  const repay = Math.min(Math.floor(amount / 2), d);
  return { goldDelta: amount - repay, debtDelta: -repay };
}

/** Güvenli satış (risk yok, günde 10): mal −1, altın +, hak +1 — hepsi anında. */
export function fastSafeSell(uid, player) {
  const day = istanbulDateKey();
  const used = player?.parkSafeSales?.day === day ? Number(player.parkSafeSales.count || 0) : 0;
  const { goldDelta, debtDelta } = splitIncomeForDebt(player?.debtToState, SAFE_PRICE);
  return optimistic(
    [
      { key: U(uid), add: { gold: goldDelta, ...(debtDelta ? { debtToState: debtDelta } : {}) }, set: { parkSafeSales: { day, count: used + 1 } } },
      { key: INV(uid), add: { yasakliMadde: -1 }, min: { yasakliMadde: 0 } },
    ],
    () => sellContrabandAtPark('safe')
  );
}

/** Riskli satış: sonucu (yakalanma) sunucu hesaplar → sırada bekler; mal −1 ve şüphe +5 kesin olduğu için anında. */
export function fastRiskySell(uid) {
  return optimistic(
    [
      { key: INV(uid), add: { yasakliMadde: -1 }, min: { yasakliMadde: 0 } },
      { key: U(uid), add: { suspicion: 5 }, max: { suspicion: 100 } },
    ],
    () => sellContrabandAtPark('risky')
  );
}

/** Camide ibadet: şüphe −5, saygınlık +1, bu vakit kullanıldı. */
export function fastPray(uid, win) {
  return optimistic(
    [
      { key: U(uid), add: { suspicion: -5, reputation: 1 }, min: { suspicion: 0 }, max: { reputation: 100 } },
      { key: dailyKey(uid), set: { [`prayedWindows.${win}`]: true } },
    ],
    () => prayAtMosque()
  );
}

/** Karakola rüşvet: altın −3.000, şüphe −20, bugünlük kullanıldı. */
export function fastBribe(uid, cost = 3000) {
  return optimistic(
    [
      { key: U(uid), add: { gold: -cost, suspicion: -20 }, min: { suspicion: 0 } },
      { key: dailyKey(uid), set: { bribed: true } },
    ],
    () => bribePolice()
  );
}

/** Seyyar satıcıya bağış: altın −1.000, şüphe −5, saygınlık +1, bugünlük kullanıldı. */
export function fastVendorDonate(uid, vendorId, cost = 1000) {
  return optimistic(
    [
      { key: U(uid), add: { gold: -cost, suspicion: -5, reputation: 1 }, min: { suspicion: 0 }, max: { reputation: 100 } },
      { key: dailyKey(uid), set: { [`vendorPurchases.${vendorId}`]: true } },
    ],
    () => buyFromVendor(vendorId)
  );
}

export { serial };
