// =============================================================================
// v151 — ŞEHİR MESLEK NOKTALARI (sunucu + istemci ORTAK, saf JS, three.js yok)
// Dünya koordinatları (src/components/City/cityLayout.js ızgarası): bloklar 40 m
// aralıkla; yollar x = -160…160, z = -140…100 çizgilerinde. Trafik sağdan akar.
//   • Liman yükleme alanı (rıhtım) → 2 lojistik deposu (şehrin dış bölgesi,
//     limandan ve birbirinden uzak)
//   • 10 otobüs durağı: iç halka yolu boyunca saat yönünde (duraklar şehir tarafında)
//   • Hastane (acil girişi) · Benzinlik
//   • Yol kenarı noktaları (taksi yolcusu, 112 vakası, polis ihbarı / devriye)
// Sunucu iş başlarken buradan nokta seçer ve süre sınırlarını mesafeye göre hesaplar.
// =============================================================================

// v239: ORGANİK ŞEHİR — şehir içi noktalar (duraklar, yol kenarı, hastane, liman, benzinlik, otogar, kurye)
// organik plandan üretilir (cityOrganicData.js · node scripts/organik-isler.mjs). Şehrin dışı aynı.
import * as ORG from './cityOrganicData.js';

export const LIMAN_BAY = ORG.LIMAN_BAY;
// v152: limanın (sol alt) TERS tarafında. v157: limana yakın olan kuzey deposu kaldırıldı — şehir içi
// teslim doğu deposuna, uzak teslim Kervankent'e (FAR_DEPOT)
// v219: şehir içindeki Doğu Lojistik Deposu kaldırıldı — yakın mesafe teslim Neon Elmas Madeni'ne (şehrin kuzeyi)
export const DEPOTS = [{ key: 'maden', name: 'Neon Elmas Madeni — Mal Teslim', x: 228.7, z: -660.7, r: 7.5 }];
// v157 — UZAK MESAFE (O-77 otoyolu → Kervankent). Konumlar şehir motorundaki kurulumla aynı
// (src/components/City/world/town.js · venues.js otogarYard); değişirse burası da güncellenir.
export const FAR_DEPOT = { key: 'kervankent', name: 'Kervankent Lojistik Terminali', x: 2271.6, z: -2293.6, r: 7.5 };
export const OTOGARS = [
  ORG.OTOGAR_NEON,
  { key: 'kervankent', name: 'Kervankent Otogarı', x: 2147.3, z: -2316.2, r: 6 },
];
export const HWY_ENTRY = { x: 190, z: -142.5 }; // şehirden otoyola çıkılan kavşak (v239: Cumhuriyet Bulvarı'nın ucu)
export const HWY_LEN = 3583; // O-77 otoyolunun uzunluğu (m)
export const FAR_TIR_LEN = 4160; // liman → otoyol → Kervankent terminali (yaklaşık yol)
// v219: teslim noktası Neon Elmas Madeni (şehir dışı) — gerçek yol uzunlukları (yol tarifiyle ölçüldü)
export const MADEN_TIR_LEN = 1160; // liman → maden
export const FAR_BACK_TIR_LEN = 3740; // Kervankent terminali → maden
export const FAR_BUS_LEN = 3740; // Neon Şehir Otogarı → Kervankent Otogarı
export const HOSPITAL = ORG.HOSPITAL;
export const GAS_STATION = ORG.GAS_STATION;

// Otobüs durakları — şehrin tamamını dolaşan tek hat (v239: organik şehrin "Hat 1 · Şehir Turu", 13 durak).
// x,z: otobüsün duracağı şerit; sx,sz: durak (kaldırım); fx,fz: şeritten kaldırıma birim yön.
export const BUS_STOPS = ORG.BUS_STOPS;

export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
export const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// halka güzergâhının uzunluğu (durak i'den başlayıp hepsi) — v239: hat boyunca gerçek yol uzunluğu
export function busRouteLen(start = 0) {
  let L = 0;
  for (let k = 1; k < BUS_STOPS.length; k++) L += ORG.BUS_LEGS[(start + k - 1) % BUS_STOPS.length];
  return L;
}
// aynı turun kuş uçuşu uzunluğu (en kısa süre sınırı için — çimden kestirme bile bundan kısa olamaz)
export function busRouteAir(start = 0) {
  let L = 0;
  for (let k = 1; k < BUS_STOPS.length; k++) L += dist2(BUS_STOPS[(start + k - 1) % BUS_STOPS.length], BUS_STOPS[(start + k) % BUS_STOPS.length]);
  return L;
}

// --- yol kenarı noktaları (v239: organik yolların iki yanı, kavşak / araç girişi / durak dışında) ---------
export const ROAD_SPOTS = ORG.ROAD_SPOTS;

// basit, tekrarlanabilir rastgele (sunucu Math.random kullanır; istemci göstermek için)
export function pickSpot(rand, { near = null, min = 0, max = Infinity, not = [] } = {}) {
  const pool = ROAD_SPOTS.filter((s) => !not.includes(s.i) && (!near || (manhattan(s, near) >= min && manhattan(s, near) <= max)));
  const list = pool.length ? pool : ROAD_SPOTS;
  return list[Math.floor(rand() * list.length) % list.length];
}

// --- v154 MOTOKURYE ------------------------------------------------------------------------
// Sipariş 6 seyyar satıcıdan birinden alınır, şehirdeki bir mekânın önüne götürülür.
// Satıcı yerleri şehir planıyla AYNI kaynak (src/components/City/cityPlan.js bunu kullanır).
// seyyar satıcılar (lot yerel; r = π/4 adımlı dönüş) — şehirdeki tezgâhların yeri
export const VENDOR_SPOTS = [
  { key: 'kokorecci', name: 'Kokoreççi', food: 'kokoreç', lot: 'casino', x: -8.5, z: 8.5, r: 0 },
  { key: 'donerci', name: 'Balık Ekmekçi', food: 'balık ekmek', lot: 'park', x: -26, z: 6.5, r: 0 },
  { key: 'kofteci', name: 'Köfteci', food: 'köfte ekmek', lot: 'otogar', x: 26, z: 13.6, r: 0, compact: true }, // v219: otogarın önü
  { key: 'simitci', name: 'Simitçi', food: 'simit', lot: 'galeri', x: -17.5, z: 13.4, r: 0, compact: true }, // v219: araba galerisinin önü
  { key: 'midyeci', name: 'Midyeci', food: 'midye', lot: 'bar', x: 13, z: 12, r: 0 },
  { key: 'dondurmaci', name: 'Dondurmacı', food: 'dondurma', lot: 'stadyum', x: -28, z: -28, r: 7 }, // v196: stadyum köşeye taşındı → şehir tarafındaki (batı) köşe
];
// alma noktası: tezgâhın dünya konumu (motor kaldırıma çıkabilir; yarıçap geniş) — v239: organik parsellerden
export const KURYE_PICKUPS = ORG.KURYE_PICKUPS;
// teslim noktaları: tüm mekânların önü (v239: organik parselin önündeki şerit)
export const KURYE_DROPS = ORG.KURYE_DROPS;
// ortalama teslim mesafesi (ücret çarpanı ≈ 1 olsun diye) — v239: gerçek yol uzunluklarıyla
export const KURYE_MIN_LEN = 70;
export const KURYE_REF_LEN = ORG.KURYE_REF_LEN;
// mesafeye göre ücret çarpanı (kısa ×0,6 … uzun ×1,6)
export const kuryeMul = (len) => Math.round(Math.min(1.6, Math.max(0.6, len / KURYE_REF_LEN)) * 100) / 100;
