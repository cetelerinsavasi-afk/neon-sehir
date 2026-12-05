/* eslint-disable react-refresh/only-export-components */
// SAVAŞ PANELİ — savaş kartları alt alta (sağda KATIL); karta dokununca detay.
//  - Pazar ticaret yolu savaşı: "#3 · 1.000.000 güç"
//  - 1v1 (bahis): halat çubuğu — biz mavi, rakip kırmızı
//  - Tırlarımıza saldırılar (12:00'de duyurulur): en güçlü saldırgan; dokununca
//    tüm saldırganlar (ad, güç, haraç/rüşvet) + öde
//  - Saldırdığımız tırlar: saldırı gücü, savunma gücü, haraç
//  - İttifak çetenin tırı: müttefik savunmasına katıl
//  - Gelen bahis/ittifak teklifleri (Baba/Sağ Kol karar, Kıdemli/Tetikçi öneri)
//  - Oylamalar, ardından dağıtım "Al" butonları
import { CoupPanel } from '../../Politics/Coup'; // v136 darbe paneli (Polis Teşkilatı)
import { HqInvitesButton, WatchWarsButton } from '../WatchWars';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { limit, orderBy } from 'firebase/firestore';
import { fmtClock, fmtCountdown, fmtDateTime, istDateKey, istHour, istMidnight, nextWindowStart, useDocData, useGang, useGangAction, useNow, slotIdOf, useQueryData } from '../GangContext';
import { AmountInput, Bar, BetPair, Btn, Card, Confirm, Deadline, Empty, Logo, Sheet, Stat, fmtTimer } from '../ui';
import DiceRoller from '../DiceRoller';
import { useWeapons } from '../../../hooks/useWeapons'; // v243: savaş hakkı şeridinde silah gücü
import { IntelDecisionPanel, VoteCard } from '../shared';
import { GANG_RULES, INTEL_LEADERS, INTEL_LOGO, INTEL_NAME, LEADERS, appRankLabel, fmt, productOf } from '../gangConstants';
import { TRADE_COUNTDOWN_WINDOW_MS, nextTradeSunday } from '../tradeSchedule';
import { BiatSection, biatRowsOf, foldTradeWar, useBiatInfo } from '../Biat';
import { RoadTrucks } from './TradeTab';

const GANG_RULES_HARAC_HOUR = 21; // v38: son dilim (21:00) başlayana kadar
// v37: bahis tutarını sadece rütbeliler (Baba · Sağ Kol · Kıdemli) görür —
// tutar ayrı belgede, Firestore kuralı Çömez/Tetikçi'ye okutmaz.
const BET_RANKED = ['baba', 'sagkol', 'kidemli'];
export function useBetStake(war, canSee) {
  const { path } = useGang();
  const id = war?.id;
  const { data } = useDocData(canSee && id ? path(`wars/${id}/secret/stake`) : null);
  if (!canSee || !war) return { stake: null, pot: null };
  const stake = data?.stake ?? (war.stake != null ? Number(war.stake) : null);
  const pot = data?.pot ?? (stake != null ? stake * 2 : null);
  return { stake, pot };
}
function BetAmount({ war, canSee, pot = false, note = true }) {
  const v = useBetStake(war, canSee);
  const val = pot ? v.pot : v.stake;
  return (
    <span className="gx-betamt">
      {pot ? '🏆 Ödül' : '💰 Bahis'}:{' '}
      {canSee ? (
        <b className="gx-betamt-val">{val != null ? fmt(val) : '…'}</b>
      ) : (
        <>
          <b className="gx-betamt-val hidden">gizli</b>
          {note && <span className="gx-betamt-note">🔒 rütbeliler görür</span>}
        </>
      )}
    </span>
  );
}
// Canlı geri sayım (her saniye): başlamasına / cevap için
function LiveCountdown({ untilMs, label, doneLabel }) {
  const now = useNow(1000);
  const left = Number(untilMs || 0) - now;
  if (left <= 0) return <span className="gx-livecd done">{doneLabel}</span>;
  return (
    <span className={`gx-livecd${left < 30 * 60_000 ? ' hot' : ''}`}>
      <span className="gx-livecd-label">{label}</span>
      <b className="gx-livecd-time">{fmtTimer(left)}</b>
    </span>
  );
}
// Başlamamış bahis kartı: A ⚔️ B · tutar (rütbeliler) · canlı sayaç
function PendingBetCard({ war, us, rank, children }) {
  const pair = {
    gangIds: [us, war.gangIds.find((g) => g !== us)],
    names: Object.fromEntries(war.gangIds.map((g) => [g, war.sides?.[g]?.name])),
    logos: Object.fromEntries(war.gangIds.map((g) => [g, war.sides?.[g]?.logo])),
  };
  const offered = war.status === 'offered';
  const answerUntil = istMidnight(war.offeredDateKey) + 24 * 3600_000;
  return (
    <Card className={`gx-betcard${offered ? ' waiting' : ' accepted'}`}>
      <div className="gx-betcard-tag">{offered ? '🎲 Bahis teklifi' : '🎲 Bahisli savaş'}</div>
      <BetPair {...pair} />
      <div className="gx-betcard-row">
        <BetAmount war={war} canSee={BET_RANKED.includes(rank)} />
      </div>
      <div className="gx-betcard-foot">
        {offered ? (
          <LiveCountdown untilMs={answerUntil} label="⏳ Cevap için" doneLabel="⌛ Süre doldu" />
        ) : (
          <LiveCountdown untilMs={war.startsAtMs} label="⚔️ Başlamasına" doneLabel="⚔️ Başladı!" />
        )}
        {children}
      </div>
    </Card>
  );
}
// v50 — TİCARET YOLU SAVAŞI GERİ SAYIMI: savaştan 24 saat önce (v136: Cuma 00:00)
// görünür; saat/dakika/saniye + bu haftanın ticaret yolu. Savaş belgesi
// sunucuda Cumartesi 00:00 turunda açılır; o ana kadar kısa "başlıyor" satırı.
function splitHms(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60];
}
function UpcomingTradeWar({ hasActiveTrade, fightingFor }) {
  const { path } = useGang();
  const now = useNow(1000);
  const { data: world } = useDocData(path('').replace(/\/$/, ''));
  const next = nextTradeSunday(now, world?.launchDateKey);
  if (!next) return null;
  const left = next.startsAtMs - now;
  if (left > TRADE_COUNTDOWN_WINDOW_MS) return null;
  if (left <= 0 && (hasActiveTrade || left < -30 * 60_000)) return null;
  const p = next.product;
  const [h, m, sec] = splitHms(left);
  const pad = (n) => String(n).padStart(2, '0');
  return (
    <Card className={`gx-upcoming-war${left > 0 && left < 3600_000 ? ' hot' : ''}`}>
      <div className="gx-upcoming-tag">⚔️ CUMARTESİ TİCARET YOLU SAVAŞI</div>
      <div className="gx-upcoming-route">
        <span className="gx-upcoming-emoji" aria-hidden="true">
          {p.emoji}
        </span>
        <span>
          Bu haftanın yolu: <b>{p.label}</b>
        </span>
      </div>
      {left > 0 ? (
        <div className="gx-upcoming-cd" role="timer" aria-label={`Savaşın başlamasına ${h} saat ${m} dakika ${sec} saniye`}>
          <span className="gx-upcoming-label">Başlamasına</span>
          <span className="gx-upcoming-seg">
            <b>{pad(h)}</b>
            <small>saat</small>
          </span>
          <span className="gx-upcoming-seg">
            <b>{pad(m)}</b>
            <small>dakika</small>
          </span>
          <span className="gx-upcoming-seg">
            <b>{pad(sec)}</b>
            <small>saniye</small>
          </span>
        </div>
      ) : (
        <div className="gx-upcoming-cd done">⚔️ Savaş başlıyor…</div>
      )}
      {fightingFor && (
        <div className="gx-biat-banner">
          ⛓️ Biat ettiniz — bu savaşa <b>{fightingFor.name}</b> adına katılacaksınız
        </div>
      )}
      <div className="gx-upcoming-foot dim">Cumartesi 00:00 – 24:00 · kazanan çete yolu {GANG_RULES.ROUTE_DAYS} gün alır</div>
    </Card>
  );
}

