/* eslint-disable react-refresh/only-export-components */
// Çete bildirim işaretleri (v33): alt çubuktaki "Çeteler" butonu ve çete
// içindeki sekmeler için "burada yapılacak bir şey var" noktaları.
//  - Sohbet: son açılıştan sonra başkasından gelen yeni mesaj
//  - Savaş: şu an katılabileceğin savaş + bu 3 saatlik dilimde hakkın var;
//           gelen bahis/ittifak teklifi (Baba/Sağ Kol); oy vermediğin oylama;
//           alabileceğin dağıtım
//  - Operasyon (İstihbarat): operasyon bekleyen ihbar (Başkan/Şef) ya da
//           ihbar edebileceğin çete tırı/bahsi
// Tamamen okuma: sunucuya yazmaz. Dinleyiciler limitlidir (çoğu limit 1).
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { collection, doc, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db } from '../../firebase';
import { istDateKey, slotIdOf, truckAttackAt } from './GangContext';

export const GangAlertsContext = createContext(null);
export const useGangAlertsCtx = () => useContext(GangAlertsContext);

// ---- "görüldü" kaydı (sohbet) — cihaz başına ----
const SEEN_EVENT = 'gx-chat-seen';
const seenKey = (uid, w, chan) => `gx-seen:${uid}:${w}:${chan}`;
function readSeen(uid, w, chan) {
  try {
    return Number(localStorage.getItem(seenKey(uid, w, chan)) || 0);
  } catch {
    return 0;
  }
}
export function markGangChatSeen(uid, worldId, chan, atMs) {
  if (!uid || !worldId || !chan) return;
  try {
    if (readSeen(uid, worldId, chan) >= atMs) return;
    localStorage.setItem(seenKey(uid, worldId, chan), String(atMs));
  } catch {
    /* depolama yoksa işaret bir sonraki mesaja kadar kalır */
  }
  window.dispatchEvent(new Event(SEEN_EVENT));
}

