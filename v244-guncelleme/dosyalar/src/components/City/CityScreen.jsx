// =============================================================================
// v147 — GEZİLEBİLİR ŞEHİR (tam ekran). Haritanın büyük 3D hali: yürü, kendi
// arabanı çağır ve sür, başkalarının arabasına yolcu ol, otur, yakındakilerle
// konuş. Mekân kapılarından oyunun mevcut ekranlarına geçilir (App yönlendirir).
//
// Maliyet: şehirde Firestore'a HİÇ yazılmaz/okunmaz. Konum, araba, yakın sohbet
// ve profil Realtime Database'den (cityNet.js) akar. Satıcıdan alışveriş, büfe,
// şüpheli adam gibi işlemler oyunun mevcut sunucu fonksiyonlarını kullanır
// (bugünkü 3D mekânlardakiyle aynı çağrılar → ek maliyet yok).
// Garaj (kendi arabaların) sadece "Arabalarım" açılınca okunur.
// =============================================================================
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import CarImg from '../VehicleCard/CarImg'; // v150: araç görseli = 3D model
import SkateImg from '../VehicleCard/SkateImg'; // v223: kaykay kart görseli
import GameStudios, { studioLabel } from './GameStudios'; // v228: haber ajansı · resim atölyesi · müzik stüdyosu
import GadgetImg from '../VehicleCard/GadgetImg'; // v225: jetpack / uçan kaykay kart görseli
import { isAdminUid } from '../../config/admin'; // v225: admin araçları
import { useAuth } from '../../contexts/AuthContext';
import { usePlayer } from '../../hooks/usePlayer';
import { useDailyActions } from '../../hooks/useDailyActions';
import { useInventory } from '../../hooks/useInventory';
import { useVehicles } from '../../hooks/useVehicles';
import { useBlocks } from '../../contexts/BlocksContext';
import { useBackClose } from '../../lib/backStack';
import { markCityReady, useBootStage, useBootStageAfter, whenBootStage } from '../../lib/bootStage'; // v167 — açılış sırası
import { blockProfanity } from '../../lib/profanityGuard';
import { buyFromVendor, buyFromBufe, sellContrabandAtPark, cityAction, createSixtagramPost, shopAction, houseAction, checkOnboardingProgress } from '../../services/gameActions';
import { currentOnboardingTaskId } from '../../../functions/onboardingData.js';
import { AMCA, isStoryNpcId } from './story/storyData.js'; // v168
const AMCA_ID = AMCA.id;
import { FUEL_PRICE, GAS_MARKET_MENU } from '../../../functions/gasStation.js';
import { GAS_STATION, FAR_DEPOT, LIMAN_BAY, OTOGARS, DEPOTS } from '../../../functions/cityJobsData.js';
import { FLEET, countsAsOwned } from '../../../functions/fleet.js'; // v177 ticari araçlar
import { vehicleLifeCap, VEHICLE_WEAPON_MAX_REPAIRS } from '../../../functions/itemRules.js'; // v195
import { ANIMALS, animalPrice, BIKE_RENT, SKATE, skateUntilOf, GADGETS } from '../../../functions/stable.js'; // v177 at / deve / bisiklet · v219 kaykay
import { BIKE_SHOP } from './cityLayout.js';
import { aktiviteWorld } from './organik/edge.js'; // v239
import { stableAt } from './world/roadsideGeo.js';
import { createJobRunner, navRoute } from './cityJobs.js';
import { JOBS } from '../../../functions/vehicleKinds.js';
import { invalidateSixtagramFeed } from '../../hooks/useSixtagramFeed';
import { vehicleCatalog, vehicleKindOfId } from '../../data/vehicleCatalog.js';
import { VehicleKindTabs } from '../VehicleGalleryScreen/VehicleGalleryScreen';
import '../VehicleGalleryScreen/VehicleGalleryScreen.css';
import mapImg from '../../assets/sehir-haritasi.webp';
import { HOUSE_PRODUCTS } from '../../../functions/houseCatalogData.js';
import { RESTORAN_MENU } from '../../../functions/v196Shared.js'; // v219: La Marea
import { inPistArea } from './world/pistPlan.js'; // v219: şehir dışındaki pist
import AvatarShopPanel from './AvatarShopPanel'; // v219: görünüm dükkânları
import { VENUES } from '../../../functions/venueLayouts.js';
import { VENDORS, VENDOR_COST, ROAD_VENDOR_ID, ROAD_ACT_ITEM } from '../../../functions/vendorData.js'; // v221: yol kenarı satıcıları
import HeldIcon from '../HouseScreen/HeldIcon';
import HeistPanel, { HEIST_LABELS } from '../HeistPanel/HeistPanel';
import { heistCarOf, heistOutcomeOf, heistSceneOf, rememberHeistCar } from '../HeistPanel/heistVideo';
import PhoneScreen from '../Phone/PhoneScreen';
import PlayerCard from '../PlayerCard/PlayerCard';
import ReportBlockSheet from '../ReportBlockSheet/ReportBlockSheet';
import GuestWelcome from '../Guest/GuestWelcome'; // v192 — misafir karşılama
import GuestSignInSheet from '../Guest/GuestSignInSheet';
import NearbyPlayersButton from '../NearbyPlayers/NearbyPlayersButton';
import GiftToast from '../NearbyPlayers/GiftToast';
import OnboardingPanel from '../OnboardingPanel/OnboardingPanel';
import PoliticsHomeButton from '../Politics/PoliticsHomeButton';
import LiveStreamsButton from '../Stream/LiveStreamsButton';
import { GangAlertsContext } from '../Gangs/alerts';
import { CityHqContext } from '../Gangs/cityHqNav';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../../firebase';
import { useStadiumMatches } from '../../hooks/useStadiumMatches';
import { liveState } from './stadiumMatch.js';
import ShadyDealPanel from '../ShadyDeal/ShadyDealPanel';
import SaleToast from '../ShadyDeal/SaleToast';
import { EMOTES } from '../HouseScreen/figureFx.js'; // v191
import { createCityEngine, sweepAvatarTextures } from './cityEngine.js';
import { prepareCityWorld, lazyWorld } from './world/outerWorld.js'; // v234: lazyWorld — bölgeler gidilince
import FactoryWorkButton from '../FactoryScreen/FactoryWorkButton'; // v196 Çalış butonu
import HomePanel from './HomePanel'; // v196 3 katlı ev
import HomeInstruments from './HomeInstruments'; // v198: evde piyano / davul / mikser / tuval
import HomeJukebox from './HomeJukebox'; // v202: evde müzik kutusu (sadece bu cihazda)
import './HomePanel.css';
import { IS_MOBILE_DEVICE } from '../../lib/photoCache';
import { OPEN_DM_EVENT, setCityPhoneHost } from '../../lib/chatsappNav';
import { createCityNet, createSharedNet, watchCityBox, clearCityBox } from './cityNet.js';
import { buildMapping } from './cityMapMath.js';
import { setLiveCityEngine } from './cityPhotoHub.js';
import { renderCityPhotoUrl } from './CityPhoto.jsx';
import { makeShareImage } from '../../lib/sixImage';
import '../HouseScreen/HouseScreen.css';
import '../Venue3D/Venue3D.css';
import '../../styles/worldScreenChrome.css';
import '../Workshop/Workshop.css';
import '../../styles/bizui.css';
import './City.css';
import { useTaskPass, vendorDayState } from '../../hooks/useTaskPass'; // v168.1
import { useSaleTax } from '../../hooks/useSaleTax'; // v202: Ticari Araç Vergisi fiyatın üstüne

const fmt = (n) => Number(n || 0).toLocaleString('tr-TR');
// v149 — stadyumun içindeyken sağ üstteki "Futbol" düğmesiyle açılan panel
// v202 AÇILIŞ — mekân katmanı (VenueLayer + Banka / Cami / 10 Numara / Rulet / Atölye / Spor panelleri) ve
// fotoğraf düzenleyici açılışta gerekmiyor: şehrin ilk paketinden çıkarıldı, ilk kullanımda (ya da açılış
// bittikten sonra boşta) iner. Eskiden hepsi şehirle birlikte indirilip derleniyordu.
const loadVenueLayer = () => import('../Venue3D/VenueLayer');
const VenueLayer = lazy(loadVenueLayer);
const PhotoStoryEditor = lazy(() => import('../HouseScreen/PhotoStoryEditor'));
const FutbolFullScreen = lazy(() => import('../FutbolScreen/FutbolFullScreen'));
// v157.4 — şehrin alt çubuğundan açılan paneller (şehirden çıkılmaz)
const GangsFullScreen = lazy(() => import('../Gangs/GangsFullScreen'));
const GangPanel = lazy(() => import('../Gangs/GangPanel')); // v160.3: 5 sekmeli Çeteler paneli
const MekanlarScreen = lazy(() => import('../MekanlarScreen/MekanlarScreen'));
const ArcadeHub = lazy(() => import('../Arcade/ArcadeHub')); // v196: evdeki oyun cihazları
const CityStreamHost = lazy(() => import('../Stream/CityStreamHost')); // v196: evden canlı yayın
const HomeGym = lazy(() => import('./HomeGym')); // v199: evde serbest çalışma
const ProfileFullScreen = lazy(() => import('../ProfileFullScreen/ProfileFullScreen'));
const StreamViewer = lazy(() => import('../Stream/StreamViewer'));
// v154 — fabrika ve yarış pisti sayfaları şehrin İÇİNDE açılır (şehir kapanmaz)
const FactoryScreen = lazy(() => import('../FactoryScreen/FactoryScreen'));
const RaceTrackScreen = lazy(() => import('../RaceTrackScreen/RaceTrackScreen'));
const AmcaStory = lazy(() => import('./story/AmcaStory')); // v168 — Rıza Amca senaryosu (yeni oyuncu görevleri)
const Workshop = lazy(() => import('../Workshop/Workshop')); // v198: oto tamirci
// v219: berber / butik / aksesuarcı / kostümcü paneli (import aşağıda)
const SKATE_KIOSK = { ...aktiviteWorld(-70.4, 88.6), r: 4 }; // v219: aktivite parkındaki kaykay büfesi (cityExtras KIOSK) · v239: organik parselde
// kapıdan girilince şehir içinde panel olarak açılan mekânlar
const IN_CITY_REGIONS = { fabrika: '🏭 Fabrika', yaris_pisti: '🏁 Yarış Pisti' };
// v157 — haritadaki mekânın içindeyken çıkan düğmeler. Şehirdeki bina görünüştür: listeden
// istenen işletmeye gidilir (biz), oyunun tek mekânlarında işlemler içeride yapılır (game),
// soyulabilen mekânda "Soygun yap" içeride çıkar (heist).
const VENUE_UI = {
  // v196 — haritadaki bütün mekânlar oyunun: kapı açılır, içeri yürünür, panel üstte açılır
  bar: { game: 'bar_mekan' },
  cafe: { game: 'cafe_mekan' },
  netkafe: { game: 'internet_mekan', heist: 'internet_kafe' },
  spor: { game: 'spor_mekan' },
  galeri: { game: 'araba_galerisi' }, // soygun düğmesi mekânın içinde (GaleriPart)
  motogaleri: { openBiz: 'motogaleri', label: '🏍️ Satılık motorlar' }, // v196: vitrinin içine yürünür, düğme içeride
  tamirci: { tamir: true, label: '🔧 Araba tamiri' }, // v198: oto tamirci (hastane + belediyenin yanı, zemin kat)
  silah: { game: 'silah_magazasi', heist: 'silah_magazasi' },
  modifiye: { game: 'modifiye_garaji' },
  casino: { game: 'gazino' },
  liman: { game: 'depo_mekan' },
  fabrika: { inCity: 'fabrika', label: '🏭 Fabrika', heist: 'fabrika' },
  ev: { region: 'ev', label: '🏠 Evler' },
  banka: { game: 'banka', heist: 'banka' },
  camii: { game: 'camii' },
  karakol: { game: 'karakol' },
  belediye: { game: 'belediye' },
  tekno: { tekno: true, label: '🚀 Teknoloji Mağazası' }, // v228: dağın tepesindeki kule
};
// v157.4: Mekanlar › Ziyaret anahtarı → şehirdeki mekân (lot türü)
const VISIT_LOT = { banka: 'banka', karakol: 'karakol', mosque: 'camii', casino: 'casino', dealership: 'galeri', weaponShop: 'silah', tuningGarage: 'modifiye', belediye: 'belediye', park: 'park' };
const VENUE_TITLE = { haber: '📺 Neon Haber Ajansı', tekno: '🚀 Teknoloji Üssü', restoran: '🍽️ La Marea', bar: '🍸 Bar', cafe: '☕ Cafe', netkafe: '🖥️ İnternet Kafe', spor: '🏋️ Spor Salonu', galeri: '🚗 Araba Galerisi', motogaleri: '🏍️ Motor Galerisi', tamirci: '🔧 Oto Tamirci', silah: '🔫 Silah Mağazası', modifiye: '🔧 Modifiye Garajı', casino: '🎰 Casino', liman: '⚓ Liman & Depo', fabrika: '🏭 Fabrika', ev: '🏠 Ev', banka: '🏦 Banka', camii: '🕌 Camii', karakol: '🚓 Karakol', belediye: '🏛️ Belediye', hastane: '🏥 Hastane', benzinlik: '⛽ Benzinlik Market', otogar: '🚌 Otogar', otogar_kk: '🚌 Kervankent Otogarı', taksi_duragi: '🚕 Taksi Durağı', ofis: '🏢 Ofisler' };
const VENDOR_BY_VENUE = Object.fromEntries(Object.entries(VENDORS).filter(([, v]) => v.venue).map(([id, v]) => [v.venue, { id, ...v }]));
const BUFE_MENU = [
  { id: 'sosisli', price: 200 },
  { id: 'tost', price: 300 },
  { id: 'cay', price: 20 },
  { id: 'kahve', price: 100 },
  { id: 'oralet', price: 40 },
  { id: 'latte', price: 500 },
];
const HOLD_MS = 120_000;

// v177 — ticari araç satış noktaları: mekânın içindeyken sol üstte "🚕 Taksi" vb.
const FLEET_VENUE = { taksi_duragi: 'taksi', otogar: 'otobus', otogar_kk: 'otobus', hastane: 'ambulans' };
// tır: liman yükleme alanı / teslimat depolarında yürürken (alanın biraz çevresi de)
const TIR_LOTS = [LIMAN_BAY, ...DEPOTS, FAR_DEPOT];
const atTirLotOf = (x, z) => TIR_LOTS.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 5);

// v177 — "Otobüs al" / "Senin otobüsün": açılınca yalnız o türdeki kendi araçların okunur (1–2 okuma)
export function FleetSheet({ job, uid, gold, onClose }) {
  const f = FLEET[job];
  const c = vehicleCatalog.find((x) => x.id === f.cid);
  const FLEET_CAP = vehicleLifeCap(f.cid);
  const [mine, setMine] = useState(undefined);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  // v202: Ticari Araç Vergisi — müşteri fiyatın üstüne öder (şirket vergisi yok)
  const vat = useSaleTax('ticari');
  const tax = vat.taxOf(c.price);
  const total = c.price + tax;
  const load = useCallback(async () => {
    try {
      const s = await getDocs(query(collection(db, 'vehicles'), where('ownerId', '==', uid), where('catalogId', '==', f.cid)));
      const list = s.docs.map((d) => ({ id: d.id, ...d.data() })).filter(countsAsOwned);
      list.sort((a, b) => (b.lifeDays ?? FLEET_CAP) - (a.lifeDays ?? FLEET_CAP));
      setMine(list[0] || null);
    } catch {
      setMine(null);
    }
  }, [uid, f.cid]);
  useEffect(() => {
    load();
  }, [load]);
  const buy = async () => {
    setBusy(true);
    setErr(null);
    try {
      await shopAction({ op: 'fleetBuy', job, expect: total }); // v202: vergi dahil
      await load();
    } catch (e) {
      setErr(e?.message || 'Satın alınamadı.');
    } finally {
      setBusy(false);
    }
  };
  // v195: ticari 10 gün + 10 tamir hakkı (her tamir +1 gün) — tavan tek kaynaktan (itemRules)
  const life = mine ? Math.max(0, Number(mine.lifeDays ?? FLEET_CAP)) : FLEET_CAP;
  const repairsLeft = mine ? Math.max(0, VEHICLE_WEAPON_MAX_REPAIRS - Number(mine.repairsUsed || 0)) : VEHICLE_WEAPON_MAX_REPAIRS;
  return (
    <Sheet title={`${f.icon} ${f.label}`} onClose={onClose} closeLabel="Kapat">
      <div className="cs-fleet">
        <CarImg className="cs-fleet-img" catalogId={c.id} mods={mine?.mods || null} />
        {mine === undefined && <div className="cs-garage-empty">…</div>}
        {mine && (
          <>
            <b className="cs-fleet-name">{mine.customName || c.name}{mine.listed ? ' · 🏷️ ilanda' : ''}</b>
            <div className="cs-fleet-life" title={`${life} / ${FLEET_CAP} gün`}>
              <i style={{ width: `${Math.min(100, (life / FLEET_CAP) * 100)}%` }} className={life <= 3 ? 'low' : ''} />
            </div>
            <div className="cs-fleet-stats">
              <span>⏳ <b>{life}</b> gün</span>
              <span>🔧 <b>{repairsLeft}</b>/{VEHICLE_WEAPON_MAX_REPAIRS}</span>
              <span>💰 <b>{fmt(mine.jobEarned || 0)}</b></span>
            </div>
          </>
        )}
        {mine === null && (
          <>
            <b className="cs-fleet-name">{c.name}</b>
            <div className="cs-fleet-stats">
              <span>⏳ <b>{FLEET_CAP}</b> gün</span>
              <span>🔧 <b>{VEHICLE_WEAPON_MAX_REPAIRS}</b> tamir</span>
              <span>👥 <b>{c.seats}</b></span>
            </div>
            {tax > 0 && (
              <div className="cs-fleet-stats">
                <span>
                  {fmt(c.price)} altın + %{vat.pct} vergi = {fmt(total)} altın
                </span>
              </div>
            )}
            <button className="v3-btn primary cs-fleet-buy" disabled={busy || gold < total} onClick={buy}>
              {busy ? '…' : <>Satın al · {fmt(total)} <span className="gold-coin-icon" style={{ width: 13, height: 13 }} /></>}
            </button>
          </>
        )}
        {err && <p className="vehicle-gallery-error">{err}</p>}
      </div>
    </Sheet>
  );
}

