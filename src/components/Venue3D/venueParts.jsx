import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';
import { useImamState } from '../../hooks/useImamState';
import { useMosqueAttendance } from '../../hooks/useMosqueAttendance';
import { useBeggars } from '../../hooks/useBeggars';
import { useDailyActions } from '../../hooks/useDailyActions';
import { useInventory } from '../../hooks/useInventory';
import { usePlayer } from '../../hooks/usePlayer';
import { usePoliticsState } from '../../hooks/usePolitics'; // v136
import { prayAtMosque, buyFromGazinoBar, leaveOnNumaraTable, buyFromBufe, sellContrabandAtPark, buyFromVendor } from '../../services/gameActions';
import SimpleActionScreen from '../SimpleActionScreen/SimpleActionScreen';
import AvatarSvg from '../AvatarSvg/AvatarSvg';
import ImamBooklet from '../ImamBooklet/ImamBooklet';
import { ImamPanel, BeggarsSection, WINDOW_HOURS } from '../MosqueScreen/MosqueScreen';
import BankScreen from '../BankScreen/BankScreen';
import SlotScreen from '../SlotScreen/SlotScreen';
import RouletteGame from '../Roulette/RouletteGame';
import LotteryScreen from '../LotteryScreen/LotteryScreen';
import OnNumaraScreen from '../OnNumaraScreen/OnNumaraScreen';
import OnNumaraTable from '../OnNumaraScreen/OnNumaraTable';
import PoliceStationScreen from '../PoliceStationScreen/PoliceStationScreen';
import PoliceBooklet from '../PoliceBooklet/PoliceBooklet';
import VehicleGalleryScreen from '../VehicleGalleryScreen/VehicleGalleryScreen';
import WeaponShopScreen from '../WeaponShopScreen/WeaponShopScreen';
import Workshop from '../Workshop/Workshop';
import GarageScreen from '../GarageScreen/GarageScreen';
import ShadyDealPanel from '../ShadyDeal/ShadyDealPanel';
import SaleToast from '../ShadyDeal/SaleToast';
import HeldIcon from '../HouseScreen/HeldIcon';
import { camiiDynamicNpcs, CAMII_IMAM_IDLE_LINES, VENDORS, VENDOR_COST } from '../../../functions/venueLayouts.js';
import { HOUSE_PRODUCTS } from '../../../functions/houseCatalogData.js';
import '../../styles/bizui.css';
import '../RolePanels/RolePanels.css'; // v197: polis / imam panelleri yeni tasarım
import { useTaskPass, vendorDayState } from '../../hooks/useTaskPass'; // v168.1

// =============================================================================
// v92 Faz 8 — mekânlara özel parçalar: üst menü butonları + paneller.
// Paneller eski 2D mekândakilerin aynısı (aynı bileşenler, aynı sunucu
// işlemleri); sadece kabuk 3D ev ekranının alt sayfası.
// =============================================================================

function Sheet({ title, onClose, children, closeLabel = 'Uzaklaş', className = '' }) {
  return (
    <div className="wk-sheet-bg" onClick={onClose}>
      <div className={`wk-sheet v3-sheet ${className}`} onClick={(e) => e.stopPropagation()}>
        <div className="v3-sheet-head">
          <b>{title}</b>
          <button className="bz-x" onClick={onClose} aria-label="Kapat">
            ✕
          </button>
        </div>
        {children}
        <button className="ws-panel-btn" onClick={onClose}>
          {closeLabel}
        </button>
      </div>
    </div>
  );
}

function Menu({ show, children, right = false }) {
  if (!show) return null;
  return <div className={`v3-menu${right ? ' right' : ''}`}>{children}</div>;
}

// v93 — camii ve parkta şüphe göstergesi
function SuspicionBadge() {
  const { player } = usePlayer();
  const v = Math.max(0, Math.round(Number(player?.suspicion) || 0));
  return (
    <span className={`v3-badge v3-sus${v >= 50 ? ' hi' : v >= 20 ? ' mid' : ''}`}>
      🕵️ Şüphe <b>%{v}</b>
    </span>
  );
}

// v132: mekânların içindeki soygun butonları kaldırıldı (soygun Mekanlar › Soygun'dan)
function HeistBtn() {
  return null;
}

const pad2 = (n) => String(n).padStart(2, '0');
const fmt = (n) => Number(n || 0).toLocaleString('tr-TR');
function istanbulDateKey(d) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
function gaveSermonToday(imam) {
  const at = imam?.lastNasihatAt?.toDate?.() ?? null;
  return Boolean(at) && istanbulDateKey(at) === istanbulDateKey(new Date(Date.now()));
}