const sum = (o) => Object.values(o || {}).reduce((a, b) => a + Number(b || 0), 0);

function sidesRanked(war) {
  const disp = war.display || {};
  return Object.entries(war.sides || {})
    .map(([k, s]) => ({ key: k, ...s, power: disp[k] || 0 }))
    .sort((a, b) => b.power - a.power);
}

function useMySlot() {
  const { path, actorId } = useGang();
  const now = useNow();
  const slotId = slotIdOf(actorId, now);
  const { data } = useDocData(path(`slots/${slotId}`));
  return { used: Boolean(data), next: nextWindowStart(now), now };
}

export function warIcon(w) {
  return { trade: '⚔️', bet: '🎲', sabotage: '💣', defense: '🛡️', intelop: '🎯' }[w.type] || '⚔️';
}
export function warTitle(w) {
  const p = productOf(w.product);
  if (w.type === 'trade') return `Ticaret Yolu · ${p.emoji} ${p.label}`;
  if (w.type === 'bet') return 'Bahisli Savaş';
  if (w.type === 'sabotage') return `Sabotaj · TIR #${w.truckCode}`;
  if (w.type === 'intelop') return `Operasyon · TIR #${w.truckCode}`;
  if (w.type === 'defense') return `Savunma · TIR #${w.truckCode}`;
  return 'Savaş';
}
function warPurpose(w) {
  const p = productOf(w.product);
  if (w.type === 'trade')
    return `🎯 Kazanan ${p.emoji} ${p.label} ticaret yolunu ${GANG_RULES.ROUTE_DAYS} gün yönetir.`;
  if (w.type === 'bet') return '🎯 Kazanan tüm bahsi alır (iki çetenin bahsi toplamı).';
  if (w.type === 'sabotage') return '🎯 En güçlü saldırı savunmayı geçerse tırın yükü saldıranın deposuna gider. Tır her durumda sahibine döner.';
  if (w.type === 'intelop') return '🎯 Başarılıysa yük çetede kalır; çete kasasından sipariş tutarı devlete ödenir.';
  if (w.type === 'defense') return '🎯 Savunma gücü en güçlü saldırıdan düşük kalırsa yük kaybedilir. Müttefikler savunmaya güç ekler (saldırıda eklenmez).';
  return '';
}

function WarDetail({ war, onClose, mySideKey, myGangId }) {
  const { path } = useGang();
  const { docs: rolls } = useQueryData(path(`wars/${war.id}/rolls`), () => [orderBy('contribution', 'desc'), limit(10)], war.id);
  const sides = sidesRanked(war);
  const max = sides[0]?.power || 1;
  return (
    <Sheet title={warTitle(war)} icon={warIcon(war)} onClose={onClose}>
      <div className="gx-purpose">{warPurpose(war)}</div>
      <div className="gx-section-head">
        <span>🏆 Sıralama</span>
      </div>
      {sides.length === 0 && <p className="dim">Henüz kimse katılmadı.</p>}
      {sides.map((s, i) => {
        // v86: bu tarafın gücüne dahil olan biat gücü (detayı aşağıdaki Biat bölümünde)
        const fromBiat = war.type === 'trade' ? biatRowsOf(war, s.key).reduce((a, r) => a + r.power, 0) : 0;
        return (
        <div key={s.key}>
          <div className={`gx-rank-row${s.key === mySideKey ? ' mine' : ''}`}>
            <span className="gx-rank-pos">#{i + 1}</span>
            <Logo logo={s.orgType === 'intel' ? INTEL_LOGO : s.logo} size={26} />
            <div className="gx-rank-main">
              <div className="gx-rank-name">
                {s.name}
                {s.role === 'defender' ? ' 🛡️' : ''}
              </div>
              <Bar value={s.power} max={max} color={s.key === mySideKey ? 'var(--neon-yellow)' : 'var(--neon-cyan)'} height={6} />
            </div>
            <span className="gx-rank-power">
              {fmt(s.power)}
              {fromBiat > 0 && <em className="gx-rank-biat">⛓️ +{fmt(fromBiat)} biat dahil</em>}
            </span>
          </div>
        </div>
        );
      })}
      {war.type === 'trade' && <BiatSection war={war} mineKey={myGangId} />}
      {rolls.length > 0 && (
        <>
          <div className="gx-section-head">
            <span>🔥 En çok katkı</span>
          </div>
          {rolls.map((r) => (
            <div key={r.id} className={`gx-roll-row${r.viaGangId ? ' biat' : ''}`}>
              <span>
                {r.name}
                {r.viaGangId && (
                  <em className="gx-roll-via">
                    {' '}
                    ⛓️ {r.viaName} → {war.sides?.[r.sideKey]?.name || ''}
                  </em>
                )}
              </span>
              <span className="dim">
                🎲{r.dice?.[0]}+{r.dice?.[1]} × {fmt(r.power)}
              </span>
              <b>{fmt(r.contribution)}</b>
            </div>
          ))}
        </>
      )}
    </Sheet>
  );
}

// v74 — Tır savaşı (savunma + saldırılar) ortak detayı: hem savunan, hem saldıran,
// hem müttefik aynı sıralamayı ve en çok katkı yapanları görür. Saldıran taraf
// sadece kendi saldırısını görür (diğer saldırganlar gizli kalır — belgeleri ona açık değil).
function WarRollsFeed({ warId, side, onData }) {
  const { path } = useGang();
  const { docs } = useQueryData(path(`wars/${warId}/rolls`), () => [orderBy('contribution', 'desc'), limit(10)], warId);
  useEffect(() => {
    onData(warId, docs.map((r) => ({ ...r, side })));
  }, [docs, warId, side, onData]);
  return null;
}

function TruckWarBody({ def, attacks, mySideKey }) {
  const [rollMap, setRollMap] = useState({});
  const onData = useCallback((id, list) => setRollMap((m) => (m[id] === list ? m : { ...m, [id]: list })), []);
  const rows = [
    ...(def ? sidesRanked(def).map((x) => ({ ...x, role: 'defender' })) : []),
    ...attacks.map((a) => ({
      key: a.id,
      name: a.type === 'intelop' ? 'Polis' : a.sides?.attacker?.name || '',
      logo: a.type === 'intelop' ? INTEL_LOGO : a.sides?.attacker?.logo,
      orgType: a.type === 'intelop' ? 'intel' : 'gang',
      role: 'attacker',
      power: a.display?.attacker || 0,
    })),
  ].sort((a, b) => b.power - a.power);
  const max = rows[0]?.power || 1;
  const rolls = Object.values(rollMap)
    .flat()
    .sort((a, b) => (b.contribution || 0) - (a.contribution || 0))
    .slice(0, 10);
  return (
    <>
      {def && <WarRollsFeed warId={def.id} side="defender" onData={onData} />}
      {attacks.map((a) => (
        <WarRollsFeed key={a.id} warId={a.id} side="attacker" onData={onData} />
      ))}
      <div className="gx-section-head">
        <span>🏆 Sıralama</span>
      </div>
      {rows.length === 0 && <p className="dim">Henüz kimse katılmadı.</p>}
      {rows.map((r, i) => (
        <div key={r.key} className={`gx-rank-row${r.key === mySideKey ? ' mine' : ''}`}>
          <span className="gx-rank-pos">#{i + 1}</span>
          <Logo logo={r.orgType === 'intel' ? INTEL_LOGO : r.logo} size={26} />
          <div className="gx-rank-main">
            <div className="gx-rank-name">
              {r.role === 'defender' ? '🛡️ ' : '⚔️ '}
              {r.name}
            </div>
            <Bar value={r.power} max={max} color={r.key === mySideKey ? 'var(--neon-yellow)' : r.role === 'defender' ? 'var(--neon-cyan)' : 'var(--neon-pink, #ff4fd8)'} height={6} />
          </div>
          <span className="gx-rank-power">{fmt(r.power)}</span>
        </div>
      ))}
      {rolls.length > 0 && (
        <>
          <div className="gx-section-head">
            <span>🔥 En çok katkı</span>
          </div>
          {rolls.map((r) => (
            <div key={`${r.side}_${r.id}`} className="gx-roll-row">
              <span>
                {r.side === 'defender' ? '🛡️ ' : '⚔️ '}
                {r.name}
              </span>
              <span className="dim">
                🎲{r.dice?.[0]}+{r.dice?.[1]} × {fmt(r.power)}
              </span>
              <b>{fmt(r.contribution)}</b>
            </div>
          ))}
        </>
      )}
    </>
  );
}