// v177 — binek satın alma (köy ahırları: at / deve · parktaki bisikletçi): renk seçilir, modifiye yok
export function AnimalSheet({ kind, gold, onClose, onBought, top = null }) {
  const a = ANIMALS[kind];
  const price = animalPrice(kind);
  const [paint, setPaint] = useState(a.colors[0]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [done, setDone] = useState(false);
  const buy = async () => {
    setBusy(true);
    setErr(null);
    try {
      await shopAction({ op: 'animalBuy', kind, paint, expect: price });
      setDone(true);
      onBought?.();
    } catch (e) {
      setErr(e?.message || 'Satın alınamadı.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet title={`${a.icon} ${a.label} · ${a.seller}`} onClose={onClose} closeLabel="Kapat">
      <div className="cs-fleet">
        {top}
        <CarImg className="cs-fleet-img" catalogId={a.cid} mods={{ paint }} />
        <div className="cs-swatches">
          {a.colors.map((c) => (
            <button key={c} className={`cs-swatch${c === paint ? ' on' : ''}`} style={{ background: c }} onClick={() => !done && setPaint(c)} aria-label="Renk" />
          ))}
        </div>
        {done ? (
          <b className="cs-fleet-name">✓ {a.label} garajında</b>
        ) : (
          <button className="v3-btn primary cs-fleet-buy" disabled={busy || gold < price} onClick={buy}>
            {busy ? '…' : <>Satın al · {fmt(price)} <span className="gold-coin-icon" style={{ width: 13, height: 13 }} /></>}
          </button>
        )}
        {err && <p className="vehicle-gallery-error">{err}</p>}
      </div>
    </Sheet>
  );
}

// v156 — benzinlik pompaları (lot merkezinden 3 m önde, iki kanopi) → "⛽ Benzin al"
const PUMPS = { x: GAS_STATION.x, z: GAS_STATION.z + 3, r: 9 };

function Sheet({ title, onClose, children, closeLabel = 'Uzaklaş' }) {
  return (
    <div className="wk-sheet-bg" onClick={onClose}>
      <div className="wk-sheet v3-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="v3-sheet-head">
          <b>{title}</b>
          <button className="bz-x" onClick={onClose} aria-label="Kapat">✕</button>
        </div>
        {children}
        <button className="ws-panel-btn" onClick={onClose}>{closeLabel}</button>
      </div>
    </div>
  );
}
function HoldBtn({ className, onHold, children }) {
  const on = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    e.currentTarget.classList.add('on');
    onHold(true);
  };
  const off = (e) => {
    e.currentTarget.classList.remove('on');
    onHold(false);
  };
  return (
    <button className={className} data-hold onPointerDown={on} onPointerUp={off} onPointerCancel={off} onLostPointerCapture={off} onContextMenu={(e) => e.preventDefault()}>
      {children}
    </button>
  );
}
// v166: hız göstergesi kendi kendini günceller (motorun son durumu hudRef'te). Eskiden km/s her
// değiştiğinde tüm şehir ekranı (CityScreen) saniyede ~10 kez yeniden çiziliyordu → telefonda kasma.
function LiveSpeedo({ hudRef }) {
  const [d, setD] = useState(() => hudRef.current?.drive || null);
  useEffect(() => {
    const id = setInterval(() => {
      const n = hudRef.current?.drive || null;
      setD((o) => (o && n && o.gear === n.gear && Math.round(o.kmh) === Math.round(n.kmh) && Math.abs((o.ratio || 0) - (n.ratio || 0)) < 0.04 ? o : n ? { kmh: n.kmh, gear: n.gear, ratio: n.ratio } : null));
    }, 120);
    return () => clearInterval(id);
  }, [hudRef]);
  return <Speedo kmh={Math.round(d?.kmh || 0)} gear={d?.gear || 'N'} ratio={d?.ratio || 0} />;
}
function Speedo({ kmh, gear, ratio }) {
  const R = 54;
  const start = Math.PI * 0.75;
  const span = Math.PI * 1.5;
  const arc = (k) => {
    const a = start + span * k;
    return [70 + Math.cos(a) * R, 70 + Math.sin(a) * R];
  };
  const [x0, y0] = arc(0);
  const [x1, y1] = arc(1);
  const k = Math.min(1, ratio);
  const [xv, yv] = arc(k);
  return (
    <div className="cs-speedo">
      <svg viewBox="0 0 140 140">
        <defs>
          <linearGradient id="spg" x1="0" x2="1">
            <stop offset="0" stopColor="#19e8ff" />
            <stop offset="0.6" stopColor="#ffd23f" />
            <stop offset="1" stopColor="#ff2e8c" />
          </linearGradient>
        </defs>
        <path d={`M${x0} ${y0} A${R} ${R} 0 1 1 ${x1} ${y1}`} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="9" strokeLinecap="round" />
        {k > 0.003 && <path d={`M${x0} ${y0} A${R} ${R} 0 ${k * span > Math.PI ? 1 : 0} 1 ${xv} ${yv}`} fill="none" stroke="url(#spg)" strokeWidth="9" strokeLinecap="round" />}
      </svg>
      <b>{kmh}</b>
      <span>km/s</span>
      <i>{gear}</i>
    </div>
  );
}

// "Arabalarım" — sadece açılınca okunur (Firestore okuması yalnız burada)
// v228 — TEKNOLOJİ ÜSSÜ mağazası: uçan kaykay (99) ve jetpack (199) — zümrütle, bir kez alınır, süresiz
function TeknoSheet({ emerald, owned = {}, onClose, onBought }) {
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState('');
  const [mine, setMine] = useState(() => ({ ...owned }));
  const buy = async (kind) => {
    if (busy) return;
    setBusy(kind);
    setErr('');
    try {
      await shopAction({ op: 'gadgetBuy', kind, expect: GADGETS[kind].price });
      setMine((m) => ({ ...m, [kind]: Date.now() }));
      onBought?.(kind);
    } catch (e) {
      setErr(e?.message || 'Olmadı, tekrar dene.');
    } finally {
      setBusy(null);
    }
  };
  return (
    <Sheet title="🚀 Teknoloji Üssü" onClose={onClose} closeLabel="Kapat">
      <p className="vg-empty">💎 {emerald.toLocaleString('tr-TR')} zümrüt</p>
      <div className="cs-garage">
        {['hover', 'jet'].map((k) => {
          const g = GADGETS[k];
          const have = Boolean(mine?.[k]);
          return (
            <div key={k} className="cs-car-wrap">
              <button className="cs-car" disabled={have || Boolean(busy) || emerald < g.price} onClick={() => buy(k)}>
                <GadgetImg kind={k} />
                <b>{g.label}</b>
                <span>{have ? '✅ Senin' : busy === k ? '…' : `💎 ${g.price}`}</span>
              </button>
            </div>
          );
        })}
      </div>
      {err && <p className="ho-err">{err}</p>}
    </Sheet>
  );
}

function GarageSheet({ onPick, onClose, onGallery, favId: favId0 = null, flash, skate = null, onSkate, admin = false, onGadget, gadgets: gOwn = {} }) {
  // v228: jetpack / uçan kaykay — teknoloji üssünden alındıysa (admin hepsini görür)
  const gList = ['hover', 'jet'].filter((k) => admin || gOwn?.[k]);
  const anyG = gList.length > 0;
  const { vehicles, loading } = useVehicles();
  // v197: favori araç (❤️, kartın sağ üstünde) — evinin garajında durur, garajdan binilir. Tek araç; tekrar dokununca kalkar.
  const [favLocal, setFavLocal] = useState(undefined);
  const [favBusy, setFavBusy] = useState(false);
  const favId = favLocal !== undefined ? favLocal : favId0;
  const toggleFav = async (v) => {
    if (favBusy) return;
    const next = favId === v.id ? null : v.id;
    setFavBusy(true);
    setFavLocal(next);
    try {
      const r = await houseAction({ op: 'homeFav', vehicleId: next });
      window.dispatchEvent(new CustomEvent('neon-home-garage', { detail: { garage: r.data?.garage || null } }));
      flash?.(next ? '❤️ Favori araç: evinin garajında duruyor.' : 'Favori kaldırıldı.');
    } catch (e) {
      setFavLocal(undefined);
      flash?.(e?.message || 'Olmadı, tekrar dene.');
    } finally {
      setFavBusy(false);
    }
  };
  const [tab, setTab] = useState('araba'); // v152: Araba / Ticari / Motor (galerideki gibi)
  const all = vehicles.filter((v) => !v.listed && !v.seizedByBank);
  const usable = all.filter((v) => vehicleKindOfId(v.catalogId) === tab);
  // açılışta: Araba sekmesi boşsa aracı olan ilk sekme
  const autoTab = useRef(false);
  useEffect(() => {
    if (loading || autoTab.current || (!all.length && !skate && !anyG)) return; // v223: sadece kaykay varsa Motor sekmesi açılır
    autoTab.current = true;
    if (!usable.length) {
      const k = ['araba', 'ticari', 'motor'].find((x) => all.some((v) => vehicleKindOfId(v.catalogId) === x) || (x === 'motor' && (skate || anyG)));
      if (k) setTab(k);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, all.length]);
  return (
    <Sheet title="🚗 Arabalarım" onClose={onClose} closeLabel="Kapat">
      <VehicleKindTabs value={tab} onChange={setTab} />
      {loading && <div className="cs-garage-empty">…</div>}
      {!loading && (all.length > 0 || skate || anyG) && usable.length === 0 && !(tab === 'motor' && (skate || anyG)) && <p className="vg-empty">Bu sekmede aracın yok.</p>}
      {!loading && all.length === 0 && !skate && !anyG && (
        <div className="cs-garage-empty">
          <span>🚗</span>
          <button className="v3-btn primary" onClick={onGallery}>Araba Galerisi</button>
        </div>
      )}
      <div className="cs-garage">
        {/* v221: kaykay motorların arasında — getirince yanına konur, yanına gidip binilir */}
        {/* v225: admin araçları — sadece adminde görünür (ileride mağazaya eklenecek) */}
        {tab === 'motor' &&
          gList.map((k) => (
            <div key={k} className="cs-car-wrap">
              <button className="cs-car" onClick={() => onGadget?.(k)}>
                <GadgetImg kind={k} />
                <b>{GADGETS[k].label}</b>
                <span>{gOwn?.[k] ? '✅ Senin' : '🔒 Admin'}</span>
              </button>
            </div>
          ))}
        {tab === 'motor' && skate && (
          <div className="cs-car-wrap">
            <button className="cs-car" onClick={onSkate}>
              <SkateImg />
              <b>Kaykay</b>
              <span>{skate.days ? `⏳ ${skate.days} gün kaldı` : '⏱️ Kiralık'}</span>
            </button>
          </div>
        )}
        {usable.map((v) => {
          const c = vehicleCatalog.find((x) => x.id === v.catalogId);
          if (!c) return null;
          // v147.3: ömrü bitmiş araba sürülemez
          const dead = v.lifeDays != null && Number(v.lifeDays) <= 0;
          const fav = favId === v.id;
          return (
            <div key={v.id} className="cs-car-wrap">
              <button className={`cs-car${dead ? ' dead' : ''}`} disabled={dead} onClick={() => !dead && onPick(c, v)}>
                <CarImg catalogId={c.id} mods={v.mods || null} />
                <b>{v.customName || c.name}</b>
                <span>{dead ? '⛔ Ömrü bitti' : c.job && c.kind !== 'motor' ? `💼 ${JOBS[c.job]?.name || 'Meslek'}` : `👥 ${c.seats || ({ 1: 4, 2: 4, 3: 4, 4: 2, 5: 4, 6: 2, 7: 2, 8: 2, 9: 1, 10: 2 })[c.id] || 2}`}</span>
              </button>
              <button type="button" className={`cs-car-fav${fav ? ' on' : ''}`} disabled={favBusy} aria-pressed={fav} title={fav ? 'Favori araç (garajında) — kaldırmak için dokun' : 'Favori yap: evinin garajında dursun'} onClick={() => toggleFav(v)}>
                {fav ? '❤️' : '🤍'}
              </button>
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}

// v154 — maç seçici: "Anadolu Yıldızları" → "Anadolu Y." (ilk kelime tam, kalanların baş harfi)
function shortTeam(name) {
  const w = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (w.length < 2) return w[0] || '—';
  return `${w[0]} ${w.slice(1).map((x) => `${x[0].toLocaleUpperCase('tr-TR')}.`).join(' ')}`;
}

// v226 AÇILIŞ HIZI — şehrin dünyası (binalar, yollar, arazi; oyuncudan bağımsız) şehir ekranı açılır açılmaz
// hazırlanmaya başlar. Eskiden önce oturumun (giriş, cihazdaki kayıt) gelmesi bekleniyor, dünya ANCAK ondan
// sonra kuruluyordu → telefonda ikisi art arda bekleniyordu. Artık aynı anda: oturum gelirken dünya hazırlanır.
// Hazırlanan dünya bir kez kullanılır (grafik yeniden kurulursa her zamanki gibi baştan hazırlanır).
// Okuma / yazma yok.
let warmWorld = null; // { p: Promise<world>, pct, onPct }
function warmCityWorld() {
  if (warmWorld) return;
  const w = { p: null, pct: 0, onPct: null };
  w.p = prepareCityWorld({
    lazy: lazyWorld(), // v234: ağır dış bölgeler gidilince kurulur
    mobile: IS_MOBILE_DEVICE,
    onStep: (p) => {
      w.pct = p;
      w.onPct?.(p);
    },
  });
  w.p.catch(() => {
    if (warmWorld === w) warmWorld = null;
  });
  warmWorld = w;
}
function takeWarmWorld(onPct) {
  const w = warmWorld;
  warmWorld = null;
  if (!w) return null;
  w.onPct = onPct;
  onPct?.(w.pct);
  return w.p;
}

export default function CityScreen({ spawn = 'ev', onClose, onEnterRegion, onEnterRace, onOpenBiz, onOpenHouse, covered = false, raceFull = false, gangAlerts = null, phoneBadge = 0, onVisitVenue, onVisitHouse, onEnterHq }) {
  const { user, loading: authLoading } = useAuth();
  // v149 — misafir (giriş yapmamış) da şehri gezer: yürür, oturur, mekân kapılarından girer.
  // Ağ (diğer oyuncular / sohbet) yok, alışveriş · araba · fotoğraf giriş ister.
  const guest = !user && !authLoading;
  const [askSignIn, setAskSignIn] = useState(false);
  useEffect(() => {
    if (user) setAskSignIn(false);
  }, [user]);
  const { player } = usePlayer();
  // v226: dünya oturumu beklemeden hazırlanmaya başlar (bkz. warmCityWorld)
  useState(() => {
    try {
      warmCityWorld();
    } catch {
      /* hazırlanamazsa şehir açılırken her zamanki gibi denenir */
    }
    return null;
  });
  // v219: kaykay — sahip mi, kiralık süresi (sunucu saati yaklaşık; motor sharedNet saatini kullanır)
  const skateLocalRef = useRef(0);
  const skateRef = useRef({ owned: false, until: 0 });
  const skateOwnUntil = skateUntilOf(player); // v221: kaykayın 20 gün ömrü
  const skateOwned = skateOwnUntil > Date.now();
  skateRef.current = { owned: skateOwned, until: Math.max(Number(player?.skateRentUntil) || 0, skateLocalRef.current) };
  // v228: teknoloji üssünden alınan jetpack / uçan kaykay (users/{uid}.gadgets) — satın alınca hemen kullanılsın
  const gadgetLocalRef = useRef({});
  const gadgetsRef = useRef({});
  gadgetsRef.current = { ...(player?.gadgets || {}), ...gadgetLocalRef.current };
  // v160.3 — başlangıç görevi 1: mini haritadan ışınlanınca tamamla (sadece görev o an 21 ise tek çağrı)
  const tpTaskRef = useRef(false);
  const onTeleported = () => {
    if (!player || player.onboardingRewardClaimed || tpTaskRef.current) return;
    if (currentOnboardingTaskId(player) !== 21) return;
    tpTaskRef.current = true;
    checkOnboardingProgress({ event: 'teleport' }).catch(() => {
      tpTaskRef.current = false;
    });
  };
  const { actions: daily } = useDailyActions();
  const { inventory } = useInventory();
  const { isBlocked } = useBlocks();
  const stageRef = useRef(null);
  const engineRef = useRef(null);
  const netRef = useRef(null);
  const miniRef = useRef(null);
  const bigRef = useRef(null);
  const imgRef = useRef(null);
  const blockedRef = useRef(isBlocked);
  blockedRef.current = isBlocked;
  const [ready, setReady] = useState(false);
  const [homeInside, setHomeInside] = useState(false); // v196: 3 katlı evin içindeyim
  const homeEvtRef = useRef(null);
  const [evlerOpen, setEvlerOpen] = useState(false); // v196: Müstakil › Evler listesi
  const [homeArcade, setHomeArcade] = useState(false); // v196: kendi evinde oyun
  const [homeGym, setHomeGym] = useState(null); // v199: evde serbest çalışma (spor aleti)
  const [homeStream, setHomeStream] = useState(null); // v196: evden yayın { chairId, houseId, items }
  const [homeJuke, setHomeJuke] = useState(false); // v202: evde müzik kutusu
  // v202: evde oyun / yayın açıkken avatar koltuktan kalkmasın (ok tuşları oyuna gider)
  const homeHold = Boolean(homeArcade || homeStream);
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng?.seatHold) return undefined;
    eng.seatHold('home', homeHold);
    return () => eng.seatHold('home', false);
  }, [homeHold]);
  useEffect(() => {
    if (!homeInside) setHomeJuke(false); // v202: evden çıkınca müzik kutusu penceresi kapanır
  }, [homeInside]);
  const homeInstrRef = useRef(null); // v198
  const gameStudioRef = useRef(null); // v228: oyunun stüdyoları (GameStudios)
  const [homeInfo, setHomeInfo] = useState(null); // v196: { name, owner, floor, mine } · v200: id, locked
  const homeInfoRef = useRef(null);
  homeInfoRef.current = homeInfo;
  const [homeSetReq, setHomeSetReq] = useState(0);
  // v167 — açılış sırası: 1 = diğer oyuncular + altın / şüphe + görevler, 2 = telefon, yayın, seçim, yakındakiler
  const bootWorld = useBootStage(1);
  const bootLive = useBootStageAfter(2, 1600); // v171: yayın / seçim düğmeleri en son (dinleyicileri var)
  useEffect(() => {
    if (ready) markCityReady();
  }, [ready]);
  const [view, setView] = useState('3d');
  const [zone, setZone] = useState(null);
  const [panel, setPanel] = useState(null);
  const [haracHide, setHaracHide] = useState(false); // v153: animasyon oynarken haraç penceresi gizli
  const [heistOn, setHeistOn] = useState(false); // v154: soygun videosu oynarken şehir arayüzü gizli
  const [heistWait, setHeistWait] = useState(false); // v166: video başlamadan önceki bekleme (Geç düğmesi)
  const heistSkipRef = useRef(false);
  const [toast, setToast] = useState(null);
  const [hitFx, setHitFx] = useState(null); // v193: çarpma ekran efekti
  const [msgs, setMsgs] = useState([]);
  const run = true; // v220: her zaman hızlı (koş düğmesi kalktı)
  const runRef = useRef(true);
  runRef.current = run;
  const [muted, setMuted] = useState(true);
  const [mapOpen, setMapOpen] = useState(false);
  void onClose; // v157.4: şehirden ana sayfaya çıkış yok
  // v157.4: alt çubuk — sohbet kapalıyken Çeteler · Soygun · Profil (oyun açılışında kapalı)
  // v159: sohbet modu HEP AÇIK (kapatma düğmesi yok); Çeteler · Soygun · Profil sağ altta, sohbetin yanında
  const chatOn = !guest;
  const coveredRef = useRef(covered); // v160: örtülüyken şehirde görünmeyiz (cityNet.setAway)
  coveredRef.current = covered;
  // v168: senaryo sinematiğinde / Rıza Amca'nın arabasındayken de ağda görünmeyiz (Amca sadece bu cihazda)
  const storyAwayRef = useRef(false);
  const storyRef = useRef(null);
  const [storyFlashBtn, setStoryFlashBtn] = useState(false);
  const onStoryAway = useCallback((on) => {
    storyAwayRef.current = Boolean(on);
  }, []);
  const [mekTab, setMekTab] = useState('soygun');
  const [watchId, setWatchId] = useState(null);
  // v157.4 — ÇETE KARARGAHLARI haritada: hangar sahipleri (gangs.hqSlot) + karargah tasarımları
  // sadece karargahlara yaklaşınca ya da "Aç" deyince okunur (oturumda bir kez, ~7 okuma)
  const gangRef = useRef(gangAlerts);
  gangRef.current = gangAlerts;
  const hqRef = useRef({ state: 'idle', bySlot: {}, byGang: {}, promise: null });
  const [, setHqTick] = useState(0); // v157.9: karargah sahipleri gelince düğmeler yenilensin
  const hqAreaRef = useRef(null);
  const lmenuRef = useRef(null); // v158
  const loadHq = useCallback(() => {
    const H = hqRef.current;
    const w = gangRef.current?.worldId;
    const e = engineRef.current;
    if (H.state !== 'idle') return H.promise;
    if (!w || !e?.hqSet) return Promise.resolve();
    H.state = 'loading';
    H.promise = (async () => {
      const snap = await getDocs(query(collection(db, `gangWorlds/${w}/gangs`), where('status', '==', 'active'), limit(20)));
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((g) => Number.isInteger(g.hqSlot) && g.hqSlot >= 0 && g.hqSlot < 6);
      list.forEach((g) => {
        H.bySlot[g.hqSlot] = g;
        H.byGang[g.id] = g.hqSlot;
        e.hqSet(g.hqSlot, { name: g.name });
      });
      H.state = 'done';
      setHqTick((n) => n + 1);
      // v159.1: şehirdeki karargah içleri kaldırıldı → tasarımlar artık okunmaz (karargah ekranı kendisi okur)
    })().catch(() => {
      H.state = 'idle';
    });
    return H.promise;
  }, []);
  const loadHqRef = useRef(loadHq);
  loadHqRef.current = loadHq;
  const [orgPanel, setOrgPanel] = useState(null); // 'gang' | 'intel' — şehrin içinde Çetem / Teşkilat paneli
  // v160.3: herhangi bir çetenin karargahına (Çeteler › Karargaha gir)
  const goHq = useCallback(async (gid) => {
    if (!gid) return false;
    await loadHqRef.current();
    const slot = hqRef.current.byGang[gid];
    if (!Number.isInteger(slot)) return false;
    // v159: karargahın kapısının önüne ışınlan + gerçek karargah ekranını aç (çıkınca kapının önündesin)
    if (!engineRef.current?.exitHq(slot)) return false;
    enterHqRef.current?.('gang', slot, gid);
    return true;
  }, []);
  const goMyHq = useCallback(() => goHq(gangRef.current?.gangId), [goHq]);
  // v160.3: karargahın içindeki Çeteler panelinden "Karargaha gir" (HqPanels olay gönderir)
  useEffect(() => {
    const on = (e) => {
      const gid = e.detail?.gangId;
      if (gid) goHq(gid);
    };
    window.addEventListener('neon-enter-gang-hq', on);
    return () => window.removeEventListener('neon-enter-gang-hq', on);
  }, [goHq]);
  // v160.3: mekânın içindeki hatırlatmadan "Git" (App mekânı kapatır, şehir o yere ışınlar)
  useEffect(() => {
    const on = (e) => {
      const t = e.detail?.target;
      if (!t) return;
      setPanel(null);
      setTimeout(() => (e.detail.visit ? visitVenueRef.current?.(t) : engineRef.current?.spawnAt(t)), 0);
    };
    window.addEventListener('neon-city-spawn', on);
    return () => window.removeEventListener('neon-city-spawn', on);
  }, []);
  const enterHqRef = useRef(onEnterHq);
  enterHqRef.current = onEnterHq;
  // Çeteler › "Aç": çete → şehirdeki kendi karargahına girilir; teşkilat → panel doğrudan açılır
  const cityHqNav = useMemo(
    () => ({
      enterHq: (k) => {
        setPanel(null);
        if (k === 'intel') {
          setOrgPanel('intel');
          return;
        }
        goMyHq().then((ok) => {
          if (!ok) enterHqRef.current?.(k); // karargahı haritada bulunamazsa eski yol
        });
      },
    }),
    [goMyHq]
  );
  // Mekanlar › mekâna git: şehrin içindeki mekâna doğrudan girilir (çıkınca mekânın önündesin)
  const visitVenueRef = useRef(null);
  visitVenueRef.current = (k) => {
    setPanel(null);
    const lt = VISIT_LOT[k];
    const e = engineRef.current;
    if (lt && e && (e.enterVenue(lt) || (lt === 'park' && (e.spawnAt('park'), true)))) return;
    onVisitVenue?.(k);
  };
  // v160.3: Çeteler › "Karargaha gir" — o çetenin karargahının kapısına ışınlan + karargaha gir
  const enterGangHqFromPanel = useCallback(
    (g) => {
      if (!g?.id) return;
      setPanel(null);
      setOrgPanel(null);
      goHq(g.id).then((ok) => {
        if (!ok) flashRef.current?.('Bu çetenin karargahı henüz açılmadı.');
      });
    },
    [goHq]
  );
  // v157.4: konum iğnesi — haritada boş bir yere dokun → yol tarifi (ok + mesafe, haritada çizgi)
  const pinRef = useRef(null);
  const [pinUi, setPinUi] = useState(null);
  const setPin = useCallback((p) => {
    pinRef.current = p ? { x: p.x, z: p.z } : null;
    if (!p) setPinUi(null);
  }, []);
  // v160 — YOL TARİFİ yollar üzerinden: iğneye düz çizgi yerine yol ağındaki en kısa rota
  // (şehirde yol ızgarası, dışarıda otoyol + Kervankent). Oyuncu 5 m yürüyünce / 2 sn'de bir yenilenir.
  const pinRouteRef = useRef(null);
  const pinPath = useCallback((mx, mz) => {
    const pin = pinRef.current;
    if (!pin) {
      pinRouteRef.current = null;
      return null;
    }
    const R = pinRouteRef.current;
    const now = performance.now();
    // v229: helikopterdeyken yol tarifi dümdüz (kuş uçuşu); binince / inince hemen değişir
    const air = Boolean(engineRef.current?.inAir?.());
    if (!R || R.pin !== pin || R.air !== air || Math.hypot(R.x - mx, R.z - mz) > 5 || now - R.at > 2000) {
      let pts = null;
      if (!air) {
        try {
          pts = navRoute({ x: mx, z: mz }, { x: pin.x, z: pin.z }); // v160.5: gerçek en kısa yol (köy / göl yolları dahil)
        } catch {
          pts = null;
        }
      }
      if (!pts || pts.length < 2) pts = [{ x: mx, z: mz }, { x: pin.x, z: pin.z }];
      if (Math.hypot(pts[0].x - mx, pts[0].z - mz) > 0.5) pts.unshift({ x: mx, z: mz });
      let len = 0;
      for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      pinRouteRef.current = { pin, air, x: mx, z: mz, at: now, pts, len };
    }
    return pinRouteRef.current;
  }, []);
  const [carCam, setCarCam] = useState('out'); // v149 — araba içi kamera
  // v149 — stadyum: içindeyken Futbol düğmesi, maç saatinde maç seçici (her cihazda ayrı)
  const [inStadium, setInStadium] = useState(false);
  const [inPist, setInPist] = useState(false);
  const [atPump, setAtPump] = useState(false); // v156
  const [atTirLot, setAtTirLot] = useState(false); // v177: tır satış noktası (yürürken)
  const [stableNear, setStableNear] = useState(null); // v177: köy ahırı (at / deve)
  const [atBikeShop, setAtBikeShop] = useState(false); // v177: parktaki bisikletçi
  const [atSkate, setAtSkate] = useState(false); // v219: aktivite parkındaki kaykay büfesi
  const [skating, setSkating] = useState(null); // v223: kaykaydayken sol üstte 🚪 İn ('on' | 'air')
  // v177 — kiralık bisiklet: { end (yerel ms) } · binikken süre dolunca 1 dk daha alınır, inikken bisiklet kaybolur
  const [rent, setRent] = useState(null);
  const rentRef = useRef(null);
  rentRef.current = rent;
  const [fueling, setFueling] = useState(false); // v156 // v154: yarış pisti alanı (tribün / pit)
  // v157 — mekânın içi / dış dünya / yükleme yüzdesi / yatay mod / sürerken sohbet
  const [venue, setVenue] = useState(null);
  const [place, setPlace] = useState(null);
  const [spot, setSpot] = useState(null);
  const [bizOpen, setBizOpen] = useState(false);
  const [loadPct, setLoadPct] = useState(0);
  // v157.9: telefon yan çevrilince (alçak + geniş ekran) yatay düzen — yan sütunlar alt çubuğun yanına iner
  const isLand = () => typeof window !== 'undefined' && window.innerWidth > window.innerHeight && window.innerHeight < 560;
  const [landscape, setLandscape] = useState(isLand);
  useEffect(() => {
    const on = () => setLandscape(isLand());
    window.addEventListener('resize', on);
    window.addEventListener('orientationchange', on);
    return () => {
      window.removeEventListener('resize', on);
      window.removeEventListener('orientationchange', on);
    };
  }, []);
  const [driveChat, setDriveChat] = useState(false);
  const [gameVenueKey, setGameVenueKey] = useState(null); // oyunun mekân katmanı (VenueLayer) — çıkınca 3 sn sonra kapanır
  // v202: mekân katmanı açılış bittikten sonra (aşama 3) boşta önceden yüklenir — ilk mekâna girişte beklenmesin
  useEffect(
    () =>
      whenBootStage(3, () => {
        const go = () => loadVenueLayer().catch(() => {});
        if (typeof window !== 'undefined' && window.requestIdleCallback) window.requestIdleCallback(go, { timeout: 5000 });
        else setTimeout(go, 1500);
      }),
    []
  );
  const venueApiRef = useRef(null);
  const gameVenueDef = useMemo(() => (gameVenueKey && VENUES[gameVenueKey] ? { ...VENUES[gameVenueKey], key: gameVenueKey } : null), [gameVenueKey]);
  // v154: şehir açıkken yarış ekranı / yarış balonu şehrin üstünde görünsün
  useEffect(() => {
    document.body.classList.add('ns-city-open');
    return () => document.body.classList.remove('ns-city-open');
  }, []);
  const [matchIdx, setMatchIdx] = useState(0);
  const [, setScoreTick] = useState(0);
  const toggleCarCam = () => {
    const m = carCam === 'in' ? 'out' : 'in';
    setCarCam(m);
    engineRef.current?.setCarCam(m);
    if (m === 'in') flash('🎥 Araba içi · etrafa bakmak için ekranı kaydır');
  };
  // v147.1 performans: konum 10 Hz gelir ama ekran (React) sadece görünen şey değişince
  // yeniden çizilir; mini harita doğrudan tuvale çizilir.
  const hudRef = useRef({ x: 0, z: 0, yaw: 0 });
  const [hud, setHud] = useState({ driving: false, riding: false, drive: null });
  const [gen, setGen] = useState(0);
  const [fatal, setFatal] = useState(false);
  const drawMiniRef = useRef(null);
  const [mapTick, setMapTick] = useState(0);
  const [imgOk, setImgOk] = useState(false);
  const [online, setOnline] = useState(0);
  const [nearby, setNearby] = useState([]);
  const [offline, setOffline] = useState(false);
  const [card, setCard] = useState(null);
  const [report, setReport] = useState(null);
  const [chatOpen, setChatOpen] = useState(false); // v151: sohbet geçmişi açık mı
  // v193: sohbet büyütülünce (ve yeni mesaj gelince) en alta — en yeni mesajlar görünsün (eskiden en üstte açılıyordu)
  const chatFeedRef = useRef(null);
  useLayoutEffect(() => {
    const el = chatFeedRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chatOpen, msgs]);
  // v151 — meslek (ticari araç): sürülen aracın belgesi + iş durumu
  const [myVeh, setMyVeh] = useState(null);
  // v197: garajda her oyuncu KENDİ favori aracını görür (users.favGarage — sunucu ❤️ ve eve girişte yazar)
  const favGarageSig = player?.favGarage === undefined ? '' : JSON.stringify(player.favGarage || null);
  useEffect(() => {
    if (!ready || !favGarageSig) return;
    const g = JSON.parse(favGarageSig);
    engineRef.current?.homeGarage?.(g?.cid || null, g?.mods || null, g?.id || null);
  }, [ready, favGarageSig]);
  const [jobUi, setJobUi] = useState(null);
  const [jobPaid, setJobPaid] = useState(null);
  const jobRef = useRef(null);
  const [busy, setBusy] = useState(null);
  const [sellResult, setSellResult] = useState(null);
  const toastT = useRef(0);
  const holdT = useRef(0);
  const namesRef = useRef(new Map());

  const flash = useCallback((t) => {
    setToast(t);
    clearTimeout(toastT.current);
    toastT.current = setTimeout(() => setToast(null), 2600);
  }, []);
  const flashRef = useRef(flash);
  flashRef.current = flash;

  // v151 — meslek koşturucusu (işler art arda; sunucu öder)
  useEffect(() => {
    const r = createJobRunner({
      engine: () => engineRef.current,
      call: (payload) => shopAction(payload),
      onUi: (u) => setJobUi(u),
      onToast: (t) => flash(t),
      onPaid: (p) => {
        setJobPaid(p);
        setTimeout(() => setJobPaid((x) => (x === p ? null : x)), 4200);
      },
    });
    jobRef.current = r;
    const iv = setInterval(() => r.tick(0.1), 100);
    return () => {
      clearInterval(iv);
      r.stop(true);
      jobRef.current = null;
    };
  }, [flash]);

  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      setImgOk(true);
    };
    img.src = mapImg;
  }, []);

  // --- motor + ağ (ekran açıkken bir kez kurulur) ---------------------------------------
  const avatar = player?.avatar || null;
  // v159 — "OYUNCU" ADI DÜZELTMESİ: şehir açılırken oyuncu belgesi henüz gelmemişse ad 'Oyuncu'
  // olarak donup kalıyordu (kendi etiketimiz + diğerlerine yayınlanan profil). Gerçek ad (realName)
  // gelince hem kendi etiketimiz hem yayınlanan profil güncellenir; gerçek ad yokken profil yazılmaz.
  const realName = String(player?.displayName || user?.displayName || '').trim();
  const myName = realName || (guest ? 'Misafir' : 'Oyuncu'); // v192: misafirin etiketi
  // v159.1: diğer oyunculara giden profil SADECE oyuncu belgesi (users) geldikten sonra yazılır — eskiden
  // giriş hesabının ilk adı (Google/kayıt adı) ve varsayılan görünüm yayınlanıyordu
  const pubName = player ? String(player.displayName || '').trim() : null;
  const startRef = useRef({ avatar, myName, spawn, pubName });
  startRef.current = { ...startRef.current, avatar: avatar || startRef.current.avatar, myName: realName ? myName : guest ? 'Misafir' : startRef.current.myName, pubName: pubName ?? startRef.current.pubName };
  const uid = user?.uid || (guest ? '__guest__' : null);
  useEffect(() => {
    if (!uid) return undefined;
    const isGuest = uid === '__guest__';
    let eng = null;
    let net = null;
    let shared = null; // v219: helikopter / toplar (küçük RTDB düğümleri)
    let tickT = 0;
    let lastCrash = 0;
    const st = startRef.current;
    let tries = 0;
    let t = 0;
    let dead = false;
    const start = async () => {
      // v147.1: grafik kurulamazsa ekran çökmesin (eskiden ana sayfaya atıyordu) — birkaç kez dene
      try {
        // v157: şehir + mekânlar + dış dünya adım adım kurulur (telefonda tek uzun donma olmasın)
        const warm = takeWarmWorld((p) => !dead && setLoadPct(p));
        const world = await (warm || prepareCityWorld({ lazy: lazyWorld(), mobile: IS_MOBILE_DEVICE, onStep: (p) => !dead && setLoadPct(p) }));
        if (dead) return;
        // v226: oyuncu belgesi (avatar) henüz gelmediyse en çok 3 sn beklenir — avatar önce VARSAYILAN
        // görünüp sonra kendi görünümüne dönüşmesin (genelde şehir kurulurken çoktan gelmiş olur)
        if (!isGuest && startRef.current.pubName == null) {
          const t0 = Date.now();
          while (!dead && startRef.current.pubName == null && Date.now() - t0 < 3000) await new Promise((r) => setTimeout(r, 60));
          if (dead) return;
        }
        build(world);
      } catch (err) {
        console.error('Şehir kurulamadı:', err);
        try {
          eng?.dispose();
        } catch {
          /* yoksay */
        }
        eng = null;
        tries += 1;
        if (dead) return;
        if (tries < 3) t = setTimeout(start, 700 * tries);
        else setFatal(true);
      }
    };
    const build = (world) => {
      shared = createSharedNet({ readOnly: isGuest });
      eng = createCityEngine(stageRef.current, {
        world,
        uid,
        guest: isGuest,
        admin: isAdminUid(uid), // v225: admin araçları (jetpack / uçan kaykay)
        gadgets: (k) => Boolean(gadgetsRef.current?.[k]), // v228: teknoloji üssünden alınanlar
        stream: true, // v227: bölge akışı — uzak parçalar bellekte sıkıştırılır (sadece telefonda)
        sharedNet: shared,
        cityAction: (p) => shopAction(p), // v219: kaykay kirası (shopAction › stable)
        skateState: () => ({ ...skateRef.current, until: Math.max(skateRef.current.until, skateLocalRef.current) }), // v221: kiralayınca hemen binilsin
        avatar: startRef.current.avatar || st.avatar, // v226: kurulduğu andaki (güncel) görünüm
        name: startRef.current.myName || st.myName,
        spawn: st.spawn,
        onInteract: (z) => setZone(z),
        onTick: (s) => {
          hudRef.current = s;
          // v157.4: karargahlara yaklaşınca çetelerin adları + karargah tasarımları (bir kez)
          const ha = hqAreaRef.current;
          if (ha && hqRef.current.state === 'idle' && (s.x - ha.x) ** 2 + (s.z - ha.z) ** 2 < (ha.r + 90) ** 2) loadHqRef.current?.();
          // v157: mekânın içi / dış dünyadaki yer adı / yol üstü istasyonu
          setVenue((v) => (v === (s.venue || null) ? v : s.venue || null));
          setPlace((v) => (v === (s.place || null) ? v : s.place || null));
          setSpot((v) => {
            const k = s.spot ? s.spot.map((a) => a.id).join('|') : '';
            return (v ? v.map((a) => a.id).join('|') : '') === k ? v : s.spot || null;
          });
          setInStadium((v) => (v === (s.area === 'stadyum') ? v : s.area === 'stadyum'));
          const ip = !s.venue && inPistArea(s.x, s.z); // v219: Neon Şehir Pisti şehrin dışında
          setInPist((v) => (v === ip ? v : ip));
          // v156: arabayla pompaların yanında mı? (⛽ Benzin al)
          const atPump = Boolean(s.driving && s.car && Math.hypot(s.car.x - PUMPS.x, s.car.z - PUMPS.z) < PUMPS.r);
          setAtPump((v) => (v === atPump ? v : atPump));
          const tl = !s.driving && !s.riding && atTirLotOf(s.x, s.z);
          setAtTirLot((v) => (v === tl ? v : tl));
          const sa = !s.driving && !s.riding && s.mode !== 'city' ? stableAt(s.x, s.z)?.animal || null : null;
          setStableNear((v) => (v === sa ? v : sa));
          const bs = !s.driving && !s.riding && Math.hypot(s.x - BIKE_SHOP.x, s.z - BIKE_SHOP.z) < BIKE_SHOP.r;
          setAtBikeShop((v) => (v === bs ? v : bs));
          const sk = !s.driving && !s.riding && Math.hypot(s.x - SKATE_KIOSK.x, s.z - SKATE_KIOSK.z) < SKATE_KIOSK.r;
          setAtSkate((v) => (v === sk ? v : sk));
          const skv = s.skate?.on ? (s.skate.air ? 'air' : 'on') : null; // v223
          setSkating((v) => (v === skv ? v : skv));
          drawMiniRef.current?.();
          // v166: sadece sürüş durumu + araç adı (hız göstergesi LiveSpeedo'da ayrı güncellenir)
          setHud((h) => {
            const nm = s.drive?.name || null;
            const same = h.driving === Boolean(s.driving) && h.riding === Boolean(s.riding) && (h.drive?.name || null) === nm;
            return same ? h : { driving: Boolean(s.driving), riding: Boolean(s.riding), drive: s.drive ? { name: nm } : null };
          });
        },
        onReady: () => {
          setReady(true);
          // v225: admin — önceki oturum ön plandayken beklenmedik kapandıysa son bellek durumu (localStorage 'neon.crashlog')
          setTimeout(() => {
            try {
              const c = isAdminUid(uid) ? engineRef.current?.crashInfo?.() : null;
              if (c && c.vis) flash(`⚠️ Önceki oturum kapandı · ${c.up} sn · doku ${c.tex} · geo ${c.geo} · shader ${c.prog}${c.heap ? ` · JS ${c.heap}/${c.lim} MB` : ''} · ${c.pl} oyuncu ${c.car} araç · ${c.st}${c.cold ? ` · akış ${c.cold} parça` : ''}`);
            } catch {
              /* yoksay */
            }
          }, 1500);
        },
        onPlayerTap: (id) => setCard(id),
        onEvent: (e) => {
          if (e.type === 'home') setHomeInside(e.inside); // v196
          if (e.type === 'skateRent') skateLocalRef.current = Math.max(skateLocalRef.current, Number(e.until) || 0); // v219
          if (e.type === 'dineEnd') setDineK((n) => n + 1); // v219: masadan kalktı, yemek kalktı
          if (e.type === 'homeTap' || e.type === 'homeDrop') homeEvtRef.current?.(e); // v196: tasarımda dokunuş + sürükle-bırak
          if (e.type === 'crash') jobRef.current?.crash(e.speed);
          // v193: çarpınca 💥 yazısı yerine kısa bir ekran kenarı kızarması (sertliğe göre); kıvılcım / sarsıntı motorda
          if (e.type === 'crash' && e.speed > 7 && Date.now() - lastCrash > 600) {
            lastCrash = Date.now();
            setHitFx({ k: lastCrash, a: Math.min(1, (e.speed - 6) / 14) });
          }
          if (e.type === 'carOver') flash('🙃 Araba devrildi · döndürmek için sola / sağa bas (ya da in)'); // v242
          if (e.type === 'stadiumGoal' && e.inside) flash(`⚽ GOOOL! ${e.name}${e.scorer ? ` · ${e.scorer}` : ''} · ${e.home} ${e.hs}-${e.as} ${e.away}`);
          if (e.type === 'rideLost') {
            netRef.current?.releaseSeat();
            flash('🚗 Araba gitti');
          }
          if (e.type === 'rideEject') netRef.current?.releaseSeat(); // v216.3: sürücü fırladı, yolcu da fırladı → koltuk boşalır
          // telefon grafik belleğini geri aldıysa şehir sessizce yeniden kurulur
          if (e.type === 'contextLost') setTimeout(() => setGen((g) => g + 1), 400);
        },
      });
      engineRef.current = eng;
      eng.setRun?.(runRef.current); // v160.3: hızlı koşma (varsayılan açık)
      setLiveCityEngine(eng); // v147: Sixtagram'daki şehir fotoğrafları bu motorla çizilir
      hqAreaRef.current = eng.hqArea?.() || null;
      if (import.meta.env?.DEV) window.__cityEng = eng;
      // v192: misafir de diğer oyuncuları görür (sadece izler, hiçbir şey yazmaz) — eskiden şehir bomboştu
      // v167: diğer oyuncular (ağ) şehir çizilip oturduktan sonra gelir (açılış 1. aşama) — şehir kurulurken
      // aynı anda 15-20 oyuncunun avatarı / arabası yağıp ilk saniyeleri kastırmasın
      offNet = whenBootStage(1, () => {
        if (dead || engineRef.current !== eng) return;
        startNet();
      });
    };
    const startNet = () => {
      const cur = startRef.current; // v167: ağ biraz sonra başladığı için o anki (güncel) ad / görünüm
      net = createCityNet({
        uid,
        readOnly: isGuest,
        name: cur.pubName || null,
        avatar: cur.pubName != null ? cur.avatar : null,
        onPlayer: (id, rec) => {
          if (blockedRef.current(id)) return eng.removePlayer(id);
          namesRef.current.set(id, { n: rec.n, a: rec.a });
          eng.upsertPlayer(id, rec);
        },
        onPlayerGone: (id) => eng.removePlayer(id),
        onCar: (id, rec) => (blockedRef.current(id) ? eng.removeCar(id) : eng.upsertCar(id, rec)),
        onCarGone: (id) => eng.removeCar(id),
        onChat: (id, text, pr) => {
          if (blockedRef.current(id)) return;
          if (eng.canHear && !eng.canHear(id)) return; // v244: uzaktakinin mesajı görünmez
          const n = pr?.n || namesRef.current.get(id)?.n || 'Oyuncu';
          eng.playerSay(id, text);
          setMsgs((m) => [...m.slice(-80), { id: `${id}_${Date.now()}`, uid: id, name: n, text }]);
        },
        onStatus: (s) => setOffline(s === 'offline'),
      });
      netRef.current = net;
      tickT = setInterval(() => {
        // v225: arka planda sadece yolcuyken: koltuk arabayla gider, konum kaydı da (yoksa başkaları bizi eski yerde oturur görüyordu)
        if (document.hidden) {
          if (eng.bgTick?.()) net.tick(eng.getNetState(), eng.getNetCar());
          return;
        }
        // v160: karargah / ev / işletme şehrin üstündeyken kapının önünde görünmeyiz
        // v226: örtülüyken (karargah / ev / işletme üstte) çevre dinlemesi de bırakılır (bkz. cityNet.setAway)
        net.setAway(coveredRef.current || storyAwayRef.current, coveredRef.current);
        if (coveredRef.current || storyAwayRef.current) return;
        net.tick(eng.getNetState(), eng.getNetCar());
      }, 100);
    };
    let offNet = () => {};
    setReady(false);
    setLoadPct(0);
    t = setTimeout(start, 60);
    return () => {
      dead = true;
      offNet();
      clearTimeout(t);
      clearInterval(tickT);
      net?.stop();
      setLiveCityEngine(null);
      eng?.dispose();
      shared?.dispose();
      engineRef.current = null;
      netRef.current = null;
    };
  }, [uid, flash, gen]); // sadece kullanıcı değişince / grafik yeniden kurulunca (user nesnesi yenilenince şehir baştan kurulmasın)

  // motor yeniden kurulursa kamera tercihi korunur
  useEffect(() => {
    if (ready) engineRef.current?.setCarCam(carCam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  // avatar sonradan değişirse (giyinme vb.)
  useEffect(() => {
    if (!ready) return;
    if (avatar) engineRef.current?.setAvatar(avatar);
    if (realName) engineRef.current?.setMyName?.(realName);
    if (pubName != null) netRef.current?.setProfile(pubName || null, avatar);
  }, [ready, avatar, realName, pubName]);
  // engellenen oyuncular anında kaybolsun
  useEffect(() => {
    namesRef.current.forEach((_, id) => {
      if (isBlocked(id)) {
        engineRef.current?.removePlayer(id);
        engineRef.current?.removeCar(id);
      }
    });
    netRef.current?.resync?.(); // v191: ağ katmanı sadece değişenleri gönderir → engeli kalkan da yeniden gelsin
  }, [isBlocked]);
  // uygulama arka plana geçince dur
  useEffect(() => {
    const on = () => {
      const e = engineRef.current;
      if (!e) return;
      if (document.hidden) {
        e.pause();
        e.hidden(true);
      } else if (!covered && !watchId && (!panel || !['phone', 'map', 'futbol', 'gangs', 'soygun', 'profile'].includes(panel.kind))) {
        e.resume();
        e.hidden(false);
      }
    };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [panel, watchId, covered]);
  // telefon açıkken sahne durur (pil + ısınma)
  const raceHid = useRef(false);
  const [phoneApp, setPhoneApp] = useState(null); // v160.5: telefonda açık uygulama
  useEffect(() => {
    const e = engineRef.current;
    if (!e || !ready) return;
    if (covered) {
      e.pause();
      e.hidden(true);
      e.releaseGpu?.();
      e.streamTrim?.(); // v227: yakın çevre dışındaki şehir / dış dünya parçaları bellekte sıkıştırılır
      // v226: şehir arkada beklerken (karargah / ev / işletme) motor durduğu için kendi doku süpürmesi de
      // çalışmıyordu. Çevre dinlemesi bırakılınca (cityNet) giden oyuncuların avatar dokuları / 3D
      // görünümleri burada bırakılır → karargahta telefonun belleği rahatlar.
      const sw = setInterval(() => sweepAvatarTextures(performance.now(), 8000), 10_000);
      return () => clearInterval(sw);
    }
    // v159 — YARIŞTA OYUNDAN ATMA: şampiyona / antrenman / bahisli yarış şehrin üstünde açıkken şehir
    // sadece duruyordu; şehrin bütün çizim verisi (binalar, araçlar, dokular) grafik belleğinde kalıyor,
    // yarışın kendi tuvaliyle birlikte zayıf telefonlarda bellek taşıp uygulama kapanıyordu. Artık
    // yarış sürerken şehir grafik belleğini bırakır (dönünce yakından uzağa yeniden yüklenir) ve
    // şehirdeki araba motoru sesi de susar.
    if (raceFull && !heistOn) {
      e.pause();
      e.hidden(true);
      e.releaseGpu?.();
      raceHid.current = true;
      return undefined;
    }
    if (raceHid.current) {
      raceHid.current = false;
      e.hidden(false);
    }
    if (panel?.kind === 'phone' || panel?.kind === 'futbol' || panel?.kind === 'gangs' || panel?.kind === 'soygun' || panel?.kind === 'profile' || watchId) {
      if (!heistOn) e.pause();
      else e.resume();
      // v160.5 — SIXTAGRAM'DA OYUNDAN ATMA (iPhone): telefonda Sixtagram açıkken şehir sadece
      // duruyordu; şehrin bütün grafik verisi bellekte kalırken akıştaki fotoğraflar da çözülünce
      // iOS sayfayı kapatıyordu. Sixtagram açıkken şehir grafik belleğini bırakır (yarıştaki gibi;
      // dönünce yakından uzağa yeniden yüklenir).
      if (IS_MOBILE_DEVICE && !heistOn && panel?.kind === 'phone' && phoneApp === 'sixtagram') e.releaseGpu?.();
    }
    else e.resume();
    return undefined;
  }, [panel, ready, raceFull, watchId, heistOn, covered, phoneApp]);
  // v170 — şehir görünürken telefon istekleri (üst bildirim şeridi, Oyuncu Kartı → 💬 Mesaj) şehrin
  // kendi telefonunda açılır. Eskiden ana sayfanın telefonu şehrin ALTINDA görünmeden açılıyordu.
  const panelKindRef = useRef(null);
  panelKindRef.current = panel?.kind || null;
  useEffect(() => {
    if (covered) return undefined;
    const off = setCityPhoneHost((app) => setPanel({ kind: 'phone', app, k: Date.now() }));
    // telefon zaten açıksa PhoneScreen kendisi ChatsApp'a geçer; kapalıysa açılır, ChatsApp bekleyen sohbeti alır
    const onDm = () => {
      if (panelKindRef.current !== 'phone') setPanel({ kind: 'phone', app: 'chatsapp', k: Date.now() });
    };
    window.addEventListener(OPEN_DM_EVENT, onDm);
    return () => {
      off();
      window.removeEventListener(OPEN_DM_EVENT, onDm);
    };
  }, [covered]);
  // v170 — CHATSAPP'TA YAZARKEN OYUNDAN ATMA: telefonda yazı alanına dokununca klavye açılır, oyunun
  // bütün sayfası küçülüp yeniden çizilir. Şehrin grafik verisi (binalar, araçlar, dokular) o sırada
  // bellekte durduğu için zayıf / orta telefonlarda bellek taşıp oyun kapanıyordu (Sixtagram'daki gibi).
  // Artık telefonda bir yazı alanı seçilince şehir grafik belleğini bırakır; telefon kapanınca yakından
  // uzağa kendiliğinden geri yüklenir. Okuma / yazma yok — sadece telefonun kendi belleği.
  useEffect(() => {
    if (!IS_MOBILE_DEVICE || !ready || heistOn || panel?.kind !== 'phone') return undefined;
    const TYPING = new Set(['text', 'search', 'email', 'number', 'tel', 'password', 'url']);
    const on = (ev) => {
      const t = ev.target;
      if (!t) return;
      const typing = t.tagName === 'TEXTAREA' || t.isContentEditable || (t.tagName === 'INPUT' && TYPING.has(String(t.type || 'text').toLowerCase()));
      if (typing) engineRef.current?.releaseGpu?.();
    };
    document.addEventListener('focusin', on);
    return () => document.removeEventListener('focusin', on);
  }, [panel, ready, heistOn]);
  // v157.9: karargah düzenlemesinden dönüş — şehir kapanmadan bekledi; çizici geri alınır ve
  // düzenlenen karargahın iç tasarımı yeniden okunur (tek okuma)
  const wasCovered = useRef(false);
  useEffect(() => {
    const e = engineRef.current;
    if (covered) {
      wasCovered.current = true;
      return;
    }
    if (!wasCovered.current || !e || !ready) return;
    wasCovered.current = false;
    e.streamResume?.(); // v227: soğutma durur, kapının çevresi hemen açılır
    e.reclaim?.();
    e.hidden(false);
  }, [covered, ready]);

  // --- v149 STADYUM: sponsor panoları, maç seçici, saha kilidi ---------------------------
  const { sponsors, matches, matchHour } = useStadiumMatches(inStadium && Boolean(user));
  useEffect(() => {
    if (ready) engineRef.current?.setStadiumSponsors(sponsors);
  }, [ready, sponsors]);
  const curMatch = matches.length ? matches[((matchIdx % matches.length) + matches.length) % matches.length] : null;
  useEffect(() => {
    if (ready) engineRef.current?.setStadiumMatch(curMatch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, curMatch?.id]);
  // maç saatinde (maç varsa) sahaya girilmez
  const pitchLocked = matchHour && matches.length > 0;
  useEffect(() => {
    if (ready) engineRef.current?.setPitchLock(pitchLocked);
  }, [ready, pitchLocked]);
  // seçicideki skor / dakika
  useEffect(() => {
    if (!inStadium || !curMatch) return undefined;
    const iv = setInterval(() => setScoreTick((n) => n + 1), 4000);
    return () => clearInterval(iv);
  }, [inStadium, curMatch]);
  const curLive = curMatch ? liveState(curMatch) : null;
  // v157 — mekândan çıkınca liste kapanır; oyunun mekân katmanı (camii, banka…) içeride kurulur,
  // çıkıldıktan 3 sn sonra kapanır (kapıda gidip gelince konum kaydı tekrar tekrar yazılmasın)
  // v196: cafe / bar bahçesine (masalı alan) girince de sipariş verilir
  const terraceVenue = !venue && zone?.kind === 'terrace' ? zone.venue : null;
  const walkVenue = venue || terraceVenue;
  useEffect(() => {
    setBizOpen(false);
    const gk = VENUE_UI[walkVenue]?.game || null;
    if (gk) {
      setGameVenueKey(gk);
      return undefined;
    }
    const t = setTimeout(() => setGameVenueKey(null), 3000);
    return () => clearTimeout(t);
  }, [walkVenue]);
  // mekân katmanının istediği motor işlevleri (konuşma balonu, oda içi konum)
  const venueEngRef = useRef(null);
  if (!venueEngRef.current) {
    venueEngRef.current = {
      say: (id, line) => engineRef.current?.npcSay(id, line),
      venueNpc: (id, o) => engineRef.current?.venueNpcSet?.(id, o), // v197: camide oyundaki imam
      getSelfState: () => engineRef.current?.venueLocal?.() || null,
      approach: () => false,
      setSelfTicket: () => {},
      city: true, // v160.4 — mekân katmanı şehirde (HouseScreen değil)
      setHolding: (p) => engineRef.current?.setHolding?.(p), // v160.4 — belediye çaycısı
      // v198: cafe / bar siparişini bot garson getirir; varınca ürün elde (2 dk)
      deliver: (npcId, product, opts) => engineRef.current?.npcDeliver?.(npcId, product, () => holdFor(product), opts), // v221: opts → konuşma (belediye çaycısı)
      cityEng: () => engineRef.current, // v196 — internet kafede yayın (kamera görüntüsü şehir motorundan)
    };
  }
  const rotated = false; // v157.1: yatay mod kaldırıldı

  // kişi sayısı (yakındakiler) — 2 sn'de bir motorun haritasından
  useEffect(() => {
    if (!ready) return undefined;
    const iv = setInterval(() => {
      setOnline(engineRef.current?.remoteCount?.() || 0);
      // v150 — 👥 Yakındakiler (profil buradan açılır; oyuncuya dokunmak profil açmaz)
      const ids = (engineRef.current?.nearbyPlayers?.() || []).filter((id) => !blockedRef.current(id));
      setNearby((cur) => (cur.join(',') === ids.join(',') ? cur : ids));
    }, 2000);
    return () => clearInterval(iv);
  }, [ready]);

  const lots = useMemo(() => (ready ? engineRef.current?.lots || [] : []), [ready]);
  const mapping = useMemo(() => (lots.length ? buildMapping(lots) : null), [lots]);

  // --- v157 mini harita (prototipteki çizim haritası: şehir, otoyol, Kervankent, köyler) ------------
  const mmK = useRef(1.45);
  const miniBootedRef = useRef(false); // v226: mini harita bir kez kurulduysa sonraki çizimler beklemez
  useEffect(() => {
    if (!ready) return undefined;
    // v226 AÇILIŞ AKICILIĞI: mini haritanın ilk çizimi (haritanın kurulması, telefonda ~0,3-1 sn) şehrin
    // göründüğü İLK ANDA yapılıyordu → oyun açılır açılmaz takılma. Artık şehir göründükten sonra, telefon
    // boştayken (en geç ~1,5 sn) kurulur; o zamana kadar mini harita boş durur.
    const drawMini = () => {
      const eng = engineRef.current;
      const c = miniRef.current;
      if (!eng || !c) return;
      const gm = eng.map();
      const me = eng.mapSelf();
      const g = c.getContext('2d');
      const cw = c.clientWidth || 124;
      const dpr = c.width / cw || 2;
      // şehirde yakın, otoyolda (hızlıyken) uzak
      const kT = me.mode === 'hwy' ? (me.speed > 8 ? 0.55 : 0.95) : me.mode === 'town' ? 1.25 : 1.45;
      mmK.current += (kT - mmK.current) * 0.15;
      const h = hudRef.current.yaw + Math.PI; // bakış yönü
      const rot = -Math.PI / 2 - Math.atan2(Math.cos(h), Math.sin(h));
      const jr = eng.jobRoutePts?.();
      let path = jr && jr.pts.length > 1 ? jr.pts.map((p) => [p.x, p.z]) : null;
      const pin = pinRef.current;
      if (pin) {
        const straight = Math.hypot(pin.x - me.x, pin.z - me.z);
        if (straight < 9) {
          pinRef.current = null;
          pinRouteRef.current = null;
          setPinUi(null);
          flashRef.current?.('📍 Vardın');
        } else {
          // v160: ok rotanın ilerisindeki noktayı gösterir, mesafe yol boyunca
          const R = pinPath(me.x, me.z);
          const dist = Math.round(Math.max(straight, R?.len || 0));
          let aim = pin;
          if (R) {
            for (let i = 1; i < R.pts.length; i++) {
              if (Math.hypot(R.pts[i].x - me.x, R.pts[i].z - me.z) > 8) {
                aim = R.pts[i];
                break;
              }
            }
          }
          let a = Math.atan2(aim.x - me.x, aim.z - me.z) - h;
          a = Math.atan2(Math.sin(a), Math.cos(a));
          const dir = Math.round((-a * 180) / Math.PI / 4) * 4;
          setPinUi((u) => (u && u.dir === dir && Math.abs(u.dist - dist) < 3 ? u : { dir, dist }));
          if (!path) path = R ? R.pts.map((p) => [p.x, p.z]) : [[me.x, me.z], [pin.x, pin.z]];
        }
      }
      const target = path ? { x: path[path.length - 1][0], z: path[path.length - 1][1] } : null;
      gm.draw(g, c.width, c.height, { cx: me.x, cz: me.z, k: mmK.current * (cw / 124), rot, dpr, oy: (c.clientHeight || 124) * 0.58 }, { truck: { x: me.x, z: me.z, yaw: me.driving ? me.yaw : h }, target, path, parked: !me.driving && me.car ? me.car : null, walker: !me.driving, others: (eng.remoteMapPts?.() || []).filter((o) => !blockedRef.current(o.uid)) });
      // kuzey işareti
      const nx = Math.cos(rot - Math.PI / 2);
      const ny = Math.sin(rot - Math.PI / 2);
      const r = cw / 2 - 9;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.beginPath();
      g.arc(cw / 2 + nx * r, cw / 2 + ny * r, 7, 0, Math.PI * 2);
      g.fillStyle = '#ffffff';
      g.fill();
      g.fillStyle = '#d0302a';
      g.font = '900 10px system-ui';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('K', cw / 2 + nx * r, cw / 2 + ny * r + 0.5);
      g.setTransform(1, 0, 0, 1, 0, 0);
    };
    let idle = 0;
    const go = () => {
      drawMiniRef.current = drawMini;
      drawMini();
    };
    // ilk kurulumdan sonraki yeniden çizimlerde (pin / rota değişince) beklemeye gerek yok
    if (miniBootedRef.current) go();
    else {
      const t = setTimeout(() => {
        miniBootedRef.current = true;
        if (window.requestIdleCallback) idle = window.requestIdleCallback(go, { timeout: 900 });
        else go();
      }, 600);
      return () => {
        clearTimeout(t);
        if (idle && window.cancelIdleCallback) window.cancelIdleCallback(idle);
        drawMiniRef.current = null;
      };
    }
    return () => {
      drawMiniRef.current = null;
    };
  }, [ready, pinPath]);
  void mapping;
  void imgOk;

  // --- geri tuşu: panel → araba → yolculuk → şehirden çık ------------------------------------
  // v157.4: oyun şehirde açılır (ana sayfa yok) — şehirde açık bir şey yokken geri tuşu çıkış sorusuna gider
  useBackClose(Boolean(report || card || mapOpen || chatOpen || watchId || orgPanel || panel || hud.driving || hud.riding), () => {
    const e = engineRef.current;
    if (report) return setReport(null);
    if (card) return setCard(null);
    if (mapOpen) return setMapOpen(false);
    if (chatOpen) return setChatOpen(false);
    if (watchId) return setWatchId(null);
    if (orgPanel) return setOrgPanel(null);
    if (panel?.kind === 'camera') return closeCamera();
    if (panel) return setPanel(null);
    if (e?.isDriving()) return e.exitCar();
    if (e?.isRiding()) {
      e.rideEnd();
      netRef.current?.releaseSeat();
      return undefined;
    }
    return undefined;
  });

  const toggleView = () => {
    const v = view === '3d' ? '2d' : '3d';
    setView(v);
    engineRef.current?.setView(v);
  };

  // --- araba -------------------------------------------------------------------------------
  const callCar = (c, veh) => {
    // v150: aracın kayıtlı modifiyesiyle (şehirde modifiyeli hali görünür)
    const r = engineRef.current.callCar(c.id, veh?.mods || null);
    if (r.ok && rentRef.current) setRent(null); // v177: kendi aracını çağırınca kiralık bisiklet teslim edilir
    setPanel(null);
    flash(r.ok ? `🚗 ${c.name}` : r.reason);
    // v151: ticari araçsa üstte "İşe başla"
    if (r.ok) {
      rememberHeistCar(uid, c.id, veh?.mods || null); // v154: soygun videosundaki kaçış arabası
      const v = veh && c.job ? { id: veh.id, catalogId: c.id, job: c.job } : null;
      setMyVeh(v);
      jobRef.current?.setVehicle(v);
    }
  };
  const rideIn = async (z) => {
    // v168: Rıza Amca'nın arabası sadece bu cihazda — ağdan koltuk istenmez (yazma yok)
    if (isStoryNpcId(z.owner)) {
      if (z.owner === AMCA_ID) engineRef.current.rideStart(z.owner, 1);
      return;
    }
    const k = await netRef.current?.claimSeat(z.owner, z.seats);
    if (!k) return flash('Boş koltuk yok');
    engineRef.current.rideStart(z.owner, k);
  };
  const rideOut = () => {
    const npcRide = engineRef.current.story?.riding();
    engineRef.current.rideEnd();
    if (!npcRide) netRef.current?.releaseSeat();
  };

  // --- eldeki ürün (2 dk) ------------------------------------------------------------------------
  const holdFor = (product, ms = HOLD_MS) => {
    engineRef.current?.setHolding(product, Date.now() + ms);
    clearTimeout(holdT.current);
    holdT.current = setTimeout(() => engineRef.current?.setHolding(null), ms);
  };

  // --- seyyar satıcı (oyunun sunucu fonksiyonları) -----------------------------------------
  const vendorOf = (z) => (z?.kind === 'vendor' ? VENDOR_BY_VENUE[z.vendor] : null);
  const taskPass = useTaskPass(); // v168.1: görevdeyken tek seferlik hak
  const vendorState = (v) => vendorDayState(daily, v.id, taskPass);
  const vendorBuy = async (z) => {
    const v = vendorOf(z);
    if (busy) return;
    setBusy('vendor');
    try {
      await buyFromVendor(v.id);
      const npc = VENUES[z.vendor].npcs?.[0];
      if (npc) engineRef.current.npcSay(npc.id, 'Allah razı olsun!');
      flash(`🤲 Bağış yaptın · −${fmt(VENDOR_COST)} · 🕵️ −5`);
    } catch (e) {
      flash(e?.message || 'Bağış yapılamadı.');
    } finally {
      setBusy(null);
    }
  };
  const vendorMenuBuy = async (z, id, price) => {
    const v = vendorOf(z);
    if (busy) return;
    setBusy(id);
    try {
      await buyFromVendor(v.id, id);
      holdFor(id);
      setPanel(null);
      flash(`${HOUSE_PRODUCTS[id]?.emoji || ''} ${HOUSE_PRODUCTS[id]?.label} · −${fmt(price)}`);
    } catch (e) {
      flash(e?.message || 'Satın alma başarısız.');
    } finally {
      setBusy(null);
    }
  };
  // v221 — yol kenarı / köy / Kervankent satıcılarından alışveriş: ürün ele gelir (karpuz → dilim karpuz).
  // Gelirin yarısı masraf, yarısı Seyyar Satıcılar hissedarlarına (sunucu: buyFromVendor › yol_satici).
  const roadBuy = async (actId) => {
    const id = ROAD_ACT_ITEM[actId];
    if (!id || busy) return;
    if (guest) return setAskSignIn(true);
    const price = VENDORS[ROAD_VENDOR_ID]?.menu?.[id] || 0;
    setBusy(actId);
    try {
      await buyFromVendor(ROAD_VENDOR_ID, id);
      holdFor(id);
      flash(`${HOUSE_PRODUCTS[id]?.emoji || ''} ${HOUSE_PRODUCTS[id]?.label || 'Ürün'} elinde · −${fmt(price)}`);
    } catch (e) {
      flash(e?.message || 'Satın alma başarısız.');
    } finally {
      setBusy(null);
    }
  };
  // v200 — ISMARLA (eski sistemdeki gibi): elindeki ürünü yakındaki oyuncuya ver (süre sıfırlanmaz; eli dolu olana verilmez)
  const [giftBusy, setGiftBusy] = useState(null);
  const [giftIn, setGiftIn] = useState(null); // { from, itemId } — gelen ısmarlama (dokununca kapanır)
  const giveHeld = async (o) => {
    const h = engineRef.current?.myHolding?.();
    if (!h || giftBusy) return;
    if (engineRef.current?.playerHolding?.(o.uid)) return flash('Bu oyuncunun elinde zaten bir şey var.');
    setGiftBusy(o.uid);
    try {
      await houseAction({ op: 'cityGift', uid: o.uid, i: h.p, u: h.until });
      clearTimeout(holdT.current);
      engineRef.current?.setHolding(null);
      flash(`🎁 ${o.displayName || 'Oyuncu'} için ${HOUSE_PRODUCTS[h.p]?.label || 'ikram'} ısmarladın.`);
    } catch (e) {
      flash(e?.message || 'Ismarlanamadı.');
    } finally {
      setGiftBusy(null);
    }
  };
  const kickFromHome = async (o) => {
    try {
      await houseAction({ op: 'homeKick', uid: o.uid });
      flash(`🚪 ${o.displayName || 'Oyuncu'} evden çıkarıldı.`);
    } catch (e) {
      flash(e?.message || 'Çıkarılamadı.');
    }
  };
  const nearbyRowActions = (o) => {
    const home = homeInfoRef.current;
    const canKick = Boolean(home?.mine && home.locked && engineRef.current?.playerHome?.(o.uid) === home.id);
    const mine = engineRef.current?.myHolding?.();
    const theirs = engineRef.current?.playerHolding?.(o.uid);
    return (
      <>
        <button type="button" className="nearby-gift" disabled={!mine || Boolean(theirs) || giftBusy === o.uid} title={!mine ? 'Elinde bir şey yok' : theirs ? 'Elinde zaten bir şey var' : 'Elindekini ısmarla'} onClick={() => giveHeld(o)}>
          {giftBusy === o.uid ? '…' : theirs ? 'Eli dolu' : '🎁 Ismarla'}
        </button>
        {canKick && (
          <button type="button" className="nearby-gift nearby-kick" onClick={() => kickFromHome(o)}>🚪 Çıkar</button>
        )}
      </>
    );
  };
  // v200: kişisel kutu (RTDB) — biri ısmarladı / ev sahibi evden çıkardı
  useEffect(() => {
    if (!uid || guest) return undefined;
    const seen = new Set();
    const since = Date.now() - 60_000;
    return watchCityBox(uid, (box) => {
      const g = box.g;
      if (g && !seen.has(`g${g.t}`)) {
        seen.add(`g${g.t}`);
        clearCityBox(uid, 'g');
        const left = Number(g.u) - Date.now();
        if (Number(g.t) > since && left > 1000 && !blockedRef.current?.(g.f)) {
          holdFor(g.i, left); // kalan süre aynen (sıfırlanmaz)
          setGiftIn({ from: g.n || 'Bir oyuncu', itemId: g.i, at: Date.now() });
        }
      }
      // v219: La Marea'da biri ısmarladı → masam boşsa garson getirir
      const rr = box.r;
      if (rr && !seen.has(`r${rr.t}`)) {
        seen.add(`r${rr.t}`);
        clearCityBox(uid, 'r');
        const ds = engineRef.current?.dineState?.();
        if (Number(rr.t) > since && !blockedRef.current?.(rr.f) && ds?.seated && !ds.food && !ds.waiting) {
          engineRef.current?.restoranServe?.(rr.i, () => setDineK((n) => n + 1));
          setDineK((n) => n + 1);
          setGiftIn({ from: rr.n || 'Bir oyuncu', itemId: rr.i, at: Date.now() });
        }
      }
      const k = box.k;
      if (k && !seen.has(`k${k.t}`)) {
        seen.add(`k${k.t}`);
        clearCityBox(uid, 'k');
        if (Number(k.t) > since && engineRef.current?.homeInside?.() && engineRef.current?.homeId?.() === k.h) {
          engineRef.current?.homeEject?.();
          flash('🚪 Ev sahibi seni evden çıkardı.');
        }
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, guest]);
  const bufeBuy = async (it) => {
    if (busy) return;
    setBusy(it.id);
    try {
      await buyFromBufe(it.id);
      holdFor(it.id);
      setPanel(null);
      flash(`${HOUSE_PRODUCTS[it.id]?.label || it.id} · −${fmt(it.price)}`);
    } catch (e) {
      flash(e?.message || 'Satın alma başarısız.');
    } finally {
      setBusy(null);
    }
  };
  // v219 — La Marea: ürün ele gelir · kaykay satın alma
  const restoranBuy = async (id, price) => {
    if (busy) return;
    setBusy(id);
    try {
      const to = panel?.to || null;
      if (!to) {
        const ds = engineRef.current?.dineState?.();
        if (!ds?.seated) return flash('Sipariş için bir masaya otur.');
        if (ds.food || ds.waiting) return flash('Masanda zaten bir şey var.');
      }
      await shopAction({ op: 'restoranBuy', product: id, expect: price, ...(to ? { to: to.uid } : {}) });
      setPanel(null);
      if (to) flash(`🎁 ${to.name} için ${HOUSE_PRODUCTS[id]?.label || id} ısmarlandı · −${fmt(price)}`);
      else {
        engineRef.current?.restoranServe?.(id, () => setDineK((n) => n + 1));
        setDineK((n) => n + 1);
        flash(`${HOUSE_PRODUCTS[id]?.label || id} · −${fmt(price)} · garson getiriyor`);
      }
    } catch (e) {
      flash(e?.message === 'gold' ? 'Altının yetmiyor.' : e?.message || 'Satın alma başarısız.');
    } finally {
      setBusy(null);
    }
  };
  // v219: La Marea'da masası boş oturan oyuncular (ısmarla)
  const [dineK, setDineK] = useState(0);
  void dineK;
  const restoGuests = () => (engineRef.current?.restoGuests?.() || []).filter((g) => !blockedRef.current?.(g.uid));
  const skateBuy = async () => {
    if (busy) return;
    setBusy('skate');
    try {
      await shopAction({ op: 'skateBuy', expect: SKATE.price });
      setPanel(null);
      flash('🛹 Kaykay senin! 20 gün her yerde binebilirsin');
    } catch (e) {
      flash(e?.message || 'Satın alınamadı.');
    } finally {
      setBusy(null);
    }
  };
  const shadySell = async (mode) => {
    if (busy) return;
    setBusy(mode);
    try {
      const r = await sellContrabandAtPark(mode);
      setSellResult({ ...r.data, _k: Date.now() });
    } catch (e) {
      flash(e?.message || 'Satış başarısız.');
    } finally {
      setBusy(null);
    }
  };

  // --- v147 kamera: deklanşör anı sunucuda doğrulanıp imzalanır; önizleme ve paylaşılan
  // fotoğraf aynı imzalı kareden çizilir (paylaşılan = çekilen) ---------------------------
  const [cameraShot, setCameraShot] = useState(null);
  const [camBusy, setCamBusy] = useState(false);
  const openCamera = () => {
    const eng = engineRef.current;
    if (!eng) return;
    const st = eng.photoState();
    const at = Date.now();
    setCameraShot({ at });
    setPanel({ kind: 'camera' });
    cityAction({ op: 'photoShot', ...st })
      .then(async (d) => {
        if (!d?.att || !d.shot || !d.sig) throw new Error('Fotoğraf çekilemedi, tekrar dene.');
        const img = await renderCityPhotoUrl(d.att);
        setCameraShot((c) => (c?.at === at ? { at, img, shot: d.shot, sig: d.sig } : c));
      })
      .catch((err) => setCameraShot((c) => (c?.at === at ? { at, error: err?.message || 'Fotoğraf çekilemedi.' } : c)));
  };
  const closeCamera = () => {
    if (camBusy) return;
    setPanel(null);
    setCameraShot(null);
  };
  const shareCamera = async (overlay, { asPost = false, caption = '' } = {}) => {
    if (!cameraShot?.shot || camBusy) return;
    setCamBusy(true);
    try {
      // v160.2: son kare hazır görsel olarak gider (izleyenler 3D sahne kurmaz)
      const image = await makeShareImage(cameraShot.img, { asPost, overlay: asPost ? null : overlay });
      await createSixtagramPost(asPost ? caption : '', { type: 'cityPhoto', shot: cameraShot.shot, sig: cameraShot.sig, ...(asPost ? { asPost: true } : overlay ? { overlay } : {}) }, image);
      invalidateSixtagramFeed();
      setPanel(null);
      setCameraShot(null);
      flash(asPost ? '📸 Gönderin paylaşıldı!' : '📸 Hikâyende paylaşıldı!');
    } catch (err) {
      flash(err?.message || 'Paylaşılamadı.');
    } finally {
      setCamBusy(false);
    }
  };

  // --- v156 benzinlik: benzin (RP) + market --------------------------------------------------
  const buyFuel = async () => {
    if (fueling || busy) return;
    if (gold < FUEL_PRICE) return flash('Yetersiz altın.');
    setFueling(true);
    try {
      // pompa sesi / dolum çubuğu (1,6 sn) sunucu çağrısıyla birlikte
      await Promise.all([cityAction({ op: 'fuelBuy' }), new Promise((r) => setTimeout(r, 1600))]);
      flash(`⛽ Depo full! · −${fmt(FUEL_PRICE)}`);
    } catch (e) {
      flash(e?.message || 'Benzin alınamadı.');
    } finally {
      setFueling(false);
    }
  };
  const marketBuy = async (item) => {
    if (busy) return;
    setBusy(`m_${item}`);
    try {
      await cityAction({ op: 'marketBuy', item });
      holdFor(item);
      setPanel(null);
      engineRef.current?.npcSay?.('npc_benzinci', 'Afiyet olsun! 🙂');
      flash(`${HOUSE_PRODUCTS[item]?.emoji || ''} ${HOUSE_PRODUCTS[item]?.label} · −${fmt(GAS_MARKET_MENU[item])}`);
    } catch (e) {
      flash(e?.message || 'Satın alma başarısız.');
    } finally {
      setBusy(null);
    }
  };

  const sendChat = (text) => {
    if (blockProfanity(text)) return false;
    if (!netRef.current?.say(text) && !netRef.current?.isOffline()) {
      flash('Biraz yavaş 🙂');
      return false;
    }
    engineRef.current?.say(text);
    setMsgs((m) => [...m.slice(-80), { id: `me_${Date.now()}`, uid: user?.uid, name: myName, text, me: true }]);
    return true;
  };

  const driving = Boolean(hud.driving);
  const riding = Boolean(hud.riding);
  const drive = hud.drive;
  const setDrive = (p) => engineRef.current?.setDrive(p);
  const gold = player?.gold ?? 0;
  const sus = Math.round(Number(player?.suspicion || 0));
  const susCls = sus >= 60 ? 'hi' : sus >= 30 ? 'mid' : '';
  // v194: yakındakiler listesi (üst çubuktaki "N kişi yakında" açar) — son mesaj + bildir
  const nearbyOthers = nearby.map((id) => {
    // v159: mesajların yanındaki ⚠️ kalktı — oyuncunun şehirdeki son mesajı burada görünür ve
    // Oyuncu Kartı'ndan bu mesajla birlikte bildirilir (moderasyon mesaj metnini yine görür)
    const last = [...msgs].reverse().find((m) => m.uid === id && !m.me);
    const text = last?.text || null;
    return {
      uid: id,
      displayName: namesRef.current.get(id)?.n || 'Oyuncu',
      avatar: namesRef.current.get(id)?.a || null,
      chatText: text,
      reportItem: text ? { label: 'Son mesajını bildir', targetType: 'user', targetPath: `users/${id}`, preview: text } : null,
    };
  });
  // v161.2 — günlük iş hakkı bittiyse "hakkın doldu" kutusu araca binince 5 sn görünür, sonra kaybolur
  const jobExhausted = (() => {
    const J = myVeh ? JOBS[myVeh.job] : null;
    if (!J) return false;
    const today = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
    const cnt = (k) => (player?.jobs?.day === today ? Number(player.jobs.n?.[k]) || 0 : 0);
    return cnt(myVeh.job) >= J.daily && (!J.dailyFar || cnt(`${myVeh.job}_uzak`) >= J.dailyFar);
  })();
  const [doneNote, setDoneNote] = useState(false);
  const jobActive = Boolean(jobUi?.active);
  useEffect(() => {
    if (!driving || jobActive || !jobExhausted) {
      setDoneNote(false);
      return undefined;
    }
    setDoneNote(true);
    const t = setTimeout(() => setDoneNote(false), 5000);
    return () => clearTimeout(t);
  }, [driving, jobActive, jobExhausted, myVeh?.id]);

  // --- etkileşim butonları -------------------------------------------------------------
  let actions = null;
  if (zone && !driving && !riding && !haracHide) {
    const list = [];
    // v154: fabrika / yarış pisti → sayfası şehrin içinde açılır (şehir kapanmaz)
    const openIn = (rid) => setPanel({ kind: 'region', region: rid });
    // v157: kapı butonları kalktı — mekânın içine yürüyerek girilir, düğmeler içeride (üstte)
    // mekân istasyonları: oyunun mekânlarında (mihrap, vezne…) oyunun panelleri; markette alışveriş
    if (zone.kind === 'station') {
      (zone.acts || []).forEach((a) => {
        if (a.act === 'market') list.push({ label: '🛒 Market', cls: 'take', on: () => setPanel({ kind: 'market' }) });
        else if (a.act === 'atm') list.push({ label: '🏧 ATM', cls: 'take', on: () => setPanel({ kind: 'phone', app: 'banka' }) });
        else if (a.act === 'menu' && zone.venue === 'restoran') list.push({ label: a.label, cls: 'take', on: () => setPanel({ kind: 'restoran' }) }); // v219: La Marea
        else if (zone.gameVenue && !venueApiRef.current?.hideAct?.(a.act)) list.push({ label: a.label, cls: 'take', on: () => venueApiRef.current?.open(a.act) }); // v198: parça gizleyebilir (spor: sadece sıradaki görevin aleti)
      });
    }
    if (zone.kind === 'vendor') {
      const v = vendorOf(zone);
      const vs = vendorState(v);
      // v221: festival alanındaki tezgâhlarda bağış / haraç yok, sadece menü
      if (!zone.menuOnly && !vs.bagisDone) list.push({ label: '🤲 Bağış yap', cls: 'take', on: () => vendorBuy(zone) });
      if (!zone.menuOnly && !vs.haracDone) list.push({ label: '💰 Haraç kes', cls: 'heist', on: () => setPanel({ kind: 'heist', zone }) });
      list.push({ label: '🧾 Menü', on: () => setPanel({ kind: 'menu', zone }) });
    }
    if (zone.kind === 'homePlay') list.push({ label: '🎮 Oyun oyna', cls: 'take', on: () => setHomeArcade(true) }); // v196: sadece kendi evinde
    if (zone.kind === 'homePlay' && zone.chair && !homeStream) {
      list.push({ label: '🔴 Yayın aç', cls: 'take', on: () => setHomeStream({ chairId: zone.chair, houseId: engineRef.current?.homeId?.(), items: engineRef.current?.homeItems?.() || [] }) });
    }
    // v198: evdeki eşyaların eylemleri (eski ev ekranındaki gibi): aç / kapat, ürün al
    if (zone.kind === 'homeItem')
      (zone.acts || []).forEach((a) =>
        list.push({
          label: a.label,
          cls: 'take',
          on: () => {
            if (a.kind === 'toggle') engineRef.current?.homeToggle?.(zone.itemId); // v202: eşya kimliği
            else if (a.kind === 'jukebox') setHomeJuke(true); // v202: sadece bu cihazda çalar
            else if (a.kind === 'atm') setPanel({ kind: 'phone', app: 'banka' }); // v202
            else if (a.kind === 'gymfree') setHomeGym(a.equipment);
            else if (a.kind === 'take') {
              holdFor(a.product);
              flash(`${HOUSE_PRODUCTS[a.product]?.emoji || ''} ${HOUSE_PRODUCTS[a.product]?.label || 'Ürün'} elinde (2 dk)`);
            }
          },
        })
      );
    // v198: evde çalgı / stüdyo (eskiden sadece eski ev ekranında vardı)
    if (zone.kind === 'homeInstr') list.push({ label: `${zone.instr === 'drums' ? '🥁' : '🎹'} Çal`, cls: 'take', on: () => homeInstrRef.current?.open(zone) });
    if (zone.kind === 'studio') list.push({ label: studioLabel(zone.studio), cls: 'take', on: () => gameStudioRef.current?.open(zone) }); // v228
    if (zone.kind === 'homeStudio') list.push({ label: zone.studio === 'easel' ? '🎨 Resim çiz' : '🎛️ Müzik yap', cls: 'take', on: () => homeInstrRef.current?.open(zone) });
    if ((zone.kind === 'evler' || zone.evlerNear) && !guest) list.push({ label: '🏘️ Evler', cls: 'take', on: () => setEvlerOpen(true) }); // v196
    if (zone.kind === 'park' && zone.act === 'bufe') list.push({ label: '🌭 Büfe', on: () => setPanel({ kind: 'bufe' }) });
    if (zone.kind === 'park' && zone.act === 'npc') list.push({ label: '🕶️ Şüpheli adam', on: () => setPanel({ kind: 'shady' }) });
    if (zone.kind === 'pist') list.push({ label: '🏁 Yarış Pisti', cls: 'take', free: true, on: () => openIn('yaris_pisti') });
    // v154: tribünde / pitte otururken de yarışlara katılınabilsin
    // v219: La Marea — sadece oturunca sipariş; ısmarla sadece masası boş oturanlara
    if (zone.kind === 'seated' && !guest) {
      const ds = engineRef.current?.dineState?.();
      if (ds?.seated) {
        if (!ds.food && !ds.waiting) list.push({ label: '🍽️ Sipariş ver', cls: 'take', on: () => setPanel({ kind: 'restoran' }) });
        // v220: "🎁 Ismarla" düğmesi kalktı — üstteki "N kişi yakında" açar (cafe / bardaki gibi)
      }
    }
    if (zone.kind === 'seated' && inPist) list.push({ label: '🏁 Yarış Pisti', cls: 'take', on: () => openIn('yaris_pisti') });
    if (zone.kind === 'market') list.push({ label: '🛒 Market', cls: 'take', on: () => setPanel({ kind: 'market' }) });
    if (zone.kind === 'avshop') list.push({ label: zone.title, cls: 'take', on: () => (guest ? setAskSignIn(true) : setPanel({ kind: 'avshop', shop: zone.shop, zone })) }); // v219
    if (zone.kind === 'atm') list.push({ label: '🏧 ATM', cls: 'take', on: () => setPanel({ kind: 'phone', app: 'banka' }) });
    // v158 — karargah kapısı: dışarıdan içeri, içeriden şehre (karargah haritadan bağımsız iç mekân)
    // v159.1: şehirdeki (içinden geçilen) karargah içleri KALDIRILDI. Her karargahın kapısında "İçeri gir"
    // → Çeteler › Aç ile aynı gerçek karargah ekranı (o karargahın çetesi; girme izni sunucuda)
    if (zone.kind === 'hqIn') {
      list.push({
        label: '🚪 İçeri gir',
        cls: 'take',
        free: true,
        on: async () => {
          if (guest) return setAskSignIn(true);
          await loadHqRef.current?.();
          const g = hqRef.current.bySlot[zone.slot];
          if (!g) return flash('🏴 Bu karargah boş');
          onEnterHq?.('gang', zone.slot, g.id);
          return undefined;
        },
      });
    }
    // v197: garajdaki kendi aracım (Profil / Arabalarım'daki ❤️) — binip gezilir
    if (zone.kind === 'garage') {
      list.push({
        label: '🚗 Bin',
        cls: 'take',
        on: () => {
          const e = engineRef.current;
          const g = e?.garageCarInfo?.();
          const c = g ? vehicleCatalog.find((x) => x.id === Number(g.cid)) : null;
          if (!c) return flash('Garaj boş');
          const r = e.garageDrive();
          if (!r.ok) return flash(r.reason);
          if (rentRef.current) setRent(null);
          rememberHeistCar(uid, c.id, g.mods || null);
          const v = g.id && c.job ? { id: g.id, catalogId: c.id, job: c.job } : null;
          setMyVeh(v);
          jobRef.current?.setVehicle(v);
          return flash(`🚗 ${c.name}`);
        },
      });
    }
    if (zone.kind === 'car') {
      list.push({ label: '🚗 Bin', cls: 'take', on: () => engineRef.current.enterCar() });
      list.push({ label: '🔁 Başka araba', on: () => setPanel({ kind: 'garage' }) });
      list.push({ label: '🅿️ Kaldır', on: () => engineRef.current.removeMyCar() });
    }
    // v168: senaryo karakterlerinden sadece Rıza Amca'nın arabasına binilir
    if (zone.kind === 'ride' && (!isStoryNpcId(zone.owner) || zone.owner === AMCA_ID)) list.push({ label: zone.owner === AMCA_ID ? '🚗 Amca\'nın arabasına bin' : '🚗 Yolcu ol', cls: 'take', on: () => rideIn(zone) });
    // v202: duşakabin "🚿 Duş al" / "🚪 Duştan çık" (koltuğun kendi etiketi)
    if (zone.kind === 'seat') list.push({ label: zone.seat?.label || '🪑 Otur', cls: 'take', free: true, on: () => engineRef.current.sit(zone.seat) });
    if (zone.seatNear) list.push({ label: zone.seatNear?.label || '🪑 Otur', cls: '', free: true, on: () => engineRef.current.sit(zone.seatNear) });
    if (zone.kind === 'seated' || zone.seatedAt) list.push({ label: zone.exitLabel || '🧍 Kalk', free: true, on: () => engineRef.current.stand() });
    // misafir: gezmek serbest, işlem yapmak giriş ister
    if (guest) list.forEach((a) => !a.free && (a.on = () => setAskSignIn(true)));
    const hqName = zone.kind === 'hqIn' || zone.kind === 'hqOut' ? hqRef.current.bySlot[zone.slot]?.name : null;
    actions = { title: hqName ? `🏴 ${hqName}` : zone.title, list };
  }

  // v159: kapalı dükkânın kapısının önündeyken (içine girilmez) o mekânın düğmeleri çıkar
  const shopDoorVenue = !driving && !riding && !venue && zone?.kind === 'shopDoor' ? zone.venue : null;
  const uiVenue = venue || shopDoorVenue;
  const vui = !driving && !riding ? VENUE_UI[uiVenue] || null : null;
  const fleetJob = !driving && !riding ? FLEET_VENUE[uiVenue] || (atTirLot ? 'tir' : null) : null; // v177
  // v196: Rıza Amca'nın fabrika görevi = alttaki Çalış butonu (ok gerekmez)
  const atFactory = !guest && uiVenue === 'fabrika' && !driving && !riding;
  const animalNear = !driving && !riding ? stableNear : null; // v177: 'at' | 'deve'
  const bikeShopNear = !driving && !riding && atBikeShop; // v177
  // v177 — kiralık bisiklet: kirala (1 dk peşin) → bisiklet yanına gelir; süre takibi aşağıdaki efektte
  const rentBike = async () => {
    try {
      const r = await shopAction({ op: 'bikeRent' });
      const res = engineRef.current?.callCar(25, { paint: BIKE_RENT.paint });
      if (!res?.ok) {
        flash(res?.reason || 'Bisiklet getirilemedi');
        return;
      }
      setMyVeh(null);
      jobRef.current?.setVehicle(null);
      setRent({ end: Date.now() + (r.until - r.now) });
      setPanel(null);
      flash('🚲 Kiralık bisiklet hazır');
    } catch (e) {
      flash(e?.message === 'already-paid' ? 'Süren zaten var' : e?.message || 'Kiralanamadı');
    }
  };
  // süre takibi (saniyede bir, sadece kiralıkken): binikken bitmeye 4 sn kala 1 dk daha (100 altın);
  // inmişken süre dolarsa bisiklet kaybolur; altın yetmezse bisiklet teslim edilir
  const [rentLeft, setRentLeft] = useState(0);
  const renting = Boolean(rent);
  useEffect(() => {
    if (!renting) return undefined;
    let busy = false;
    const end = (text) => {
      const eng = engineRef.current;
      if (hudRef.current?.driving) eng?.exitCar?.();
      eng?.removeMyCar?.();
      setRent(null);
      flash(text);
    };
    const step = async () => {
      const r = rentRef.current;
      if (!r || busy) return;
      const left = r.end - Date.now();
      setRentLeft(Math.max(0, Math.ceil(left / 1000)));
      const onBike = Boolean(hudRef.current?.driving);
      if (onBike && left <= 4000) {
        busy = true;
        try {
          const x = await shopAction({ op: 'bikeRent' });
          if (rentRef.current) setRent({ end: Date.now() + (x.until - x.now) });
        } catch {
          end('🚲 Altının bitti, bisiklet teslim edildi');
        } finally {
          busy = false;
        }
        return;
      }
      if (!onBike && left <= 0) end('🚲 Kira süresi doldu, bisiklet teslim edildi');
    };
    step();
    const iv = setInterval(step, 1000);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renting]);
  // v219: görünüm dükkânından çıkınca panel kapanır (denenen görünüm geri alınır)
  const avZone = panel?.kind === 'avshop' ? panel.zone : null;
  useEffect(() => {
    if (!avZone) return undefined;
    const iv = setInterval(() => {
      const h = hudRef.current;
      if (h && Math.hypot(h.x - avZone.x, h.z - avZone.z) > (avZone.r || 3) + 1.5) setPanel(null);
    }, 400);
    return () => clearInterval(iv);
  }, [avZone]);
  // v159.1: kapalı dükkânın / evin kapısına gelince liste (ör. "🚗 Araba galerileri") kendiliğinden açılır;
  // elle kapatılabilir, uzaklaşınca kapanır
  useEffect(() => {
    setBizOpen(Boolean(shopDoorVenue && !guest && (VENUE_UI[shopDoorVenue]?.biz || VENUE_UI[shopDoorVenue]?.region)));
  }, [shopDoorVenue, guest]);
  // v158 — sol üst menünün (şüphe · altın · mekân düğmeleri) gerçek alt kenarı: mekânın kendi
  // düğmeleri (camide "İbadet Et", bankada vezne…) boşluk bırakmadan hemen altına dizilir
  useEffect(() => {
    const el = lmenuRef.current;
    const root = el?.closest('.cs-root');
    if (!el || !root || typeof ResizeObserver === 'undefined') return undefined;
    const put = () => {
      const b = el.getBoundingClientRect().bottom - root.getBoundingClientRect().top;
      if (b > 0) root.style.setProperty('--cs-lmenu-b', `${Math.round(b)}px`);
    };
    put();
    const ro = new ResizeObserver(put);
    ro.observe(el);
    window.addEventListener('resize', put);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', put);
      root.style.removeProperty('--cs-lmenu-b');
    };
  }, [driving, riding, guest, venue, shopDoorVenue]);
  // v157.9: karargah içi (hq0–hq5): kimin karargahı, benim mi
  const hqVenue = (() => {
    const m = !driving && !riding ? /^hq(\d)$/.exec(venue || '') : null;
    if (!m) return null;
    const slot = Number(m[1]);
    const gang = hqRef.current.bySlot[slot] || null;
    const gid = gangAlerts?.gangId;
    return { slot, gang, mine: Boolean(!guest && gid && gang && gang.id === gid) };
  })();
  const zoneName = driving ? `🚗 ${drive?.name || ''}${place ? ` · ${place}` : ''}` : riding ? '🚗 Yolcu' : venue ? VENUE_TITLE[venue] || (/^hq\d$/.test(venue) ? `🏴 ${hqRef.current.bySlot[Number(venue.slice(2))]?.name || 'Karargah'}` : '🏢 Mekân') : zone ? zone.title : place ? `🌲 ${place}` : '🌆 Neon Şehir';
  // v157: yol üstü istasyonları (mola, çeşme, manzara… sadece RP, para yok)
  const spotList = spot && !riding ? spot : null;
  const cardInfo = card ? namesRef.current.get(card) : null;
  // v154: mekân soygunu — soygunu başlatan videoyu şehrin kendi motorunda izler (Firestore yok).
  // v157.4: şehrin Soygun panelinden (Mekanlar › Soygun) başlatılan soygun da aynı yolu kullanır
  // v166: sunucu cevabı beklenirken (video henüz başlamadı) de "Geç" — basınca video oynatılmaz,
  // sonuç doğrudan gösterilir (sunucu işlemi aynen sürer, sonuç kaybolmaz)
  const runCityHeist = async (fn, ctx) => {
    const eng = engineRef.current;
    heistSkipRef.current = false;
    setHeistWait(true);
    setHeistOn(true);
    try {
      const res = await Promise.resolve().then(fn).finally(() => setHeistWait(false));
      const oc = heistOutcomeOf(res?.data);
      const scene = heistSceneOf(ctx?.target);
      if (heistSkipRef.current || !oc || !scene || !eng?.heist) return { data: res?.data, played: false };
      const car = heistCarOf(uid);
      const played = await new Promise((resolve) => {
        const ok = eng.heist.start({ target: scene, crew: ctx.crew, outcome: oc.outcome, reward: oc.amount, ...car, onDone: () => resolve(true) });
        if (!ok) resolve(false);
      });
      return { data: res?.data, played };
    } finally {
      setHeistOn(false);
    }
  };

  return (
    <div className={`hs-root cs-root${homeInfo?.designing ? ' cs-designing' : ''}${driving ? ' driving' : ''}${heistOn ? ' cs-heist-on' : ''}${rotated ? ' cs-rotated' : ''}${landscape ? ' cs-land' : ''}${vui && (vui.biz || vui.region || vui.inCity || vui.heist) ? ' cs-vbtn' : ''}`} style={covered ? { visibility: 'hidden', pointerEvents: 'none' } : undefined}>
      <div className="hs-stage" ref={stageRef} />
      {/* v168 — Rıza Amca senaryosu: sadece üye oyuncuda (misafirde yok) */}
      {!guest && user && ready && bootWorld && (
        <Suspense fallback={null}>
          <AmcaStory
            ref={storyRef}
            eng={engineRef.current}
            uid={user.uid}
            player={player}
            gang={gangAlerts?.gangId ? { gangId: gangAlerts.gangId, gangRank: gangAlerts.gangRank } : null}
            busy={Boolean(panel) || Boolean(orgPanel) || Boolean(card) || Boolean(watchId) || raceFull || heistOn || covered || haracHide}
            jobActive={Boolean(jobUi?.active)}
            onAway={onStoryAway}
            onFlashButton={setStoryFlashBtn}
          />
        </Suspense>
      )}
      {heistOn && heistWait && (
        <div className="cs-heist-wait">
          <p>{heistWait === 'skip' ? 'Sonuç bekleniyor…' : 'Soygun başlıyor…'}</p>
          {heistWait !== 'skip' && (
            <button
              type="button"
              className="hv-skip"
              onPointerUp={() => {
                heistSkipRef.current = true;
                setHeistWait('skip');
              }}
              onClick={() => {
                heistSkipRef.current = true;
                setHeistWait('skip');
              }}
            >
              Geç ⏭
            </button>
          )}
        </div>
      )}
      {!ready && !fatal && (
        <div className="hs-loading cs-loading">
          <div className="hs-spinner" />
          <p>Neon Şehir…</p>
          <div className="cs-load-bar"><i style={{ width: `${Math.max(4, loadPct)}%` }} /></div>
        </div>
      )}
      {fatal && (
        <div className="hs-loading cs-loading">
          <p>Şehir açılamadı</p>
          <button className="v3-btn primary" onClick={() => { setFatal(false); setGen((g) => g + 1); }}>Tekrar dene</button>
        </div>
      )}
      {ready && (
        <>
          <div className="hs-top">
            {inStadium && curMatch ? (
            <div className="cs-match-pick">
              <button onClick={() => setMatchIdx((i) => i - 1)} disabled={matches.length < 2} aria-label="Önceki maç">‹</button>
              <div className="cs-match-mid">
                <b>
                  <i style={{ background: curMatch.homeColor }} />
                  {shortTeam(curMatch.homeName)} <em>vs</em> {shortTeam(curMatch.awayName)}
                  <i style={{ background: curMatch.awayColor }} />
                </b>
                <small>
                  {curMatch.kind === 'kupa' ? '🏆 Kupa · ' : ''}
                  {curLive?.phase === 'live' && !curLive.isOver
                    ? `${curLive.homeScore}-${curLive.awayScore} · ${Math.min(90, Math.floor(curLive.elapsedMinute) + 1)}'`
                    : curLive?.phase === 'live'
                      ? `${curLive.homeScore}-${curLive.awayScore} · Maç sonu`
                      : 'Başlıyor…'}
                  {matches.length > 1 ? ` · ${(((matchIdx % matches.length) + matches.length) % matches.length) + 1}/${matches.length}` : ''}
                </small>
              </div>
              <button onClick={() => setMatchIdx((i) => i + 1)} disabled={matches.length < 2} aria-label="Sonraki maç">›</button>
            </div>
            ) : (
            <div className="hs-title">
              <b>{venue === 'ev' && homeInfo ? `🏠 ${homeInfo.name}${homeInfo.owner ? ` · ${homeInfo.owner}` : ''} · ${homeInfo.floor}` : zoneName}</b>
              {venue === 'ev' && homeInfo?.mine && (
                <button type="button" className="cs-home-set" onClick={() => setHomeSetReq((n) => n + 1)}>
                  ⚙️ Ayarlar
                </button>
              )}
              <span>
                {guest ? (
                  // v194: misafir — yakındakiler (izleyebiliyorsa); giriş düğmesi sol üstteki hapta
                  online > 0 ? (
                    <button type="button" className="cs-nearby-link" onClick={() => setAskSignIn(true)}>
                      👥 {online} kişi yakında ›
                    </button>
                  ) : (
                    '👀 Misafir · gezinti'
                  )
                ) : offline ? (
                  '⚠️ çevrimdışı'
                ) : bootWorld ? (
                  // v194: "N kişi yakında" tıklanır → Yakındakiler (sağ sütundaki 👥 düğmesi kalktı)
                  <NearbyPlayersButton
                    collectionName="city"
                    others={nearbyOthers}
                    rowActions={guest ? null : nearbyRowActions}
                    renderTrigger={(open) => (
                      <button type="button" className="cs-nearby-link" onClick={venue === 'restoran' ? () => setPanel({ kind: 'restoGift' }) : open}>
                        👥 {online + 1} kişi yakında ›
                      </button>
                    )}
                  />
                ) : (
                  `${online + 1} kişi yakında`
                )}
              </span>
            </div>
            )}
            {inStadium && (
              <button className="hs-view-btn cs-futbol-btn" onClick={() => setPanel({ kind: 'futbol' })} title="Futbol">
                ⚽ Futbol
              </button>
            )}
          </div>

          {/* v151 — MESLEK: ticari araçtayken "İşe başla" / iş paneli */}
          {myVeh && !guest && (driving || jobUi?.active) && (jobUi?.active || !jobExhausted || doneNote) && (() => {
            const J = JOBS[myVeh.job];
            const today = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
            const cnt = (k) => (player?.jobs?.day === today ? Number(player.jobs.n?.[k]) || 0 : 0);
            const done = cnt(myVeh.job);
            const left = Math.max(0, J.daily - done);
            // v157: tır / otobüs — yakın (şehir içi) ya da uzak (O-77 → Kervankent)
            const leftFar = J.dailyFar ? Math.max(0, J.dailyFar - cnt(`${myVeh.job}_uzak`)) : 0;
            // v158: Kervankent'e daha yakınsa uzak iş ters yönde (Kervankent → Neon Şehir)
            const hp = hudRef.current || {};
            const md = (a) => Math.abs((hp.x ?? 0) - a.x) + Math.abs((hp.z ?? 0) - a.z);
            const farBack = myVeh.job === 'tir' ? md(FAR_DEPOT) < md(LIMAN_BAY) : md(OTOGARS[1]) < md(OTOGARS[0]);
            return (
              <div className={`cs-job${jobUi?.active ? ' on' : ''}`}>
                {!jobUi?.active ? (
                  J.dailyFar ? (
                    <div className="cs-job-range">
                      <button className="cs-job-start" onClick={() => jobRef.current?.start('near')} disabled={left <= 0}>
                        <span>{J.icon} Yakın mesafe</span>
                        <small>{left > 0 ? `Şehir içi · ${left}/${J.daily}` : 'Bugünkü hak doldu'}</small>
                      </button>
                      <button className="cs-job-start far" onClick={() => jobRef.current?.start('far')} disabled={leftFar <= 0}>
                        <span>🛣️ Uzak mesafe</span>
                        <small>{leftFar > 0 ? `${farBack ? 'Kervankent → Neon Şehir' : 'Neon Şehir → Kervankent'} · ${leftFar}/${J.dailyFar}` : 'Bugünkü hak doldu'}</small>
                      </button>
                    </div>
                  ) : (
                    <button className="cs-job-start" onClick={() => jobRef.current?.start()} disabled={left <= 0}>
                      <span>{left > 0 ? `${J.icon} İşe başla` : `${J.icon} Bugünkü hakkın doldu`}</span>
                    </button>
                  )
                ) : (
                  // v161.2: sade iş paneli — yön oku + başlık + mesafe + bırak (✕), altında kısa hedef
                  <div className="cs-job-panel">
                    <b>
                      {jobUi.dist != null && (
                        <span className="cs-job-arrow" style={{ transform: `rotate(${jobUi.dir}deg)` }} title={`${jobUi.dist} m`}>
                          ▲
                        </span>
                      )}
                      <span className="cs-job-title">{jobUi.title}</span>
                      {jobUi.dist != null && <em className="cs-job-dist">{jobUi.dist >= 1000 ? `${(jobUi.dist / 1000).toFixed(1).replace('.', ',')} km` : `${jobUi.dist} m`}</em>}
                      <button className="cs-job-stop" onClick={() => jobRef.current?.stop()} aria-label="İşi bırak" title="İşi bırak">
                        ✕
                      </button>
                    </b>
                    {jobUi.sub && <small>{jobUi.sub}</small>}
                    {jobUi.bar != null && (
                      <div className="cs-job-bar">
                        <i style={{ width: `${Math.min(100, Math.round(jobUi.bar * 100))}%` }} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}
          {jobPaid && (
            <div className="cs-job-paid">
              <span>{JOBS[jobPaid.job]?.icon} {JOBS[jobPaid.job]?.verb} tamam</span>
              <b>+{fmt(jobPaid.total)} <i>altın</i></b>
              <small>
                ⏱️ hız ×{jobPaid.perf?.speed} · 💥 hasar ×{jobPaid.perf?.dmg}
                {jobPaid.tax > 0 ? ` · 🏛️ −${fmt(jobPaid.tax)}` : ''}
                {jobPaid.share > 0 ? ` · ${jobPaid.job === 'kurye' ? '🛒 satıcıya' : '🏢'} −${fmt(jobPaid.share)}` : ''}
                {jobPaid.toDebt > 0 ? ` · ${fmt(jobPaid.toDebt)} borca` : ''}
              </small>
            </div>
          )}
          {pinUi && (
            <button className="cs-pin-chip" onClick={() => setPin(null)} title="İğneyi kaldır">
              <span className="cs-job-arrow" style={{ transform: `rotate(${pinUi.dir}deg)` }}>▲</span>
              📍 {pinUi.dist >= 1000 ? `${(pinUi.dist / 1000).toFixed(1).replace('.', ',')} km` : `${pinUi.dist} m`}
              <i>✕</i>
            </button>
          )}
          <canvas className="cs-mini" ref={miniRef} width={260} height={260} onClick={() => setMapOpen(true)} />
          {/* v194: 3D / 2D üst çubuktan mini haritanın alt kenarına (küçük çip) */}
          <button type="button" className="cs-mini-view" onClick={toggleView} title="Görünüm">{view === '3d' ? '3D' : '2D'}</button>
          {/* v157 — sol sütun: araba · hızlı koş · hareketler (v157.1: yatay mod kalktı) */}
          {!driving && !riding && (
            <div className="cs-left">
              <button className="hs-side-btn cs-carbtn" onClick={() => (guest ? setAskSignIn(true) : setPanel({ kind: 'garage' }))} title="Arabalarım" aria-label="Arabalarım">
                {/* v194: çizim araba ikonu (düğmenin turkuaz rengini alır) */}
                <svg className="cs-car-ico" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 19.5v-3.2c0-.9.5-1.7 1.3-2.1l2.2-1.1 2.7-4.3c.5-.8 1.3-1.3 2.3-1.3h5.4c.9 0 1.8.5 2.3 1.2l2.9 4.3 2.4 1.1c.8.4 1.4 1.2 1.4 2.1v3.3c0 .8-.6 1.5-1.5 1.5H6.5c-.8 0-1.5-.7-1.5-1.5z" />
                  <path d="M10.2 12.8h11.7M15.9 7.5v5.3" />
                  <circle cx="10" cy="21" r="2.6" fill="currentColor" stroke="none" />
                  <circle cx="22" cy="21" r="2.6" fill="currentColor" stroke="none" />
                </svg>
              </button>
              {/* v220: hızlı koş düğmesi kalktı — avatar her zaman hızlı yürür */}
              <button className={`hs-side-btn${panel?.kind === 'emotes' ? ' on' : ''}`} onClick={() => setPanel(panel?.kind === 'emotes' ? null : { kind: 'emotes' })} title="Hareketler">😀</button>
              {panel?.kind === 'emotes' && (
                <div className="hs-emotes cs-emotes">
                  {EMOTES.map((e) => (
                    <button key={e.key} onClick={() => { engineRef.current.emote(e.key); setPanel(null); }}>
                      <span>{e.emoji}</span>
                      {e.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {/* v157 — sağ sütun: ChatsApp · telefon · kamera · yakındaki oyuncular */}
          <div className={`hs-side cs-right${driving ? ' cs-drive-side' : ''}`}>
            {/* v157.4: yayın / seçim (varsa) Görevler'in üstünde; ChatsApp'ın yerinde Görevler + hatırlatmalar */}
            {!guest && !driving && bootLive && <LiveStreamsButton className="cs-live-inline" onWatch={setWatchId} />}
            {!guest && !driving && bootLive && <PoliticsHomeButton inline />}
            {/* v168 — ⏪ 3 yıl önce (isteğe bağlı; Amca ölene kadar) */}
            {!guest && !driving && bootWorld && storyFlashBtn && (
              <button type="button" className={`hs-side-btn amca-flash-btn${storyFlashBtn === 'pre' ? ' pre' : ''}`} onClick={() => storyRef.current?.playFlashback()} title="3 yıl önce">
                ⏪<small>3 yıl önce</small>
                {/* v168.1: yeni oyuncu — hikâye bu düğmeyle başlar (görevler / hatırlatmalar ondan sonra) */}
                {storyFlashBtn === 'pre' && <span className="amca-flash-hint">Hikâyen burada başlıyor</span>}
              </button>
            )}
            {!guest && !driving && bootWorld && (
              <OnboardingPanel
                listenOpen
                inline
                inStadium={inStadium}
                gangReminders={gangAlerts?.reminders}
                gangChans={gangAlerts?.chans}
                onGo={(t) => {
                  // v158: hatırlatmadaki "Git" — çete / teşkilat işleri panelde, diğerleri o yere ışınlanır
                  if (t === 'gang' || t === 'intel') return setOrgPanel(t);
                  setPanel(null);
                  engineRef.current?.spawnAt(t);
                }}
              />
            )}
            {/* v171: telefon düğmesi baştan yerinde (sonradan çıkıp düğmeleri kaydırmasın — "parlama");
                kendisi dinleyici açmaz, rozeti bildirimler gelince dolar */}
            {!guest && (
              <button className="hs-side-btn" onClick={() => setPanel({ kind: 'phone', app: null })} title="Telefon">
                📱
                {/* v158: yeni SMS / mesaj / bildirim sayısı (hatırlatmalardaki rozet gibi) */}
                {phoneBadge > 0 && <span className="onboarding-badge cs-phone-badge">{phoneBadge > 99 ? '99+' : phoneBadge}</span>}
              </button>
            )}
            <button className="hs-side-btn" onClick={() => (guest ? setAskSignIn(true) : openCamera())} title="Fotoğraf çek">📷</button>
            {driving && (
              <button className={`hs-side-btn${driveChat ? ' on' : ''}`} onClick={() => setDriveChat((v) => !v)} title="Sohbet">
                🗨️
              </button>
            )}
          </div>
          {/* v157.8 — sol üst: şüphe · altın, hemen altında mekân düğmeleri (Evler / galeriler… + soygun);
              liste düğmeleri açılıp kapanır, liste açıkken sağ üstünde "al / aç" düğmesi */}
          {!driving && (
            <div className="v3-menu cs-lmenu" ref={lmenuRef}>
              {/* v194: şüphe + altın tek hap — dokununca telefonda Zümrüt Mağazası */}
              {!guest && bootWorld && (
                <button type="button" className={`cs-stat-pill ${susCls}`} onClick={() => setPanel({ kind: 'phone', app: 'altin-magazasi' })} title="Zümrüt Mağazası">
                  <span className="cs-pill-sus">🕵️ %{sus}</span>
                  <i className="cs-pill-sep" aria-hidden="true" />
                  <span className="cs-pill-gold">
                    <span className="gold-coin-icon" style={{ width: 13, height: 13 }} /> {fmt(gold)}
                  </span>
                </button>
              )}
              {/* v223: kaykaydan in — altının hemen altında, arabalardaki 🚪 İn gibi */}
              {skating && (
                <button type="button" className="hs-act cs-skate-off" disabled={skating === 'air'} onClick={() => engineRef.current?.skateOff?.()}>
                  🚪 İn
                </button>
              )}
              {/* v194: misafir — aynı yerde giriş hapı */}
              {guest && (
                <button type="button" className="cs-stat-pill guest" onClick={() => setAskSignIn(true)}>
                  🔓 Giriş yap
                </button>
              )}
              {/* v157.9 — karargahların içinde: kendi çetende Çetem + Düzenle, başka çetede o çetenin profili */}
              {hqVenue && (
                <div className="cs-venue-bar">
                  {hqVenue.mine ? (
                    <>
                      <button className="cs-venue-btn" onClick={() => setOrgPanel('gang')}>
                        🏴 Çetem
                      </button>
                      <button className="cs-venue-btn" onClick={() => onEnterHq?.('gang', hqVenue.slot)}>
                        🛋️ Düzenle
                      </button>
                    </>
                  ) : (
                    hqVenue.gang && (
                      <button className="cs-venue-btn" onClick={() => (guest ? setAskSignIn(true) : setOrgPanel({ profile: { id: hqVenue.gang.id, name: hqVenue.gang.name } }))}>
                        {hqVenue.gang.logo?.emoji || '🏴'} {hqVenue.gang.name}
                      </button>
                    )
                  )}
                </div>
              )}
              {/* v219: şehir dışındaki pistte — yarışlara katıl */}
              {inPist && !driving && !riding && (
                <div className="cs-venue-bar">
                  <button className="cs-venue-btn" onClick={() => setPanel({ kind: 'region', region: 'yaris_pisti' })}>
                    🏁 Yarış Pisti
                  </button>
                </div>
              )}
              {atSkate && !skateOwned && (
                <div className="cs-venue-bar">
                  <button className="cs-venue-btn" onClick={() => (guest ? setAskSignIn(true) : setPanel({ kind: 'skate' }))}>
                    🛹 Kaykay al
                  </button>
                </div>
              )}
              {bikeShopNear && (
                <div className="cs-venue-bar">
                  <button className="cs-venue-btn" onClick={() => (guest ? setAskSignIn(true) : setPanel({ kind: 'bike' }))}>
                    🚲 Bisikletçi
                  </button>
                </div>
              )}
              {animalNear && (
                <div className="cs-venue-bar">
                  <button className="cs-venue-btn" onClick={() => (guest ? setAskSignIn(true) : setPanel({ kind: 'animal', animal: animalNear }))}>
                    {ANIMALS[animalNear].icon} {ANIMALS[animalNear].label}
                  </button>
                </div>
              )}
              {fleetJob && (
                <div className="cs-venue-bar">
                  <button className="cs-venue-btn" onClick={() => (guest ? setAskSignIn(true) : setPanel({ kind: 'fleet', job: fleetJob }))}>
                    {FLEET[fleetJob].icon} {FLEET[fleetJob].label}
                  </button>
                </div>
              )}
              {vui?.tekno && (
                <div className="cs-venue-bar">
                  <button className="cs-venue-btn" onClick={() => (guest ? setAskSignIn(true) : setPanel({ kind: 'tekno' }))}>
                    {vui.label}
                  </button>
                </div>
              )}
              {vui?.tamir && (
                <div className="cs-venue-bar">
                  <button className="cs-venue-btn" onClick={() => (guest ? setAskSignIn(true) : setPanel({ kind: 'tamir' }))}>
                    {vui.label}
                  </button>
                </div>
              )}
              {vui?.openBiz && (
                <div className="cs-venue-bar">
                  <button className="cs-venue-btn" onClick={() => (guest ? setAskSignIn(true) : onOpenBiz?.({ type: vui.openBiz, game: true }))}>
                    {vui.label}
                  </button>
                </div>
              )}
              {vui && (vui.inCity || vui.heist) && (
                <div className="cs-venue-bar">
                  {vui.inCity && (
                    <button className="cs-venue-btn" onClick={() => (guest ? setAskSignIn(true) : setPanel({ kind: 'region', region: vui.inCity }))}>
                      {vui.label}
                    </button>
                  )}
                  {vui.heist && HEIST_LABELS[vui.heist] && (
                    <button className="cs-venue-btn heist" onClick={() => (guest ? setAskSignIn(true) : setPanel({ kind: 'heist', target: vui.heist, title: VENUE_TITLE[uiVenue] || '' }))}>
                      💰 Soygun yap
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
          {/* v196 — fabrikaya giren herkes: alt ortada Çalış (günde 1 kez 5.000) */}
          {atFactory && <FactoryWorkButton flash={flash} />}
          {/* v196 — 3 katlı ev: Evler · Tasarla · Ayarlar */}
          {venue === 'ev' && homeInfo && !homeInfo.designing && (
            <div className="cs-home-floors">
              {homeInfo.lv < 2 && <button type="button" onClick={() => engineRef.current?.homeGoFloor(homeInfo.lv + 1)}>⬆️ Üst kat</button>}
              {homeInfo.lv > 0 && <button type="button" onClick={() => engineRef.current?.homeGoFloor(homeInfo.lv - 1)}>⬇️ Alt kat</button>}
            </div>
          )}
          {homeStream?.houseId && (
            <Suspense fallback={null}>
              <CityStreamHost eng={engineRef.current} houseId={homeStream.houseId} room="ev" items={homeStream.items} chairId={homeStream.chairId} price={0} flash={flash} onClose={() => setHomeStream(null)} />
            </Suspense>
          )}
          {homeArcade && (
            <Suspense fallback={null}>
              <ArcadeHub onClose={() => setHomeArcade(false)} />
            </Suspense>
          )}
          {giftIn && <GiftToast gift={giftIn} onDone={() => setGiftIn(null)} />}
          {homeGym && (
            <Suspense fallback={null}>
              <HomeGym
                equipment={homeGym}
                onDone={() => {
                  setHomeGym(null);
                  flash('💪 Güzel çalıştın!');
                }}
                onClose={() => setHomeGym(null)}
              />
            </Suspense>
          )}
          {!guest && uid && <HomeInstruments apiRef={homeInstrRef} homeId={homeInside ? engineRef.current?.homeId?.() : null} items={homeInside ? engineRef.current?.homeItems?.() : null} inside={homeInside} user={user} name={myName} flash={flash} />}
          {!guest && uid && <GameStudios apiRef={gameStudioRef} flash={flash} onSeat={(on) => engineRef.current?.seatHold?.('studio', on)} />}
          {!guest && uid && <HomeJukebox open={homeJuke && homeInside} inside={homeInside} onClose={() => setHomeJuke(false)} />}
          {!guest && uid && <HomePanel eng={engineRef.current} uid={uid} inside={homeInside} flash={flash} evtRef={homeEvtRef} Sheet={Sheet} listOpen={evlerOpen} onListClose={() => setEvlerOpen(false)} onInfo={setHomeInfo} settingsReq={homeSetReq} />}
          {/* v157 — oyunun mekânları (camii, banka, karakol, belediye): işlemler içeride */}
          {gameVenueKey && !guest && VENUES[gameVenueKey] && (
            <div className={`cs-venue-layer${walkVenue && VENUE_UI[walkVenue]?.game === gameVenueKey ? '' : ' away'}`}>
              <Suspense fallback={null}>
              <VenueLayer
                venue={gameVenueDef}
                engineRef={venueEngRef}
                interact={zone?.kind === 'station' ? { id: zone.station } : null}
                mode={walkVenue && VENUE_UI[walkVenue]?.game === gameVenueKey && !driving ? 'walk' : 'away'}
                apiRef={venueApiRef}
                onOpenHeist={(t) => setPanel({ kind: 'heist', target: t, title: VENUE_TITLE[venue] || '' })}
                flash={flash}
              />
              </Suspense>
            </div>
          )}
          {spotList && spotList.length > 0 && !actions?.list?.length && (
            <div className="hs-actions">
              {spotList.map((a) => (
                <button key={a.id} className="hs-act" disabled={busy === a.id} onClick={() => (ROAD_ACT_ITEM[a.id] ? roadBuy(a.id) : flash(engineRef.current?.spotText?.(a.id) || a.label))}>
                  {a.label}
                </button>
              ))}
            </div>
          )}
          {actions && actions.list.length > 0 && (
            <div className="hs-actions">
              <div className="hs-actions-title">{actions.title}</div>
              {actions.list.map((a) => (
                <button key={a.label} className={`hs-act ${a.cls || ''}`} onClick={a.on} disabled={Boolean(busy)}>{a.label}</button>
              ))}
            </div>
          )}
          {riding && (
            <div className="hs-actions ns-busy">
              <button className="hs-act" onClick={toggleCarCam}>{carCam === 'in' ? '🚗 Dış kamera' : '🎥 İç kamera'}</button>
              <button className="hs-act" onClick={rideOut}>🚪 İn</button>
            </div>
          )}
          {driving && (
            <div className="cs-drive">
              <div className="cs-drive-top">
                <button className="hs-act" onClick={() => engineRef.current.exitCar()}>🚪 İn</button>
                <button className="cs-round sm" onClick={toggleCarCam} title={carCam === 'in' ? 'Dış kamera' : 'İç kamera'}>{carCam === 'in' ? '🚗' : '🎥'}</button>
                <button className="cs-round sm" onClick={() => { const m = !muted; setMuted(m); engineRef.current.setMuted(m); }}>{muted ? '🔇' : '🔊'}</button>
                {/* v156: benzinlikte pompanın yanında — sadece RP (100 altın) */}
                {(atPump || fueling) && !guest && (
                  <button className={`hs-act cs-fuel${fueling ? ' on' : ''}`} disabled={fueling} onClick={buyFuel}>
                    {fueling ? <><i />⛽ Dolduruluyor…</> : `⛽ Benzin al · ${fmt(FUEL_PRICE)}`}
                  </button>
                )}
              </div>
              <div className="cs-steer">
                <HoldBtn className="cs-round" onHold={(on) => setDrive({ steer: on ? -1 : 0 })}>◀</HoldBtn>
                <HoldBtn className="cs-round" onHold={(on) => setDrive({ steer: on ? 1 : 0 })}>▶</HoldBtn>
              </div>
              {/* v153: iç kamerada kokpitin kendi göstergeleri var */}
              {carCam !== 'in' && <LiveSpeedo hudRef={hudRef} />}
              <div className="cs-pedals">
                <button className="cs-round sm" onPointerDown={() => engineRef.current.horn()}>📯</button>
                <HoldBtn className="cs-round sm hb" onHold={(on) => setDrive({ hand: on })}>🅿️</HoldBtn>
                <HoldBtn className="cs-pedal brake" onHold={(on) => setDrive({ thr: on ? -1 : 0 })}>FREN</HoldBtn>
                <HoldBtn className="cs-pedal gas" onHold={(on) => setDrive({ thr: on ? 1 : 0 })}>GAZ</HoldBtn>
              </div>
            </div>
          )}
          {!driving && (
            <div className={`cs-dock${chatOn ? ' cs-dock-side' : ''}`}>
              {!chatOn && (
                <button className="cs-dock-btn" onClick={() => setAskSignIn(true)}>
                  <span>💬</span>Sohbet
                </button>
              )}
              <button className="cs-dock-btn" onClick={() => setPanel({ kind: 'gangs' })}>
                <span>🏴</span>Çeteler
                {gangAlerts?.any && <i className="cs-dock-dot" />}
              </button>
              <button
                className="cs-dock-btn"
                onClick={() => {
                  if (guest) return setAskSignIn(true);
                  setMekTab('soygun');
                  setPanel({ kind: 'soygun' });
                  return undefined;
                }}
              >
                <span>💰</span>Soygun
              </button>
              <button className="cs-dock-btn" onClick={() => (guest ? setAskSignIn(true) : setPanel({ kind: 'profile' }))}>
                <span>👤</span>Profil
              </button>
            </div>
          )}
          {((!driving && chatOn) || (driving && driveChat)) && !guest && (
            <div className={`hs-chat${chatOpen ? ' expanded' : ''}${driving ? ' cs-drive-chat' : ' cs-chat-always'}`}>
              {/* v151: diğer mekânlardaki gibi — dokununca sohbet açılır (eski mesajlar); şikâyet ⚠️ ile */}
              <div className="hs-chat-feed" ref={chatFeedRef} onClick={() => setChatOpen((v) => !v)}>
                {(chatOpen ? msgs : msgs.slice(-2)).map((m) => (
                  <div key={m.id} className={`hs-msg${m.me ? ' me' : ''}`}>
                    <b>{m.name}:</b> {m.text}
                    {/* v159: mesaj yanındaki ⚠️ kaldırıldı — şikâyet 👥 Yakındakiler'den (son mesajı ekli) */}
                  </div>
                ))}
                {msgs.length === 0 && <div className="hs-msg dim">Yakındakilerle sohbet et 👋</div>}
              </div>
              <ChatBox onSend={sendChat} />
            </div>
          )}
          {toast && <div className="hs-toast">{toast}</div>}
        </>
      )}
      {rent && (
        <div className="cs-rent-chip">
          🚲 {Math.floor(rentLeft / 60)}:{String(rentLeft % 60).padStart(2, '0')}
        </div>
      )}
      {panel?.kind === 'bike' && user && (
        <AnimalSheet
          kind="bisiklet"
          gold={gold}
          onClose={() => setPanel(null)}
          top={
            <button className="v3-btn primary cs-fleet-buy cs-rent" disabled={gold < BIKE_RENT.perMin || Boolean(rent)} onClick={rentBike}>
              {rent ? '🚲 Kiralık bisikletin var' : <>⏱️ Kirala · {fmt(BIKE_RENT.perMin)} <span className="gold-coin-icon" style={{ width: 13, height: 13 }} /> / dk</>}
            </button>
          }
        />
      )}
      {panel?.kind === 'skate' && user && (
        <Sheet title="🛹 Kaykay" onClose={() => setPanel(null)} closeLabel="Kapat">
          <p className="cs-sheet-note">Al, 20 gün boyunca şehrin her yerinde bin (bisiklet gibi 20 gün ömrü var). Kiralamak için büfenin önündeki düğme (dakikası {fmt(SKATE.rentPerMin)}).</p>
          <button className="v3-btn primary cs-fleet-buy" disabled={gold < SKATE.price || busy === 'skate' || skateOwned} onClick={skateBuy}>
            {skateOwned ? `🛹 Kaykayın var · ${Math.max(1, Math.ceil((skateOwnUntil - Date.now()) / 86_400_000))} gün kaldı` : <>Satın al · {fmt(SKATE.price)} <span className="gold-coin-icon" style={{ width: 13, height: 13 }} /></>}
          </button>
        </Sheet>
      )}
      {panel?.kind === 'restoGift' && (() => {
        const gs = restoGuests();
        return (
          <Sheet title="🎁 Kime ısmarlayacaksın?" onClose={() => setPanel(null)} closeLabel="Kapat">
            {gs.length === 0 && <p className="cs-sheet-note">Masası boş oturan kimse yok.</p>}
            <div className="v3-menu-grid">
              {gs.map((g) => (
                <button key={g.uid} className="v3-item" onClick={() => setPanel({ kind: 'restoran', to: g })}>
                  <span>🪑</span>
                  <span>{g.name}</span>
                </button>
              ))}
            </div>
          </Sheet>
        );
      })()}
      {panel?.kind === 'restoran' && (
        <Sheet title={panel.to ? `🎁 ${panel.to.name} için` : '🍽️ La Marea'} onClose={() => setPanel(null)} closeLabel="Kapat">
          <div className="v3-menu-grid">
            {Object.entries(RESTORAN_MENU).map(([id, price]) => (
              <button key={id} className="v3-item" disabled={busy === id || gold < price} onClick={() => restoranBuy(id, price)}>
                <HeldIcon product={id} size={40} />
                <span>{HOUSE_PRODUCTS[id]?.label || id}</span>
                <em><span className="gold-coin-icon" style={{ width: 11, height: 11 }} /> {fmt(price)}</em>
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {panel?.kind === 'avshop' && user && <AvatarShopPanel shop={panel.shop} player={player} engine={engineRef.current} onClose={() => setPanel(null)} flash={flash} />}
      {panel?.kind === 'animal' && user && <AnimalSheet kind={panel.animal} gold={gold} onClose={() => setPanel(null)} />}
      {panel?.kind === 'tamir' && user && (
        <Sheet title="🔧 Oto Tamirci" onClose={() => setPanel(null)} closeLabel="Ustadan uzaklaş">
          <Suspense fallback={null}>
            <Workshop shop={{ kind: 'game', type: 'tamirci' }} />
          </Suspense>
        </Sheet>
      )}
      {panel?.kind === 'tekno' && (
        <TeknoSheet
          emerald={Number(player?.emerald) || 0}
          owned={gadgetsRef.current}
          onClose={() => setPanel(null)}
          onBought={(kind) => {
            gadgetLocalRef.current = { ...gadgetLocalRef.current, [kind]: Date.now() };
            gadgetsRef.current = { ...gadgetsRef.current, [kind]: Date.now() };
            flash(`${GADGETS[kind].icon} ${GADGETS[kind].label} senin! Arabalarım › Motor`);
          }}
        />
      )}
      {panel?.kind === 'fleet' && user && <FleetSheet job={panel.job} uid={user.uid} gold={gold} onClose={() => setPanel(null)} />}
      {panel?.kind === 'garage' && (
        <GarageSheet
          favId={player?.favVehicleId || null}
          flash={flash}
          onClose={() => setPanel(null)}
          onPick={(c, v) => callCar(c, v)}
          skate={skateOwned ? { days: Math.max(1, Math.ceil((skateOwnUntil - Date.now()) / 86_400_000)) } : skateRef.current.until > Date.now() ? { days: 0 } : null}
          onSkate={() => {
            setPanel(null);
            if (!engineRef.current?.skateSummon?.()) flash('🛹 Kaykayın yok');
          }}
          admin={isAdminUid(user?.uid)}
          gadgets={gadgetsRef.current}
          onGadget={(kind) => {
            setPanel(null);
            engineRef.current?.gadget?.(kind);
          }}
          onGallery={() => {
            setPanel(null);
            onEnterRegion?.('araba_galerisi');
          }}
        />
      )}
      {panel?.kind === 'menu' && (() => {
        const v = vendorOf(panel.zone);
        return (
          <Sheet title={`${VENUES[panel.zone.vendor].icon} ${v.name}`} onClose={() => setPanel(null)} closeLabel="Kapat">
            <div className="v3-menu-grid">
              {Object.entries(v.menu).map(([id, price]) => (
                <button key={id} className="v3-item" disabled={busy === id} onClick={() => vendorMenuBuy(panel.zone, id, price)}>
                  <HeldIcon product={id} size={40} />
                  <span>{HOUSE_PRODUCTS[id]?.label || id}</span>
                  <em><span className="gold-coin-icon" style={{ width: 11, height: 11 }} /> {fmt(price)}</em>
                </button>
              ))}
            </div>
          </Sheet>
        );
      })()}
      {panel?.kind === 'bufe' && (
        <Sheet title="🌭 Büfe" onClose={() => setPanel(null)} closeLabel="Kapat">
          <div className="v3-menu-grid">
            {BUFE_MENU.map((it) => (
              <button key={it.id} className="v3-item" disabled={busy === it.id} onClick={() => bufeBuy(it)}>
                <HeldIcon product={it.id} size={40} />
                <span>{HOUSE_PRODUCTS[it.id]?.label || it.id}</span>
                <em><span className="gold-coin-icon" style={{ width: 11, height: 11 }} /> {fmt(it.price)}</em>
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {panel?.kind === 'region' && IN_CITY_REGIONS[panel.region] && (
        <div className="cs-region-sheet">
          <Sheet title={IN_CITY_REGIONS[panel.region]} onClose={() => setPanel(null)} closeLabel="Kapat">
            <Suspense fallback={<div className="cs-garage-empty">…</div>}>
              {panel.region === 'fabrika' ? (
                <FactoryScreen />
              ) : (
                <RaceTrackScreen
                  onEnterRace={(roomId, o) => {
                    setPanel(null);
                    onEnterRace?.(roomId, o);
                  }}
                />
              )}
            </Suspense>
          </Sheet>
        </div>
      )}
      {panel?.kind === 'heist' && panel.target && (() => {
        return (
          <div className="cs-heist-sheet">
            <Sheet title={`${panel.title} · Soygun`} onClose={() => !heistOn && setPanel(null)} closeLabel="Kapat">
              <HeistPanel target={panel.target} onRun={runCityHeist} />
            </Sheet>
          </div>
        );
      })()}
      {panel?.kind === 'heist' && panel.zone && (() => {
        const v = vendorOf(panel.zone);
        if (!v) return null;
        // v153: haraç şehirde kesilir — sistem aynı (HeistPanel), sadece animasyon eklendi
        const runHarac = async (fn) => {
          const eng = engineRef.current;
          setHaracHide(true);
          const began = Boolean(eng?.haracBegin?.(panel.zone.vendor));
          const t0 = performance.now();
          let res;
          try {
            res = await fn();
          } catch (e) {
            if (began) await eng.haracEnd({ outcome: 'cancel' });
            setHaracHide(false);
            throw e;
          }
          if (began) {
            const d = res?.data || {};
            const wait = 800 - (performance.now() - t0);
            if (wait > 0) await new Promise((r) => setTimeout(r, wait));
            await eng.haracEnd({ outcome: !d.started ? 'cancel' : d.caught ? 'caught' : 'ok', reward: d.reward });
          }
          setHaracHide(false);
          return res;
        };
        return (
          <div className={`cs-heist-sheet${haracHide ? ' hide' : ''}`}>
            <Sheet title={`${VENUES[panel.zone.vendor]?.icon || '💰'} ${v.name} · Haraç`} onClose={() => !haracHide && setPanel(null)} closeLabel="Kapat">
              <HeistPanel target={v.id} onRun={runHarac} />
            </Sheet>
          </div>
        );
      })()}
      {panel?.kind === 'market' && (
        <Sheet title="🛒 Benzinlik Market" onClose={() => setPanel(null)}>
          <div className="cs-market">
            {Object.entries(GAS_MARKET_MENU).map(([id, price]) => (
              <button key={id} className="cs-market-item" disabled={Boolean(busy) || gold < price} onClick={() => marketBuy(id)}>
                <span>{HOUSE_PRODUCTS[id]?.emoji}</span>
                <b>{HOUSE_PRODUCTS[id]?.label}</b>
                <em>{busy === `m_${id}` ? '…' : `${fmt(price)} altın`}</em>
              </button>
            ))}
          </div>
          <p className="cs-market-note">Aldığın ürün 2 dakika elinde kalır; yakınındakine ısmarlayabilirsin.</p>
        </Sheet>
      )}
      {panel?.kind === 'shady' && (
        <Sheet title="🕶️ Şüpheli Adam" onClose={() => setPanel(null)}>
          <ShadyDealPanel qty={inventory?.yasakliMadde || 0} busy={busy === 'risky' || busy === 'safe' ? busy : null} onSell={shadySell} onResult={(r) => setSellResult({ ...r, _k: Date.now() })} onError={(m) => flash(m)} />
        </Sheet>
      )}
      <SaleToast result={sellResult} onClose={() => setSellResult(null)} />
      {panel?.kind === 'phone' && <PhoneScreen key={panel.k || 0} onClose={() => setPanel(null)} initialApp={panel.app} onAppChange={setPhoneApp} />}
      {orgPanel && (
        <Suspense fallback={null}>
          <GangAlertsContext.Provider value={gangAlerts}>
            <GangPanel
              start={typeof orgPanel === 'string' ? { org: orgPanel, tab: 'savas' } : orgPanel?.profile ? { profile: orgPanel.profile, tab: 'profil' } : { tab: 'ceteler' }}
              onClose={() => setOrgPanel(null)}
              onEnterHq={enterGangHqFromPanel}
            />
          </GangAlertsContext.Provider>
        </Suspense>
      )}
      {(panel?.kind === 'gangs' || panel?.kind === 'soygun' || panel?.kind === 'profile' || watchId) && (
        <Suspense fallback={<div className="hs-loading cs-loading"><div className="hs-spinner" /></div>}>
          {/* v159.1: Çeteler ve Profil de Soygun paneli gibi alttan açılan pencere (tüm ekranı kaplamaz;
              dışına dokununca kapanır) */}
          {panel?.kind === 'gangs' &&
            (guest ? (
              <div className="cs-sheet-back" onClick={() => setPanel(null)}>
                <div className="cs-sheet-box" onClick={(e) => e.stopPropagation()}>
                  <GangAlertsContext.Provider value={gangAlerts}>
                    <CityHqContext.Provider value={cityHqNav}>
                      <GangsFullScreen onClose={() => setPanel(null)} />
                    </CityHqContext.Provider>
                  </GangAlertsContext.Provider>
                </div>
              </div>
            ) : (
              // v160.3 — 5 sekmeli Çeteler paneli (Çeteler · Sohbet · Savaş · Ticaret · Çete)
              <GangAlertsContext.Provider value={gangAlerts}>
                <GangPanel start={{ tab: 'ceteler' }} onClose={() => setPanel(null)} onEnterHq={enterGangHqFromPanel} />
              </GangAlertsContext.Provider>
            ))}
          {panel?.kind === 'soygun' && (
            <div className="cs-panel-layer">
            <MekanlarScreen
              onHeistRun={runCityHeist}
              tab={mekTab}
              onTabChange={setMekTab}
              initialHeistTarget={null}
              onClose={() => setPanel(null)}
              onVisitVenue={(k) => visitVenueRef.current(k)}
              onVisitHouse={(id) => {
                setPanel(null);
                onVisitHouse?.(id);
              }}
              onVisitHq={(gid) => {
                setPanel(null);
                goHq(gid).then((ok) => {
                  if (!ok) flashRef.current?.('Bu çetenin karargahı henüz açılmadı.');
                });
              }}
            />
            </div>
          )}
          {panel?.kind === 'profile' && (
            <div className="cs-sheet-back" onClick={() => setPanel(null)}>
              <div className="cs-sheet-box" onClick={(e) => e.stopPropagation()}>
                <ProfileFullScreen onClose={() => setPanel(null)} />
              </div>
            </div>
          )}
          {watchId && <StreamViewer streamId={watchId} onClose={() => setWatchId(null)} />}
        </Suspense>
      )}
      {panel?.kind === 'futbol' && (
        <div className="cs-futbol-layer">
          <Suspense fallback={<div className="hs-loading cs-loading"><div className="hs-spinner" /></div>}>
            <FutbolFullScreen onClose={() => setPanel(null)} />
          </Suspense>
        </div>
      )}
      {panel?.kind === 'camera' && cameraShot && (
        <Suspense fallback={<div className="hs-loading cs-loading"><div className="hs-spinner" /></div>}>
          <PhotoStoryEditor img={cameraShot.img || null} loading={!cameraShot.img && !cameraShot.error} error={cameraShot.error || null} busy={camBusy} onShare={shareCamera} onClose={closeCamera} />
        </Suspense>
      )}
      {card && (
        <PlayerCard
          uid={card}
          name={cardInfo?.n}
          avatar={cardInfo?.a}
          reportItems={[{ label: 'Oyuncu', targetType: 'user', targetPath: `users/${card}` }]}
          onClose={() => setCard(null)}
        />
      )}
      {report && (
        <ReportBlockSheet
          targetUid={report.uid}
          targetName={report.name}
          items={[{ label: `"${report.text.slice(0, 40)}"`, targetType: 'user', targetPath: `users/${report.uid}`, preview: report.text }]}
          onClose={() => setReport(null)}
        />
      )}
      {askSignIn && <GuestSignInSheet onClose={() => setAskSignIn(false)} message="Misafir olarak şehri gezebilirsin — bunu yapmak için giriş yapmalısın." />}
      {guest && <GuestWelcome ready={ready} />}
      {hitFx && <div key={hitFx.k} className="cs-hitfx" style={{ '--a': hitFx.a }} onAnimationEnd={() => setHitFx((h) => (h && h.k === hitFx.k ? null : h))} />}
      {mapOpen && ready && (
        <CityBigMap
          engine={engineRef.current}
          isBlocked={(id) => blockedRef.current(id)}
          pin={pinRef.current}
          getPin={() => pinRef.current}
          pinPath={pinPath}
          canTeleport={!driving && !riding && !heistOn && !jobUi?.active}
          onSpot={(p, act) => {
            // v160.5: iğneyi kaldırınca harita açık kalır
            if (!(act === 'pin' && !p)) setMapOpen(false);
            if (act === 'pin') {
              setPin(p);
              if (p) flash('📍 İğne bırakıldı');
            } else if (act === 'tp') {
              setPin(null);
              engineRef.current?.teleportWorld(p.x, p.z);
              onTeleported();
            }
          }}
          onClose={() => setMapOpen(false)}
          onPick={(p) => {
            setMapOpen(false);
            if (engineRef.current?.mapGo(p)) {
              flash(`📍 ${p.icon && !p.glyph ? `${p.icon} ` : ''}${p.name || ''}`);
              onTeleported();
            }
          }}
        />
      )}
    </div>
  );
}

function ChatBox({ onSend, onHide = null }) {
  const [text, setText] = useState('');
  const send = () => {
    const t = text.trim();
    if (!t) return;
    if (onSend(t) !== false) setText('');
  };
  return (
    <div className="hs-chat-row">
      {onHide && (
        <button className="cs-chat-hide" onClick={onHide} aria-label="Sohbeti kapat">
          ✕
        </button>
      )}
      <input value={text} maxLength={200} placeholder="Mesaj yaz…" enterKeyHint="send" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} />
      <button onClick={send} disabled={!text.trim()}>Gönder</button>
    </div>
  );
}

// v157 — büyük harita: sürükle, iki parmakla yakınlaştır, simgeye dokun → oraya git (mekânsa içine)
function CityBigMap({ engine, onClose, onPick, onSpot, pin: pin0, getPin, canTeleport, pinPath, isBlocked = null }) {
  const isBlockedRef = useRef(isBlocked);
  isBlockedRef.current = isBlocked;
  const [othersN, setOthersN] = useState(0); // v163: haritadaki oyuncu sayısı
  const othersNRef = useRef(0);
  const pinPathRef = useRef(pinPath);
  pinPathRef.current = pinPath;
  // v160.5: iğne harita açıkken kaldırılabilir (harita kapanmaz) → güncel iğne her karede okunur
  const [pin, setPinLocal] = useState(pin0);
  const getPinRef = useRef(getPin);
  getPinRef.current = getPin;
  const [spot, setSpot] = useState(null); // boş yere dokunuş: { x, z, sx, sy }
  const ref = useRef(null);
  const view = useRef(null);
  const dirty = useRef(true); // v191: görünüm değişti → bir sonraki karede hemen çiz
  const [tab, setTab] = useState('sehir');
  const preset = useCallback((v) => {
    const c = ref.current;
    if (!c || !engine) return;
    const W = c.clientWidth;
    const H = c.clientHeight;
    const me = engine.mapSelf();
    setTab(v);
    dirty.current = true;
    if (v === 'sehir') view.current = { cx: 2, cz: -22, k: Math.min(W / 380, H / 300), follow: false };
    else if (v === 'bolge') view.current = { cx: 1100, cz: -1150, k: Math.min(W / 2700, H / 2700), follow: false };
    else if (v === 'kasaba') {
      const T = engine.world().town.root.position;
      view.current = { cx: T.x, cz: T.z, k: Math.min(W / 230, H / 230), follow: false };
    } else view.current = { cx: me.x, cz: me.z, k: Math.max(view.current?.k || 1.6, 1.6), follow: true };
  }, [engine]);
  useEffect(() => {
    const c = ref.current;
    if (!c || !engine) return undefined;
    const fit = () => {
      const r = c.getBoundingClientRect();
      const d = Math.min(2, window.devicePixelRatio || 1);
      c.width = Math.max(1, Math.round(r.width * d));
      c.height = Math.max(1, Math.round(r.height * d));
    };
    fit();
    const me = engine.mapSelf();
    preset(me.mode === 'hwy' ? 'bolge' : me.mode === 'town' ? 'kasaba' : 'sehir');
    let raf = 0;
    const gm = engine.map();
    // v191 — harita açıkken arkadaki şehir yavaş çizilir; harita da her karede değil, sürükleme /
    // yakınlaştırma anında, yoksa ~8 kez/sn (oyuncu noktaları, kendi konumun) yeniden çizilir
    engine.setLite?.(true);
    let lastDraw = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const v = view.current;
      if (!v) return;
      const tnow = performance.now();
      if (!dirty.current && tnow - lastDraw < 120) return;
      dirty.current = false;
      lastDraw = tnow;
      const m = engine.mapSelf();
      if (v.follow) {
        v.cx = m.x;
        v.cz = m.z;
      }
      const dpr = c.width / (c.clientWidth || 1);
      const jr = engine.jobRoutePts?.();
      let path = jr && jr.pts.length > 1 ? jr.pts.map((p) => [p.x, p.z]) : null;
      const curPin = getPinRef.current ? getPinRef.current() : pin;
      if (!path && curPin) {
        // v160: yol tarifi yollar üzerinden (en kısa rota)
        const R = pinPathRef.current?.(m.x, m.z);
        path = R ? R.pts.map((p) => [p.x, p.z]) : [[m.x, m.z], [curPin.x, curPin.z]];
      }
      // v163: yakındaki oyuncular (motorun zaten bildiği konumlar — ek okuma yok)
      const blk = isBlockedRef.current;
      const others = (engine.remoteMapPts?.() || []).filter((o) => !blk || !blk(o.uid));
      if (others.length !== othersNRef.current) {
        othersNRef.current = others.length;
        setOthersN(others.length);
      }
      gm.draw(c.getContext('2d'), c.width, c.height, { cx: v.cx, cz: v.cz, k: v.k, rot: 0, dpr }, { truck: { x: m.x, z: m.z, yaw: m.driving ? m.yaw : m.yaw }, target: path ? { x: path[path.length - 1][0], z: path[path.length - 1][1] } : null, path, labels: true, streets: true, parked: !m.driving && m.car ? m.car : null, walker: !m.driving, others });
    };
    draw();
    const onResize = () => {
      fit();
      dirty.current = true;
    };
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      engine.setLite?.(false);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, preset]); // v160.5: iğne getPin ile her karede okunur (kaldırınca görünüm sıfırlanmasın)
  // sürükle / kıstır / dokun
  const pts = useRef(new Map());
  const pinch = useRef(null);
  const down = useRef(null);
  const zoomAt = (f, sx, sy) => {
    const c = ref.current;
    const v = view.current;
    if (!c || !v) return;
    const W = c.clientWidth;
    const H = c.clientHeight;
    const wx = v.cx + (sx - W / 2) / v.k;
    const wz = v.cz + (sy - H / 2) / v.k;
    v.k = Math.max(0.12, Math.min(8, v.k * f));
    dirty.current = true;
    v.cx = wx - (sx - W / 2) / v.k;
    v.cz = wz - (sy - H / 2) / v.k;
  };
  const onDown = (e) => {
    ref.current.setPointerCapture?.(e.pointerId);
    pts.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (view.current) view.current.follow = false;
    down.current = [e.clientX, e.clientY, performance.now()];
    setSpot(null);
  };
  const onMove = (e) => {
    const P = pts.current;
    if (!P.has(e.pointerId) || !view.current) return;
    const [px, py] = P.get(e.pointerId);
    P.set(e.pointerId, [e.clientX, e.clientY]);
    if (P.size === 2) {
      const [a, b] = [...P.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch.current) {
        const r = ref.current.getBoundingClientRect();
        zoomAt(d / pinch.current, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top);
      }
      pinch.current = d;
      return;
    }
    view.current.cx -= (e.clientX - px) / view.current.k;
    view.current.cz -= (e.clientY - py) / view.current.k;
    dirty.current = true;
  };
  const onUp = (e) => {
    pts.current.delete(e.pointerId);
    if (pts.current.size < 2) pinch.current = null;
    const d0 = down.current;
    if (d0 && Math.hypot(e.clientX - d0[0], e.clientY - d0[1]) < 6 && performance.now() - d0[2] < 500 && view.current) {
      const c = ref.current;
      const r = c.getBoundingClientRect();
      const dpr = c.width / (c.clientWidth || 1);
      const p = engine.map().pick({ ...view.current, rot: 0, dpr }, c.width, c.height, (e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr);
      if (p) onPick(p);
      else {
        // v157.4: boş yer → iğne / ışınlan seçimi
        const v = view.current;
        const sx = e.clientX - r.left;
        const sy = e.clientY - r.top;
        setSpot({ x: v.cx + (sx - c.clientWidth / 2) / v.k, z: v.cz + (sy - c.clientHeight / 2) / v.k, sx, sy });
      }
    }
    down.current = null;
  };
  const onWheel = (e) => {
    const r = ref.current.getBoundingClientRect();
    zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
  };
  return (
    <div className="cs-bigmap2" onClick={onClose}>
      <div className="cs-bigmap2-wrap" onClick={(e) => e.stopPropagation()}>
        <canvas ref={ref} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel} />
        <div className="cs-bm-tabs">
          {[['sehir', 'Şehir'], ['bolge', 'Bölge'], ['kasaba', 'Kervankent'], ['ben', 'Ben']].map(([k, l]) => (
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => preset(k)}>
              {l}
            </button>
          ))}
        </div>
        <button className="cs-bm-close" onClick={onClose} aria-label="Kapat">✕</button>
        {/* v163: yakındaki oyuncular haritada pembe (yaya) / turuncu (araçta) nokta */}
        {othersN > 0 && (
          <div className="cs-bm-others">
            <i className="p" /> {othersN} oyuncu yakında <i className="c" /> araçta
          </div>
        )}
        {spot && (
          <div className="cs-bm-spot" style={{ left: spot.sx, top: spot.sy }}>
            <button onClick={() => onSpot?.(spot, 'pin')}>📍 Yol tarifi</button>
            {canTeleport && <button onClick={() => onSpot?.(spot, 'tp')}>✨ Işınlan</button>}
            {pin && (
              <button
                onClick={() => {
                  onSpot?.(null, 'pin');
                  setPinLocal(null);
                  setSpot(null);
                }}
              >
                ✕ İğneyi kaldır
              </button>
            )}
          </div>
        )}
        <div className="cs-bm-zoom">
          <button onClick={() => { const c = ref.current; zoomAt(1.5, c.clientWidth / 2, c.clientHeight / 2); }}>+</button>
          <button onClick={() => { const c = ref.current; zoomAt(1 / 1.5, c.clientWidth / 2, c.clientHeight / 2); }}>−</button>
        </div>
      </div>
    </div>
  );
}