// ── CAMİİ ──────────────────────────────────────────────────────────────────────
// v197: şehirdeki camide imamın son vaazı (nasihatı) 30 sn'de bir imamın başında balon olur.
// Veri zaten dinlenen imamState/current belgesinden gelir — ek Firestore okuması / yazması yok.
const IMAM_SAY_MS = 30_000;
export function CamiiPart({ panel, setPanel, setDynNpcs, walk, engineRef }) {
  const { user } = useAuth();
  const { imam } = useImamState();
  const { members, window: win } = useMosqueAttendance();
  const { beggars } = useBeggars();
  const { actions } = useDailyActions();
  const pass = useTaskPass(); // v168.1
  const [booklet, setBooklet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const prayed = Boolean(actions?.prayedWindows?.[win]) && !pass.pray;

  // imam (varsa) mihrapta — bugün nasihat verdiyse minberin önünde; dilenciler köşede minderlerde
  useEffect(() => {
    // v95.3: liste sunucuyla ortak (fotoğrafta da aynısı çizilir)
    const list = camiiDynamicNpcs({ imam, sermon: gaveSermonToday(imam), beggars });
    const e = engineRef?.current;
    if (!e?.city) {
      setDynNpcs(list);
      return;
    }
    // şehirde imam motorun kendi NPC'si: sıradaki konuşma döngüsüne girmez, 30 sn'de bir aşağıda konuşur
    // v202: dilenciler de motorun minderdeki NPC'leri (npc_dil0..2) — eskiden şehirde hiç görünmüyorlardı
    const dil = list.filter((n) => n.id.startsWith('npc_dil_'));
    for (let i = 0; i < 3; i++) {
      const b = dil[i];
      e.venueNpc?.(`npc_dil${i}`, b ? { name: b.name, av: b.av, lines: b.lines } : null);
    }
    setDynNpcs([
      ...list.filter((n) => n.id === 'npc_imam').map((n) => ({ ...n, lines: [] })),
      ...dil.map((n, i) => ({ ...n, id: `npc_dil${i}` })), // konuşma döngüsü (VenueLayer) motordaki kimlikle konuşturur
    ]);
  }, [imam, beggars, setDynNpcs, engineRef]);
  // v202: mekândan çıkınca (parça kapanınca) dilenci NPC'leri gizlenir — bir sonraki girişte güncel liste gelir
  useEffect(
    () => () => {
      const e = engineRef?.current;
      if (e?.city) for (let i = 0; i < 3; i++) e.venueNpc?.(`npc_dil${i}`, null);
    },
    [engineRef]
  );
  const imamName = imam?.displayName || '';
  const imamAv = imam?.avatar || null;
  const imamOn = Boolean(imam);
  useEffect(() => {
    const e = engineRef?.current;
    if (!e?.city) return;
    // imam yoksa NPC de yok; varsa NPC imamın kendisi (adı + görünüşü)
    e.venueNpc?.('npc_imam', imamOn ? { name: `🕌 İmam ${imamName}`.trim(), av: imamAv } : null);
  }, [engineRef, imamOn, imamName, imamAv]);
  const imamLine = imam?.lastNasihat ? String(imam.lastNasihat) : '';
  useEffect(() => {
    const e = engineRef?.current;
    if (!e?.city || !imamOn) return undefined;
    let idle = 0;
    const talk = () => {
      if (document.hidden) return;
      const line = imamLine || CAMII_IMAM_IDLE_LINES[idle++ % CAMII_IMAM_IDLE_LINES.length];
      e.say('npc_imam', line.length > 220 ? `${line.slice(0, 217)}…` : line);
    };
    const t0 = setTimeout(talk, 2500);
    const iv = setInterval(talk, IMAM_SAY_MS);
    return () => {
      clearTimeout(t0);
      clearInterval(iv);
    };
  }, [engineRef, imamOn, imamLine]);

  const pray = async () => {
    setBusy(true);
    setErr(null);
    try {
      await prayAtMosque();
    } catch (e) {
      setErr(e?.message || 'İbadet edilemedi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {/* v196: bütün mekân düğmeleri solda (sağdakiler haritanın üstüne geliyordu) — tek menü */}
      <Menu show={walk}>
        {user && !prayed && (
          <button className="v3-btn primary" disabled={busy} onClick={pray}>
            {busy ? 'İbadet ediliyor…' : '🤲 İbadet Et'}
          </button>
        )}
        {err && <span className="v3-err">{err}</span>}
        <button className="v3-btn" onClick={() => setPanel('imam')}>
          {imam ? `🕌 İmam: ${imam.displayName}` : '🕌 İmamlık Başvurusu'}
        </button>
        <button className="v3-btn" onClick={() => setBooklet(true)}>
          📖 İmam Kitapçığı
        </button>
        {/* v157.4: cemaat sağda, kitapçığın altında; şüphe zaten şehir göstergesinde (çift yazıyordu) */}
        <button className="v3-btn" onClick={() => setPanel('congregation')}>
          📿 {win}. Vakit Cemaati ({members.length})
        </button>
      </Menu>
      {booklet && <ImamBooklet onClose={() => setBooklet(false)} />}
      {panel === 'imam' && (
        <Sheet title="🕌 Mihrap — İbadet ve İmam" onClose={() => setPanel(null)} className="role-panel">
          <SimpleActionScreen
            icon="🤲"
            title={`${win}. vakit ibadeti`}
            tone="green"
            chips={[{ label: 'Ücretsiz', tone: 'good' }, { label: 'Şüphe −5', tone: 'good' }, { label: 'Saygınlık +', tone: 'info' }]}
            signInMessage="İbadet etmek için giriş yapmalısın."
            description={`Günde 5 vakit ibadet edebilirsin (${WINDOW_HOURS[win]}). Her vakit şüphen düşer, saygınlığın artar.`}
            buttonLabel="🤲 İbadet Et"
            doneLabel="Bu vakitte zaten ibadet ettin"
            isDone={(a) => Boolean(a.prayedWindows?.[win]) && !pass.pray}
            actionFn={prayAtMosque}
          />
          <ImamPanel />
        </Sheet>
      )}
      {panel === 'beggars' && (
        <Sheet title="🤲 Dilenciler" onClose={() => setPanel(null)}>
          <BeggarsSection />
        </Sheet>
      )}
      {panel === 'congregation' && (
        <Sheet title={`📿 ${win}. Vakitteki Cemaat (${members.length})`} onClose={() => setPanel(null)} closeLabel="Kapat">
          <div className="mosque-congregation-list">
            {members.length === 0 && <p className="mosque-hint">Bu vakitte henüz ibadet eden yok.</p>}
            {members.map((m) => (
              <div key={m.id} className="mosque-member">
                <AvatarSvg avatar={m.avatar} size={30} rounded />
                <span>{m.displayName}</span>
              </div>
            ))}
          </div>
        </Sheet>
      )}
    </>
  );
}

// ── BANKA ──────────────────────────────────────────────────────────────────────
const TELLERS = [
  { npc: 'npc_vezne1', label: 'Vezne 1' },
  { npc: 'npc_vezne2', label: 'Vezne 2' },
  { npc: 'npc_vezne3', label: 'Vezne 3' },
];
export function BankaPart({ panel, setPanel, engineRef, onOpenHeist, flash, walk }) {
  const [myNumber, setMyNumber] = useState(null);
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  // v132.1 — sıra numarası elde (beyaz kâğıdın üstünde numara)
  useEffect(() => {
    engineRef.current?.setSelfTicket?.(myNumber);
  }, [myNumber, engineRef]);
  useEffect(() => () => engineRef.current?.setSelfTicket?.(null), [engineRef]);
  useEffect(() => {
    if (panel !== 'number') return;
    setPanel(null);
    if (myNumber != null) {
      flash?.(`🎫 Numaran zaten var: ${pad2(myNumber)}`);
      return;
    }
    const n = 10 + Math.floor(Math.random() * 90);
    setMyNumber(n);
    flash?.(`🎫 Numaran: ${pad2(n)} — çağrılınca veznelerden birine git.`);
    timers.current.push(
      setTimeout(() => {
        const t = TELLERS[Math.floor(Math.random() * TELLERS.length)];
        engineRef.current?.say(t.npc, `Sıra ${pad2(n)}!`);
        flash?.(`🔔 Sıra sende (${pad2(n)}) — ${t.label}`);
        timers.current.push(setTimeout(() => setMyNumber(null), 8000));
      }, 10_000)
    );
  }, [panel, myNumber, setPanel, flash, engineRef]);
  return (
    <>
      <Menu show={walk}>
        <HeistBtn onOpenHeist={onOpenHeist} target="banka" />
        {myNumber != null && (
          <span className="v3-badge">
            🎫 Numaran: <b>{pad2(myNumber)}</b>
          </span>
        )}
      </Menu>
      {panel === 'bank' && (
        <Sheet title="🏦 Vezne — Parara Bank" onClose={() => setPanel(null)} closeLabel="Veznedarlardan Uzaklaş">
          <BankScreen />
        </Sheet>
      )}
    </>
  );
}

// ── GAZİNO ─────────────────────────────────────────────────────────────────────
// v64 fiyatları (sunucudaki GAZINO_BAR_PRICES ile aynı)
const BAR_MENU = [
  { id: 'cay', label: 'Çay', price: 100 },
  { id: 'kahve', label: 'Kahve', price: 500 },
  { id: 'kokteyl', label: 'Kokteyl', price: 1000 },
];
export function GazinoPart({ panel, setPanel, onOpenHeist, flash, walk }) {
  const { user } = useAuth();
  const [tableId, setTableId] = useState(null);
  const tableRef = useRef(null);
  const [busy, setBusy] = useState(null);
  const [barErr, setBarErr] = useState(null);
  useEffect(() => {
    tableRef.current = tableId;
    if (!user) return;
    // diğer oyuncular "10 Numara oynuyor" görsün (eski 2D kaydı)
    setDoc(doc(db, 'interiorPresence', user.uid), { activity: tableId ? 'onnumara' : null, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
  }, [tableId, user]);
  // masadan çıkmadan paneli kapatınca / mekândan çıkınca masadan da kalkılır
  useEffect(() => {
    if (panel !== 'onnumara' && tableRef.current) {
      const tid = tableRef.current;
      tableRef.current = null;
      setTableId(null);
      leaveOnNumaraTable(tid).catch(() => {});
    }
  }, [panel]);
  useEffect(
    () => () => {
      if (tableRef.current) leaveOnNumaraTable(tableRef.current).catch(() => {});
    },
    []
  );
  const buy = async (item) => {
    setBusy(item.id);
    setBarErr(null);
    try {
      await buyFromGazinoBar(item.id);
      flash?.(`🍸 ${item.label} elinde (2 dk) · −${fmt(item.price)}`);
      setPanel(null);
    } catch (e) {
      setBarErr(e?.message || 'Satın alma başarısız.');
    } finally {
      setBusy(null);
    }
  };
  return (
    <>
      <Menu show={walk}>
        <HeistBtn onOpenHeist={onOpenHeist} target="casino" />
      </Menu>
      {panel === 'slot' && (
        <Sheet title="🎰 Slot Makinesi" onClose={() => setPanel(null)}>
          <SlotScreen />
        </Sheet>
      )}
      {panel === 'rulet' && (
        <Sheet title="🎡 Rulet" onClose={() => setPanel(null)}>
          <RouletteGame />
        </Sheet>
      )}
      {panel === 'piyango' && (
        <Sheet title="🎟️ Piyango Bileti" onClose={() => setPanel(null)}>
          <LotteryScreen />
        </Sheet>
      )}
      {panel === 'onnumara' && (
        <Sheet title="🃏 10 Numara Masası" onClose={() => setPanel(null)}>
          {tableId ? <OnNumaraTable tableId={tableId} myUid={user?.uid} onLeave={() => setTableId(null)} /> : <OnNumaraScreen onEnterTable={(id) => setTableId(id)} />}
        </Sheet>
      )}
      {panel === 'bar' && (
        <Sheet title="🍸 Bar" onClose={() => setPanel(null)}>
          <div className="v3-menu-grid">
            {BAR_MENU.map((item) => (
              <button key={item.id} className="v3-item" disabled={busy === item.id} onClick={() => buy(item)}>
                <HeldIcon product={item.id} size={40} />
                <span>{item.label}</span>
                <em>
                  <span className="gold-coin-icon" style={{ width: 11, height: 11 }} /> {fmt(item.price)}
                </em>
              </button>
            ))}
          </div>
          {barErr && <p className="ws-error">{barErr}</p>}
        </Sheet>
      )}
    </>
  );
}

// Oyuncu dükkânlarındaki gibi üstte (sağda) hızlı butonlar — tezgâha yürümeden açılır
function TopBtns({ show, items, setPanel }) {
  if (!show) return null;
  return (
    <div className="hb-topbtns">
      {items.map((b) => (
        <button key={b.panel} className="hb-topbtn" onClick={() => setPanel(b.panel)}>
          {b.label}
        </button>
      ))}
    </div>
  );
}

// ── KARAKOL ────────────────────────────────────────────────────────────────────
// Sol üstte (camiideki gibi): Polislik Başvurusu · Polis Kitapçığı · Rüşvet Ver
export function KarakolPart({ panel, setPanel, walk }) {
  const [booklet, setBooklet] = useState(false);
  return (
    <>
      <Menu show={walk}>
        <button className="v3-btn" onClick={() => setPanel('application')}>
          👮 Polis Teşkilatına Katıl
        </button>
        <button className="v3-btn" onClick={() => setBooklet(true)}>
          📘 Polis Kitapçığı
        </button>
        <button className="v3-btn" onClick={() => setPanel('bribe')}>
          🤝 Rüşvet Ver
        </button>
      </Menu>
      {booklet && <PoliceBooklet onClose={() => setBooklet(false)} />}
      {(panel === 'bribe' || panel === 'application') && (
        <Sheet
          className="role-panel"
          title={panel === 'bribe' ? '👮 Karakol Girişi — Memur' : '🎖️ Komiser Ofisi — Polis Teşkilatı'}
          onClose={() => setPanel(null)}
          closeLabel={panel === 'bribe' ? 'Memurdan Uzaklaş' : 'Ofisten Çık'}
        >
          <PoliceStationScreen mode={panel} />
        </Sheet>
      )}
    </>
  );
}

// ── ARABA GALERİSİ ─────────────────────────────────────────────────────────────
export function GaleriPart({ panel, setPanel, onOpenHeist, walk }) {
  return (
    <>
      <Menu show={walk}>
        <HeistBtn onOpenHeist={onOpenHeist} target="araba_galerisi" />
      </Menu>
      <TopBtns show={walk && !panel} setPanel={setPanel} items={[{ panel: 'gallery', label: '🚗 Satılık arabalar' }]} />
      {panel === 'gallery' && (
        <Sheet title="🚗 Araba Galerisi — Güncel Fiyat Listesi" onClose={() => setPanel(null)} closeLabel="Galericiden Uzaklaş">
          <VehicleGalleryScreen />
        </Sheet>
      )}
    </>
  );
}

// ── v177 MOTOR GALERİSİ ─────────────────────────────────────────────────────────
export function MotoGaleriPart({ panel, setPanel, walk }) {
  return (
    <>
      <TopBtns show={walk && !panel} setPanel={setPanel} items={[{ panel: 'gallery', label: '🏍️ Satılık motorlar' }]} />
      {panel === 'gallery' && (
        <Sheet title="🏍️ Neon Motor Galerisi — Güncel Fiyat Listesi" onClose={() => setPanel(null)} closeLabel="Motorcudan Uzaklaş">
          <VehicleGalleryScreen shop="motogaleri" />
        </Sheet>
      )}
    </>
  );
}

// ── SİLAH MAĞAZASI ─────────────────────────────────────────────────────────────
export function SilahPart({ panel, setPanel, walk }) {
  const open = panel === 'weapon' || panel === 'workshop';
  return (
    <>
      <TopBtns
        show={walk && !panel}
        setPanel={setPanel}
        items={[
          { panel: 'weapon', label: '🔫 Satılık silahlar' },
          { panel: 'workshop', label: '🛠️ Tamir / Geliştirme' },
        ]}
      />
      {open && (
        <Sheet title="🔫 Neon Silah Mağazası" onClose={() => setPanel(null)} closeLabel="Tezgahtan Uzaklaş">
          <div className="bz-tabs ws-shop-tabs">
            <button className={panel === 'weapon' ? 'on' : ''} onClick={() => setPanel('weapon')}>
              🔫 Satılık silahlar
            </button>
            <button className={panel === 'workshop' ? 'on' : ''} onClick={() => setPanel('workshop')}>
              🛠️ Tamir / Geliştirme
            </button>
          </div>
          {panel === 'weapon' ? <WeaponShopScreen /> : <Workshop shop={{ kind: 'game', type: 'silahci' }} />}
        </Sheet>
      )}
    </>
  );
}

// ── MODİFİYE GARAJI ────────────────────────────────────────────────────────────
export function ModifiyePart({ panel, setPanel, walk }) {
  return (
    <>
      {/* v198: sol üstte "Modifiye Garajı" → araba geliştirme + modifiye (tamir oto tamircide) */}
      <Menu show={walk}>
        <button className="v3-btn" onClick={() => setPanel('garage')}>
          🔧 Modifiye Garajı
        </button>
      </Menu>
      {panel === 'garage' && (
        <Sheet title="🔧 Modifiye Garajı" onClose={() => setPanel(null)} closeLabel="Ustadan Uzaklaş">
          <GarageScreen />
        </Sheet>
      )}
    </>
  );
}

// ── PARK ───────────────────────────────────────────────────────────────────────
// v64 fiyatları (sunucudaki BUFE_PRICES ile aynı)
const BUFE_MENU = [
  { id: 'sosisli', label: 'Sosisli', price: 200 },
  { id: 'tost', label: 'Tost', price: 300 },
  { id: 'cay', label: 'Çay', price: 20 },
  { id: 'kahve', label: 'Kahve', price: 100 },
  { id: 'oralet', label: 'Oralet', price: 40 },
  { id: 'latte', label: 'Latte', price: 500 },
];
export function ParkPart({ venue, panel, setPanel, flash, walk, engineRef }) {
  const { inventory } = useInventory();
  const qty = inventory?.yasakliMadde || 0;
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState(null);
  const [sellResult, setSellResult] = useState(null);
  const closeSellToast = useCallback(() => setSellResult(null), []);
  const buy = async (item) => {
    setBusy(item.id);
    setErr(null);
    try {
      await buyFromBufe(item.id);
      flash?.(`${item.label} elinde (2 dk) · −${fmt(item.price)}`);
      setPanel(null);
    } catch (e) {
      setErr(e?.message || 'Satın alma başarısız.');
    } finally {
      setBusy(null);
    }
  };
  const sell = async (mode) => {
    setBusy(mode);
    setErr(null);
    try {
      const r = await sellContrabandAtPark(mode);
      setSellResult({ ...r.data, _k: Date.now() }); // v104: geçici bildirim
    } catch (e) {
      setErr(e?.message || 'Satış başarısız.');
    } finally {
      setBusy(null);
    }
  };
  return (
    <>
      <Menu show={walk}>
        <SuspicionBadge />
      </Menu>
      {/* v142 — sağ üst: Şüpheli Adam. Basınca panel HEMEN açılır, avatar da yanına yürür. */}
      {walk && !panel && (
        <div className="hb-topbtns">
          <button
            className="hb-topbtn"
            onClick={() => {
              const station = Object.keys(venue?.stations || {}).find((id) => venue.stations[id]?.some((a) => a.act === 'npc')) || 'pk_cp1';
              try {
                engineRef?.current?.approach?.(station);
              } catch {
                /* yürüme olmasa da panel açılır */
              }
              setPanel('npc');
            }}
          >
            🕶️ Şüpheli adam
          </button>
        </div>
      )}
      {panel === 'bufe' && (
        <Sheet title="🌭 Büfe" onClose={() => setPanel(null)} closeLabel="Kapat">
          <div className="v3-menu-grid">
            {BUFE_MENU.map((item) => (
              <button key={item.id} className="v3-item" disabled={busy === item.id} onClick={() => buy(item)}>
                <HeldIcon product={item.id} size={40} />
                <span>{item.label}</span>
                <em>
                  <span className="gold-coin-icon" style={{ width: 11, height: 11 }} /> {fmt(item.price)}
                </em>
              </button>
            ))}
          </div>
          {err && <p className="ws-error">{err}</p>}
        </Sheet>
      )}
      {panel === 'npc' && (
        <Sheet title="🕶️ Şüpheli Adam" onClose={() => setPanel(null)}>
          <ShadyDealPanel qty={qty} busy={busy === 'risky' || busy === 'safe' ? busy : null} onSell={sell} onResult={(r) => setSellResult({ ...r, _k: Date.now() })} onError={(m) => setErr(m)} />
          {err && <p className="ws-error">{err}</p>}
        </Sheet>
      )}
      <SaleToast result={sellResult} onClose={closeSellToast} />
    </>
  );
}

// ── BELEDİYE ─────────────────────────────────────────────────────────────────
// v127 — "Belediye" herkese açık: tam ekran Belediye (components/Belediye).
// Ayrıntılı defter: Belediye › Başkanlık (components/Belediye/Defter.jsx).
const BelediyeScreen = lazy(() => import('../Belediye/BelediyeScreen'));
const PoliticsScreen = lazy(() => import('../Politics/PoliticsScreen'));
const CoupScreen = lazy(() => import('../Politics/Coup').then((m) => ({ default: m.CoupScreen })));
// v136: seçim sürecinde Belediye butonunun hemen altında: İmza (Cuma–Pazar) ·
// Seçimler (Pazar 00:00 – Salı 00:00). Anasayfadaki buton oy verince kaybolur, bu durur.
const POL_BTN = { signup: '✍️ İmza', election: '🗳️ Seçimler', counting: '🗳️ Seçimler', results: '🗳️ Seçimler' };
let teaT = 0;
// v221: sipariş elime geçince (motorun eldeki ürünü değişince) bildirim — 0,5 sn'de bir, en fazla 30 sn
function teaWatch(eng, done) {
  const t0 = Date.now();
  const u0 = eng?.cityEng?.()?.myHolding?.()?.until || 0;
  const iv = setInterval(() => {
    const h = eng?.cityEng?.()?.myHolding?.();
    const got = h && h.until > u0 + 1000;
    if (got || Date.now() - t0 > 30_000) {
      clearInterval(iv);
      if (got) done();
    }
  }, 500);
}
export function BelediyePart({ panel, setPanel, walk, flash, engineRef }) {
  const { user } = useAuth();
  const { phase, state } = usePoliticsState();
  const coupOn = Boolean(state?.coup); // v136: darbe sürerken (ve karar beklenirken) ⚡ Darbe
  const [teaBusy, setTeaBusy] = useState(false);
  const inCity = Boolean(engineRef?.current?.city);
  if (!user) return null;
  // v160.4: seçim ile darbe aynı anda olmaz → tek düğme (darbe varsa Darbe, yoksa seçim dönemi)
  const pol = coupOn ? { key: 'darbe', label: '⚡ Darbe' } : POL_BTN[phase] ? { key: 'secim', label: POL_BTN[phase] } : null;
  // v221: Çaycı Hasan siparişi kendi getirir (tepside yürüyüp yanına gelir) → elinde 2 dk.
  // Çay ya da Türk kahvesi, bedava; sunucuya yazma yok (sadece şehirdeki eldeki ürün).
  const TEA = { cay: { say: 'Çayın demleniyor, getiriyorum! 🍵', line: 'Buyur, çayın taze! 🍵', label: 'Çay' }, espresso: { say: 'Kahven pişiyor, hemen getiriyorum! ☕', line: 'Buyur, kahven köpüklü! ☕', label: 'Türk kahvesi' } };
  const orderTea = (kind = 'cay') => {
    if (teaBusy) return;
    const T = TEA[kind] || TEA.cay;
    setTeaBusy(true);
    setPanel(null);
    const eng = engineRef?.current;
    const hand = () => {
      setTeaBusy(false);
      flash?.(`${kind === 'cay' ? '🍵' : '☕'} Çaycı Hasan ${T.label.toLowerCase()} getirdi · elinde (2 dk)`);
    };
    if (eng?.deliver) {
      flash?.(`🛎️ Çaycı Hasan ${T.label.toLowerCase()} hazırlıyor, getiriyor…`);
      // eldeki ürün süresini şehir ekranı (holdFor) yönetir
      setTimeout(() => eng.deliver('bl_bot_cay', kind, { say: T.say, line: T.line }), 1500);
      setTimeout(() => setTeaBusy(false), 30_000);
      teaWatch(eng, hand);
      return;
    }
    setTimeout(() => {
      eng?.setHolding?.(kind);
      eng?.say?.('bl_bot_cay', T.line);
      clearTimeout(teaT);
      teaT = setTimeout(() => engineRef?.current?.setHolding?.(null), 120_000);
      hand();
    }, 700);
  };
  return (
    <>
      {/* v160.4: solda — Belediye, altında Garson (çaycı), altında Seçim / Darbe (tek düğme) */}
      {/* 3D ev ekranındaki (eski) belediyede garson botun kendi düğmesi solda → menü sağda kalır */}
      <Menu show={walk} right={!inCity}>
        <button className="v3-btn" onClick={() => setPanel('belediye')}>
          🏛️ Belediye
        </button>
        {inCity && (
          <button className="v3-btn" onClick={() => setPanel('garson')}>
            🛎️ Garson
          </button>
        )}
        {pol && (
          <button className="v3-btn" onClick={() => setPanel(pol.key)}>
            {pol.label}
          </button>
        )}
      </Menu>
      {panel === 'garson' && (
        <Sheet title="🛎️ Çaycı Hasan" onClose={() => setPanel(null)}>
          <div className="v3-vendor-acts">
            <button className="v3-vendor-act buy" disabled={teaBusy} onClick={() => orderTea('cay')}>
              <span className="v3-vendor-ico">🍵</span>
              <b>{teaBusy ? 'Getiriliyor…' : 'Çay'}</b>
              <em>Bedava</em>
            </button>
            <button className="v3-vendor-act buy" disabled={teaBusy} onClick={() => orderTea('espresso')}>
              <span className="v3-vendor-ico">☕</span>
              <b>{teaBusy ? 'Getiriliyor…' : 'Türk kahvesi'}</b>
              <em>Bedava</em>
            </button>
          </div>
        </Sheet>
      )}
      {panel === 'belediye' && (
        <Suspense fallback={null}>
          <BelediyeScreen onClose={() => setPanel(null)} />
        </Suspense>
      )}
      {panel === 'darbe' && (
        <Suspense fallback={null}>
          <CoupScreen onClose={() => setPanel(null)} />
        </Suspense>
      )}
      {panel === 'secim' && (
        <Suspense fallback={null}>
          <PoliticsScreen onClose={() => setPanel(null)} />
        </Suspense>
      )}
    </>
  );
}

// ── SEYYAR SATICILAR (v145) ──────────────────────────────────────────────────
// Kokoreççi / Simitçi / Dönerci / Köfteci — açık hava 3D mekân.
//   • Sol üst: şüphe (parktaki gibi).
//   • Sağ üst: "🛒 Seyyar satıcı" → Bağış yap · Haraç kes (bugün yapıldıysa → Menü).
//   • Arabaya yaklaşınca: Bağış yap · Haraç kes · Menü (bugün yapıldıysa sadece Menü).
//   • Satıcıya dokununca: yanına yürür, aynı seçenekler.
//   • Bağış (v153, eski adı alışveriş): 1.000 altın, ele ürün gelmez, −5 şüphe (günde 1). Menü: serbest.
//   Gelirin tamamı devlete (Ticaret Bakanlığı) — sunucu: buyFromVendor.
function VendorChoice({ cfg, busy, err, onBuy, onHarac, onMenu, onClose }) {
  return (
    <Sheet title={`${cfg.icon} ${cfg.title}`} onClose={onClose}>
      <div className="v3-vendor-acts">
        {onBuy && (
        <button className="v3-vendor-act buy" disabled={busy} onClick={onBuy}>
          <span className="v3-vendor-ico">🤲</span>
          <b>{busy ? 'Bağışlanıyor…' : 'Bağış yap'}</b>
          <em>
            <span className="gold-coin-icon" style={{ width: 12, height: 12 }} /> {fmt(VENDOR_COST)} · 🕵️ −5
          </em>
        </button>
        )}
        {onHarac && (
        <button className="v3-vendor-act harac" disabled={busy} onClick={onHarac}>
          <span className="v3-vendor-ico">💰</span>
          <b>Haraç kes</b>
          <em>soygun</em>
        </button>
        )}
      </div>
      {onMenu && (
        <button className="v3-btn v3-vendor-menu" onClick={onMenu}>
          🧾 Menü
        </button>
      )}
      {err && <p className="ws-error">{err}</p>}
    </Sheet>
  );
}

export function VendorPart({ venue, panel, setPanel, flash, walk, engineRef, onOpenHeist, hideActRef }) {
  const { actions } = useDailyActions();
  const vendorId = venue.vendor;
  const v = VENDORS[vendorId];
  const cfg = { icon: venue.icon, title: venue.name, product: v?.product };
  const pass = useTaskPass(); // v168.1
  const { bagisDone, haracDone } = vendorDayState(actions, vendorId, pass);
  const done = bagisDone && haracDone;
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState(null);
  const stationId = Object.keys(venue.stations || {})[0] || null;

  // bugün alışveriş / haraç yapıldıysa arabadaki butonlardan sadece Menü kalır
  const doneRef = useRef({ b: bagisDone, h: haracDone });
  useEffect(() => {
    doneRef.current = { b: bagisDone, h: haracDone };
  }, [bagisDone, haracDone]);
  useEffect(() => {
    if (!hideActRef) return undefined;
    hideActRef.current = (act) => (act === 'buy' && doneRef.current.b) || (act === 'harac' && doneRef.current.h);
    return () => {
      hideActRef.current = null;
    };
  }, [hideActRef]);

  const approach = () => {
    try {
      if (stationId) engineRef?.current?.approach?.(stationId);
    } catch {
      /* yürüme olmasa da panel açılır */
    }
  };

  const buyDaily = async () => {
    if (busy) return;
    setBusy('daily');
    setErr(null);
    try {
      await buyFromVendor(vendorId);
      flash?.(`🤲 Bağış yaptın · −${fmt(VENDOR_COST)} · 🕵️ −5`);
      setPanel(null);
    } catch (e) {
      setErr(e?.message || 'Bağış yapılamadı.');
      setPanel('choose');
    } finally {
      setBusy(null);
    }
  };
  const buyItem = async (id, price) => {
    if (busy) return;
    setBusy(id);
    setErr(null);
    try {
      await buyFromVendor(vendorId, id);
      flash?.(`${HOUSE_PRODUCTS[id]?.label || 'Ürün'} elinde (2 dk) · −${fmt(price)}`);
      setPanel(null);
    } catch (e) {
      setErr(e?.message || 'Satın alma başarısız.');
    } finally {
      setBusy(null);
    }
  };
  const harac = () => {
    setPanel(null);
    onOpenHeist?.(vendorId);
  };

  // istasyon / NPC butonlarından gelen paneller
  useEffect(() => {
    if (panel === 'vendor') setPanel(done ? 'menu' : 'choose3');
    else if (panel === 'buy') {
      if (bagisDone) setPanel('menu');
      else {
        setPanel(null);
        buyDaily();
      }
    } else if (panel === 'harac') {
      if (haracDone) setPanel('menu');
      else harac();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel, done, bagisDone, haracDone]);

  if (!v) return null;
  const menu = Object.entries(v.menu || {});
  return (
    <>
      <Menu show={walk}>
        <SuspicionBadge />
      </Menu>
      {walk && !panel && (
        <div className="hb-topbtns">
          <button
            className="hb-topbtn"
            onClick={() => {
              setErr(null);
              approach();
              setPanel(done ? 'menu' : 'choose');
            }}
          >
            {done ? '🧾 Menü' : '🛒 Seyyar satıcı'}
          </button>
        </div>
      )}
      {(panel === 'choose' || panel === 'choose3') && (
        <VendorChoice cfg={cfg} busy={busy === 'daily'} err={err} onBuy={bagisDone ? null : buyDaily} onHarac={haracDone ? null : harac} onMenu={panel === 'choose3' ? () => setPanel('menu') : null} onClose={() => setPanel(null)} />
      )}
      {panel === 'menu' && (
        <Sheet title={`🧾 ${venue.name} · Menü`} onClose={() => setPanel(null)} closeLabel="Kapat">
          <div className="v3-menu-grid">
            {menu.map(([id, price]) => (
              <button key={id} className="v3-item" disabled={Boolean(busy)} onClick={() => buyItem(id, price)}>
                <HeldIcon product={id} size={40} />
                <span>{HOUSE_PRODUCTS[id]?.label || id}</span>
                <em>
                  <span className="gold-coin-icon" style={{ width: 11, height: 11 }} /> {fmt(price)}
                </em>
              </button>
            ))}
          </div>
          {err && <p className="ws-error">{err}</p>}
        </Sheet>
      )}
    </>
  );
}

// ── POLİS TEŞKİLATI (v146) ──────────────────────────────────────────────────
// Sağ üstte "🚓 Polis Teşkilatı" → sohbet · savaş · operasyon · teşkilat (Savaş ile açılır).
const OrgPanelSheet = lazy(() => import('../Gangs/OrgPanelSheet'));
export function TeskilatPart({ walk, panel, setPanel }) {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <>
      {walk && !panel && (
        <div className="hb-topbtns">
          <button className="hb-topbtn" onClick={() => setPanel('teskilat')}>
            🚓 Polis Teşkilatı
          </button>
        </div>
      )}
      {panel === 'teskilat' && (
        <Suspense fallback={null}>
          <OrgPanelSheet org="intel" onClose={() => setPanel(null)} />
        </Suspense>
      )}
    </>
  );
}