function TruckWarDetail({ def, attacks, mySideKey, onClose }) {
  const title = `TIR #${def?.truckCode || attacks[0]?.truckCode || ''}`;
  return (
    <Sheet title={title} icon="🛡️" onClose={onClose}>
      <div className="gx-purpose">{warPurpose(def || attacks[0])}</div>
      <TruckWarBody def={def} attacks={attacks} mySideKey={mySideKey} />
    </Sheet>
  );
}

// Kart: solda bilgi, sağda KATIL
// "Katıldın" butonunda saniye saniye akan sayaç: bir sonraki dilimde yeni hak
function JoinedTimer({ until }) {
  const now = useNow(1000);
  return <b className="gx-join-timer">{fmtTimer(Math.max(0, until - now))}</b>;
}

function WarRow({ war, slotUsed, onJoin, onOpen, joinLabel = 'KATIL', children, disabledReason, tone }) {
  const now = useNow();
  const notStarted = now < war.startsAtMs;
  const left = (notStarted ? war.startsAtMs : war.endsAtMs) - now;
  const reason = disabledReason || (notStarted ? `${fmtClock(war.startsAtMs)}` : slotUsed ? 'Katıldın' : null);
  // v38: katıldıysan bir sonraki dilime (yeni saldırı hakkına) canlı geri sayım
  const joined = !disabledReason && !notStarted && slotUsed;
  const nextWin = nextWindowStart(now);
  const joinedUntil = nextWin < war.endsAtMs ? nextWin : null;
  return (
    <Card className={`gx-warrow gx-war-${war.type}${tone ? ` ${tone}` : ''}`} onClick={onOpen}>
      <div className="gx-warrow-main">
        <div className="gx-war-top">
          <span className="gx-war-type">
            {warIcon(war)} {warTitle(war).toLocaleUpperCase('tr-TR')}
          </span>
          <span className={`gx-timer${notStarted ? ' wait' : ''}`}>⏱ {fmtCountdown(left)}</span>
        </div>
        {children}
      </div>
      {onJoin && (
        <div className="gx-warrow-join" onClick={(e) => e.stopPropagation()}>
          <button className="gx-join-btn" onClick={onJoin} disabled={Boolean(reason)} title={reason || joinLabel}>
            {joined ? (
              <>
                <span>✅</span>
                <small>Katıldın</small>
                {joinedUntil && <JoinedTimer until={joinedUntil} />}
              </>
            ) : reason ? (
              <>
                <span>🔒</span>
                <small>{reason}</small>
              </>
            ) : (
              <>
                <span>⚔️</span>
                <small>{joinLabel}</small>
              </>
            )}
          </button>
        </div>
      )}
    </Card>
  );
}

// v198 — İKİ TARAFLI GÜÇ ÇUBUĞU (tır sabotajı, savunma, bahisli savaş, operasyon)
// Solda SAVUNAN (mavi), sağda SALDIRAN (kırmızı). Ortadaki çizgi güce göre kayar: kim güçlüyse çubuk
// onun rengine dolar. Oyuncunun tarafında "SEN" etiketi — bakar bakmaz kendi tarafını ve rakibini görür.
// def / atk: { name, logo, power, me, intel }
function VsBar({ def, atk, extra }) {
  const d = Math.max(0, Number(def?.power) || 0);
  const a = Math.max(0, Number(atk?.power) || 0);
  const pct = d + a > 0 ? (d / (d + a)) * 100 : 50;
  const lead = d === a ? null : d > a ? 'def' : 'atk';
  const side = (s, role) => (
    <div className={`gx-vsb-side ${role}${s?.me ? ' me' : ''}${lead === role ? ' lead' : ''}`}>
      <Logo logo={s?.intel ? INTEL_LOGO : s?.logo} size={30} />
      <div className="gx-vsb-who">
        <b>{s?.name || '—'}</b>
        <small>
          {role === 'def' ? '🛡️ Savunan' : '⚔️ Saldıran'}
          {s?.me && <em className="gx-vsb-me">SEN</em>}
        </small>
      </div>
    </div>
  );
  return (
    <div className="gx-vsb">
      <div className="gx-vsb-head">
        {side(def, 'def')}
        {side(atk, 'atk')}
      </div>
      <div className="gx-vsb-bar">
        <div className="gx-vsb-def" style={{ width: `${pct}%` }} />
        <div className="gx-vsb-atk" style={{ width: `${100 - pct}%` }} />
        <span className="gx-vsb-knot" style={{ left: `${pct}%` }} />
      </div>
      <div className="gx-vsb-pw">
        <span className="def">{fmt(d)}</span>
        {extra ? <span className="gx-vsb-extra">{extra}</span> : <span />}
        <span className="atk">{fmt(a)}</span>
      </div>
    </div>
  );
}

// v243: hakkı varken silah gücü de yazar — sunucudaki getMaxWeaponPower ile aynı kural
// (satışta olan / ömrü bitmiş silah sayılmaz; bkz. MekanlarScreen/SoygunTab)
function WindowBanner({ slot }) {
  const { used, next, now } = slot;
  const { weapons, loading } = useWeapons();
  const power = weapons.reduce((max, w) => (!w.listed && (w.lifeDays ?? 20) > 0 ? Math.max(max, Number(w.power) || 0) : max), 0);
  return (
    <div className={`gx-window${used ? ' used' : ''}`}>
      <span>
        {used ? '✓ Savaştın' : '⚔️ 1 savaş hakkın var'}
        {!used && !loading && <span className={`gx-window-power${power > 0 ? '' : ' zero'}`}> · 🔫 Silah gücün: {fmt(power)}</span>}
      </span>
      <span className="dim">⏱ {fmtCountdown(next - now)}</span>
    </div>
  );
}

// Bahis savaşına İstihbarat girdiyse: 3 taraf, en güçlü alır
function ThreeWay({ war, mine }) {
  const sides = sidesRanked(war);
  const max = Math.max(1, ...sides.map((s) => s.power));
  return (
    <div className="gx-three">
      {sides.map((s) => (
        <div key={s.key} className={`gx-three-row${s.key === mine ? ' mine' : ''}`}>
          <Logo logo={s.orgType === 'intel' ? INTEL_LOGO : s.logo} size={18} />
          <span className="gx-three-name">{s.name}</span>
          <div className="gx-three-bar">
            <div style={{ width: `${(s.power / max) * 100}%` }} />
          </div>
          <b>{fmt(s.power)}</b>
        </div>
      ))}
    </div>
  );
}

// Şu an katılınabilecek (başlamış, bitmemiş) savaşlar — "savaş hakkın var" yazısı ve bildirim işareti için
export function joinableWars(L, now) {
  const all = [...(L.trade || []), ...(L.bets || []), ...(L.myAttacks || []), ...(L.myDefs || []), ...(L.allyDefs || []), ...(L.ops || [])];
  return all.filter((w) => now >= (w.startsAtMs || 0) && now < (w.endsAtMs || 0));
}