function useNowTick(ms = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

// Tek belge / sorgu dinleyicisi (anahtar değişince yeniden bağlanır)
function useDoc(path) {
  const [data, setData] = useState(null);
  useEffect(() => {
    if (!path) {
      setData(null);
      return undefined;
    }
    return onSnapshot(
      doc(db, path),
      (s) => setData(s.exists() ? s.data() : null),
      () => setData(null)
    );
  }, [path]);
  return data;
}
function useDocs(key, build) {
  const [docs, setDocs] = useState([]);
  useEffect(() => {
    if (!key) {
      setDocs([]);
      return undefined;
    }
    const q = build();
    return onSnapshot(
      q,
      (s) => setDocs(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => setDocs([])
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return docs;
}

const EQ = { baskan: 'baba', sef: 'sagkol', uzman: 'kidemli', ajan: 'tetikci', muhbir: 'comez' };
const RANK_ORDER = ['comez', 'tetikci', 'kidemli', 'sagkol', 'baba'];
const atLeast = (r, min) => RANK_ORDER.indexOf(r) >= RANK_ORDER.indexOf(min);

export function claimable(dists, { rank, isIntel, myKey, joinedAtMs, now }) {
  const eq = (r) => (isIntel ? EQ[r] : r);
  const inGroup = (g) => g === 'hepsi' || (g === 'rutbeli' && ['baba', 'sagkol', 'kidemli'].includes(eq(rank))) || (g === 'tetikci' && eq(rank) === 'tetikci') || (g === 'comez' && eq(rank) === 'comez');
  return dists.filter(
    (d) => d.status === 'open' && now < d.expiresAtMs && !d.claims?.[myKey] && inGroup(d.group) && (d.claimedCount || 0) < d.slots && Number(joinedAtMs || 0) <= d.createdAtMs && !(isIntel && (rank === 'baskan' || d.creatorKey === myKey))
  );
}

// Oy verilmemiş oylamalar. v77 düzeltme: ballot belgesi eskiden TEK SEFER okunuyordu;
// oy verince işaret sönmüyordu (oylama listesi değişmediği için yeniden okunmuyordu).
// Artık her ballot belgesi dinleniyor → oy verildiği an nokta söner.
function useUnvoted(votes, ballotPathOf, voterKey) {
  const [voted, setVoted] = useState({});
  const ids = votes
    .filter((v) => (v.voterIds || []).includes(voterKey))
    .map((v) => v.id)
    .sort()
    .join(',');
  useEffect(() => {
    if (!ids) {
      setVoted({});
      return undefined;
    }
    const offs = ids.split(',').map((id) =>
      onSnapshot(
        doc(db, ballotPathOf(id)),
        (s) => setVoted((m) => ({ ...m, [id]: s.exists() })),
        () => setVoted((m) => ({ ...m, [id]: true }))
      )
    );
    return () => offs.forEach((off) => off());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);
  // henüz okunmamış ballot "oy verilmiş" sayılır (yanlış alarm yerine kısa gecikme)
  return ids ? ids.split(',').filter((id) => voted[id] === false).length : 0;
}

export function useGangAlerts(uid) {
  const now = useNowTick();
  const [seenTick, setSeenTick] = useState(0);
  useEffect(() => {
    const on = () => setSeenTick((n) => n + 1);
    window.addEventListener(SEEN_EVENT, on);
    return () => window.removeEventListener(SEEN_EVENT, on);
  }, []);

  const cfg = useDoc(uid ? 'gangSystem/config' : null);
  const w = cfg?.liveOpen ? cfg.liveWorldId : null;
  const base = w ? `gangWorlds/${w}` : null;
  const ms = useDoc(base && uid ? `${base}/memberships/${uid}` : null) || {};
  const gangId = ms.gangId || null;
  const rank = ms.gangRank || null;
  const rid = ms.intelRosterId || null;
  const irank = ms.intelRank || null;
  const gJoined = Number(ms.gangJoinedAtMs || 0);
  const iJoined = Number(ms.intelJoinedAtMs || 0);
  const today = istDateKey(now);
  const slotId = slotIdOf(uid, now);

  // --- sohbet: her kanalın son mesajı ---
  const last = (coll, since) => () => query(collection(db, coll), where('createdAtMs', '>=', since), orderBy('createdAtMs', 'desc'), limit(1));
  const gGen = useDocs(base && gangId ? `gg_${base}_${gangId}_${gJoined}` : null, last(`${base}/gangs/${gangId}/chat_genel`, gJoined))[0];
  const gYon = useDocs(base && gangId && atLeast(rank, 'kidemli') ? `gy_${base}_${gangId}_${gJoined}` : null, last(`${base}/gangs/${gangId}/chat_yonetim`, gJoined))[0];
  const iGen = useDocs(base && rid ? `ig_${base}_${rid}_${iJoined}` : null, last(`${base}/intelChat_genel`, iJoined))[0];
  // v77: "Tüm Çeteler" ortak sohbeti de (sadece çete üyeleri görür)
  const gTum = useDocs(base && gangId ? `gt_${base}_${gJoined}` : null, last(`${base}/globalChat`, gJoined))[0];
  const iYon = useDocs(base && rid && ['baskan', 'sef', 'uzman'].includes(irank) ? `iy_${base}_${rid}_${iJoined}` : null, last(`${base}/intelChat_yonetim`, iJoined))[0];
  // v108/v109 — bekleyen polislik başvuruları (sadece inceleyebilen rütbeler: EGM + Emniyet Amiri)
  const intelDoc = useDoc(base && rid ? `${base}/intel/main` : null);
  const reviewRanks = Array.isArray(intelDoc?.reviewRanks) && intelDoc.reviewRanks.length ? intelDoc.reviewRanks : ['baskan', 'sef'];
  const canReviewApps = Boolean(rid) && reviewRanks.includes(irank);
  const intelApps = useDocs(base && canReviewApps ? `ia_${base}_${rid}_${irank}` : null, () => query(collection(db, `${base}/intel/main/applications`), where('status', '==', 'pending'), limit(1)));

  // --- savaşlar ---
  // v147.1 maliyet: herkese açık savaşlar sadece çete üyesi / polis için (diğerlerinde kullanılmıyordu;
  // her savaş güncellemesi çevrimiçi herkese 1 okuma yazıyordu)
  const pub = useDocs(base && (gangId || rid) ? `pub_${base}` : null, () => query(collection(db, `${base}/wars`), where('visibility', '==', 'public'), where('status', '==', 'active'), limit(20)));
  const mine = useDocs(base && gangId ? `mine_${base}_${gangId}` : null, () => query(collection(db, `${base}/wars`), where('activeGangIds', 'array-contains', gangId), limit(60)));
  const intelWars = useDocs(base && rid ? `iw_${base}` : null, () => query(collection(db, `${base}/wars`), where('intelInvolved', '==', true), where('status', '==', 'active'), limit(60)));
  const slot = useDoc(base && uid ? `${base}/slots/${slotId}` : null);
  const handover = useDoc(base && gangId ? `${base}/gangs/${gangId}/public/handover` : null); // v41

  // --- oylamalar, dağıtımlar, ittifak teklifleri ---
  const gVotes = useDocs(base && gangId && atLeast(rank, 'tetikci') ? `gv_${base}_${gangId}` : null, () => query(collection(db, `${base}/gangs/${gangId}/votes`), where('status', '==', 'active'), limit(20)));
  const iVotes = useDocs(base && rid && ['baskan', 'sef', 'uzman', 'ajan'].includes(irank) ? `iv_${base}_${rid}` : null, () => query(collection(db, `${base}/intel/main/votes`), where('status', '==', 'active'), limit(20)));
  const gDists = useDocs(base && gangId ? `gd_${base}_${gangId}` : null, () => query(collection(db, `${base}/distributions`), where('orgType', '==', 'gang'), where('orgId', '==', gangId), where('status', '==', 'open'), limit(30)));
  const iDists = useDocs(base && rid ? `id_${base}_${rid}` : null, () => query(collection(db, `${base}/distributions`), where('orgType', '==', 'intel'), where('status', '==', 'open'), limit(30)));
  const allianceIn = useDocs(base && gangId && ['baba', 'sagkol'].includes(rank) ? `al_${base}_${gangId}` : null, () => query(collection(db, `${base}/alliances`), where('gangIds', 'array-contains', gangId), limit(30)));
  const gUnvoted = useUnvoted(gVotes, (v) => `${base}/gangs/${gangId}/votes/${v}/ballots/${uid}`, uid);
  const iUnvoted = useUnvoted(iVotes, (v) => `${base}/intel/main/votes/${v}/ballots/${rid}`, rid);

  // --- operasyon (İstihbarat) ---
  const isLead = ['baskan', 'sef'].includes(irank);
  // v90.1 maliyet: sorgu her saat değil 6 saatte bir yenilenir (süresi geçenler zaten aşağıda süzülüyor)
  const hourKey = Math.floor(now / (6 * 3600_000)) * (6 * 3600_000);
  const truckReps = useDocs(base && rid ? `tr_${base}_${today}` : null, () => query(collection(db, `${base}/intelReports`), where('departDateKey', '==', today), limit(100)));
  const betRepsAll = useDocs(base && rid ? `br_${base}_${hourKey}` : null, () => query(collection(db, `${base}/betReports`), where('intelDeadlineMs', '>', hourKey), limit(50)));
  const betReps = betRepsAll.filter((r) => now < r.intelDeadlineMs);
  const canReport = Boolean(rid && gangId && atLeast(rank, 'tetikci'));
  // v147.1 maliyet: sadece bugünün tırları (aşağıda zaten departDateKey === today süzülüyor; iki eşitlik → ek indeks gerekmez)
  const myTrucks = useDocs(base && canReport ? `mt_${base}_${gangId}_${today}` : null, () => query(collection(db, `${base}/trucks`), where('gangId', '==', gangId), where('departDateKey', '==', today), limit(50)));

  return useMemo(() => {
    const newer = (m, chan, meKey) => Boolean(m && !m.system && m.createdAtMs > readSeen(uid, w, chan) && m[meKey.field] !== meKey.value);
    const chans = {
      gang: {
        genel: Boolean(gangId) && newer(gGen, `g:${gangId}:genel`, { field: 'authorId', value: uid }),
        yonetim: Boolean(gangId) && newer(gYon, `g:${gangId}:yonetim`, { field: 'authorId', value: uid }),
        tum: Boolean(gangId) && newer(gTum, 'g:tum', { field: 'authorId', value: uid }),
      },
      intel: { genel: Boolean(rid) && newer(iGen, 'i:genel', { field: 'rosterId', value: rid }), yonetim: Boolean(rid) && newer(iYon, 'i:yonetim', { field: 'rosterId', value: rid }) },
    };
    const gangChat = chans.gang.genel || chans.gang.yonetim;
    const tumChat = chans.gang.tum;
    const intelChat = chans.intel.genel || chans.intel.yonetim;

    const all = new Map();
    for (const x of [...pub, ...mine, ...intelWars]) all.set(x.id, x);
    const live = [...all.values()].filter((x) => (x.status === 'active' || (x.type === 'bet' && x.status === 'accepted')) && now >= (x.startsAtMs || 0) && now < (x.endsAtMs || 0));
    const gangCan = (x) =>
      (x.type === 'trade' && gangId) ||
      (x.type === 'bet' && (x.gangIds || []).includes(gangId)) ||
      (x.type === 'sabotage' && x.attackerGangId === gangId) ||
      (x.type === 'defense' && x.announced && (x.gangIds || []).includes(gangId));
    const intelCan = (x) => (x.type === 'trade' || x.type === 'intelop' || (x.type === 'bet' && x.sides?.intel)) && rid;
    const slotFree = !slot;
    const gangWar = slotFree && Boolean(gangId) && live.some(gangCan);
    const intelWar = slotFree && Boolean(rid) && live.some(intelCan);

    const offersIn =
      ['baba', 'sagkol'].includes(rank) &&
      ([...all.values()].some((x) => x.type === 'bet' && x.status === 'offered' && x.targetGangId === gangId) || allianceIn.some((a) => a.status === 'requested' && a.requestedBy !== gangId));
    const gClaim = claimable(gDists, { rank, isIntel: false, myKey: uid, joinedAtMs: gJoined, now }).length > 0;
    const iClaim = claimable(iDists, { rank: irank, isIntel: true, myKey: rid, joinedAtMs: iJoined, now }).length > 0;

    const reportedTrucks = new Set(truckReps.map((r) => r.truckId));
    const reportedBets = new Set(betReps.map((r) => r.id));
    // v67: tır ihbarı / sızdırma / operasyon her tırın kendi 6 saatlik penceresinde
    const openRep = (r) => now < truckAttackAt(r);
    const myRoad = ms.intelTruckReportDay === today ? [] : myTrucks.filter((t) => t.status === 'in_transit' && t.departDateKey === today && now < truckAttackAt(t) && !reportedTrucks.has(t.id));
    const myBets = [...all.values()].filter((x) => x.type === 'bet' && ['accepted', 'active'].includes(x.status) && x.startsAtMs && now < x.startsAtMs + 6 * 3600_000 && (x.gangIds || []).includes(gangId) && !reportedBets.has(x.id));
    const ops =
      Boolean(rid) &&
      ((isLead && (truckReps.some((r) => !r.opWarId && openRep(r)) || betReps.some((r) => !r.opStarted))) || (canReport && (myRoad.length > 0 || myBets.length > 0)));

    const handoverForMe = Boolean(handover && handover.toId === uid && handover.status === 'pending' && handover.dateKey === today);
    const gang = { sohbet: gangChat || tumChat, savas: gangWar || offersIn || gUnvoted > 0 || gClaim || handoverForMe };
    const intel = { sohbet: intelChat, savas: intelWar || iUnvoted > 0 || iClaim || intelApps.length > 0, operasyon: ops };
    // v38: anasayfa hatırlatıcıları (📋 paneli)
    const canLeak = Boolean(rid && gangId && atLeast(rank, 'kidemli'));
    const leakTruck = ms.intelTruckLeakDay !== today && truckReps.some((r) => r.gangId === gangId && !r.leaked && openRep(r));
    const leakBet = betReps.some((r) => (r.gangIds || []).includes(gangId) && !r.leaked);
    const reminders = {
      joinWar: gangWar || intelWar,
      // v237: çete ve polis savaşı ayrı hatırlatma (ikisi de açıksa alt alta + "sadece biri" uyarısı).
      // Hak (3 saatlik dilim) ortak: birine katılınca slot dolar → ikisi birden söner.
      joinWarGang: gangWar,
      joinWarIntel: intelWar,
      takeMoney: gClaim || iClaim,
      report: canReport && (myRoad.length > 0 || myBets.length > 0),
      leak: canLeak && (leakTruck || leakBet),
    };
    // alt çubuktaki "Çeteler" noktası: "Tüm Çeteler" sohbeti de yakar (kullanıcı isteği)
    return { worldId: w, uid, gangId, gangRank: rank, rosterId: rid, gang, intel, chans, reminders, any: Object.values(gang).some(Boolean) || Object.values(intel).some(Boolean) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, seenTick, handover, w, uid, gangId, rid, rank, irank, gGen, gYon, gTum, iGen, iYon, pub, mine, intelWars, slot, gVotes, iVotes, gDists, iDists, allianceIn, gUnvoted, iUnvoted, truckReps, betRepsAll, myTrucks, today, hourKey, gJoined, iJoined, canReport, isLead, intelApps, ms.intelTruckReportDay, ms.intelTruckLeakDay]);
}