// Tırımıza saldıranların listesi (dokununca açılır)
function AttackersSheet({ def, attackers, lead, onClose }) {
  const { run, busy } = useGangAction();
  const now = useNow();
  const [ask, setAsk] = useState(null);
  const open = istHour(now) < GANG_RULES_HARAC_HOUR;
  const defTotal = sum(def.display);
  const payUntil = istMidnight(istDateKey(now)) + GANG_RULES_HARAC_HOUR * 3600_000;
  return (
    <Sheet title={`TIR #${def.truckCode} saldırganları`} icon="⚠️" onClose={onClose}>
      <VsBar
        def={{ name: def.sides?.[def.defenderGangId]?.name, logo: def.sides?.[def.defenderGangId]?.logo, power: defTotal, me: true }}
        atk={{ name: attackers[0] ? (attackers[0].type === 'intelop' ? '🚓 Polis' : attackers[0].sides?.attacker?.name) : '—', logo: attackers[0]?.sides?.attacker?.logo, intel: attackers[0]?.type === 'intelop', power: attackers[0]?.display?.attacker || 0 }}
        extra={attackers.length > 1 ? `+${attackers.length - 1} saldırgan` : null}
      />
      <div className="gx-vs gx-vs-deadline">
        <span>🛡️ Savunma {fmt(defTotal)}</span>
        <span className="gx-pay-deadline">
          🤑💼 <Deadline untilMs={payUntil} />
        </span>
      </div>
      {attackers.map((a, i) => {
        const p = a.display?.attacker || 0;
        const isOp = a.type === 'intelop';
        const price = isOp ? a.bribe : a.harac;
        return (
          <div key={a.id} className={`gx-attacker-row${i === 0 ? ' top' : ''}`}>
            <span className="gx-attacker-name">
              {i === 0 ? '👑 ' : ''}
              {isOp ? '🚓 Polis' : `🏴 ${a.sides?.attacker?.name}`}
            </span>
            <span className={p > defTotal ? 'bad' : 'good'}>⚔️ {fmt(p)}</span>
            <span className="dim">{price > 0 ? `${isOp ? '💼' : '🤑'} ${fmt(price)}` : '—'}</span>
            {lead && price > 0 && open && (
              <Btn small kind="ghost" onClick={() => setAsk(a)}>
                Öde
              </Btn>
            )}
          </div>
        );
      })}
      <TruckWarBody def={def} attacks={attackers} mySideKey={def.defenderGangId} />
      {ask && (
        <Confirm
          icon={ask.type === 'intelop' ? '💼' : '🤑'}
          title={ask.type === 'intelop' ? `Polise ${fmt(ask.bribe)} rüşvet ödensin mi?` : `${ask.sides?.attacker?.name} çetesine ${fmt(ask.harac)} haraç ödensin mi?`}
          lines={[
            `💸 ${fmt(ask.type === 'intelop' ? ask.bribe : ask.harac)} çete kasasından`,
            ask.type === 'intelop' ? '🏛️ Para devlet kasasına gider' : `🏴 Para ${ask.sides?.attacker?.name || 'saldıran'} kasasına gider`,
            ask.type === 'intelop' ? '⚔️ Operasyon durur, tır güvende' : '⚔️ Bu saldırı durur, diğerleri sürer',
          ]}
          confirmLabel="Öde"
          busy={Boolean(busy)}
          onCancel={() => setAsk(null)}
          onConfirm={async () => {
            await run(
              ask.type === 'intelop' ? 'payBribe' : 'payHarac',
              { warId: ask.id },
              {
                success: ask.type === 'intelop' ? '💼 Rüşvet ödendi, operasyon durdu' : '🤑 Haraç ödendi, saldırı durdu',
              },
            );
            setAsk(null);
          }}
        >
          <div className="gx-confirm-deadline">
            <Deadline untilMs={payUntil} label="içinde öde" />
          </div>
        </Confirm>
      )}
    </Sheet>
  );
}

// v41: Mafya Babasının başkanlığı devretme teklifi (Sağ Kol görür)
function HandoverOffer({ h }) {
  const { run, busy } = useGangAction();
  const [ask, setAsk] = useState(null);
  return (
    <Card className="gx-betcard waiting gx-handover-offer">
      <div className="gx-betcard-tag">👑 Başkanlık devri</div>
      <div className="gx-handover-text">
        <b>{h.fromName}</b> başkanlığı sana devretmek istiyor.
      </div>
      <div className="gx-betcard-row">
        <LiveCountdown untilMs={h.expiresAtMs} label="⏳ Cevap için" doneLabel="⌛ Süre doldu" />
      </div>
      <div className="gx-row-2">
        <Btn kind="ghost" onClick={() => setAsk('reject')}>
          ❌ Reddet
        </Btn>
        <Btn onClick={() => setAsk('accept')}>✅ Kabul</Btn>
      </div>
      {ask && (
        <Confirm
          icon={ask === 'accept' ? '👑' : '❌'}
          title={ask === 'accept' ? 'Başkanlığı kabul et?' : 'Devri reddet?'}
          lines={ask === 'accept' ? ["👑 00:00'da yeni Mafya Babası sen olursun", `🎖️ ${h.fromName} çetede kalır`] : [`👑 ${h.fromName} Mafya Babası olarak devam eder`]}
          confirmLabel={ask === 'accept' ? 'Kabul' : 'Reddet'}
          busy={Boolean(busy)}
          onCancel={() => setAsk(null)}
          onConfirm={async () => {
            await run('respondHandover', { accept: ask === 'accept' }, { success: ask === 'accept' ? "👑 Kabul edildi — 00:00'da Mafya Babasısın" : 'Devir reddedildi' });
            setAsk(null);
          }}
        />
      )}
    </Card>
  );
}

// Gelen bahis / ittifak teklifi
function OfferCard({ kind, item, rank }) {
  const { run, busy } = useGangAction();
  const [ask, setAsk] = useState(null);
  const lead = LEADERS.includes(rank);
  const canSuggest = rank === 'kidemli' || rank === 'tetikci';
  const other =
    kind === 'bet'
      ? item.sides?.[item.proposerGangId]
      : {
          name: item.names?.[item.requestedBy],
          logo: item.logos?.[item.requestedBy],
        };
  const isBiatOffer = kind === 'biat';
  const refId = item.id;
  const canSee = kind === 'bet' && BET_RANKED.includes(rank);
  const { stake } = useBetStake(kind === 'bet' ? item : null, canSee);
  return (
    <Card className={kind === 'bet' ? 'gx-offer gx-betcard waiting' : isBiatOffer ? 'gx-offer gx-biat-offer' : 'gx-offer'}>
      {kind === 'bet' ? (
        <>
          <div className="gx-betcard-tag">🎲 Bahis teklifi</div>
          <BetPair
            gangIds={item.gangIds}
            names={Object.fromEntries(item.gangIds.map((g) => [g, item.sides?.[g]?.name]))}
            logos={Object.fromEntries(item.gangIds.map((g) => [g, item.sides?.[g]?.logo]))}
          />
        </>
      ) : (
        <div className="gx-offer-head">
          <Logo logo={other?.logo} size={32} />
          <div>
            <b>{other?.name}</b>
            <div className="dim gx-mini">{isBiatOffer ? '⛓️ Size biat etmek istiyor' : '🤝 İttifak'}</div>
          </div>
        </div>
      )}
      {isBiatOffer && <div className="gx-biat-card-note">Kabul ederseniz {other?.name} Cumartesi savaşında sizin adınıza savaşır, gücü sizin gücünüze eklenir; birbirinize saldıramazsınız.</div>}
      {kind === 'bet' && (
        <div className="gx-betcard-row">
          <BetAmount war={item} canSee={canSee} />
          <LiveCountdown untilMs={istMidnight(item.offeredDateKey) + 24 * 3600_000} label="⏳ Cevap için" doneLabel="⌛ Süre doldu" />
        </div>
      )}
      {lead ? (
        <div className="gx-row-2">
          <Btn kind="ghost" onClick={() => setAsk('reject')}>
            ❌ Reddet
          </Btn>
          <Btn onClick={() => setAsk('accept')}>✅ Kabul</Btn>
        </div>
      ) : canSuggest ? (
        <div className="gx-row-2">
          <Btn
            small
            kind="ghost"
            busy={busy === `sr_${refId}`}
            onClick={() => run('suggest', { kind, refId, choice: 'reject' }, { key: `sr_${refId}`, success: '💬 Önerin sohbete gönderildi' })}
          >
            💬 Reddedelim
          </Btn>
          <Btn
            small
            kind="ghost"
            busy={busy === `sa_${refId}`}
            onClick={() => run('suggest', { kind, refId, choice: 'accept' }, { key: `sa_${refId}`, success: '💬 Önerin sohbete gönderildi' })}
          >
            💬 Kabul edelim
          </Btn>
        </div>
      ) : null}
      {ask && (
        <Confirm
          icon={ask === 'accept' ? '✅' : '❌'}
          title={
            kind === 'bet'
              ? ask === 'accept'
                ? `${stake != null ? fmt(stake) : '…'} altınlık bahis kabul edilsin mi?`
                : 'Bahis reddedilsin mi?'
              : isBiatOffer
                ? ask === 'accept'
                  ? `${other?.name || ''} biatı kabul edilsin mi?`
                  : 'Biat teklifi reddedilsin mi?'
                : ask === 'accept'
                  ? 'İttifak kabul edilsin mi?'
                  : 'İttifak reddedilsin mi?'
          }
          lines={isBiatOffer && ask === 'accept' ? ["🕛 00:00'da başlar", '⚔️ Cumartesi savaşında gücü sizin gücünüze eklenir', '🛡️ Birbirinize saldıramazsınız; tırlarınızı savunabilir'] : []}
          confirmLabel={ask === 'accept' ? 'Kabul' : 'Reddet'}
          busy={Boolean(busy)}
          onCancel={() => setAsk(null)}
          onConfirm={async () => {
            if (kind === 'bet')
              await run(
                'respondBet',
                { warId: item.id, accept: ask === 'accept' },
                {
                  success: ask === 'accept' ? '⚔️ Bahis kabul edildi' : 'Reddedildi',
                },
              );
            else if (isBiatOffer)
              await run(
                'respondBiat',
                { biatId: item.id, accept: ask === 'accept' },
                {
                  success: ask === 'accept' ? "⛓️ Biat kabul edildi — 00:00'da başlar" : 'Reddedildi',
                },
              );
            else
              await run(
                'respondAlliance',
                { allianceId: item.id, accept: ask === 'accept' },
                {
                  success: ask === 'accept' ? '🤝 İttifak kabul edildi' : 'Reddedildi',
                },
              );
            setAsk(null);
          }}
        />
      )}
    </Card>
  );
}

// Bahis / ittifak teklif et (Baba / Sağ Kol). Bahiste: teklif gönderilince
// liste kapanır, sadece hedef çete "cevap bekleniyor" olarak görünür; geri
// çekilir ya da reddedilirse liste yeniden açılır. Hafta sonu kapalı.
function ProposeSheet({ kind, gangId, out = [], blockedIds = [], onClose }) {
  const { path, call } = useGang();
  const { run, busy } = useGangAction();
  const now = useNow(30_000);
  const { docs: gangs } = useQueryData(path('gangs'), () => [limit(100)], 'all_gangs');
  const [target, setTarget] = useState(null);
  const [quote, setQuote] = useState(null);
  const [stake, setStake] = useState(0);
  const today = istDateKey(now);
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const others = gangs.filter((g) => g.id !== gangId && g.status === 'active' && !blockedIds.includes(g.id));
  const pending = out.find((w) => w.status === 'offered');
  const acceptedToday = out.find((w) => w.status === 'accepted' && w.offeredDateKey === today);
  const { stake: shownStake } = useBetStake(kind === 'bet' ? pending || acceptedToday : null, true);
  const pick = async (g) => {
    if (target?.id === g.id) return setTarget(null);
    setTarget(g);
    setStake(0);
    setQuote(null);
    if (kind === 'bet')
      setQuote(
        await call('quoteBet', { targetGangId: g.id }).catch(() => ({
          maxBet: 0,
        })),
      );
  };

  if (kind === 'bet') {
    const shown = pending || acceptedToday;
    return (
      <Sheet title="Bahisli savaş" icon="🎲" onClose={onClose}>
        {!GANG_RULES.BET_OFFER_WEEKDAYS.includes(weekday) && !shown ? (
          <div className="gx-bet-closed">
            <span className="big">🚫</span>
            <b>Bugün bahis yapamazsın</b>
          </div>
        ) : shown ? (
          <div className={`gx-bet-target${pending ? ' waiting' : ' accepted'}`}>
            <Logo logo={shown.sides?.[shown.targetGangId]?.logo} size={44} />
            <div className="gx-bet-target-main">
              <b>{shown.sides?.[shown.targetGangId]?.name}</b>
              <span className="gx-bet-stake">🎲 {shownStake != null ? fmt(shownStake) : '…'}</span>
              <span className="gx-bet-status">
                {pending ? (
                  <LiveCountdown untilMs={istMidnight(pending.offeredDateKey) + 24 * 3600_000} label="⏳ Cevap için" doneLabel="⌛ Süre doldu" />
                ) : (
                  <LiveCountdown untilMs={shown.startsAtMs} label="⚔️ Başlamasına" doneLabel="⚔️ Başladı!" />
                )}
              </span>
            </div>
            {pending && (
              <Btn
                small
                kind="danger"
                busy={busy === `wd_${pending.id}`}
                onClick={() =>
                  run(
                    'withdrawBet',
                    { warId: pending.id },
                    {
                      key: `wd_${pending.id}`,
                      success: '↩️ Teklif geri çekildi',
                    },
                  )
                }
              >
                İptal
              </Btn>
            )}
          </div>
        ) : (
          <div className="gx-bet-list">
            {others.length === 0 && <Empty icon="🏴" text="Teklif edilebilecek çete yok." />}
            {others.map((g) => {
              const open = target?.id === g.id;
              const max = quote?.maxBet ?? null;
              const tooLow = open && max != null && max < GANG_RULES.BET_MIN;
              return (
                <div key={g.id} className={`gx-bet-row${open ? ' open' : ''}`}>
                  <button className="gx-bet-row-head" onClick={() => pick(g)}>
                    <Logo logo={g.logo} size={30} />
                    <span className="gx-bet-row-name">{g.name}</span>
                    <span className="gx-bet-row-go">{open ? '▾' : '🎲'}</span>
                  </button>
                  {open && (
                    <div className="gx-bet-row-body">
                      <div className="gx-bet-max">
                        MAX <b>{max == null ? '…' : fmt(max)}</b>
                      </div>
                      {tooLow ? (
                        <div className="gx-bet-max bad">🔒</div>
                      ) : (
                        <>
                          <AmountInput value={stake} onChange={setStake} max={max ?? 0} />
                          <Btn
                            block
                            busy={busy === 'offerBet'}
                            disabled={!(stake >= GANG_RULES.BET_MIN)}
                            onClick={async () => {
                              const r = await run(
                                'offerBet',
                                { targetGangId: g.id, stake },
                                {
                                  success: '🎲 Teklif gönderildi',
                                  withRequestId: true,
                                },
                              );
                              if (r) setTarget(null);
                            }}
                          >
                            🎲 {fmt(stake)} teklif et
                          </Btn>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Sheet>
    );
  }

  return (
    <Sheet title="İttifak teklif et" icon="🤝" onClose={onClose}>
      <div className="gx-pick-list">
        {others.map((g) => (
          <button key={g.id} className={`gx-pick${target?.id === g.id ? ' active' : ''}`} onClick={() => pick(g)}>
            <Logo logo={g.logo} size={24} /> {g.name}
          </button>
        ))}
      </div>
      {target && (
        <Btn
          block
          busy={Boolean(busy)}
          onClick={async () => {
            const r = await run('requestAlliance', { targetGangId: target.id }, { success: '🤝 Teklif gönderildi' });
            if (r) onClose();
          }}
        >
          🤝 {target.name}
        </Btn>
      )}
    </Sheet>
  );
}

// Dağıtımdan pay alma (dağıtımlar Savaş panelinin en altında)
function ClaimList({ dists, rank, isIntel, myKey, joinedAtMs }) {
  const { run, busy } = useGangAction();
  const now = useNow();
  const eq = (r) =>
    isIntel
      ? {
          baskan: 'baba',
          sef: 'sagkol',
          uzman: 'kidemli',
          ajan: 'tetikci',
          muhbir: 'comez',
        }[r]
      : r;
  const inGroup = (g) =>
    g === 'hepsi' ||
    (g === 'rutbeli' && ['baba', 'sagkol', 'kidemli'].includes(eq(rank))) ||
    (g === 'tetikci' && eq(rank) === 'tetikci') ||
    (g === 'comez' && eq(rank) === 'comez');
  const mine = dists.filter(
    (d) =>
      d.status === 'open' &&
      now < d.expiresAtMs &&
      !d.claims?.[myKey] &&
      inGroup(d.group) &&
      (d.claimedCount || 0) < d.slots &&
      Number(joinedAtMs || 0) <= d.createdAtMs &&
      !(isIntel && (rank === 'baskan' || d.creatorKey === myKey)),
  );
  if (mine.length === 0) return null;
  return (
    <>
      <div className="gx-section-head">
        <span>💰 Dağıtımlar</span>
      </div>
      {mine.map((d) => (
        <Card key={d.id} className="gx-claim">
          <div>
            <b>{fmt(d.perPerson)}</b> altın · {d.groupLabel}
            <div className="dim gx-mini">
              {d.createdByName} · {d.claimedCount || 0}/{d.slots} alındı · ⏱ {fmtCountdown(d.expiresAtMs - now)}
            </div>
          </div>
          <Btn
            busy={busy === `cl_${d.id}`}
            onClick={() =>
              run(
                'claimDistribution',
                { distributionId: d.id },
                {
                  key: `cl_${d.id}`,
                  success: `💵 +${fmt(d.perPerson)} altın hesabına geçti`,
                },
              )
            }
          >
            Al
          </Btn>
        </Card>
      ))}
    </>
  );
}

// ----------------------------------------------------------------------------
// v108/v109 — polislik başvuruları: 👁️ ile tek tek incele, kabul / reddet.
function IntelApplications({ apps }) {
  const { run, busy } = useGangAction();
  const [open, setOpen] = useState(null);
  const [ask, setAsk] = useState(null);
  return (
    <>
      <div className="gx-section-head">
        <span>📝 Polislik başvuruları ({apps.length})</span>
      </div>
      {apps.length === 0 && <p className="dim gx-mini">Bekleyen başvuru yok.</p>}
      {apps.map((a) => (
        <Card key={a.id} className="gx-pending gx-app-row">
          <span>
            🕶️ <b>{a.codeName}</b> · <span className="dim">{fmtDateTime(a.createdAtMs)}</span>
          </span>
          <Btn small kind="ghost" onClick={() => setOpen(a)} title="İncele">
            👁️
          </Btn>
        </Card>
      ))}
      {open && (
        <Sheet title={`Başvuru: ${open.codeName}`} icon="📝" onClose={() => setOpen(null)}>
          <div className="gx-stack">
            <Stat icon="🏴" label="Bulunduğu çete (beyan)">
              {open.gangName}
            </Stat>
            {open.gangRank !== 'yok' && (
              <Stat icon="🎖️" label="Çetedeki rütbesi (beyan)">
                {appRankLabel(open.gangRank)}
              </Stat>
            )}
            <div className="gx-note-quote">“{open.reason}”</div>
            <div className="dim gx-mini">⏱ Başvuru {fmtDateTime(open.createdAtMs)} · {fmtDateTime(Number(open.createdAtMs || 0) + 12 * 3_600_000)}'e kadar yanıt verilmezse otomatik onaylanır. Beyanlar doğrulanmaz.</div>
            <div className="gx-row-2">
              <Btn kind="danger" onClick={() => setAsk({ app: open, accept: false })}>
                ❌ Reddet
              </Btn>
              <Btn onClick={() => setAsk({ app: open, accept: true })}>✅ Kabul et</Btn>
            </div>
          </div>
        </Sheet>
      )}
      {ask && (
        <Confirm
          icon={ask.accept ? '✅' : '❌'}
          danger={!ask.accept}
          title={ask.accept ? `${ask.app.codeName} teşkilata alınsın mı?` : `${ask.app.codeName} başvurusu reddedilsin mi?`}
          lines={ask.accept ? ['👮 Polis Memuru olarak katılır, hemen polis olur', '💼 Maaşı devlet öder'] : ['Kod adı serbest kalır']}
          confirmLabel={ask.accept ? 'Kabul et' : 'Reddet'}
          busy={busy === 'reviewIntelApplication'}
          onCancel={() => setAsk(null)}
          onConfirm={async () => {
            const r = await run('reviewIntelApplication', { appId: ask.app.id, accept: ask.accept }, { success: (res) => (res?.void ? `⚠️ Başvuru geçersiz: ${res.reason}` : ask.accept ? '✅ Başvuru kabul edildi' : '❌ Başvuru reddedildi') });
            setAsk(null);
            if (r) setOpen(null);
          }}
        />
      )}
    </>
  );
}

export default function WarsTab({ org, d }) {
  const { call, path, actorId } = useGang();
  const { run, busy } = useGangAction();
  const slot = useMySlot();
  const [detail, setDetail] = useState(null);
  const [rolling, setRolling] = useState(null);
  const [attackersOf, setAttackersOf] = useState(null);
  const [truckDetail, setTruckDetail] = useState(null); // v74
  const [propose, setPropose] = useState(null);
  const isIntel = org === 'intel'; // v109: Polis Teşkilatı (eski İstihbarat)
  const viewOnly = Boolean(d.official); // v136: belediye yetkilisi savaşları sadece görür
  const sideName = INTEL_NAME;
  const gangId = d.gangId;
  const lead = isIntel ? INTEL_LEADERS.includes(d.rank) : LEADERS.includes(d.rank);
  const wars = d.wars;
  const biat = useBiatInfo(isIntel ? null : d);

  const doRoll = useCallback(() => call('rollDice', rolling.payload), [call, rolling]);
  const join = (war, payload, side) => setRolling({ war, payload: { warId: war.id, ...payload }, side });

  const nowMin = useNow(30_000);
  const L = useMemo(() => {
    const active = wars.active;
    // v35: kabul edilmiş bahis başlama dilimi gelince hemen oynanır (saat turunu beklemez)
    const liveBets = wars.all.filter((w) => w.type === 'bet' && (w.status === 'active' || (w.status === 'accepted' && nowMin >= w.startsAtMs)) && nowMin < w.endsAtMs);
    // v86: biat edenin gücü biat edilenin toplamında (ayrı sırada görünmez)
    const trade = active.filter((w) => w.type === 'trade').map(foldTradeWar);
    const attacksOnDef = (def) =>
      wars.all
        .filter((w) => (w.type === 'sabotage' || w.type === 'intelop') && w.defenseWarId === def.id && w.status === 'active')
        .sort((a, b) => (b.display?.attacker || 0) - (a.display?.attacker || 0));
    if (isIntel)
      return {
        trade,
        ops: active.filter((w) => w.type === 'intelop'),
        bets: liveBets.filter((w) => w.sides?.intel),
        attacksOnDef,
      };
    const allyIds = new Set(
      (d.pacts || d.alliances)
        .filter((a) => ['active', 'ending'].includes(a.status))
        .flatMap((a) => a.gangIds)
        .filter((g) => g !== gangId),
    );
    return {
      trade,
      attacksOnDef,
      bets: liveBets.filter((w) => w.gangIds?.includes(gangId)),
      myAttacks: active.filter((w) => w.type === 'sabotage' && w.attackerGangId === gangId),
      myDefs: active.filter((w) => w.type === 'defense' && w.defenderGangId === gangId && w.announced),
      allyDefs: active.filter((w) => w.type === 'defense' && allyIds.has(w.defenderGangId) && w.announced),
      betOffersIn: wars.all.filter((w) => w.type === 'bet' && w.status === 'offered' && w.targetGangId === gangId),
      betOffersOut: wars.all.filter((w) => w.type === 'bet' && (w.status === 'offered' || (w.status === 'accepted' && nowMin < w.startsAtMs)) && w.proposerGangId === gangId),
      betsAccepted: wars.all.filter((w) => w.type === 'bet' && w.status === 'accepted' && nowMin < w.startsAtMs && w.targetGangId === gangId),
      allianceIn: d.alliances.filter((a) => a.status === 'requested' && a.requestedBy !== gangId),
      biatIn: (d.biats || []).filter((a) => a.status === 'requested' && a.overlordId === gangId),
    };
  }, [wars, isIntel, d.alliances, d.pacts, d.biats, gangId, nowMin]);

  // v84: biat eden çete Pazar savaşında biat ettiği çetenin hanesine yazılır
  const sideKey = isIntel ? 'intel' : biat.fightingFor?.gangId || gangId;
  const tradePos = (w, key = sideKey) => {
    const s = sidesRanked(w);
    const i = s.findIndex((x) => x.key === key);
    return {
      pos: i >= 0 ? i + 1 : null,
      power: i >= 0 ? s[i].power : 0,
      n: s.length,
    };
  };

  // Teklif listesinde görünmeyecek çeteler: müttefikler ve zaten bahis olanlar
  const pacts = d.pacts || d.alliances || [];
  const biatPartners = new Set((d.biats || []).filter((a) => ['active', 'ending'].includes(a.status)).flatMap((a) => a.gangIds));
  // v85.1: ittifak ve biat bağımsız — ittifak teklifini sadece aynı ikilideki ittifak süreci kilitler
  const allyBlocked = isIntel ? [] : pacts.filter((a) => a.kind !== 'biat' && ['requested', 'accepted', 'active', 'ending'].includes(a.status)).flatMap((a) => a.gangIds);
  const betBlocked = isIntel
    ? []
    : [
        ...pacts.filter((a) => ['accepted', 'active', 'ending'].includes(a.status)).flatMap((a) => a.gangIds),
        ...wars.all.filter((w) => w.type === 'bet' && ['offered', 'accepted', 'active'].includes(w.status)).flatMap((w) => w.gangIds || []),
      ];
  const pendingOut = (L.betOffersOut || []).find((w) => w.status === 'offered');

  const hasWar = L.trade.length + (L.bets?.length || 0) + (L.myAttacks?.length || 0) + (L.myDefs?.length || 0) + (L.allyDefs?.length || 0) + (L.ops?.length || 0) > 0;

  return (
    <div className="gx-stack">
      {isIntel && !viewOnly && <CoupPanel rank={d.realRank || d.rank} rosterId={d.rid} />}
      {!isIntel && d.membership.intelDecisionGangId === gangId && d.membership.intelRosterId && d.rank === 'baba' && <IntelDecisionPanel />}
      {joinableWars(L, slot.now).length > 0 && <WindowBanner slot={slot} />}
      {!isIntel && lead && (
        <div className="gx-row-2">
          <Btn small kind="ghost" onClick={() => setPropose('bet')}>
            🎲 {pendingOut ? `⏳ ${pendingOut.sides?.[pendingOut.targetGangId]?.name || ''}` : 'Bahis teklif et'}
          </Btn>
          <Btn small kind="ghost" onClick={() => setPropose('alliance')}>
            🤝 İttifak teklif et
          </Btn>
        </div>
      )}
      {/* v95.2: Biat et + biat durumu Çetem sekmesine (İttifakların altı) taşındı */}

      <UpcomingTradeWar hasActiveTrade={L.trade.length > 0} fightingFor={biat.fightingFor} />

      {!hasWar && <Empty icon="🕊️" text="Şu an savaş yok." />}

      {L.trade.map((w) => {
        // v86: bugün kabul edilen biat da bu savaşta sayılır (biatLinks)
        const link = isIntel ? null : w.biatLinks?.[gangId];
        const ff = isIntel ? null : biat.fightingFor || (link ? { gangId: link.overlordId, name: link.overlordName, logo: link.overlordLogo } : null);
        const myKey = isIntel ? 'intel' : ff?.gangId || gangId;
        const t = tradePos(w, myKey);
        const p = productOf(w.product);
        const myContrib = ff ? Number(w.biatDisplay?.[gangId] || 0) : 0;
        const fromVassals = !isIntel && !ff ? biatRowsOf(w, gangId) : [];
        return (
          <WarRow
            key={w.id}
            war={w}
            tone={ff ? 'biat' : undefined}
            slotUsed={slot.used}
            onOpen={() => setDetail({ war: w, side: myKey })}
            onJoin={viewOnly ? undefined : () => join(w, isIntel ? { side: 'intel' } : {}, isIntel ? sideName : ff ? `${d.gang?.name} ⛓️ ${ff.name} adına` : d.gang?.name)}
          >
            {ff && (
              <div className="gx-biat-banner">
                ⛓️ BİAT · <b>{ff.name}</b> adına savaşıyorsunuz
              </div>
            )}
            <div className="gx-trade-box">
              <span className="gx-trade-pos">{t.pos ? `#${t.pos}` : '#—'}</span>
              <span className="gx-trade-power">{fmt(t.power)} güç</span>
              <span className="dim">
                {p.emoji} {p.label} · {t.n} taraf
              </span>
            </div>
            {ff && <div className="gx-mini gx-biat-mini">Katkınız: <b>{fmt(myContrib)}</b> · {ff.name} toplamına dahil</div>}
            {fromVassals.length > 0 && (
              <div className="gx-mini gx-biat-mini">
                ⛓️ Biat edenlerden +{fmt(fromVassals.reduce((a, r) => a + r.power, 0))} ({fromVassals.map((r) => r.name).join(', ')})
              </div>
            )}
          </WarRow>
        );
      })}

      {(L.bets || []).map((w) => {
        const other = Object.keys(w.sides || {}).find((k) => k !== gangId && k !== 'intel');
        const mine = isIntel ? 'intel' : gangId;
        return (
          <WarRow
            key={w.id}
            war={w}
            slotUsed={slot.used}
            onOpen={() => setDetail({ war: w, side: mine })}
            onJoin={viewOnly ? undefined : () => join(w, isIntel ? { side: 'intel' } : {}, isIntel ? sideName : d.gang?.name)}
          >
            {w.sides?.intel ? (
              <ThreeWay war={w} mine={mine} />
            ) : (
              (() => {
                // v198: teklif eden saldıran (kırmızı), teklifi alan savunan (mavi)
                const atkId = w.proposerGangId && w.sides?.[w.proposerGangId] ? w.proposerGangId : other;
                const defId = Object.keys(w.sides || {}).find((k) => k !== atkId && k !== 'intel') || gangId;
                const sideOf = (k) => ({ name: w.sides?.[k]?.name, logo: w.sides?.[k]?.logo, power: w.display?.[k] || 0, me: k === gangId });
                return <VsBar def={sideOf(defId)} atk={sideOf(atkId)} />;
              })()
            )}
            <div className="gx-mini">
              <BetAmount war={w} canSee={!isIntel && BET_RANKED.includes(d.rank)} pot note={!isIntel} />
            </div>
          </WarRow>
        );
      })}

      {(L.myDefs || []).length > 0 && (
        <div className="gx-section-head">
          <span>⚠️ Tırlarımıza saldırı</span>
        </div>
      )}
      {(L.myDefs || []).map((w) => {
        const atk = L.attacksOnDef(w);
        const top = atk[0];
        const defTotal = sum(w.display);
        const topPower = top?.display?.attacker || 0;
        return (
          <WarRow key={w.id} war={w} tone="alert" slotUsed={slot.used} onOpen={() => setAttackersOf(w)} onJoin={viewOnly ? undefined : () => join(w, { side: 'defense' }, d.gang?.name)} joinLabel="SAVUN">
            {top ? (
              <VsBar
                def={{ name: d.gang?.name, logo: d.gang?.logo, power: defTotal, me: true }}
                atk={{ name: top.type === 'intelop' ? '🚓 Polis' : top.sides?.attacker?.name, logo: top.sides?.attacker?.logo, intel: top.type === 'intelop', power: topPower }}
                extra={atk.length > 1 ? `+${atk.length - 1} saldırgan` : null}
              />
            ) : (
              <div className="gx-top-attacker good">Tüm saldırılar durdu ✓</div>
            )}
          </WarRow>
        );
      })}

      {(L.myAttacks || []).length > 0 && (
        <div className="gx-section-head">
          <span>💣 Saldırdığımız tırlar</span>
        </div>
      )}
      {(L.myAttacks || []).map((w) => {
        const def = wars.all.find((x) => x.id === w.defenseWarId);
        return (
          <WarRow key={w.id} war={w} slotUsed={slot.used} onOpen={() => setTruckDetail({ defId: w.defenseWarId, attackId: w.id, side: w.id })} onJoin={viewOnly ? undefined : () => join(w, {}, d.gang?.name)} joinLabel="SALDIR">
            <VsBar
              def={{ name: w.sides?.defender?.name, logo: w.sides?.defender?.logo, power: sum(def?.display) }}
              atk={{ name: d.gang?.name, logo: d.gang?.logo, power: w.display?.attacker || 0, me: true }}
              extra={w.harac > 0 ? `🤑 ${fmt(w.harac)}` : null}
            />
          </WarRow>
        );
      })}

      {(L.allyDefs || []).length > 0 && (
        <div className="gx-section-head">
          <span>{(L.allyDefs || []).every((w) => biatPartners.has(w.defenderGangId)) ? '⛓️ Biat ortağının tırı' : '🤝 İttifak / biat ortağının tırı'}</span>
        </div>
      )}
      {(L.allyDefs || []).map((w) => {
        const top = L.attacksOnDef(w)[0];
        return (
          <WarRow
            key={w.id}
            war={w}
            slotUsed={slot.used}
            onOpen={() => setTruckDetail({ defId: w.id, side: gangId })}
            onJoin={viewOnly ? undefined : () => join(w, { side: 'defense' }, d.gang?.name)}
            joinLabel="SAVUN"
          >
            <VsBar
              def={{ name: `${biatPartners.has(w.defenderGangId) ? '⛓️' : '🤝'} ${w.sides?.[w.defenderGangId]?.name || ''}`, logo: w.sides?.[w.defenderGangId]?.logo, power: sum(w.display), me: true }}
              atk={{ name: top ? (top.type === 'intelop' ? '🚓 Polis' : top.sides?.attacker?.name) : '—', logo: top?.sides?.attacker?.logo, intel: top?.type === 'intelop', power: top?.display?.attacker || 0 }}
            />
          </WarRow>
        );
      })}

      {(L.ops || []).map((w) => {
        const def = wars.all.find((x) => x.id === w.defenseWarId);
        return (
          <WarRow key={w.id} war={w} slotUsed={slot.used} onOpen={() => setDetail({ war: w, side: 'attacker' })} onJoin={viewOnly ? undefined : () => join(w, {}, sideName)} joinLabel="SALDIR">
            <VsBar
              def={{ name: w.sides?.defender?.name, logo: w.sides?.defender?.logo, power: sum(def?.display) }}
              atk={{ name: sideName || 'Polis', intel: true, power: w.display?.attacker || 0, me: true }}
              extra={`💰 ${w.estReward != null ? fmt(w.estReward) : '?'}`}
            />
          </WarRow>
        );
      })}

      {/* v41: başkanlık devri talebi (Sağ Kola) */}
      {!isIntel && d.handover && d.handover.toId === actorId && d.handover.status === 'pending' && <HandoverOffer h={d.handover} />}
      {!isIntel && d.handover && d.handover.toId === actorId && d.handover.status === 'accepted' && (
        <Card className="gx-handover accepted">👑 Kabul ettin — 00:00'da yeni Mafya Babası sensin.</Card>
      )}

      {/* Teklifler */}
      {!isIntel && (L.betOffersIn.length > 0 || L.allianceIn.length > 0 || L.biatIn.length > 0) && (
        <div className="gx-section-head">
          <span>📨 Gelen teklifler</span>
        </div>
      )}
      {!isIntel && L.betOffersIn.map((w) => <OfferCard key={w.id} kind="bet" item={w} rank={d.rank} />)}
      {!isIntel && L.allianceIn.map((a) => <OfferCard key={a.id} kind="alliance" item={a} rank={d.rank} />)}
      {!isIntel && L.biatIn.map((a) => <OfferCard key={a.id} kind="biat" item={a} rank={d.rank} />)}
      {!isIntel &&
        L.betOffersOut.map((w) => (
          <PendingBetCard key={w.id} war={w} us={gangId} rank={d.rank}>
            {lead && w.status === 'offered' && (
              <Btn small kind="ghost" busy={busy === `wd_${w.id}`} onClick={() => run('withdrawBet', { warId: w.id }, { key: `wd_${w.id}`, success: 'Teklif geri çekildi' })}>
                Geri çek
              </Btn>
            )}
          </PendingBetCard>
        ))}
      {!isIntel && L.betsAccepted.map((w) => <PendingBetCard key={w.id} war={w} us={gangId} rank={d.rank} />)}

      {/* Oylamalar */}
      {(d.votes.length > 0 || d.pending.length > 0) && (
        <div className="gx-section-head">
          <span>🗳️ Oylamalar</span>
        </div>
      )}
      {d.pending.map((p) => (
        <Card key={p.id} className="gx-pending">
          <span>🤫 {isIntel ? `${p.targetCode} için çıkarma` : p.type === 'kick' ? `${p.targetName} için çıkarma` : p.type === 'devirme' ? 'Devirme' : 'Ayaklanma'} · ⏱ 00:00</span>
          <Btn
            small
            kind="ghost"
            busy={busy === `c_${p.id}`}
            onClick={() => run(isIntel ? 'cancelIntelVoteRequest' : 'cancelVoteRequest', { pendingId: p.id }, { key: `c_${p.id}`, success: 'İptal edildi' })}
          >
            İptal
          </Btn>
        </Card>
      ))}
      {d.votes.map((v) =>
        isIntel ? (
          <VoteCard key={v.id} vote={v} ballotPath={path(`intel/main/votes/${v.id}/ballots/${d.rid}`)} voterKey={d.rid} action="castIntelVote" />
        ) : (
          <VoteCard key={v.id} vote={v} ballotPath={path(`gangs/${gangId}/votes/${v.id}/ballots/${actorId}`)} voterKey={actorId} action="castVote" />
        ),
      )}

      <ClaimList dists={d.dists} rank={d.rank} isIntel={isIntel} myKey={isIntel ? d.rid : actorId} joinedAtMs={isIntel ? d.me?.joinedAtMs : d.me?.joinedAtMs} />

      {/* v146: davet edildiğimiz karargahlar (yoksa görünmez) — hemen altında devam eden savaşlar (yoksa görünmez) */}
      {!isIntel && <HqInvitesButton gangId={gangId} />}
      {/* v68: bize ait olmayan savaşları izle */}
      <WatchWarsButton />

      {/* v125: rakip çetelerin yoldaki tırları (eskiden Ticaret panelindeydi) — en altta */}
      {!isIntel && <RoadTrucks gangId={gangId} rank={d.rank} alliances={d.pacts || d.alliances} wars={d.wars} />}

      {/* v108/v109: polislik başvuruları — en altta, sadece inceleme yetkisi olanlar (Emniyet Genel Müdürü + Emniyet Amirleri) */}
      {org === 'intel' && d.canReview && <IntelApplications apps={d.apps || []} />}

      {detail && <WarDetail war={foldTradeWar(wars.all.find((w) => w.id === detail.war.id) || detail.war)} mySideKey={detail.side} myGangId={isIntel ? null : gangId} onClose={() => setDetail(null)} />}
      {truckDetail &&
        (() => {
          const def = wars.all.find((x) => x.id === truckDetail.defId) || null;
          const own = truckDetail.attackId ? wars.all.find((x) => x.id === truckDetail.attackId) : null;
          const attacks = def ? wars.all.filter((x) => (x.type === 'sabotage' || x.type === 'intelop') && x.defenseWarId === def.id && x.status === 'active') : own ? [own] : [];
          if (own && !attacks.some((a) => a.id === own.id)) attacks.push(own);
          return <TruckWarDetail def={def} attacks={attacks} mySideKey={truckDetail.side} onClose={() => setTruckDetail(null)} />;
        })()}
      {attackersOf && (
        <AttackersSheet
          def={wars.all.find((w) => w.id === attackersOf.id) || attackersOf}
          attackers={L.attacksOnDef(attackersOf)}
          lead={lead}
          onClose={() => setAttackersOf(null)}
        />
      )}
      {rolling && (
        <DiceRoller title={`${warIcon(rolling.war)} ${warTitle(rolling.war)}`} subtitle={rolling.side} sideLabel={rolling.side} onRoll={doRoll} onClose={() => setRolling(null)} />
      )}
      {propose && (
        <ProposeSheet kind={propose} gangId={gangId} out={L.betOffersOut || []} blockedIds={propose === 'bet' ? betBlocked : allyBlocked} onClose={() => setPropose(null)} />
      )}
    </div>
  );
}
