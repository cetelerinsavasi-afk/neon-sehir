// MERKEZİ SAAT — çete sisteminin TÜM zaman tabanlı işleri burada.
//
// runClock(world): kaçırılmış her gün için sırayla runDailyTick(gün) çalışır
// (scheduler bir gün çalışmazsa ertesi çalışmada telafi edilir), ardından
// süresi dolan dağıtımlar iade edilir, savaş göstergeleri uzlaştırılır,
// dağılmış çetelerin temizliği yapılır.
//
// İDEMPOTENCY: ticks/{gün} kilidi (lease) aynı günün eşzamanlı iki kez
// işlenmesini engeller; ayrıca HER varlık kendi durum makinesiyle işlenir
// (ör. tır 'in_transit' + departDateKey==dün → transaction içinde
// doğrulanıp 'idle' yapılır). Tick yarıda kesilip tekrar çalışsa bile
// işlenmiş varlıklar ikinci kez etki üretmez.
import { GANG, INTEL, TRADE_PRODUCTS, MS_DAY, productById } from './config.js';
import { GANG_AUTO_SELL_CONTRABAND, GANG_AUTO_SELL_RATIO } from '../v196Shared.js'; // v196 tır otomatik satışı
import { addDays, midnightMsOf, weekdayOfKey, daysBetweenKeys, dateKeyOf, nextWindowStartMs, hhmmOf } from './time.js';
import { computeGangRanks, computeIntelRanks } from './ranks.js';
import { readBiatLinks, foldBiatTotals, biatWarPatch } from './actions/wars.js';

const LIVE_GRACE_MS = 45 * 1000; // canlıda 00:00'dan sonra geç kalan zar yazımları için tampon
const TICK_LEASE_MS = 9 * 60 * 1000;
const TICK_MAX_FAILED_ATTEMPTS = 3; // v137: bundan sonra hatalı gün de kapanır
const MAX_CATCHUP_DAYS = 40;

const hqSlotsDone = new Set(); // v157.4: bu sunucu örneğinde karargah ataması yapıldı
const seniorsDone = new Set(); // v157.9: kıdemli kadro ilk doldurma
const renameDone = new Set(); // v157.9: Kara Şahinler ad düzeltmesi yapıldı
export function createClock(core, actions) {
  const { db, FV, ledger, gangLog, intelLog, notify } = core;
  const { wars: warActions, votes: voteActions, treasury, intel: intelActions, market: marketActions, roles: roleActions } = actions;

  function tickCtx(worldId, world, dayKey) {
    const ctx = core.makeCtx(worldId, world, { actorId: 'system' });
    ctx.realNowVirtual = ctx.now;
    ctx.nightly = true; // v56: 00:00 sonuçlandırması — atılan hemen geri girebilir (bkz. core.applyRemoval)
    ctx.now = midnightMsOf(dayKey);
    ctx.dateKey = dayKey;
    ctx.hour = 0;
    ctx.slot = 0;
    ctx.weekday = weekdayOfKey(dayKey);
    return ctx;
  }

  async function safe(ctx, label, fn) {
    try {
      return await fn();
    } catch (err) {
      ctx.errors = ctx.errors || [];
      ctx.errors.push({ label, message: String(err?.message || err) });
      console.error('gang tick error', ctx.worldId, ctx.dateKey, label, err);
      return null;
    }
  }

  // ---------------------------------------------------------------------------
  // Kilit
  // ---------------------------------------------------------------------------
  async function acquireTick(ctx, dayKey) {
    const ref = ctx.ref.tick(dayKey);
    return db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const t = snap.data();
      const real = core.deps.realNow ? core.deps.realNow() : Date.now();
      if (t?.status === 'done' || t?.status === 'done_with_errors') return 'done';
      if (t?.status === 'running' && t.leaseUntil > real) return 'busy';
      tx.set(ref, { status: 'running', leaseUntil: real + TICK_LEASE_MS, attempts: FV.increment(1), startedAt: real }, { merge: true });
      return 'acquired';
    });
  }

  // ---------------------------------------------------------------------------
  // 1) TIR SEFERLERİ: varış / sabotaj / operasyon
  // ---------------------------------------------------------------------------
  // v196 — yükün otomatik satışı: değer çete kasasına (+ çete defteri). YAZMA (okuma yok).
  function autoSellCargo(tx, ctx, gangId, items, refId) {
    let total = 0;
    for (const [k, q] of Object.entries(items || {})) {
      const it = core.parseItemKey(k);
      if (!it) continue;
      const unit = k === 'yasakliMadde' ? GANG_AUTO_SELL_CONTRABAND : Math.floor(Number(it.storePrice || 0) * GANG_AUTO_SELL_RATIO);
      total += unit * Math.max(0, Math.floor(Number(q) || 0));
    }
    if (total > 0) {
      tx.update(ctx.ref.gangState(gangId), { kasa: FV.increment(total) });
      core.ledger(tx, ctx, { type: 'auto_sell', amount: total, from: { kind: 'state', id: 'depo' }, to: { kind: 'gang', id: gangId }, refId, actorId: 'system' });
    }
    return total;
  }
  async function resolveTruckTrip(ctx, truckId, dayKey) {
    return db.runTransaction(async (tx) => {
      const truckSnap = await tx.get(ctx.ref.truck(truckId));
      const truck = truckSnap.data();
      if (!truck || truck.status !== 'in_transit' || truck.departDateKey !== dayKey) return { skipped: true };
      const defId = `def_${truckId}_${dayKey}`;
      const [cargoSnap, ownerGangSnap, defSnap] = await Promise.all([tx.get(ctx.ref.cargo(truckId)), tx.get(ctx.ref.gang(truck.gangId)), tx.get(ctx.ref.war(defId))]);
      const cargo = cargoSnap.data() || { items: {}, units: 0 };
      const orderSnap = cargo.orderId ? await tx.get(ctx.ref.order(cargo.orderId)) : null;
      const ownerAlive = ownerGangSnap.data()?.status === 'active';
      const def = defSnap.data() || null;
      const attackIds = def?.attackWarIds || [];
      const attacks = [];
      for (const id of attackIds) {
        const s = await tx.get(ctx.ref.war(id));
        if (s.exists) attacks.push({ id, ...s.data() });
      }
      const defShards = def ? await tx.get(ctx.ref.shards(defId)) : null;
      let defensePower = 0;
      defShards?.forEach((d) => (defensePower += Number(d.data().power || 0)));
      for (const a of attacks) {
        const sh = await tx.get(ctx.ref.shards(a.id));
        a.power = 0;
        sh.forEach((d) => {
          if (d.data().sideKey === 'attacker') a.power += Number(d.data().power || 0);
        });
      }
      // saldırgan çetelerin durumu (depoya ekleme / yer iadesi için)
      const attackerGangAlive = {};
      for (const a of attacks.filter((x) => x.type === 'sabotage')) {
        attackerGangAlive[a.attackerGangId] = (await tx.get(ctx.ref.gang(a.attackerGangId))).data()?.status === 'active';
      }
      const intelK = attacks.some((a) => a.type === 'intelop') ? await core.readIntelKasa(tx, ctx) : null; // v88: kasa sınırı

      // --- karar: en güçlü AKTİF saldırı (haraç/rüşvet ödenenler düşer) savunmayla karşılaştırılır ---
      const live = attacks.filter((a) => a.status === 'active');
      live.sort((x, y) => y.power - x.power || x.createdAtMs - y.createdAtMs);
      const strongest = live[0] || null;
      const attackWon = Boolean(strongest && strongest.power > defensePower);
      let outcome = 'delivered';
      const units = Number(cargo.units || 0);
      const summary = Object.entries(cargo.items || {})
        .map(([k, q]) => `${q} × ${core.parseItemKey(k)?.label || k}`)
        .join(', ');

      // --- yazmalar ---
      // v196: depo kapasitesi yok (yer ayırma kalktı)
      if (attackWon && strongest.type === 'sabotage') {
        outcome = 'stolen';
        if (attackerGangAlive[strongest.attackerGangId]) {
          // v196: ele geçirilen yük de otomatik depoya satılır, para soyan çetenin kasasına
          const sale = autoSellCargo(tx, ctx, strongest.attackerGangId, cargo.items, `sabotaj_${truckId}`);
          core.announce(tx, ctx, strongest.attackerGangId, '🏴‍☠️', `TIR #${truck.code} sabotajı BAŞARILI${summary ? ` (${summary})` : ''} — yük depoya satıldı: +${sale.toLocaleString('tr-TR')} altın kasada.`);
        }
        if (ownerAlive) core.announce(tx, ctx, truck.gangId, '💥', `TIR #${truck.code} sabote edildi (${strongest.sides?.attacker?.name || ''}), yük çalındı. Tır geri döndü.`);
      } else if (attackWon && strongest.type === 'intelop') {
        // v142: polis tırı yakalarsa MALLAR İMHA EDİLİR (depoya girmez), tır çeteye
        // döner. Çetenin bu tır için verdiği SİPARİŞ TUTARI (sipariş anında zaten
        // ödenmişti) devlet kasasına geçer. Çete kasasından ayrıca ceza KESİLMEZ.
        // (Çete sabotajında ise mallar ele geçiren çeteye geçer, para ödülü olmaz.)
        outcome = 'seized';
        const fine = Math.max(0, Math.floor(Number(cargo.cost ?? orderSnap?.data()?.cost ?? 0)));
        if (fine > 0) core.creditIntel(tx, ctx, intelK, fine, { type: 'intel_op_reward', refId: strongest.id, from: { kind: 'gang', id: truck.gangId } });
        if (ownerAlive) {
          core.announce(tx, ctx, truck.gangId, '🚨', `Polis TIR #${truck.code} tırını yakaladı — mallar imha edildi${summary ? ` (${summary})` : ''}, ${fine.toLocaleString('tr-TR')} altınlık sipariş devlete geçti. Tır geri döndü.`);
        }
        core.announceIntel(tx, ctx, '🚔', `TIR #${truck.code} operasyonu BAŞARILI — mallar imha edildi, ${fine.toLocaleString('tr-TR')} altınlık sipariş devlet kasasına geçti.`);
        strongest.reward = fine;
      } else if (ownerAlive) {
        // v196: tır ulaşınca mallar OTOMATİK depoya satılır (yasaklı madde 2.000 — v226 · silah / araba mağaza fiyatının %50'si)
        const sale = autoSellCargo(tx, ctx, truck.gangId, cargo.items, `tir_${truckId}`);
        core.announce(tx, ctx, truck.gangId, '💰', `Siparişlerden ${sale.toLocaleString('tr-TR')} altın kazandınız. (TIR #${truck.code}${summary ? `: ${summary}` : ''}${live.length ? ' — savunma başarılı' : ''})`);
      } else {
        outcome = 'lost';
      }

      for (const a of attacks) {
        if (a.type === 'sabotage' && a.status === 'active') {
          const won = attackWon && strongest.id === a.id;
          if (!won && attackerGangAlive[a.attackerGangId]) {
            core.announce(tx, ctx, a.attackerGangId, '🛡️', `TIR #${truck.code} saldırısı başarısız.`);
          }
        }
        if (a.type === 'intelop' && a.status === 'active' && !(attackWon && strongest.id === a.id)) {
          core.announceIntel(tx, ctx, '🛡️', `TIR #${truck.code} operasyonu başarısız.`);
        }
        const upd = { activeGangIds: [], resolvedAtMs: ctx.now };
        if (a.status === 'active') {
          upd.status = 'resolved';
          upd.result = { won: attackWon && strongest.id === a.id, attackPower: a.power, defensePower, reward: a.reward || 0 };
        }
        tx.update(ctx.ref.war(a.id), upd);
      }
      if (def) tx.update(ctx.ref.war(defId), { status: 'resolved', activeGangIds: [], resolvedAtMs: ctx.now, result: { outcome, defensePower } });
      if (orderSnap?.exists) tx.update(ctx.ref.order(cargo.orderId), { status: outcome, resolvedAtMs: ctx.now });

      const retired = !ownerAlive;
      tx.update(ctx.ref.truck(truckId), {
        status: retired ? 'retired' : 'idle',
        departDateKey: null,
        lastTrip: { dateKey: dayKey, outcome },
      });
      tx.delete(ctx.ref.cargo(truckId));
      if (retired) tx.delete(ctx.ref.truckCode(truck.code));
      ctx.logs.push({ gang: 'truck_trip', world: ctx.worldId, truckId, outcome });
      return { outcome };
    });
  }

  // 12:00 — tır sahibine (ve müttefiklerine) saldırılar duyurulur; o andan
  // itibaren savunma/haraç/rüşvet kartlarını görürler.
  // v67: her tırın saldırısı kendi saatinde (yola çıkış + 6 saat) duyurulur.
  async function announceAttacks(ctx) {
    const snap = await ctx.ref.wars().where('type', '==', 'defense').where('dateKey', '==', ctx.dateKey).get();
    for (const d of snap.docs) {
      if (d.data().announced || d.data().status !== 'active') continue;
      if (ctx.now < Number(d.data().startsAtMs || 0)) continue;
      await safe(ctx, `announce:${d.id}`, () =>
        db.runTransaction(async (tx) => {
          const def = (await tx.get(d.ref)).data();
          if (!def || def.announced || def.status !== 'active') return;
          const alSnap = await tx.get(ctx.ref.alliances().where('gangIds', 'array-contains', def.defenderGangId));
          const allies = alSnap.docs.map((x) => x.data()).filter((a) => ['active', 'ending'].includes(a.status)).map((a) => a.gangIds.find((g) => g !== def.defenderGangId)).filter((g, i, arr) => arr.indexOf(g) === i);
          const attacks = [];
          for (const id of def.attackWarIds || []) {
            const s = await tx.get(ctx.ref.war(id));
            if (s.exists) attacks.push({ id, ...s.data() });
          }
          const defGang = (await tx.get(ctx.ref.gang(def.defenderGangId))).data();
          const add = [def.defenderGangId, ...allies];
          tx.update(d.ref, { announced: true, gangIds: FV.arrayUnion(...add), activeGangIds: FV.arrayUnion(...add) });
          const active = attacks.filter((a) => a.status === 'active');
          for (const a of active) tx.update(ctx.ref.war(a.id), { announced: true, gangIds: FV.arrayUnion(...add), activeGangIds: FV.arrayUnion(...add) });
          if (active.length === 0) return;
          const names = active.map((a) => (a.type === 'intelop' ? `🚓 Polis${a.bribe > 0 ? ` (rüşvet ${a.bribe.toLocaleString('tr-TR')})` : ''}` : `${a.sides?.attacker?.name || ''}${a.harac > 0 ? ` (haraç ${a.harac.toLocaleString('tr-TR')})` : ''}`));
          core.announce(tx, ctx, def.defenderGangId, '⚠️', `TIR #${def.truckCode} saldırı altında! ${names.join(', ')}. Savunma ${hhmmOf(def.startsAtMs)}–24:00; haraç/rüşvet ${GANG.HARAC_PAY_DEADLINE_HOUR}:00'e kadar.`);
          if (defGang?.babaId) notify(tx, ctx, defGang.babaId, `⚠️ TIR #${def.truckCode} saldırı altında! Savunmaya katıl.`, 'sabotage');
          const defName = def.sides?.[def.defenderGangId]?.name || '';
          for (const g of allies) core.announce(tx, ctx, g, '🛡️', `Müttefik ${defName} çetesinin TIR #${def.truckCode} tırı saldırı altında — savunmaya katılabilirsiniz.`);
        })
      );
    }
  }

  // ---------------------------------------------------------------------------
  // 2) BAHİSLİ SAVAŞ SONUCU
  // ---------------------------------------------------------------------------
  async function resolveBet(ctx, warId) {
    const { totals } = await warActions.sumShards(ctx, warId);
    return db.runTransaction(async (tx) => {
      const war = (await tx.get(ctx.ref.war(warId))).data();
      if (!war || war.status !== 'active' || Number(war.endsAtMs || 0) > ctx.now) return { skipped: true };
      const [a, b] = war.gangIds;
      const hasIntel = Boolean(war.sides?.intel);
      const [ga, gb, intelK, stake] = await Promise.all([tx.get(ctx.ref.gang(a)), tx.get(ctx.ref.gang(b)), hasIntel ? core.readIntelKasa(tx, ctx) : null, core.readBetStake(tx, ctx, warId, war)]);
      const aliveA = ga.data()?.status === 'active';
      const aliveB = gb.data()?.status === 'active';
      const pa = totals[a] || 0;
      const pb = totals[b] || 0;
      const pi = totals.intel || 0;
      const pot = stake * 2;
      // Yaşayan taraflar arasında EN GÜÇLÜ kazanır (İstihbarat varsa 3 taraf).
      // Tek yaşayan çete kalmışsa ve İstihbarat yoksa o çete kazanır (eski kural).
      // En yüksek güçte eşitlik → bahisler çetelere iade.
      const alive = [aliveA && [a, pa], aliveB && [b, pb], hasIntel && ['intel', pi]].filter(Boolean);
      let winner = null;
      if (!hasIntel && alive.length === 1) winner = alive[0][0];
      else if (alive.length > 0) {
        const top = Math.max(...alive.map((x) => x[1]));
        const tops = alive.filter((x) => x[1] === top);
        if (tops.length === 1) winner = tops[0][0];
      }
      if (winner === 'intel') {
        core.creditIntel(tx, ctx, intelK, pot, { type: 'bet_payout_intel', refId: warId, from: { kind: 'escrow', id: warId } }); // v88: kasa sınırı
      } else if (winner) {
        tx.update(ctx.ref.gangState(winner), { kasa: FV.increment(pot) });
        ledger(tx, ctx, { type: 'bet_payout', amount: pot, from: { kind: 'escrow', id: warId }, to: { kind: 'gang', id: winner }, refId: warId, actorId: 'system' });
      } else {
        for (const [g, al] of [[a, aliveA], [b, aliveB]]) {
          if (al) tx.update(ctx.ref.gangState(g), { kasa: FV.increment(stake) });
          ledger(tx, ctx, { type: al ? 'bet_refund' : 'bet_refund_burn', amount: stake, from: { kind: 'escrow', id: warId }, to: al ? { kind: 'gang', id: g } : { kind: 'burn' }, refId: warId, actorId: 'system' });
        }
      }
      const disp = { [a]: pa, [b]: pb, ...(hasIntel ? { intel: pi } : {}) };
      // v37: pot herkese açık savaş belgesine yazılmaz (rütbelilere özel belgede)
      tx.update(ctx.ref.war(warId), { status: 'resolved', activeGangIds: [], resolvedAtMs: ctx.now, display: disp, result: { winner, totals: disp }, ...(war.stake != null ? { stake: FV.delete() } : {}) });
      tx.set(ctx.ref.betSecret(warId), { stake, pot, gangIds: war.gangIds }, { merge: true });
      for (const [g, al] of [[a, aliveA], [b, aliveB]]) {
        if (!al) continue;
        const txt =
          winner === g
            ? '🏆 Bahisli savaşı kazandınız! Tüm bahis kasaya.'
            : winner === 'intel'
              ? '🚓 Bahisli savaşı Polis kazandı — tüm bahsi aldı.'
              : winner
                ? '☠️ Bahisli savaşı kaybettiniz.'
                : '🤝 Bahisli savaş berabere — bahisler iade edildi.';
        gangLog(tx, ctx, g, winner === g ? '🏆' : winner ? '☠️' : '🤝', txt);
        core.announceMgmt(tx, ctx, g, '💰', winner === g ? `Bahis: +${pot.toLocaleString('tr-TR')} kasaya.` : winner ? `Bahis: ${stake.toLocaleString('tr-TR')} kaybedildi.` : `Bahis: ${stake.toLocaleString('tr-TR')} iade edildi.`);
      }
      if (hasIntel) core.announceIntel(tx, ctx, winner === 'intel' ? '🏆' : '☠️', winner === 'intel' ? `Bahisli savaşı kazandık! +${pot.toLocaleString('tr-TR')} devlet kasasına.` : 'Bahisli savaşı kaybettik.');
      ctx.logs.push({ gang: 'bet_resolved', world: ctx.worldId, warId, winner });
      return { winner };
    });
  }

  // ---------------------------------------------------------------------------
  // 3) PAZAR TİCARET YOLU SAVAŞI
  // ---------------------------------------------------------------------------
  // v136: savaş Pazar'dan Cumartesi'ye taşındı. Ürün sırası HAFTA sayısıyla
  // devam eder: açılıştan sonraki ilk pazardan itibaren geçen gün / 7 YUVARLANIR
  // (Cumartesi = bir sonraki pazarın haftası; ör. 25.10 Pazar = k → 31.10 Cumartesi = k+1).
  // İstemci: src/components/Gangs/tradeSchedule.js (aynı kural).
  function productForSunday(world, warKey) {
    const launch = world.launchDateKey || warKey;
    const wd = weekdayOfKey(launch);
    const firstSunday = addDays(launch, (7 - wd) % 7);
    const weeks = Math.max(0, Math.round(daysBetweenKeys(firstSunday, warKey) / 7));
    return TRADE_PRODUCTS[weeks % TRADE_PRODUCTS.length];
  }

  async function createTradeWar(ctx, dayKey) {
    if (weekdayOfKey(dayKey) !== GANG.TRADE_WAR_WEEKDAY) return null;
    const warId = `trade_${dayKey}`;
    const product = productForSunday(ctx.world, dayKey);
    return db.runTransaction(async (tx) => {
      const snap = await tx.get(ctx.ref.war(warId));
      if (snap.exists) return { skipped: true };
      tx.set(ctx.ref.war(warId), {
        type: 'trade',
        status: 'active',
        visibility: 'public',
        gangIds: [],
        activeGangIds: [],
        intelInvolved: true,
        product: product.id,
        productLabel: product.label,
        productEmoji: product.emoji,
        dateKey: dayKey,
        startsAtMs: midnightMsOf(dayKey),
        endsAtMs: midnightMsOf(addDays(dayKey, 1)),
        sides: {},
        display: {},
        createdAtMs: ctx.now,
      });
      return { warId };
    });
  }

  async function resolveTradeWar(ctx, dayKey) {
    const warId = `trade_${dayKey}`;
    const pre = await ctx.ref.war(warId).get();
    if (!pre.exists || pre.data().status !== 'active') return { skipped: true };
    // v86: biat edenin (kabul edilmiş/aktif biat) kendi hanesindeki gücü biat edilene katılır
    const links = await readBiatLinks(ctx);
    const sh = await warActions.sumShards(ctx, warId);
    const { totals, via } = foldBiatTotals(sh.totals, sh.via, links);
    const entries = Object.entries(totals).filter(([, p]) => p > 0);
    entries.sort((x, y) => y[1] - x[1]);
    let winnerKey = entries[0]?.[0] || null;
    if (entries.length > 1 && entries[0][1] === entries[1][1]) {
      // beraberlik: aynı güce İLK ulaşan değil, ilk zar atan kazanır (deterministik)
      const tied = entries.filter(([, p]) => p === entries[0][1]).map(([k]) => k);
      const rolls = await ctx.ref.wars().doc(warId).collection('rolls').orderBy('atMs', 'asc').limit(500).get();
      winnerKey = rolls.docs.map((d) => d.data().sideKey).find((k) => tied.includes(k)) || tied.sort()[0];
    }
    const war = pre.data();
    return db.runTransaction(async (tx) => {
      const w = (await tx.get(ctx.ref.war(warId))).data();
      if (!w || w.status !== 'active') return { skipped: true };
      const routeRef = ctx.ref.route(war.product);
      const routeSnap = await tx.get(routeRef);
      const prev = routeSnap.data();
      let winnerGang = null;
      if (winnerKey && winnerKey !== 'intel') {
        const g = (await tx.get(ctx.ref.gang(winnerKey))).data();
        if (g?.status === 'active') winnerGang = { id: winnerKey, ...g };
      }
      const intelK = winnerKey === 'intel' ? await core.readIntelKasa(tx, ctx) : null; // v88: kasa sınırı
      const prevGang = prev?.holderType === 'gang' ? (await tx.get(ctx.ref.gang(prev.holderId))).data() : null;
      const power = winnerKey ? totals[winnerKey] : 0;
      // v50: savaşa katılan TÜM tarafların (çeteler + İstihbarat) toplam gücü.
      // Kazanan çetenin sipariş kapasitesi bunun %0,5'i (v67'de %1, v75'te yine %0,5); İstihbarat kazanırsa
      // kasasına bunun %5'i girer.
      const totalWarPower = Object.values(totals).reduce((acc, p) => acc + (Number(p) > 0 ? Number(p) : 0), 0);
      const orderLimit = Math.floor(totalWarPower * GANG.TRADE_ORDER_LIMIT_TOTAL_RATIO);

      if (prev?.holderType === 'gang' && prevGang && (!winnerGang || prev.holderId !== winnerGang.id)) {
        tx.update(ctx.ref.gang(prev.holderId), { routeProducts: FV.arrayRemove(war.product) });
        if (prevGang.status === 'active') gangLog(tx, ctx, prev.holderId, '📉', `${war.productLabel} ticaret yolunu kaybettiniz.`);
      }
      if (winnerGang) {
        tx.set(routeRef, {
          product: war.product,
          holderType: 'gang',
          holderId: winnerGang.id,
          holderName: winnerGang.name,
          holderLogo: winnerGang.logo || null,
          sinceDateKey: addDays(dayKey, 1),
          untilDateKey: addDays(dayKey, 1 + GANG.ROUTE_HOLD_DAYS),
          powerUsed: power,
          totalWarPower,
          dailyOrderLimit: orderLimit,
          warId,
        });
        tx.update(ctx.ref.gang(winnerGang.id), { routeProducts: FV.arrayUnion(war.product) });
        gangLog(tx, ctx, winnerGang.id, '🛣️', `${war.productLabel} ticaret yolu sizin! Günlük sipariş limiti: ${orderLimit.toLocaleString('tr-TR')}`);
      } else {
        // v154: Polis kazandıysa yol 3 hafta boşta (kimse sipariş veremez); ürün sırası 3 haftada bir döndüğü için
        // bir sonraki savaşı da zaten 3 hafta sonra — idleUntilDateKey arayüzde gösterilir
        const idle = winnerKey === 'intel' ? { idleUntilDateKey: addDays(dayKey, 1 + INTEL.ROUTE_IDLE_DAYS_AFTER_POLICE) } : {};
        tx.set(routeRef, { product: war.product, holderType: null, holderId: null, holderName: null, holderLogo: null, sinceDateKey: addDays(dayKey, 1), untilDateKey: null, powerUsed: 0, dailyOrderLimit: 0, warId, lastWinner: winnerKey === 'intel' ? 'intel' : null, ...idle });
      }
      let intelIncome = 0;
      if (winnerKey === 'intel') {
        // v154: toplam savaş gücünün 1/10'u devlete (eskiden %5)
        intelIncome = Math.floor(totalWarPower * INTEL.WAR_WIN_STATE_GOLD_PER_POWER);
        const cr = intelK?.exists && intelIncome > 0 ? core.creditIntel(tx, ctx, intelK, intelIncome, { type: 'intel_trade_war_win', refId: warId }) : { credited: 0, burned: 0 };
        intelLog(tx, ctx, '🏆', `Ticaret yolu savaşını Polis Teşkilatı kazandı! Teşkilat sayesinde devlet kasasına +${cr.credited.toLocaleString('tr-TR')} altın. ${war.productLabel} yolu 3 hafta boşta.`);
      }
      // v84: biat edenlerin katkısı — kendi günlüklerine ve biat ettikleri çetenin günlüğüne
      const biatSides = { ...(w.biatSides || {}) };
      for (const [vid, l] of Object.entries(links)) biatSides[vid] = { name: l.name, logo: l.logo, overlordId: l.overlordId, overlordName: l.overlordName };
      for (const [vid, p] of Object.entries(via || {})) {
        const sd = biatSides[vid] || {};
        const won = winnerGang && sd.overlordId === winnerGang.id;
        gangLog(tx, ctx, vid, won ? '🏆' : '⛓️', `Cumartesi savaşında ${sd.overlordName || 'biat ettiğiniz çete'} adına ${p.toLocaleString('tr-TR')} hasar verdiniz${won ? ` — ${war.productLabel} yolunu kazandılar!` : '.'}`);
        if (sd.overlordId) gangLog(tx, ctx, sd.overlordId, '⛓️', `${sd.name || 'Biat eden çete'} Cumartesi savaşında sizin adınıza ${p.toLocaleString('tr-TR')} hasar verdi.`);
      }
      const sidesPatch = {};
      for (const l of Object.values(links)) if (totals[l.overlordId] > 0 && !w.sides?.[l.overlordId]) sidesPatch[`sides.${l.overlordId}`] = { orgType: 'gang', orgId: l.overlordId, name: l.overlordName, logo: l.overlordLogo };
      tx.update(ctx.ref.war(warId), { ...sidesPatch, biatLinks: links, biatSides, status: 'resolved', resolvedAtMs: ctx.now, display: totals, biatDisplay: via || {}, result: { winnerKey, power, intelIncome, totalWarPower, orderLimit: winnerGang ? orderLimit : 0, biatTotals: via || {} } });
      ctx.logs.push({ gang: 'trade_war_resolved', world: ctx.worldId, warId, winnerKey, power });
      return { winnerKey, totals };
    });
  }

  // Çeteler listesi "son pazar savaşı gücüne" göre sıralanır → her çetenin
  // ve İstihbaratın son pazar gücü herkese açık belgeye yazılır (idempotent).
  // v111: listedeki güç ÇETENİN KENDİ gücüdür — biat edenlerin katkısı eklenmez.
  //   biat EDEN çete: kendi verdiği hasar (biat ettiği çete adına) — lastSundayBiat
  //   biat EDİLEN çete: sadece kendi üyelerinin zarları (biatçı shard'ları hariç)
  // force: tek seferlik yeniden hesap (aynı pazar daha önce yazıldıysa da)
  async function recordSundayPowers(ctx, sundayKey, { force = false } = {}) {
    const links = await readBiatLinks(ctx);
    const warId = `trade_${sundayKey}`;
    const sh = await warActions.sumShards(ctx, warId);
    const { totals, via } = foldBiatTotals(sh.totals, sh.via, links);
    const ownRaw = {};
    (await ctx.ref.shards(warId).get()).forEach((d) => {
      const x = d.data();
      if (!x.viaGangId) ownRaw[x.sideKey] = (ownRaw[x.sideKey] || 0) + Number(x.power || 0);
    });
    if (force && !Object.keys(ownRaw).length && !Object.keys(sh.via || {}).length) return { skipped: 'no_shards' };
    const gangs = await ctx.ref.gangs().where('status', '==', 'active').get();
    let batch = db.batch();
    let n = 0;
    for (const g of gangs.docs) {
      if (force ? g.data().lastSundayDateKey !== sundayKey : g.data().lastSundayDateKey === sundayKey) continue;
      const viaP = Number(via?.[g.id] || 0);
      const own = viaP > 0 ? 0 : Number(ownRaw[g.id] || 0);
      batch.update(g.ref, { lastSundayPower: own || viaP, lastSundayBiat: !own && viaP > 0, lastSundayDateKey: sundayKey });
      n += 1;
      if (n % 400 === 0) {
        await batch.commit();
        batch = db.batch();
      }
    }
    if (n % 400 !== 0) await batch.commit();
    await ctx.ref.intel().set({ lastSundayPower: Number(totals.intel || 0), lastSundayDateKey: sundayKey }, { merge: true });
    return { updated: n };
  }
  // v111 — TEK SEFERLİK: son pazarın listedeki güçleri biatçılar hariç yeniden yazılır
  async function ensureSundayPowerOwnV111(ctx) {
    if (ctx.world?.sundayPowerOwnV111) return { skipped: true };
    const snap = await ctx.ref.wars().where('type', '==', 'trade').where('status', '==', 'resolved').get();
    const last = snap.docs.map((d) => d.data().dateKey).filter(Boolean).sort().pop();
    const out = last ? await recordSundayPowers(ctx, last, { force: true }) : { skipped: 'no_war' };
    await ctx.ref.world().set({ sundayPowerOwnV111: ctx.now }, { merge: true });
    ctx.world = { ...(ctx.world || {}), sundayPowerOwnV111: ctx.now };
    return out;
  }

  // ---------------------------------------------------------------------------
  // 4) OYLAMA SONUCU (çete bazında)
  // ---------------------------------------------------------------------------
  // v34: başlatan ya da hedef çeteden ayrılmış/atılmış olsa da oylama
  // sonuçlanır. "Çetede" sayılmak için üyeliğin oylama başladığı andaki
  // üyelik (stint) olması gerekir — ayrılıp 00:00'dan sonra geri giren yeni
  // üye eski oylamadan etkilenmez.
  //  - Çıkarma: hedef ayrıldıysa sonuç hiçbir şeyi değiştirmez (zaten çıktı).
  //  - Devirme/ayaklanma, başlatan ayrıldıysa:
  //      geçti → Baba devrilir (devirmede çeteden çıkar, ayaklanmada üye
  //              kalır); çetenin başına en yüksek prestijli üye geçer.
  //      geçmedi → hiçbir şey değişmez (başlatan zaten çetede değil).
  //  - Mafya Babası oylama sürerken çeteden çıktıysa liderlik oylaması
  //    sonuçsuz kapanır (hedef yok; halef zaten başa geçti).
  // v52: early=true → süre dolmadan, sonuç KESİNLEŞTİĞİ için (son oy verildiği
  // anda) sonuçlanır; kesinlik işlem içinde yeniden doğrulanır.
  async function resolveVote(ctx, gangId, voteId, { early = false } = {}) {
    return db.runTransaction(async (tx) => {
      const voteRef = ctx.ref.votes(gangId).doc(voteId);
      const vote = (await tx.get(voteRef)).data();
      if (!vote || vote.status !== 'active') return { skipped: true };
      const endedEarly = vote.endsAtMs > ctx.now;
      if (endedEarly && !(early && voteActions.decidedOutcome(vote, voteActions.voteOutcome))) return { skipped: true };
      const gang = (await tx.get(ctx.ref.gang(gangId))).data();
      const [initSnap, targetSnap] = await Promise.all([tx.get(ctx.ref.member(gangId, vote.initiatorId)), tx.get(ctx.ref.member(gangId, vote.targetId))]);
      const { passed, ratio } = voteActions.voteOutcome(vote);
      const sameStint = (snap, stint) => snap.exists && (!stint || snap.data().stint === stint);
      const initiatorHere = sameStint(initSnap, vote.initiatorStint);
      const targetHere = sameStint(targetSnap, vote.targetStint);
      const initiator = initiatorHere ? initSnap.data() : null;
      const target = targetHere ? targetSnap.data() : null;
      const result = { passed, ratio, yes: vote.yes || 0, no: vote.no || 0, initiatorLeft: !initiatorHere, targetLeft: !targetHere, endedEarly };
      const pct = `%${Math.round(ratio * 100)}${endedEarly ? ' · sonuç kesinleşti, oylama erken bitti' : ''}`;
      if (gang?.status !== 'active') {
        tx.update(voteRef, { status: 'cancelled', cancelReason: 'gang_gone', resolvedAtMs: ctx.now, result });
        return { cancelled: true };
      }

      if (vote.type === 'kick') {
        if (!target) {
          tx.update(voteRef, { status: 'resolved', resolvedAtMs: ctx.now, result });
          core.announce(tx, ctx, gangId, '🗳️', `${vote.targetName} için çıkarma oylaması bitti (${pct}) — zaten çeteden ayrılmıştı.`);
          return result;
        }
        if (target.rank === 'baba' || gang.babaId === vote.targetId) {
          // Oylama sürerken hedef Mafya Babası olduysa çıkarma oylaması düşer.
          tx.update(voteRef, { status: 'cancelled', cancelReason: 'target_is_baba', resolvedAtMs: ctx.now, result });
          return { cancelled: true };
        }
        if (passed) {
          const plan = await core.planRemoval(tx, ctx, gangId, vote.targetId, { gangSnapData: gang });
          plan.votes = (plan.votes || []).filter((v) => v.id !== voteId);
          core.applyRemoval(tx, ctx, plan, 'vote_kick', { notifyText: `🗳️ Oylama sonucu ${gang.name} çetesinden çıkarıldın (${pct}).` });
        }
        tx.update(voteRef, { status: 'resolved', resolvedAtMs: ctx.now, result });
        core.announce(tx, ctx, gangId, '🗳️', passed ? `${vote.targetName} oylamayla çeteden çıkarıldı (${pct}).` : `${vote.targetName} için çıkarma oylaması reddedildi (${pct}).`);
        return result;
      }

      // devirme / ayaklanma
      const label = vote.type === 'devirme' ? 'Devirme' : 'Ayaklanma';
      if (!target || target.rank !== 'baba' || gang.babaId !== vote.targetId) {
        tx.update(voteRef, { status: 'cancelled', cancelReason: 'baba_changed', resolvedAtMs: ctx.now, result });
        return { cancelled: true };
      }

      if (!initiator) {
        // Başlatan çeteden ayrılmış/atılmış — oylama yine de sonuçlanır.
        if (!passed) {
          tx.update(voteRef, { status: 'resolved', resolvedAtMs: ctx.now, result });
          core.announce(tx, ctx, gangId, '🗳️', `${label} yeterli desteği alamadı (${pct}) — Mafya Babası yerinde.`);
          return result;
        }
        if (vote.type === 'devirme') {
          // Baba çeteden çıkar; halef = en yüksek prestijli üye (başlatan zaten yok)
          const plan = await core.planRemoval(tx, ctx, gangId, vote.targetId, { gangSnapData: gang });
          plan.votes = (plan.votes || []).filter((v) => v.id !== voteId);
          const succName = plan.successor?.name || null;
          core.applyRemoval(tx, ctx, plan, 'devirme_lost', { notifyText: `🗳️ Devirme oylaması geçti ve ${gang.name} çetesinden çıkarıldın.` });
          tx.update(voteRef, { status: 'resolved', resolvedAtMs: ctx.now, result });
          core.announce(tx, ctx, gangId, '👑', `Devirme başarılı (${pct}): ${vote.targetName} çeteden çıkarıldı.${succName ? ` Başlatan çeteden ayrıldığı için ${succName} yeni Mafya Babası.` : ''}`);
          return result;
        }
        // Ayaklanma: Baba görevden alınır (üye kalır); başa en yüksek prestijli diğer üye geçer
        const all = (await tx.get(ctx.ref.members(gangId))).docs.map((d) => ({ id: d.id, ...d.data() })).filter((m) => m.id !== vote.targetId);
        all.sort((x, y) => (y.prestige || 0) - (x.prestige || 0) || (x.joinedAtMs || 0) - (y.joinedAtMs || 0) || (x.id < y.id ? -1 : 1));
        const succ = all[0] || null;
        if (!succ) {
          tx.update(voteRef, { status: 'resolved', resolvedAtMs: ctx.now, result });
          core.announce(tx, ctx, gangId, '🗳️', `Ayaklanma geçti (${pct}) ama başa geçecek başka üye yok — Mafya Babası yerinde.`);
          return result;
        }
        const succMs = await core.readMembership(tx, ctx, succ.id);
        tx.update(ctx.ref.member(gangId, succ.id), { rank: 'baba' });
        const sUpd = { gangRank: 'baba' };
        if (succMs.intelRosterId) {
          sUpd.intelDecisionGangId = gangId;
          sUpd.intelDecisionDeadline = addDays(ctx.dateKey, 1);
        }
        tx.set(ctx.ref.membership(succ.id), sUpd, { merge: true });
        tx.update(ctx.ref.gang(gangId), { babaId: succ.id, babaName: succ.name });
        tx.update(ctx.ref.member(gangId, vote.targetId), { rank: 'sagkol' });
        tx.set(ctx.ref.membership(vote.targetId), { gangRank: 'sagkol' }, { merge: true });
        notify(tx, ctx, vote.targetId, '🔥 Ayaklanma başarılı oldu — Mafya Babalığından alındın.', 'vote');
        notify(tx, ctx, succ.id, `👑 ${gang.name} çetesinin yeni Mafya Babası sensin.`, 'rank');
        tx.update(voteRef, { status: 'resolved', resolvedAtMs: ctx.now, result });
        core.announce(tx, ctx, gangId, '👑', `Ayaklanma başarılı (${pct}): ${vote.targetName} görevden alındı. Başlatan çeteden ayrıldığı için ${succ.name} yeni Mafya Babası.`);
        return result;
      }

      const challengerMembership = await core.readMembership(tx, ctx, vote.initiatorId);
      if (passed) {
        let removalPlan = null;
        if (vote.type === 'devirme') {
          removalPlan = await core.planRemoval(tx, ctx, gangId, vote.targetId, { gangSnapData: gang });
          removalPlan.member = { ...removalPlan.member, rank: 'deposed' }; // halef seçimi YOK — kazanan aday belli
          removalPlan.votes = (removalPlan.votes || []).filter((v) => v.id !== voteId);
        }
        // yazmalar
        tx.update(ctx.ref.member(gangId, vote.initiatorId), { rank: 'baba' });
        const cUpd = { gangRank: 'baba' };
        if (challengerMembership.intelRosterId) {
          cUpd.intelDecisionGangId = gangId;
          cUpd.intelDecisionDeadline = addDays(ctx.dateKey, 1);
        }
        tx.set(ctx.ref.membership(vote.initiatorId), cUpd, { merge: true });
        tx.update(ctx.ref.gang(gangId), { babaId: vote.initiatorId, babaName: initiator.name });
        if (removalPlan) {
          core.applyRemoval(tx, ctx, removalPlan, 'devirme_lost', { notifyText: `🗳️ Devirme oylamasını kaybettin ve ${gang.name} çetesinden çıkarıldın.` });
        } else {
          tx.update(ctx.ref.member(gangId, vote.targetId), { rank: 'sagkol' });
          tx.set(ctx.ref.membership(vote.targetId), { gangRank: 'sagkol' }, { merge: true });
          notify(tx, ctx, vote.targetId, `🔥 Ayaklanma başarılı oldu — Mafya Babalığından alındın.`, 'vote');
        }
        notify(tx, ctx, vote.initiatorId, `👑 ${gang.name} çetesinin yeni Mafya Babası sensin (${pct}).`, 'vote');
        core.announce(tx, ctx, gangId, '👑', `${label} başarılı: ${initiator.name} yeni Mafya Babası (${pct}).`);
      } else if (vote.type === 'devirme' || GANG.AYAKLANMA_FAIL_KICKS_INITIATOR) {
        // Başarısız: başlatan çeteden atılır.
        const plan = await core.planRemoval(tx, ctx, gangId, vote.initiatorId, { gangSnapData: gang });
        plan.votes = (plan.votes || []).filter((v) => v.id !== voteId);
        core.applyRemoval(tx, ctx, plan, `${vote.type}_failed`, { notifyText: `🗳️ ${label} yeterli desteği alamadı (${pct}) — çeteden çıkarıldın.` });
        core.announce(tx, ctx, gangId, '🪦', `${label} başarısız (${pct}): ${initiator.name} çeteden çıkarıldı.`);
      } else {
        core.announce(tx, ctx, gangId, '🗳️', `Ayaklanma yeterli desteği alamadı (${pct}) — Mafya Babası yerinde.`);
      }
      tx.update(voteRef, { status: 'resolved', resolvedAtMs: ctx.now, result });
      ctx.logs.push({ gang: 'vote_resolved', world: ctx.worldId, gangId, voteId, type: vote.type, passed });
      return result;
    });
  }

  // v52: oy verildiği anda sonuç kesinleştiyse oylamayı hemen sonuçlandır.
  // Hedef çetede kaldıysa "oylama altında (Çömez yetkisi)" durumu da biter;
  // üye listesi (public roster) yenilenir.
  async function resolveVoteEarly(ctx, gangId, voteId) {
    const res = await resolveVote(ctx, gangId, voteId, { early: true });
    if (res?.skipped) return res;
    const vote = (await ctx.ref.votes(gangId).doc(voteId).get()).data();
    if (vote?.targetId) {
      await db.runTransaction(async (tx) => {
        const ref = ctx.ref.member(gangId, vote.targetId);
        const m = (await tx.get(ref)).data();
        if (m && Number(m.underVoteUntilMs || 0) > ctx.now) tx.update(ref, { underVoteUntilMs: 0 }); // 0: istemci saatinden bağımsız hemen biter
      });
    }
    await core.refreshGangRoster(ctx, gangId);
    return res;
  }

  async function startPendingVotes(ctx, gangId) {
    return db.runTransaction(async (tx) => {
      const [pendSnap, membersSnap, gangSnap, activeSnap] = await Promise.all([
        tx.get(ctx.ref.pending(gangId).where('status', '==', 'pending')),
        tx.get(ctx.ref.members(gangId)),
        tx.get(ctx.ref.gang(gangId)),
        tx.get(ctx.ref.votes(gangId).where('status', '==', 'active')),
      ]);
      const gang = gangSnap.data();
      if (gang?.status !== 'active') return { skipped: true };
      const members = new Map(membersSnap.docs.map((d) => [d.id, d.data()]));
      const baba = members.get(gang.babaId);
      const voters = [...members.entries()].filter(([, m]) => ['baba', 'sagkol', 'kidemli'].includes(m.rank));
      const voterIds = voters.map(([id]) => id);
      const voterStint = Object.fromEntries(voters.map(([id, m]) => [id, m.stint || null]));
      let leadershipTaken = activeSnap.docs.some((d) => d.data().type !== 'kick');
      const kickTargets = new Set(activeSnap.docs.filter((d) => d.data().type === 'kick').map((d) => d.data().targetId));
      const pend = pendSnap.docs.map((d) => ({ ref: d.ref, id: d.id, ...d.data() })).filter((p) => p.requestedAtMs < ctx.now);
      pend.sort((a, b) => a.requestedAtMs - b.requestedAtMs);
      let started = 0;
      for (const p of pend) {
        const ini = members.get(p.initiatorId);
        let valid = Boolean(ini);
        if (valid && p.type === 'kick') {
          const t = members.get(p.targetId);
          valid = Boolean(t) && voteActions.kickAllowed(ini.rank, t.rank) && !kickTargets.has(p.targetId);
        } else if (valid) {
          valid = ini.rank === 'sagkol' && !leadershipTaken && Boolean(baba) && p.targetId === gang.babaId;
          if (valid && p.type === 'devirme') valid = (ini.prestige || 0) > (baba.prestige || 0);
        }
        if (!valid) {
          // Şartlar sağlanmıyor → SESSİZCE iptal (bildirim yok)
          tx.update(p.ref, { status: 'cancelled', cancelReason: 'invalid_at_midnight' });
          continue;
        }
        if (p.type !== 'kick') leadershipTaken = true;
        else kickTargets.add(p.targetId);
        const voteRef = ctx.ref.votes(gangId).doc();
        tx.set(voteRef, {
          type: p.type,
          status: 'active',
          initiatorId: p.initiatorId,
          initiatorName: ini.name,
          targetId: p.targetId,
          targetName: members.get(p.targetId)?.name || p.targetName,
          initiatorStint: ini.stint || null,
          targetStint: members.get(p.targetId)?.stint || null,
          voterIds,
          voterStint,
          yes: 0,
          no: 0,
          votedCount: 0,
          startDateKey: ctx.dateKey,
          startsAtMs: ctx.now,
          endsAtMs: midnightMsOf(addDays(ctx.dateKey, 1)),
        });
        tx.update(p.ref, { status: 'started', voteId: voteRef.id, startDateKey: ctx.dateKey });
        if (members.get(p.targetId)) tx.update(ctx.ref.member(gangId, p.targetId), { underVoteUntilMs: midnightMsOf(addDays(ctx.dateKey, 1)) }); // v39
        tx.set(ctx.ref.voteLock(gangId, p.type === 'kick' ? `kick_${String(p.targetId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80)}` : 'leadership'), { voteId: voteRef.id, endsAtMs: midnightMsOf(addDays(ctx.dateKey, 1)) });
        started += 1;
        const label = p.type === 'devirme' ? 'Devirme' : p.type === 'ayaklanma' ? 'Ayaklanma' : 'Çıkarma';
        for (const id of voterIds) notify(tx, ctx, id, `🗳️ ${label} oylaması başladı (${gang.name}). 24 saat içinde oyunu kullan.`, 'vote');
      }
      return { started };
    });
  }

  // ---------------------------------------------------------------------------
  // Aktiflik + rütbe + kasa anlık görüntüsü (çete bazında)
  // ---------------------------------------------------------------------------
  // v38: yeni aktiflik kuralı devreye girdiği an herkes için taze bir başlangıç
  // sayılır (sohbet/ibadet geçmişi daha önce kaydedilmiyordu → kimse haksız
  // yere atılmasın). Dünya belgesine bir kez yazılır.
  async function activityBaseline(ctx) {
    const cur = Number(ctx.world?.activityV38StartMs || 0);
    if (cur > 0) return cur;
    const ref = ctx.ref.world();
    const val = await db.runTransaction(async (tx) => {
      const w = (await tx.get(ref)).data() || {};
      if (Number(w.activityV38StartMs || 0) > 0) return Number(w.activityV38StartMs);
      tx.set(ref, { activityV38StartMs: ctx.now }, { merge: true });
      return ctx.now;
    });
    ctx.world = { ...(ctx.world || {}), activityV38StartMs: val };
    return val;
  }
  function memberLastActivity(m, baseline, fallback) {
    return Math.max(Number(m.lastActiveAtMs || m.joinedAtMs || fallback), Number(m.lastChatAtMs || 0), Number(m.lastSocialAtMs || 0), Number(baseline || 0));
  }

  // v125 — "oyuna girme" zamanı (polislikteki kuralla aynı kaynak)
  async function lastSeenOf(ctx, actorId, tx = null) {
    const ref = ctx.isTest ? ctx.ref.player(actorId) : db.doc(`users/${actorId}/private/meta`);
    const s = tx ? await tx.get(ref) : await ref.get();
    return Number(s.data()?.lastSeenAtMs || 0);
  }
  // v125 — oyuna (v145: 20 gün) girmeme kuralının başlangıcı (ilk çalıştığı an; öncesi sayılmaz)
  async function loginRuleFrom(ctx) {
    let fromMs = Number(ctx.world?.gangLoginInactivityFromMs || 0);
    if (!fromMs) {
      fromMs = ctx.now;
      await ctx.ref.world().set({ gangLoginInactivityFromMs: fromMs }, { merge: true });
      ctx.world = { ...(ctx.world || {}), gangLoginInactivityFromMs: fromMs };
    }
    return fromMs;
  }

  async function processInactivity(ctx, gangId) {
    const snap = await ctx.ref.members(gangId).get();
    const midnight = ctx.now;
    const toRemove = [];
    const batch = db.batch();
    let writes = 0;
    const baseline = await activityBaseline(ctx);
    // v38 aktiflik = savaşa katılım (lastActiveAtMs) VEYA herhangi bir
    // sohbete mesaj (lastChatAtMs / lastSocialAtMs) VEYA ibadet
    // (lastSocialAtMs) — hangisi en yeniyse. Mafya Babası da muaf DEĞİL:
    // atılırsa en yüksek prestijli üye Baba olur; kimse kalmazsa çete kapanır.
    for (const d of snap.docs) {
      const m = d.data();
      const last = memberLastActivity(m, baseline, midnight);
      const days = Math.floor((midnight - last) / MS_DAY);
      if (days >= GANG.INACTIVE_REMOVE_DAYS) toRemove.push({ id: d.id, name: m.name, lastActiveAtMs: last, isBaba: m.rank === 'baba' });
      else if (days >= GANG.INACTIVE_WARN_DAYS && !m.inactiveWarn) {
        batch.update(d.ref, { inactiveWarn: true });
        writes += 1;
      }
      else if (days < GANG.INACTIVE_WARN_DAYS && m.inactiveWarn) {
        // v38: yeni aktiflik tabanı / sohbet / ibadet sonrası eski uyarı kalkar
        batch.update(d.ref, { inactiveWarn: false });
        writes += 1;
      }
    }
    if (writes > 0) await safe(ctx, `inactive-warn:${gangId}`, () => batch.commit());
    // v125: LOGIN_INACTIVE_DAYS (v145: 20) gün oyuna girmeyenler (çete aktifliği de o kadar günden eskiyse — o zaman okunur)
    const loginFrom = await loginRuleFrom(ctx);
    const loginLimit = GANG.LOGIN_INACTIVE_DAYS * MS_DAY;
    for (const d of snap.docs) {
      if (toRemove.some((r) => r.id === d.id)) continue;
      const m = d.data();
      const base = Math.max(loginFrom, Number(m.joinedAtMs || 0), memberLastActivity(m, baseline, midnight));
      if (midnight - base < loginLimit) continue;
      const seen = await lastSeenOf(ctx, d.id).catch(() => 0);
      // test dünyasının sahte oyuncularında giriş kaydı yok → kural sadece kaydı olana
      if (ctx.isTest && !seen) continue;
      if (midnight - Math.max(base, seen) < loginLimit) continue;
      toRemove.push({ id: d.id, name: m.name, isBaba: m.rank === 'baba', login: true });
    }
    // Baba en son: halef, aktif kalan üyeler arasından seçilsin
    toRemove.sort((a, b) => Number(a.isBaba) - Number(b.isBaba));
    for (const r of toRemove) {
      await safe(ctx, `inactive-remove:${gangId}:${r.id}`, () =>
        db.runTransaction(async (tx) => {
          const seenNow = r.login ? await lastSeenOf(ctx, r.id, tx) : 0;
          const plan = await core.planRemoval(tx, ctx, gangId, r.id);
          if (!plan.member) return;
          const last = memberLastActivity(plan.member, baseline, ctx.now);
          if (r.login) {
            // v125: LOGIN_INACTIVE_DAYS gün oyuna girmedi (bu arada girdiyse / aktif olduysa atılmaz)
            const base = Math.max(Number(ctx.world?.gangLoginInactivityFromMs || 0), Number(plan.member.joinedAtMs || 0), last, seenNow);
            if (ctx.now - base < GANG.LOGIN_INACTIVE_DAYS * MS_DAY) return;
            const res = core.applyRemoval(tx, ctx, plan, 'inactive', { notifyText: `⏰ ${GANG.LOGIN_INACTIVE_DAYS} gündür oyuna girmediğin için ${plan.gang?.name || 'çete'} üyeliğin sona erdi.` });
            if (!res.dissolved) core.announce(tx, ctx, gangId, '⏰', `${plan.member.name} ${GANG.LOGIN_INACTIVE_DAYS} gündür oyuna girmediği için çeteden çıkarıldı.`);
            return;
          }
          if (Math.floor((ctx.now - last) / MS_DAY) < GANG.INACTIVE_REMOVE_DAYS) return; // bu arada aktif oldu
          const res = core.applyRemoval(tx, ctx, plan, 'inactive', { notifyText: `💤 ${GANG.INACTIVE_REMOVE_DAYS} gündür savaşa katılmadığın, mesaj yazmadığın ve ibadet etmediğin için ${plan.gang?.name || 'çete'} üyeliğin sona erdi.` });
          if (!res.dissolved) core.announce(tx, ctx, gangId, '💤', `${plan.member.name} ${GANG.INACTIVE_REMOVE_DAYS} gündür hiç aktif olmadığı için çeteden çıkarıldı.`);
        })
      );
    }
  }

  // v41: başkanlık devri — dünkü (00:00 öncesi) talep: kabul edildiyse ve
  // devralan hâlâ çetedeyse yeni Mafya Babası olur (Baba bu gece oylamayla
  // değişmediyse); cevapsız talep iptal. Eski Baba'nın rütbesi hemen ardından
  // recomputeGangRanks'te prestijine göre belirlenir.
  async function processHandover(ctx, gangId) {
    return db.runTransaction(async (tx) => {
      const hRef = ctx.ref.handover(gangId);
      const h = (await tx.get(hRef)).data();
      if (!h || !['pending', 'accepted'].includes(h.status) || h.dateKey >= ctx.dateKey) return { skipped: true };
      const [gSnap, toSnap] = await Promise.all([tx.get(ctx.ref.gang(gangId)), tx.get(ctx.ref.member(gangId, h.toId))]);
      const gang = gSnap.data();
      if (h.status === 'pending') {
        tx.update(hRef, { status: 'expired', resolvedAtMs: ctx.now });
        notify(tx, ctx, h.fromId, `👑 ${h.toName} 00:00'a kadar cevap vermedi — devir talebi iptal oldu.`, 'handover');
        return { expired: true };
      }
      const babaUnchanged = !gang?.babaId || gang.babaId === h.fromId;
      if (gang?.status !== 'active' || !toSnap.exists || !babaUnchanged) {
        tx.update(hRef, { status: 'cancelled', cancelReason: !toSnap.exists ? 'target_left' : 'baba_changed', resolvedAtMs: ctx.now });
        return { cancelled: true };
      }
      const toMs = await core.readMembership(tx, ctx, h.toId);
      tx.update(ctx.ref.gang(gangId), { babaId: h.toId, babaName: toSnap.data().name, babaVacantSinceMs: null });
      tx.update(ctx.ref.member(gangId, h.toId), { rank: 'baba' });
      const upd = { gangRank: 'baba' };
      if (toMs.intelRosterId) {
        upd.intelDecisionGangId = gangId;
        upd.intelDecisionDeadline = addDays(ctx.dateKey, 1);
      }
      tx.set(ctx.ref.membership(h.toId), upd, { merge: true });
      tx.update(hRef, { status: 'done', resolvedAtMs: ctx.now });
      notify(tx, ctx, h.toId, `👑 ${gang.name} çetesinin yeni Mafya Babası sensin.`, 'rank');
      core.announce(tx, ctx, gangId, '👑', `Başkanlık devredildi: ${toSnap.data().name} yeni Mafya Babası.`);
      return { done: true };
    });
  }

  async function recomputeGangRanks(ctx, gangId) {
    return db.runTransaction(async (tx) => {
      const [gangSnap, membersSnap] = await Promise.all([tx.get(ctx.ref.gang(gangId)), tx.get(ctx.ref.members(gangId))]);
      const gang = gangSnap.data();
      if (gang?.status !== 'active') return { skipped: true };
      const members = membersSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
      // v41: Baba koltuğu boşsa (gün içinde ayrıldı/atıldı) → en yüksek prestijli üye
      let babaId = gang.babaId;
      let newBaba = null;
      if (!babaId || !members.some((m) => m.id === babaId)) {
        const sorted = [...members].sort((x, y) => (y.prestige || 0) - (x.prestige || 0) || (x.joinedAtMs || 0) - (y.joinedAtMs || 0) || (x.id < y.id ? -1 : 1));
        // v157.4: Baba olmak için de rütbe eşiği (1M prestij) gerekir — boş kalmış çetede herkes
        // Çömez başlar, eşiği geçen ilk 00:00'da Baba olur, diğerleri prestije göre yerleşir
        newBaba = sorted.find((m) => (Number(m.prestige) || 0) >= GANG.RANK_THRESHOLD) || null;
        babaId = newBaba?.id || null;
      }
      const newBabaMs = newBaba ? await core.readMembership(tx, ctx, newBaba.id) : null;
      // (okumalardan sonra) eski Baba çetede değil ve eşiği geçen yok → koltuk boş
      if (!newBaba && gang.babaId && !members.some((m) => m.id === gang.babaId)) {
        tx.update(ctx.ref.gang(gangId), { babaId: null, babaName: null, babaVacantSinceMs: gang.babaVacantSinceMs || ctx.now });
      }
      const ranks = computeGangRanks(members, babaId);
      if (newBaba) {
        tx.update(ctx.ref.gang(gangId), { babaId: newBaba.id, babaName: newBaba.name, babaVacantSinceMs: null });
        if (newBabaMs?.intelRosterId) {
          tx.set(ctx.ref.membership(newBaba.id), { intelDecisionGangId: gangId, intelDecisionDeadline: addDays(ctx.dateKey, 1) }, { merge: true });
        }
        core.announce(tx, ctx, gangId, '👑', `${newBaba.name} yeni Mafya Babası oldu.`);
      }
      const changed = members.filter((m) => ranks[m.id] !== m.rank);
      // v38: herkesin göreceği prestij = 00:00'daki prestij
      for (const m of members) {
        if (ranks[m.id] === m.rank && Number(m.prestigeAtMidnight) === Number(m.prestige || 0)) continue;
        tx.update(ctx.ref.member(gangId, m.id), { prestigeAtMidnight: Number(m.prestige || 0) });
      }
      for (const m of changed) {
        tx.update(ctx.ref.member(gangId, m.id), { rank: ranks[m.id] });
        tx.set(ctx.ref.membership(m.id), { gangRank: ranks[m.id] }, { merge: true });
        const up = ['baba', 'sagkol', 'kidemli', 'tetikci', 'comez'].indexOf(ranks[m.id]) < ['baba', 'sagkol', 'kidemli', 'tetikci', 'comez'].indexOf(m.rank);
        notify(tx, ctx, m.id, `${up ? '⬆️' : '⬇️'} ${gang.name}: yeni rütben ${core.constants?.RANK_LABELS?.[ranks[m.id]] || ranks[m.id]}.`, 'rank');
      }
      ctx.logs.push({ gang: 'rank_recompute', world: ctx.worldId, gangId, changed: changed.length });
      return { changed: changed.length };
    });
  }

  // v103 — Parktaki güvenli satışlardan gelen haraç: gün içinde mesaj yok,
  // 00:00'da çete sohbetine tek özet. İdempotent (announced bayrağı).
  async function announceHarac(ctx, gangId, dayKey) {
    const ref = ctx.ref.harac(gangId, dayKey);
    return db.runTransaction(async (tx) => {
      const h = (await tx.get(ref)).data();
      if (!h || h.announced || !(Number(h.count) > 0)) return null;
      const n = Number(h.count).toLocaleString('tr-TR');
      const amt = Number(h.amount || 0).toLocaleString('tr-TR');
      core.announce(tx, ctx, gangId, '💊', `Üyeler bugün ${n} adet yasaklı madde sattı, ${amt} haraç toplandı.`);
      tx.update(ref, { announced: true, announcedAtMs: ctx.now });
      return { count: h.count, amount: h.amount };
    });
  }

  // v125: 00:00'daki üye sayısı → bugünün yasaklı madde sipariş hakkı (üye × CONTRABAND_ORDER_PER_MEMBER — v195: 3.750 = 3 adet).
  // Üye düşmeleri (pasiflik) ve sayı düzeltmesi (refreshGangRoster) bu adımdan ÖNCE.
  async function snapshotOrderBase(ctx, gangId) {
    const stateRef = ctx.ref.gangState(gangId);
    return db.runTransaction(async (tx) => {
      const [g, s] = await Promise.all([tx.get(ctx.ref.gang(gangId)), tx.get(stateRef)]);
      if (!g.exists || !s.exists || g.data().status !== 'active') return { skipped: true };
      if (s.data().orderBase?.dateKey === ctx.dateKey) return { skipped: true };
      const members = Math.max(0, Number(g.data().memberCount || 0));
      tx.update(stateRef, { orderBase: { dateKey: ctx.dateKey, members } });
      return { members };
    });
  }

  async function snapshotKasa(ctx, stateRef, gangRef = null) {
    return db.runTransaction(async (tx) => {
      const s = await tx.get(stateRef);
      if (!s.exists) return { skipped: true };
      if (s.data().midnightDateKey === ctx.dateKey) {
        // v38: herkese açık 00:00 kasası (çete belgesi) eksikse tamamla
        if (gangRef) tx.set(gangRef, { kasaAtMidnight: Number(s.data().kasaAtMidnight || 0), kasaAtMidnightDateKey: ctx.dateKey }, { merge: true });
        return { skipped: true };
      }
      const kasa = Number(s.data().kasa || 0);
      tx.update(stateRef, { kasaAtMidnight: kasa, distributableLeft: Math.floor(kasa * GANG.DISTRIBUTABLE_RATIO), midnightDateKey: ctx.dateKey });
      // v38: çete kasası dışarıya ve Çömez'e 00:00'daki haliyle görünür (anlık kasa Tetikçi+)
      if (gangRef) tx.set(gangRef, { kasaAtMidnight: kasa, kasaAtMidnightDateKey: ctx.dateKey }, { merge: true });
      return { kasa };
    });
  }

  async function recomputeIntelRanks(ctx) {
    const rosterSnap = await ctx.ref.rosterCol().get();
    if (rosterSnap.empty) {
      await ctx.ref.intel().set({ baskanCode: null }, { merge: true });
      return;
    }
    const roster = rosterSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    // v136: darbe sürerken darbeyi yapan EGM'nin rütbesi düşmez (politicsCoup.coupLock)
    const lock = intelActions.readCoupLock ? await intelActions.readCoupLock(ctx, null, { rankOnly: true }).catch(() => null) : null;
    const ranks = computeIntelRanks(roster, { lockTopId: lock?.rid || null });
    // Çeteler listesindeki İstihbarat kartı için Başkanın KOD ADI (kimlik değil)
    const baskan = roster.find((r) => ranks[r.id] === 'baskan');
    await ctx.ref.intel().set({ baskanCode: baskan?.codeName || null }, { merge: true });
    const changed = roster.filter((r) => ranks[r.id] !== r.rank);
    for (const r of changed) {
      await safe(ctx, `intel-rank:${r.id}`, () =>
        db.runTransaction(async (tx) => {
          const [rs, link] = await Promise.all([tx.get(ctx.ref.roster(r.id)), tx.get(intelActions.linkRef(ctx, r.id))]);
          if (!rs.exists) return;
          tx.update(ctx.ref.roster(r.id), { rank: ranks[r.id] });
          const actorId = link.data()?.actorId;
          if (actorId) {
            tx.set(ctx.ref.membership(actorId), { intelRank: ranks[r.id] }, { merge: true });
            notify(tx, ctx, actorId, `🚓 Polis rütben: ${core.constants?.RANK_LABELS?.[ranks[r.id]] || ranks[r.id]}.`, 'rank');
          }
        })
      );
    }
  }

  // v38: İstihbarat kod adı listesinde herkes 00:00 prestijini görür
  async function snapshotIntelPrestige(ctx) {
    const snap = await ctx.ref.rosterCol().get();
    let batch = db.batch();
    let n = 0;
    for (const d of snap.docs) {
      const r = d.data();
      if (Number(r.prestigeAtMidnight) === Number(r.prestige || 0)) continue;
      batch.update(d.ref, { prestigeAtMidnight: Number(r.prestige || 0) });
      n += 1;
      if (n % 400 === 0) {
        await batch.commit();
        batch = db.batch();
      }
    }
    if (n % 400 !== 0) await batch.commit();
  }

  // v38 tek seferlik: herkese açık görünümleri (üye listesi, 00:00 kasası)
  // mevcut verilerden kur — bir sonraki 00:00'ı beklemeden. Başlangıç değeri
  // olarak "şu anki" prestij/kasa 00:00 değeri kabul edilir. İdempotent;
  // dünya bayrağı ile bir kez çalışır.
  async function ensurePublicViewsV38(ctx) {
    if (ctx.world?.publicViewV38) return { skipped: true };
    const gangs = await ctx.ref.gangs().where('status', '==', 'active').get();
    for (const g of gangs.docs) {
      const members = await ctx.ref.members(g.id).get();
      const batch = db.batch();
      let n = 0;
      members.docs.forEach((d) => {
        if (d.data().prestigeAtMidnight == null) {
          batch.update(d.ref, { prestigeAtMidnight: Number(d.data().prestige || 0) });
          n += 1;
        }
      });
      if (n > 0) await batch.commit();
      if (g.data().kasaAtMidnight == null) {
        const st = (await ctx.ref.gangState(g.id).get()).data() || {};
        await ctx.ref.gang(g.id).set({ kasaAtMidnight: Number(st.kasaAtMidnight ?? st.kasa ?? 0), kasaAtMidnightDateKey: st.midnightDateKey || ctx.dateKey }, { merge: true });
      }
      await core.refreshGangRoster(ctx, g.id);
    }
    const roster = await ctx.ref.rosterCol().get();
    let batch = db.batch();
    let n = 0;
    for (const d of roster.docs) {
      if (d.data().prestigeAtMidnight != null) continue;
      batch.update(d.ref, { prestigeAtMidnight: Number(d.data().prestige || 0) });
      n += 1;
      if (n % 400 === 0) {
        await batch.commit();
        batch = db.batch();
      }
    }
    if (n % 400 !== 0) await batch.commit();
    await core.refreshIntelRoster(ctx);
    await ctx.ref.world().set({ publicViewV38: true }, { merge: true });
    ctx.world = { ...(ctx.world || {}), publicViewV38: true };
    return { gangs: gangs.size };
  }

  // v39 tek seferlik: elde tutulan ticaret yollarının günlük sipariş limiti
  // yeni orana (%1) çekilir. Kullanılan güç (powerUsed) kayıtlı; veri kaybı yok.
  // Ayrıca çetelerin üye sayısı (memberCount) gerçek üye sayısıyla eşitlenir.
  async function ensureRouteLimitV39(ctx) {
    if (ctx.world?.routeLimitV39) return { skipped: true };
    const routes = await ctx.ref.routes().get();
    for (const r of routes.docs) {
      const d = r.data();
      if (!d.holderId || !(Number(d.powerUsed) > 0)) continue;
      const lim = Math.floor(Number(d.powerUsed) * GANG.TRADE_ORDER_LIMIT_RATIO);
      if (Number(d.dailyOrderLimit || 0) !== lim) await r.ref.update({ dailyOrderLimit: lim });
    }
    const gangs = await ctx.ref.gangs().where('status', '==', 'active').get();
    for (const g of gangs.docs) {
      const n = (await ctx.ref.members(g.id).get()).size;
      if (Number(g.data().memberCount) !== n) await g.ref.update({ memberCount: n });
    }
    await ctx.ref.world().set({ routeLimitV39: true }, { merge: true });
    ctx.world = { ...(ctx.world || {}), routeLimitV39: true };
    return { routes: routes.size };
  }

  // v67: sipariş limiti %0,5 → %1 — elde tutulan mevcut yolların limiti BİR KEZ 2 katına çıkar.
  async function ensureRouteLimitV67(ctx) {
    if (ctx.world?.routeLimitV67) return { skipped: true };
    const routes = await ctx.ref.routes().get();
    for (const r of routes.docs) {
      const d = r.data();
      if (!d.holderId || !(Number(d.dailyOrderLimit) > 0)) continue;
      await r.ref.update({ dailyOrderLimit: Math.floor(Number(d.dailyOrderLimit) * 2), limitV67Doubled: true });
    }
    await ctx.ref.world().set({ routeLimitV67: true }, { merge: true });
    ctx.world = { ...(ctx.world || {}), routeLimitV67: true };
    return { routes: routes.size };
  }

  // v75: sipariş limiti %1 → %0,5 — elde tutulan mevcut yolların limiti BİR KEZ yarıya iner.
  // v88 — TEK SEFERLİK: İstihbarat kasası en fazla 1.000.000'a indirilir (fazlası
  // yakılır). Bugünkü dağıtım hakkı da aynı oranda küçülür. Sonrasında kasa
  // üye sayısı × 100.000 sınırıyla kendiliğinden düzene girer.
  async function ensureIntelKasaResetV88(ctx) {
    if (ctx.world?.intelKasaResetV88) return { skipped: true };
    const out = await db.runTransaction(async (tx) => {
      const [w, st] = await Promise.all([tx.get(ctx.ref.world()), tx.get(ctx.ref.intelState())]);
      if (w.data()?.intelKasaResetV88) return { skipped: true };
      const kasa = Number(st.data()?.kasa || 0);
      const target = INTEL.KASA_RESET_V88;
      let burned = 0;
      if (st.exists && kasa > target) {
        burned = kasa - target;
        const dl = Number(st.data()?.distributableLeft || 0);
        const kam = Number(st.data()?.kasaAtMidnight || 0);
        tx.update(ctx.ref.intelState(), {
          kasa: target,
          distributableLeft: Math.max(0, Math.floor((dl * target) / kasa)),
          ...(kam > target ? { kasaAtMidnight: target } : {}),
        });
        ledger(tx, ctx, { type: 'intel_kasa_reset_v88', amount: burned, before: kasa, from: { kind: 'intel', id: 'main' }, to: { kind: 'burn' }, refId: 'v88', actorId: 'system' });
        intelLog(tx, ctx, '🏛️', `Yeni kural: İstihbarat kasası üye başına en fazla 100.000 altın. Kasa tek seferlik ${target.toLocaleString('tr-TR')} altına indirildi.`);
      }
      tx.set(ctx.ref.world(), { intelKasaResetV88: ctx.now }, { merge: true });
      return { kasa, burned };
    });
    ctx.world = { ...(ctx.world || {}), intelKasaResetV88: true };
    return out;
  }

  // v91 — TEK SEFERLİK (yeniden): kullanıcı v88 sıfırlamasının canlıda
  // etkisini görmedi. Ayrı bir bayrakla, kasa 1.000.000'un üstündeyse tekrar
  // 1.000.000'a indirilir (altındaysa dokunulmaz). v88 zaten çalıştıysa ve
  // kasa sınırdaysa hiçbir şey değişmez — güvenle tekrar çalışabilir.
  async function ensureIntelKasaResetV91(ctx) {
    if (ctx.world?.intelKasaResetV91) return { skipped: true };
    const out = await db.runTransaction(async (tx) => {
      const [w, st] = await Promise.all([tx.get(ctx.ref.world()), tx.get(ctx.ref.intelState())]);
      if (w.data()?.intelKasaResetV91) return { skipped: true };
      const kasa = Number(st.data()?.kasa || 0);
      const target = INTEL.KASA_RESET_V88;
      let burned = 0;
      if (st.exists && kasa > target) {
        burned = kasa - target;
        const dl = Number(st.data()?.distributableLeft || 0);
        const kam = Number(st.data()?.kasaAtMidnight || 0);
        tx.update(ctx.ref.intelState(), {
          kasa: target,
          distributableLeft: Math.max(0, Math.min(dl, Math.floor((dl * target) / kasa))),
          ...(kam > target ? { kasaAtMidnight: target } : {}),
        });
        ledger(tx, ctx, { type: 'intel_kasa_reset_v91', amount: burned, before: kasa, from: { kind: 'intel', id: 'main' }, to: { kind: 'burn' }, refId: 'v91', actorId: 'system' });
        intelLog(tx, ctx, '🏛️', `İstihbarat kasası üye başına en fazla 100.000 altın olabilir. Kasa tek seferlik ${target.toLocaleString('tr-TR')} altına indirildi.`);
      }
      tx.set(ctx.ref.world(), { intelKasaResetV91: ctx.now, intelKasaResetV88: w.data()?.intelKasaResetV88 || ctx.now }, { merge: true });
      return { kasa, burned };
    });
    ctx.world = { ...(ctx.world || {}), intelKasaResetV91: true, intelKasaResetV88: true };
    if (out?.burned > 0) console.log('intel kasa reset v91', ctx.worldId, JSON.stringify(out));
    return out;
  }

  async function ensureRouteLimitV75(ctx) {
    if (ctx.world?.routeLimitV75) return { skipped: true };
    const routes = await ctx.ref.routes().get();
    for (const r of routes.docs) {
      const d = r.data();
      if (!d.holderId || !(Number(d.dailyOrderLimit) > 0)) continue;
      await r.ref.update({ dailyOrderLimit: Math.floor(Number(d.dailyOrderLimit) / 2), limitV75Halved: true });
    }
    await ctx.ref.world().set({ routeLimitV75: true }, { merge: true });
    ctx.world = { ...(ctx.world || {}), routeLimitV75: true };
    return { routes: routes.size };
  }

  // v136 — TEK SEFERLİK: ticaret yolu savaşı Pazar → Cumartesi. Pazar savaşıyla
  // alınmış yollar Pazartesi biter (untilDateKey = Pazartesi); artık yeni savaş
  // Cumartesi gecesi (Pazar 00:00) sonuçlandığı için bitiş bir gün öne alınır →
  // eski sahip Pazar 00:00 ile savaşın sonuçlanması arasında sipariş veremez.
  // Sadece Pazartesi biten yollar kaydırılır (tekrar çalışsa da etkisiz).
  async function ensureRouteSaturdayV136(ctx) {
    if (ctx.world?.routeSaturdayV136) return { skipped: true };
    const routes = await ctx.ref.routes().get();
    let shifted = 0;
    for (const r of routes.docs) {
      const ok = await db.runTransaction(async (tx) => {
        const d = (await tx.get(r.ref)).data();
        if (!d?.holderId || !d.untilDateKey || weekdayOfKey(d.untilDateKey) !== 1) return false;
        tx.update(r.ref, { untilDateKey: addDays(d.untilDateKey, -1), untilShiftV136: d.untilDateKey });
        return true;
      });
      if (ok) shifted += 1;
    }
    await ctx.ref.world().set({ routeSaturdayV136: ctx.now }, { merge: true });
    ctx.world = { ...(ctx.world || {}), routeSaturdayV136: true };
    return { routes: routes.size, shifted };
  }

  // v108 — TEK SEFERLİK: İstihbarat kasası kapandı. İçindeki para DEVLET kasasına
  // devredilir (gelir: 'İstihbarat kasasının devri'), kasa sıfırlanır.
  async function ensureIntelKasaClosedV108(ctx) {
    if (ctx.world?.intelKasaClosedV108) return { skipped: true };
    const out = await db.runTransaction(async (tx) => {
      const [w, st] = await Promise.all([tx.get(ctx.ref.world()), tx.get(ctx.ref.intelState())]);
      if (w.data()?.intelKasaClosedV108) return { skipped: true };
      const kasa = Math.max(0, Math.floor(Number(st.data()?.kasa || 0)));
      if (st.exists) tx.update(ctx.ref.intelState(), { kasa: 0, kasaAtMidnight: 0, distributableLeft: 0, closedV108: true });
      if (kasa > 0) {
        core.stateTx(tx, ctx, 'in', 'ist_kasa_devri', kasa);
        ledger(tx, ctx, { type: 'intel_kasa_to_state_v108', amount: kasa, from: { kind: 'intel', id: 'main' }, to: { kind: 'state', id: 'main' }, refId: 'v108', actorId: 'system' });
      }
      intelLog(tx, ctx, '🏛️', `Yeni düzen: İstihbarat kasası kapandı${kasa > 0 ? ` (${kasa.toLocaleString('tr-TR')} altın devlet kasasına devredildi)` : ''}. Operasyon masraflarını devlet öder, kazançlar devlete gider; maaşlar her gece 00:00'da yatar.`);
      tx.set(ctx.ref.world(), { intelKasaClosedV108: ctx.now }, { merge: true });
      return { kasa };
    });
    ctx.world = { ...(ctx.world || {}), intelKasaClosedV108: true };
    return out;
  }

  // v108 — TEK SEFERLİK: süresiz sicil. Eski günlük kayıtlar (son ~15 gün)
  // üye başına toplanır; sicil belgesi zaten varsa dokunulmaz.
  async function ensureIntelRecordsV108(ctx) {
    if (ctx.world?.intelRecordsV108) return { skipped: true };
    const [roster, stats] = await Promise.all([ctx.ref.rosterCol().get(), ctx.ref.intelStats().get()]);
    const agg = new Map();
    stats.docs.forEach((d) => {
      const v = d.data();
      if (!v.rosterId) return;
      const a = agg.get(v.rosterId) || { wars: {}, power: 0, truckReports: 0, betReports: 0, truckLeaks: 0, betLeaks: 0 };
      Object.keys(v.wars || {}).forEach((w) => (a.wars[w] = true));
      for (const k of ['power', 'truckReports', 'betReports', 'truckLeaks', 'betLeaks']) a[k] += Number(v[k] || 0);
      agg.set(v.rosterId, a);
    });
    for (const r of roster.docs) {
      await db.runTransaction(async (tx) => {
        const rec = await tx.get(ctx.ref.intelRecord(r.id));
        if (rec.exists) return;
        tx.set(ctx.ref.intelRecord(r.id), { rosterId: r.id, joinedAtMs: Number(r.data().joinedAtMs || 0), ...(agg.get(r.id) || {}), seededV108: true });
      });
    }
    await ctx.ref.world().set({ intelRecordsV108: true }, { merge: true });
    ctx.world = { ...(ctx.world || {}), intelRecordsV108: true };
    return { members: roster.size };
  }

  // İstihbarat üyesi Baba karar süresi doldu → sessizce İstihbarattan çıkar.
  async function processIntelDecisions(ctx) {
    const snap = await ctx.ref.memberships().where('intelDecisionDeadline', '<=', ctx.dateKey).get();
    for (const d of snap.docs) {
      await safe(ctx, `intel-decision:${d.id}`, () =>
        db.runTransaction(async (tx) => {
          const m = await core.readMembership(tx, ctx, d.id);
          if (!m.intelDecisionDeadline || m.intelDecisionDeadline > ctx.dateKey) return;
          if (!m.intelRosterId) {
            tx.set(ctx.ref.membership(d.id), { intelDecisionGangId: null, intelDecisionDeadline: null }, { merge: true });
            return;
          }
          const plan = await intelActions.planIntelLeave(tx, ctx, m, d.id);
          intelActions.applyIntelLeave(tx, ctx, plan, { actorId: d.id, notifyText: '🚪 Karar vermediğin için çetenin başında kaldın — polislikten ayrıldın.' });
        })
      );
    }
  }

  // ---------------------------------------------------------------------------
  // Bahis teklif zaman aşımı / başlatma, ittifak geçişleri, tır kalkışı
  // ---------------------------------------------------------------------------
  async function expireBetOffers(ctx) {
    const snap = await ctx.ref.wars().where('type', '==', 'bet').where('status', '==', 'offered').get();
    for (const d of snap.docs) {
      if (d.data().offeredDateKey >= ctx.dateKey) continue;
      await safe(ctx, `bet-expire:${d.id}`, () =>
        db.runTransaction(async (tx) => {
          const w = (await tx.get(d.ref)).data();
          if (!w || w.status !== 'offered' || w.offeredDateKey >= ctx.dateKey) return;
          const alive = (await tx.get(ctx.ref.gang(w.proposerGangId))).data()?.status === 'active';
          const stake = await core.readBetStake(tx, ctx, d.id, w);
          if (alive) tx.update(ctx.ref.gangState(w.proposerGangId), { kasa: FV.increment(stake) });
          tx.update(d.ref, { status: 'expired', activeGangIds: [], resolvedAtMs: ctx.now });
          ledger(tx, ctx, { type: alive ? 'bet_refund' : 'bet_refund_burn', amount: stake, from: { kind: 'escrow', id: d.id }, to: alive ? { kind: 'gang', id: w.proposerGangId } : { kind: 'burn' }, refId: d.id, actorId: 'system' });
          if (alive) gangLog(tx, ctx, w.proposerGangId, '⌛', 'Bahis teklifi cevapsız kaldı, bahis kasaya döndü.');
          if (alive) core.announceMgmt(tx, ctx, w.proposerGangId, '💰', `Cevapsız bahis: ${stake.toLocaleString('tr-TR')} kasaya döndü.`);
        })
      );
    }
  }

  // v35 — BAHİSLİ SAVAŞ ZAMANLAMASI: kabul edilen bahis bir sonraki saldırı
  // diliminde (v38: 3 saatlik) başlar, 24 saat sürer. Saat turunda (her 5 dk) ve
  // günlük turda çağrılır; tüm adımlar idempotent (durum + zaman kontrolü).
  //  1) v34'ten kalan (00:00'da başlayacak) kabul edilmiş bahisler yeni kurala
  //     taşınır: şu andan sonraki ilk dilimde başlar.
  //  2) başlama anı gelen bahis açılır (taraflardan biri dağıldıysa iade).
  //  3) bitiş anı gelen bahis sonuçlanır.
  // v37 — BAHİS TUTARI GİZLİLİĞİ: tutar (stake) ve pot, herkesin okuyabildiği
  // savaş belgesinden wars/{id}/secret/stake belgesine taşınır (Baba/Sağ Kol/
  // Kıdemli okur). Önce kopyalanır, aynı işlemde savaş belgesinden silinir →
  // veri kaybı yok; idempotent (alan yoksa hiçbir şey yapmaz).
  async function migrateBetStake(ctx, warId) {
    return db.runTransaction(async (tx) => {
      const snap = await tx.get(ctx.ref.war(warId));
      const w = snap.data();
      if (!w || w.type !== 'bet') return false;
      const hasPot = w.result && w.result.pot != null;
      if (w.stake == null && !hasPot) return false;
      const secret = (await tx.get(ctx.ref.betSecret(warId))).data() || {};
      const data = { gangIds: w.gangIds || [] };
      if (w.stake != null && secret.stake == null) data.stake = Number(w.stake) || 0;
      if (hasPot && secret.pot == null) data.pot = Number(w.result.pot) || 0;
      tx.set(ctx.ref.betSecret(warId), data, { merge: true });
      const upd = {};
      if (w.stake != null) upd.stake = FV.delete();
      if (hasPot) upd['result.pot'] = FV.delete();
      tx.update(ctx.ref.war(warId), upd);
      return true;
    });
  }
  async function migrateBetStakes(ctx) {
    if (ctx.world?.betSecretV37) return 0;
    const all = await ctx.ref.wars().where('type', '==', 'bet').get();
    let n = 0;
    let failed = 0;
    for (const d of all.docs) {
      const w = d.data();
      if (w.stake == null && !(w.result && w.result.pot != null)) continue;
      const ok = await safe(ctx, `bet-secret:${d.id}`, () => migrateBetStake(ctx, d.id));
      if (ok == null) failed += 1;
      else if (ok) n += 1;
    }
    if (failed > 0) return n; // bir sonraki turda tekrar denenir
    await ctx.ref.world().set({ betSecretV37: true }, { merge: true });
    ctx.world = { ...(ctx.world || {}), betSecretV37: true };
    return n;
  }

  async function processBets(ctx) {
    await safe(ctx, 'bet-secret-migrate', () => migrateBetStakes(ctx));
    const acc = await ctx.ref.wars().where('type', '==', 'bet').where('status', '==', 'accepted').get();
    for (const d of acc.docs) {
      const w0 = d.data();
      if (w0.stake != null) await safe(ctx, `bet-secret:${d.id}`, () => migrateBetStake(ctx, d.id));
      if (!w0.slotTiming && Number(w0.startsAtMs || 0) > ctx.now) {
        await safe(ctx, `bet-migrate:${d.id}`, () =>
          db.runTransaction(async (tx) => {
            const w = (await tx.get(d.ref)).data();
            if (!w || w.status !== 'accepted' || w.slotTiming) return;
            const repSnap = await tx.get(ctx.ref.betReport(d.id));
            const startsAtMs = nextWindowStartMs(ctx.now);
            const endsAtMs = startsAtMs + GANG.BET_DURATION_MS;
            tx.update(d.ref, { startsAtMs, endsAtMs, dateKey: dateKeyOf(startsAtMs), slotTiming: true });
            if (repSnap.exists) tx.update(repSnap.ref, { startsAtMs, intelDeadlineMs: startsAtMs + GANG.BET_INTEL_WINDOW_MS, dateKey: dateKeyOf(startsAtMs) });
            for (const g of w.gangIds) core.announce(tx, ctx, g, '⏰', `Bahisli savaş yeni kurala göre ${hhmmOf(startsAtMs)}'de başlıyor, 24 saat sürecek.`);
          })
        );
        continue;
      }
      if (Number(w0.startsAtMs || 0) > ctx.now) continue;
      await safe(ctx, `bet-start:${d.id}`, () =>
        db.runTransaction(async (tx) => {
          const w = (await tx.get(d.ref)).data();
          if (!w || w.status !== 'accepted' || Number(w.startsAtMs || 0) > ctx.now) return;
          const [a, b] = w.gangIds;
          const [ga, gb, repSnap, stake, intelK] = await Promise.all([tx.get(ctx.ref.gang(a)), tx.get(ctx.ref.gang(b)), tx.get(ctx.ref.betReport(d.id)), core.readBetStake(tx, ctx, d.id, w), core.readIntelKasa(tx, ctx)]);
          const aliveA = ga.data()?.status === 'active';
          const aliveB = gb.data()?.status === 'active';
          const op = repSnap.data()?.opStarted ? repSnap.data() : null;
          if (ctx.now >= Number(w.endsAtMs || 0) || !aliveA || !aliveB) {
            // başlayamadı (süre kaçtı ya da taraf dağıldı) → iade
            for (const [g, alive] of [[a, aliveA], [b, aliveB]]) {
              if (alive) tx.update(ctx.ref.gangState(g), { kasa: FV.increment(stake) });
              ledger(tx, ctx, { type: alive ? 'bet_refund' : 'bet_refund_burn', amount: stake, from: { kind: 'escrow', id: d.id }, to: alive ? { kind: 'gang', id: g } : { kind: 'burn' }, refId: d.id, actorId: 'system' });
            }
            if (op && !op.opRefunded) {
              // v91: iade de kasa sınırını (üye × 100.000) aşamaz — aşan kısım yanar.
              core.creditIntel(tx, ctx, intelK, Number(op.opCost || 0), { type: 'intel_bet_op_refund', refId: d.id });
              tx.update(repSnap.ref, { opRefunded: true });
            }
            tx.update(d.ref, { status: 'cancelled', activeGangIds: [], resolvedAtMs: ctx.now });
            return;
          }
          const upd = { status: 'active', visibility: 'public' };
          const addIntel = Boolean(op) && !w.sides?.intel;
          if (addIntel) {
            // İstihbarat müdahalesi (başlamadan önce başlatılmış operasyon): 3 taraf
            upd['sides.intel'] = { orgType: 'intel', orgId: 'main', name: INTEL.NAME, logo: INTEL.LOGO, role: 'intel' };
            upd.intelInvolved = true;
          }
          tx.update(d.ref, upd);
          if (addIntel) {
            for (const g of [a, b]) core.announce(tx, ctx, g, '🚓', `Polis ${w.sides[a]?.name} ⚔️ ${w.sides[b]?.name} bahisli savaşına dahil oldu! Artık 3 taraf var — en güçlü taraf tüm bahsi alır.`);
            core.announceIntel(tx, ctx, '⚔️', `Bahisli savaş başladı: ${w.sides[a]?.name} ⚔️ ${w.sides[b]?.name} — Polis 3. taraf. Kazanan tüm bahsi alır.`);
          } else {
            gangLog(tx, ctx, a, '⚔️', `Bahisli savaş başladı: ${w.sides[b]?.name}`);
            gangLog(tx, ctx, b, '⚔️', `Bahisli savaş başladı: ${w.sides[a]?.name}`);
          }
        })
      );
    }
    const act = await ctx.ref.wars().where('type', '==', 'bet').where('status', '==', 'active').get();
    for (const d of act.docs) {
      if (d.data().stake != null) await safe(ctx, `bet-secret:${d.id}`, () => migrateBetStake(ctx, d.id));
      if (Number(d.data().endsAtMs || 0) > ctx.now) continue;
      await safe(ctx, `bet:${d.id}`, () => resolveBet(ctx, d.id));
    }
  }

  async function processAlliances(ctx) {
    const [acc, ending] = await Promise.all([
      ctx.ref.alliances().where('status', '==', 'accepted').get(),
      ctx.ref.alliances().where('status', '==', 'ending').get(),
    ]);
    for (const d of ending.docs) {
      if (d.data().endDateKey > ctx.dateKey) continue;
      await safe(ctx, `alliance-end:${d.id}`, () =>
        db.runTransaction(async (tx) => {
          const a = (await tx.get(d.ref)).data();
          if (a?.status !== 'ending' || a.endDateKey > ctx.dateKey) return;
          if (a.kind === 'biat' || (a.vassalId && a.overlordId)) return finishBiat(tx, ctx, d.ref, a, 'ended');
          tx.update(d.ref, { status: 'ended', endedAtMs: ctx.now });
          for (const g of a.gangIds) gangLog(tx, ctx, g, '💔', `İttifak sona erdi: ${a.names[a.gangIds.find((x) => x !== g)]}`);
        })
      );
    }
    // v137: bitenler ÖNCE (bozulan biat 00:00'da biter, yerine kabul edilmiş yeni biat başlar)
    for (const d of acc.docs) {
      if (d.data().startDateKey > ctx.dateKey) continue;
      await safe(ctx, `alliance-start:${d.id}`, () =>
        db.runTransaction(async (tx) => {
          const a = (await tx.get(d.ref)).data();
          if (a?.status !== 'accepted' || a.startDateKey > ctx.dateKey) return;
          if (a.kind === 'biat' || (a.vassalId && a.overlordId)) return startBiat(tx, ctx, d.ref, a); // v86.2: biat alanları olan belge her zaman biat
          tx.update(d.ref, { status: 'active', activeSinceDateKey: ctx.dateKey });
          for (const g of a.gangIds) gangLog(tx, ctx, g, '🤝', `İttifak aktif: ${a.names[a.gangIds.find((x) => x !== g)]}`);
        })
      );
    }
  }

  // v84 — BİAT başlangıcı (00:00). Kabulden bu yana koşullar bozulduysa
  // (taraf dağıldı, biat eden Pazar savaşında yol kazandı, zincir oluştu)
  // biat başlamaz. Başlayınca çete belgelerine herkese açık işaret yazılır:
  // biat eden → biat: { gangId, name, logo }; biat edilen → vassals.{id}.
  async function startBiat(tx, ctx, ref, a) {
    const [vs, os] = await Promise.all([tx.get(ctx.ref.gang(a.vassalId)), tx.get(ctx.ref.gang(a.overlordId))]);
    const v = vs.data();
    const o = os.data();
    const vAlive = v?.status === 'active';
    const oAlive = o?.status === 'active';
    let reason = null;
    if (!vAlive || !oAlive) reason = 'Taraflardan biri dağıldı.';
    else if ((v.routeProducts || []).length > 0) reason = `${v.name} bir ticaret yolu kazandı — elinde yol olan çete biat edemez.`;
    else if (v.biat?.gangId && v.biat.gangId !== a.overlordId) reason = `${v.name} zaten başka bir çeteye biat etmiş.`;
    else if (Object.keys(v.vassals || {}).length > 0) reason = `${v.name} çetesine biat eden çeteler var.`;
    else if (o.biat?.gangId) reason = `${o.name} başka bir çeteye biat etmiş.`;
    if (reason) {
      tx.update(ref, { status: 'cancelled', cancelledAtMs: ctx.now, cancelReason: reason });
      if (vAlive) core.announce(tx, ctx, a.vassalId, '⛓️', `Biat başlamadı: ${reason}`);
      if (oAlive) core.announce(tx, ctx, a.overlordId, '⛓️', `${a.names[a.vassalId]} biatı başlamadı: ${reason}`);
      return;
    }
    tx.update(ref, { status: 'active', activeSinceDateKey: ctx.dateKey });
    tx.update(ctx.ref.gang(a.vassalId), { biat: { gangId: a.overlordId, name: o.name || '', logo: o.logo || null, sinceDateKey: ctx.dateKey } });
    tx.update(ctx.ref.gang(a.overlordId), { [`vassals.${a.vassalId}`]: { name: v.name || '', logo: v.logo || null, sinceDateKey: ctx.dateKey } });
    core.announce(tx, ctx, a.vassalId, '⛓️', `${o.name} çetesine biatınız başladı. Cumartesi savaşında ${o.name} adına savaşacaksınız; tırlarını da savunabilirsiniz.`);
    core.announce(tx, ctx, a.overlordId, '⛓️', `${v.name} çetesi size biat etti! Cumartesi savaşında güçleri sizin hanenize yazılacak.`);
  }

  // v86.2 — BİAT İŞARET ONARIMI (her saat turunda). Aktif / bozulan biatın çete
  // belgelerindeki herkese açık işaretleri (biat eden → biat, biat edilen →
  // vassals) eksikse yazılır; canlı biatı olmayan eski işaretler silinir.
  // (Örn. eski bir sunucu sürümü biatı ittifak gibi başlatıp işaret yazmadıysa.)
  async function repairBiatFlags(ctx) {
    const snap = await ctx.ref.alliances().where('kind', '==', 'biat').get();
    const live = snap.docs.map((d) => ({ ref: d.ref, ...d.data() })).filter((a) => ['active', 'ending'].includes(a.status) && a.vassalId && a.overlordId);
    const wantVassal = new Map(live.map((a) => [a.vassalId, a])); // biat eden → biat
    const wantOver = new Map(); // biat edilen → { biat edenler }
    for (const a of live) (wantOver.get(a.overlordId) || wantOver.set(a.overlordId, new Set()).get(a.overlordId)).add(a.vassalId);
    const gangs = await ctx.ref.gangs().where('status', '==', 'active').get();
    let fixed = 0;
    for (const g of gangs.docs) {
      const d = g.data();
      const patch = {};
      const a = wantVassal.get(g.id);
      if (a) {
        if (d.biat?.gangId !== a.overlordId) {
          const o = gangs.docs.find((x) => x.id === a.overlordId)?.data();
          if (o) patch.biat = { gangId: a.overlordId, name: o.name || '', logo: o.logo || null, sinceDateKey: a.activeSinceDateKey || ctx.dateKey };
        }
      } else if (d.biat?.gangId) patch.biat = FV.delete();
      const want = wantOver.get(g.id) || new Set();
      for (const vid of want) {
        if (!d.vassals?.[vid]) {
          const v = gangs.docs.find((x) => x.id === vid)?.data();
          if (v) patch[`vassals.${vid}`] = { name: v.name || '', logo: v.logo || null, sinceDateKey: wantVassal.get(vid)?.activeSinceDateKey || ctx.dateKey };
        }
      }
      for (const vid of Object.keys(d.vassals || {})) if (!want.has(vid)) patch[`vassals.${vid}`] = FV.delete();
      if (Object.keys(patch).length) {
        await g.ref.update(patch);
        fixed += 1;
      }
    }
    if (fixed) ctx.logs.push({ gang: 'biat_flags_repaired', world: ctx.worldId, fixed });
    return { fixed };
  }

  // v84 — BİAT bitişi (00:00'da ya da taraf dağılınca): işaretler kaldırılır.
  // Okumalar transaction'ın başında yapılmış olmalı → burada sadece belgeler okunur, sonra yazılır.
  async function finishBiat(tx, ctx, ref, a, status, extra = {}) {
    const [vs, os] = await Promise.all([tx.get(ctx.ref.gang(a.vassalId)), tx.get(ctx.ref.gang(a.overlordId))]);
    tx.update(ref, { status, endedAtMs: ctx.now, ...extra });
    if (vs.exists && vs.data().biat?.gangId === a.overlordId) tx.update(ctx.ref.gang(a.vassalId), { biat: FV.delete() });
    if (os.exists && os.data().vassals?.[a.vassalId]) tx.update(ctx.ref.gang(a.overlordId), { [`vassals.${a.vassalId}`]: FV.delete() });
    if (vs.data()?.status === 'active') gangLog(tx, ctx, a.vassalId, '💔', `Biat sona erdi: ${a.names[a.overlordId]}`);
    if (os.data()?.status === 'active') gangLog(tx, ctx, a.overlordId, '💔', `Biat sona erdi: ${a.names[a.vassalId]}`);
  }

  // Tır kalkışı: önce ömrü dolan boştaki tırlar hurdaya, sonra bekleyen
  // siparişler (dünkü) yola çıkar. Sipariş yükü tırın cargo/main belgesine
  // kopyalanır (içerik sadece çetenin Kıdemli+ üyelerine görünür).
  async function departTrucks(ctx) {
    const idle = await ctx.ref.trucks().where('status', '==', 'idle').get();
    for (const d of idle.docs) {
      if (!d.data().expiresDateKey || d.data().expiresDateKey > ctx.dateKey) continue;
      await safe(ctx, `truck-retire:${d.id}`, () =>
        db.runTransaction(async (tx) => {
          const t = (await tx.get(d.ref)).data();
          if (t?.status !== 'idle' || t.expiresDateKey > ctx.dateKey) return;
          tx.update(d.ref, { status: 'retired', retiredDateKey: ctx.dateKey });
          tx.delete(ctx.ref.truckCode(t.code));
          core.announce(tx, ctx, t.gangId, '🪦', `TIR #${t.code} ömrünü doldurdu ve hurdaya çıktı.`);
        })
      );
    }
    await departOrders(ctx);
  }

  // v67: bekleyen siparişler kalkış saatleri gelince (03·06·09·12) yola çıkar —
  // 00:00 turunda ve gün içinde her saat turunda çalışır. Eski (bu sürümden
  // önce verilmiş, departAtMs'siz) siparişler kalkış günü 00:00'da çıkar.
  const dueAt = (o) => (o.departAtMs ? Number(o.departAtMs) : midnightMsOf(o.departDateKey));
  async function departOrders(ctx) {
    const orders = await ctx.ref.orders().where('status', '==', 'pending').get();
    for (const o of orders.docs) {
      if (dueAt(o.data()) > ctx.now || o.data().departDateKey > ctx.dateKey) continue;
      await safe(ctx, `truck-depart:${o.id}`, () =>
        db.runTransaction(async (tx) => {
          const order = (await tx.get(o.ref)).data();
          if (order?.status !== 'pending' || dueAt(order) > ctx.now || order.departDateKey > ctx.dateKey) return;
          const [tSnap, gSnap] = await Promise.all([tx.get(ctx.ref.truck(order.truckId)), tx.get(ctx.ref.gang(order.gangId))]);
          const t = tSnap.data();
          if (gSnap.data()?.status !== 'active') {
            tx.update(o.ref, { status: 'cancelled', cancelReason: 'gang_gone' });
            return;
          }
          if (!t || t.status === 'retired') {
            // olağan dışı: tır yok → para ve depo yeri iade
            tx.update(ctx.ref.gangState(order.gangId), { kasa: FV.increment(order.cost || 0) });
            tx.update(ctx.ref.depot(order.gangId), { reservedUnits: FV.increment(-(order.units || 0)) });
            tx.update(o.ref, { status: 'cancelled', cancelReason: 'truck_gone' });
            ledger(tx, ctx, { type: 'trade_order_refund', amount: order.cost || 0, from: { kind: 'burn' }, to: { kind: 'gang', id: order.gangId }, refId: o.id, actorId: 'system' });
            return;
          }
          if (t.status !== 'idle') return; // önceki sefer henüz çözülmedi → bir sonraki çalıştırmada
          // Kalkış anı: planlanan saat (saat turu birkaç dakika geç kalsa da pencere planlanandan sayılır);
          // sipariş günü kaçırıldıysa bugünün 00:00'ı.
          const departAtMs = Math.max(dueAt(order), midnightMsOf(ctx.dateKey));
          const attackAtMs = departAtMs + GANG.TRUCK_INTEL_WINDOW_MS;
          tx.update(tSnap.ref, { status: 'in_transit', departDateKey: ctx.dateKey, departAtMs, attackAtMs });
          tx.set(ctx.ref.cargo(order.truckId), { items: order.items, product: order.product, units: order.units, cost: order.cost, orderId: o.id, loadedBy: order.createdByName, departDateKey: ctx.dateKey });
          tx.update(o.ref, { status: 'in_transit', departedDateKey: ctx.dateKey, departAtMs, attackAtMs });
          core.announce(tx, ctx, order.gangId, '🚛', `TIR #${t.code} yola çıktı — ${hhmmOf(attackAtMs)}'e kadar ihbar/sabotaj riski, saldırılar ${hhmmOf(attackAtMs)}–24:00; gece 00:00'da depoda.`);
        })
      );
    }
  }

  // Ticaret yolunun 21 günü dolunca (yeni savaşta kimse almadıysa) boşa çıkar.
  async function expireRoutes(ctx) {
    const snap = await ctx.ref.routes().get();
    for (const d of snap.docs) {
      const r = d.data();
      if (!r.holderId || !r.untilDateKey || r.untilDateKey > ctx.dateKey) continue;
      await safe(ctx, `route-expire:${d.id}`, () =>
        db.runTransaction(async (tx) => {
          const cur = (await tx.get(d.ref)).data();
          if (!cur?.holderId || !cur.untilDateKey || cur.untilDateKey > ctx.dateKey) return;
          const g = cur.holderType === 'gang' ? (await tx.get(ctx.ref.gang(cur.holderId))).data() : null;
          tx.update(d.ref, { holderType: null, holderId: null, holderName: null, holderLogo: null, dailyOrderLimit: 0, untilDateKey: null });
          if (g) {
            tx.update(ctx.ref.gang(cur.holderId), { routeProducts: FV.arrayRemove(d.id) });
            if (g.status === 'active') core.announce(tx, ctx, cur.holderId, '⌛', `${productById(d.id)?.label || d.id} ticaret yolunun 21 günü doldu.`);
          }
        })
      );
    }
  }

  // ---------------------------------------------------------------------------
  // GÜNLÜK TICK — sıra önemlidir (bkz. docs)
  // ---------------------------------------------------------------------------
  async function runDailyTick(worldId, world, dayKey) {
    const ctx = tickCtx(worldId, world, dayKey);
    const lock = await acquireTick(ctx, dayKey);
    if (lock !== 'acquired') return { dayKey, lock };
    const prev = addDays(dayKey, -1);
    ctx.logs.push({ gang: 'tick_start', world: worldId, dayKey });

    // 1) dünkü seferler
    const trucks = await ctx.ref.trucks().where('status', '==', 'in_transit').get();
    for (const d of trucks.docs) {
      if (d.data().departDateKey >= dayKey) continue;
      await safe(ctx, `trip:${d.id}`, () => resolveTruckTrip(ctx, d.id, d.data().departDateKey));
    }
    // 2) bahisli savaşlar: süresi dolanlar sonuçlanır, başlama dilimi gelenler açılır
    //    (v35: gün içinde de her saat turunda — bkz. runClock → processBets)
    await safe(ctx, 'bets', () => processBets(ctx));
    // 3) ticaret yolu savaşı (dün pazar ise)
    const trades = await ctx.ref.wars().where('type', '==', 'trade').where('status', '==', 'active').get();
    for (const d of trades.docs) {
      if (d.data().dateKey >= dayKey) continue;
      await safe(ctx, `trade:${d.id}`, () => resolveTradeWar(ctx, d.data().dateKey));
      await safe(ctx, `sunday-power:${d.id}`, () => recordSundayPowers(ctx, d.data().dateKey));
    }
    await safe(ctx, 'routes-expire', () => expireRoutes(ctx));
    // v94 — üye raporu günlük kayıtları: rapor 14 gün geriye bakar, daha eskisi silinir
    await safe(ctx, 'intel-stats-cleanup', async () => {
      const old = await ctx.ref.intelStats().where('dateKey', '<', addDays(ctx.dateKey, -15)).limit(400).get();
      if (!old.size) return;
      const b = db.batch();
      old.docs.forEach((d) => b.delete(d.ref));
      await b.commit();
    });
    // 4–5) İstihbarat-Baba karar süresi, bahis teklif zaman aşımı, ittifaklar
    await safe(ctx, 'intel-decisions', () => processIntelDecisions(ctx));
    await safe(ctx, 'bet-offers', () => expireBetOffers(ctx));
    await safe(ctx, 'alliances', () => processAlliances(ctx));

    // 6) çete bazında: oylama sonucu → aktiflik → rütbe → yeni oylamalar → kasa
    const gangs = await ctx.ref.gangs().where('status', '==', 'active').get();
    for (const g of gangs.docs) {
      const gangId = g.id;
      const votes = await ctx.ref.votes(gangId).where('status', '==', 'active').get();
      // Belirlilik: önce çıkarma oylamaları, sonra liderlik (devirme/ayaklanma); aynı türde başlangıç sırası.
      const ordered = [...votes.docs].sort((a, b) => Number(a.data().type !== 'kick') - Number(b.data().type !== 'kick') || (a.data().startsAtMs || 0) - (b.data().startsAtMs || 0) || (a.id < b.id ? -1 : 1));
      for (const v of ordered) {
        if (v.data().endsAtMs > ctx.now) continue;
        await safe(ctx, `vote:${gangId}:${v.id}`, () => resolveVote(ctx, gangId, v.id));
      }
      await safe(ctx, `inactivity:${gangId}`, () => processInactivity(ctx, gangId));
      await safe(ctx, `handover:${gangId}`, () => processHandover(ctx, gangId));
      await safe(ctx, `ranks:${gangId}`, () => recomputeGangRanks(ctx, gangId));
      await safe(ctx, `pending-votes:${gangId}`, () => startPendingVotes(ctx, gangId));
      // v103: dünkü güvenli yasaklı madde satışlarının haraç özeti (tek mesaj)
      await safe(ctx, `harac:${gangId}`, () => announceHarac(ctx, gangId, prev));
      await safe(ctx, `kasa:${gangId}`, () => snapshotKasa(ctx, ctx.ref.gangState(gangId), ctx.ref.gang(gangId)));
      await safe(ctx, `roster:${gangId}`, () => core.refreshGangRoster(ctx, gangId));
      await safe(ctx, `order-base:${gangId}`, () => snapshotOrderBase(ctx, gangId));
    }
    // 6.5) v108 / v109 — Polis Teşkilatı: polis ↔ teşkilat uzlaştırma (geçiş
    //       bittiyse), 10 gün pasiflik, maaşlar + rüşvet payı (biten günün
    //       rütbesiyle — rütbeler aşağıda yeniden hesaplanır)
    if (roleActions) {
      if (!ctx.isTest && (await db.doc('migrations/rolesV109').get()).data()?.done) {
        await safe(ctx, 'police-reconcile', () => roleActions.reconcilePolice(ctx, safe));
      }
      await safe(ctx, 'role-inactivity', () => roleActions.processRoleInactivity(ctx, safe));
      await safe(ctx, 'salaries', () => roleActions.paySalaries(ctx, safe));
    }
    // 7) İstihbarat: rütbe + kasa
    await safe(ctx, 'intel-votes', () => intelActions.resolveIntelVotes(ctx, safe));
    await safe(ctx, 'intel-ranks', () => recomputeIntelRanks(ctx));
    await safe(ctx, 'intel-pending-votes', () => intelActions.startIntelPendingVotes(ctx));
    await safe(ctx, 'intel-kasa', () => snapshotKasa(ctx, ctx.ref.intelState()));
    await safe(ctx, 'intel-prestige-snapshot', () => snapshotIntelPrestige(ctx));
    await safe(ctx, 'intel-roster', () => core.refreshIntelRoster(ctx));
    // v108 — bekleyen başvurular: Başkan/Şef yoksa ya da 12 saatte yanıt
    // gelmediyse otomatik onay (gün içinde de her turda — bkz. runClock)
    await safe(ctx, 'intel-apps', () => intelActions.settleIntelApplications(ctx, safe));
    await safe(ctx, 'intel-roster-after-apps', () => core.refreshIntelRoster(ctx));

    // 8) bugünün başlangıçları
    await safe(ctx, 'trade-war', () => createTradeWar(ctx, dayKey));
    // v86: o gün aktif/kabul edilmiş biatlar Pazar savaşı ekranında baştan görünsün
    await safe(ctx, 'trade-war-biat', async () => {
      const ws = await ctx.ref.war(`trade_${dayKey}`).get();
      if (!ws.exists || ws.data().status !== 'active') return;
      await ws.ref.update(biatWarPatch(ws.data(), await readBiatLinks(ctx)));
    });
    await safe(ctx, 'trucks-depart', () => departTrucks(ctx));

    const clean = !(ctx.errors && ctx.errors.length);
    // v137: aynı gün 3 denemede de bir adım hata verdiyse gün yine de kapanır (hatalar
    // kayıtta kalır) — tek bir bozuk adım yüzünden bütün çete dünyası (kalkışlar,
    // duyurular, saldırılar) durmasın. Geçici hatalar ilk denemelerde düzelir.
    const attempts = clean ? 0 : Number((await ctx.ref.tick(dayKey).get()).data()?.attempts || 0);
    const ok = clean || attempts >= TICK_MAX_FAILED_ATTEMPTS;
    await ctx.ref.tick(dayKey).set(
      { status: clean ? 'done' : ok ? 'done_with_errors' : 'failed', leaseUntil: 0, finishedAtMs: Date.now(), errors: ctx.errors || [], prev },
      { merge: true }
    );
    if (!clean) console.error('gang tick hatalı', worldId, dayKey, `deneme ${attempts}`, JSON.stringify(ctx.errors));
    if (ok) {
      await db.runTransaction(async (tx) => {
        const w = await tx.get(ctx.ref.world());
        if ((w.data()?.lastTickDateKey || '') < dayKey) tx.set(ctx.ref.world(), { lastTickDateKey: dayKey }, { merge: true });
      });
    }
    ctx.logs.push({ gang: 'tick_done', world: worldId, dayKey, ok, errors: ctx.errors?.length || 0 });
    core.flushLogs(ctx);
    return { dayKey, ok, errors: ctx.errors || [] };
  }

  // ---------------------------------------------------------------------------
  // Dağılmış çete temizliği (idempotent; parça parça)
  // ---------------------------------------------------------------------------
  async function cleanupGang(ctx, gangId) {
    const gangSnap = await ctx.ref.gang(gangId).get();
    const gang = gangSnap.data();
    if (!gang || gang.status !== 'disbanded' || gang.cleanupDone) return { skipped: true };
    const takedown = gang.dissolvedReason === 'intel_takedown';
    // üyeler
    const members = await ctx.ref.members(gangId).get();
    for (const m of members.docs) {
      await safe(ctx, `cleanup-member:${m.id}`, () =>
        db.runTransaction(async (tx) => {
          const ms = await core.readMembership(tx, ctx, m.id);
          const mem = await tx.get(m.ref);
          if (!mem.exists) return;
          tx.delete(m.ref);
          if (ms.gangId === gangId) {
            tx.set(ctx.ref.membership(m.id), { gangId: null, gangRank: null, gangJoinedAtMs: null, ...(ms.intelDecisionGangId === gangId ? { intelDecisionGangId: null, intelDecisionDeadline: null } : {}) }, { merge: true });
          }
          notify(tx, ctx, m.id, takedown ? `🚓 Çeteniz (${gang.name}) polis tarafından çökertildi ve dağıtıldı.` : `🏚️ ${gang.name} çetesi dağıldı.`, 'dissolved');
        })
      );
    }
    // açık dağıtım havuzları → önce kasaya iade (sonra kasa işlemine girer)
    const dists = await ctx.ref.distributions().where('orgId', '==', gangId).get();
    for (const d of dists.docs) {
      if (d.data().status !== 'open') continue;
      await safe(ctx, `cleanup-dist:${d.id}`, async () => {
        await d.ref.update({ expiresAtMs: Math.min(d.data().expiresAtMs, ctx.now) });
        await treasury.expireDistribution(ctx, d.id, { refundToDisbanded: true });
      });
    }
    // kasa → İstihbarata teslim edildiyse DEVLET kasasına (v108), değilse yakılır
    await safe(ctx, `cleanup-kasa:${gangId}`, () =>
      db.runTransaction(async (tx) => {
        const [s, intelK] = await Promise.all([tx.get(ctx.ref.gangState(gangId)), takedown ? core.readIntelKasa(tx, ctx) : null]);
        const kasa = Number(s.data()?.kasa || 0);
        if (!s.exists || kasa <= 0) return;
        tx.update(ctx.ref.gangState(gangId), { kasa: 0 });
        if (takedown && intelK?.exists) {
          const { credited, burned } = core.creditIntel(tx, ctx, intelK, kasa, { type: 'gang_takedown_to_intel', refId: gangId, from: { kind: 'gang', id: gangId } });
          core.announceIntel(tx, ctx, '💰', `${gang.name} çetesinin kasasına (${kasa.toLocaleString('tr-TR')}) el konuldu — ${credited.toLocaleString('tr-TR')} altın devlet kasasına geçti${burned > 0 ? `, ${burned.toLocaleString('tr-TR')} yandı` : ''}.`);
        } else {
          ledger(tx, ctx, { type: 'gang_dissolved_burn', amount: kasa, from: { kind: 'gang', id: gangId }, to: { kind: 'burn' }, refId: gangId, actorId: 'system' });
        }
      })
    );
    await safe(ctx, `cleanup-depot:${gangId}`, () => ctx.ref.depot(gangId).set({ items: {}, capacity: 0, usedUnits: 0, reservedUnits: 0 }));
    // boştaki tırlar hurda (yoldakiler varışta kaybolur); bekleyen siparişler iptal
    const trucks = await ctx.ref.trucks().where('gangId', '==', gangId).get();
    for (const t of trucks.docs) {
      if (t.data().status !== 'idle') continue;
      await safe(ctx, `cleanup-truck:${t.id}`, () =>
        db.runTransaction(async (tx) => {
          const tr = (await tx.get(t.ref)).data();
          if (tr?.status !== 'idle') return;
          tx.update(t.ref, { status: 'retired' });
          tx.delete(ctx.ref.truckCode(tr.code));
        })
      );
    }
    const listings = await ctx.ref.listings().where('gangId', '==', gangId).get();
    for (const l of listings.docs) {
      if (l.data().status !== 'open') continue;
      await safe(ctx, `cleanup-listing:${l.id}`, () => l.ref.update({ status: 'cancelled', cancelReason: 'gang_gone' }));
    }
    const orders = await ctx.ref.orders().where('gangId', '==', gangId).get();
    for (const o of orders.docs) {
      if (o.data().status !== 'pending') continue;
      await safe(ctx, `cleanup-order:${o.id}`, () => o.ref.update({ status: 'cancelled', cancelReason: 'gang_gone' }));
    }
    // ticaret yolları
    for (const p of gang.routeProducts || []) {
      await safe(ctx, `cleanup-route:${p}`, () =>
        db.runTransaction(async (tx) => {
          const r = (await tx.get(ctx.ref.route(p))).data();
          if (r?.holderId !== gangId) return;
          tx.update(ctx.ref.route(p), { holderType: null, holderId: null, holderName: null, holderLogo: null, dailyOrderLimit: 0 });
        })
      );
    }
    // ittifaklar
    const als = await ctx.ref.alliances().where('gangIds', 'array-contains', gangId).get();
    for (const a of als.docs) {
      if (['ended', 'declined', 'cancelled'].includes(a.data().status)) continue;
      if (a.data().kind === 'biat') {
        // v84: biat da biter; karşı çetedeki işaret kaldırılır
        await safe(ctx, `cleanup-biat:${a.id}`, () =>
          db.runTransaction(async (tx) => {
            const cur = (await tx.get(a.ref)).data();
            if (!cur || ['ended', 'declined', 'cancelled'].includes(cur.status)) return;
            await finishBiat(tx, ctx, a.ref, cur, 'ended', { endedReason: 'dissolved' });
          })
        );
        continue;
      }
      await safe(ctx, `cleanup-alliance:${a.id}`, () => a.ref.update({ status: 'ended', endedAtMs: ctx.now, endedReason: 'dissolved' }));
    }
    // bekleyen bahis teklifleri (başlamış olanlar tick'te karşı tarafa yazılır)
    const bets = await ctx.ref.wars().where('gangIds', 'array-contains', gangId).get();
    for (const b of bets.docs) {
      const w = b.data();
      if (w.type !== 'bet' || !['offered', 'accepted'].includes(w.status)) continue;
      await safe(ctx, `cleanup-bet:${b.id}`, () =>
        db.runTransaction(async (tx) => {
          const cur = (await tx.get(b.ref)).data();
          if (!['offered', 'accepted'].includes(cur?.status)) return;
          const other = cur.gangIds.find((g) => g !== gangId);
          const otherAlive = (await tx.get(ctx.ref.gang(other))).data()?.status === 'active';
          const stake = await core.readBetStake(tx, ctx, b.id, cur);
          const otherPaid = cur.status === 'accepted' || cur.proposerGangId === other;
          if (otherPaid && otherAlive) {
            tx.update(ctx.ref.gangState(other), { kasa: FV.increment(stake) });
            ledger(tx, ctx, { type: 'bet_refund', amount: stake, from: { kind: 'escrow', id: b.id }, to: { kind: 'gang', id: other }, refId: b.id, actorId: 'system' });
          }
          const ownPaid = cur.status === 'accepted' || cur.proposerGangId === gangId;
          if (ownPaid) ledger(tx, ctx, { type: 'bet_refund_burn', amount: stake, from: { kind: 'escrow', id: b.id }, to: { kind: 'burn' }, refId: b.id, actorId: 'system' });
          tx.update(b.ref, { status: 'cancelled', activeGangIds: [], resolvedAtMs: ctx.now });
        })
      );
    }
    // oylamalar / talepler
    for (const coll of [ctx.ref.votes(gangId), ctx.ref.pending(gangId)]) {
      const s = await coll.get();
      const batch = db.batch();
      let n = 0;
      s.forEach((d) => {
        if (['active', 'pending'].includes(d.data().status)) {
          batch.update(d.ref, { status: 'cancelled', cancelReason: 'dissolved' });
          n += 1;
        }
      });
      if (n) await safe(ctx, `cleanup-votes:${gangId}`, () => batch.commit());
    }
    // v146 — karargah (houses/hq_{gangId}) mobilyalarıyla, çete envanteri ve pazardaki
    // çete ilanlarıyla birlikte tamamen silinir. Zümrüt de çeteyle birlikte yok olur.
    if (!ctx.isTest && core.deps.onGangDissolved) await safe(ctx, `cleanup-hq:${gangId}`, () => core.deps.onGangDissolved(gangId, ctx.worldId));
    await ctx.ref.gang(gangId).update({ cleanupDone: true, memberCount: 0, routeProducts: [] });
    ctx.logs.push({ gang: 'gang_cleanup', world: ctx.worldId, gangId, takedown });
    core.flushLogs(ctx);
    return { cleaned: true };
  }

  // ---------------------------------------------------------------------------
  // Saat — kaçırılmış günler + süpürücüler
  // ---------------------------------------------------------------------------
  async function runClock(worldId, { maxDays = MAX_CATCHUP_DAYS } = {}) {
    const world = await core.loadWorld(worldId);
    if (!world) return { skipped: 'no_world' };
    const ctx0 = core.makeCtx(worldId, world, { actorId: 'system' });
    let last = world.lastTickDateKey;
    if (!last) {
      last = ctx0.dateKey;
      await ctx0.ref.world().set({ lastTickDateKey: last, launchDateKey: world.launchDateKey || last }, { merge: true });
      world.launchDateKey = world.launchDateKey || last;
    }
    await safe(ctx0, 'public-views-v38', () => ensurePublicViewsV38(ctx0));
    await safe(ctx0, 'route-limit-v39', () => ensureRouteLimitV39(ctx0));
    await safe(ctx0, 'route-limit-v67', () => ensureRouteLimitV67(ctx0));
    await safe(ctx0, 'route-limit-v75', () => ensureRouteLimitV75(ctx0));
    await safe(ctx0, 'intel-kasa-reset-v88', () => ensureIntelKasaResetV88(ctx0));
    await safe(ctx0, 'intel-kasa-reset-v91', () => ensureIntelKasaResetV91(ctx0));
    await safe(ctx0, 'intel-kasa-closed-v108', () => ensureIntelKasaClosedV108(ctx0));
    await safe(ctx0, 'intel-records-v108', () => ensureIntelRecordsV108(ctx0));
    await safe(ctx0, 'sunday-power-own-v111', () => ensureSundayPowerOwnV111(ctx0));
    await safe(ctx0, 'route-saturday-v136', () => ensureRouteSaturdayV136(ctx0));
    const results = [];
    let n = 0;
    while (last < ctx0.dateKey && n < maxDays) {
      const next = addDays(last, 1);
      if (!ctx0.isTest && ctx0.now < midnightMsOf(next) + LIVE_GRACE_MS) break;
      const r = await runDailyTick(worldId, world, next);
      results.push(r);
      if (!r.ok) break; // başarısız gün tekrar denenecek; sonraki güne geçme
      last = next;
      n += 1;
    }
    // v67: tır kalkışları + saldırı duyuruları (her tırın kendi saati) + bahisli savaş başlangıç/bitişleri
    if (last >= ctx0.dateKey) {
      // v86.1: Pazar savaşındaki biat bağları her saat turunda (5 dk) yenilenir —
      // yayından önce kabul edilmiş ya da başka yoldan değişmiş biatlar da hemen birleşir
      // v130 maliyet: onarım saatte bir (tüm biatlar + tüm çeteler okunuyordu, 5 dk'da bir)
      const hourTurn = ctx0.isTest || new Date(core.deps.realNow ? core.deps.realNow() : Date.now()).getUTCMinutes() < 5;
      if (hourTurn) await safe(ctx0, 'biat-repair', () => repairBiatFlags(ctx0));
      await safe(ctx0, 'trade-biat', () => warActions.refreshTradeBiat(ctx0));
      await safe(ctx0, 'depart-orders', () => departOrders(ctx0));
      await safe(ctx0, 'announce-attacks', () => announceAttacks(ctx0));
      await safe(ctx0, 'bets-live', () => processBets(ctx0));
    }
    // v108: 12 saatte yanıtlanmayan (ya da Başkan/Şef olmayan) İstihbarat başvuruları otomatik onaylanır
    if (last >= ctx0.dateKey) {
      const apps = await safe(ctx0, 'intel-apps-live', () => intelActions.settleIntelApplications(ctx0, safe));
      if (apps?.accepted) await safe(ctx0, 'intel-roster-live', () => core.refreshIntelRoster(ctx0));
    }
    // v103: 7 günü dolan ucuz malzeme ilan partileri oyuna satılır (bkz. actions/market.js)
    if (marketActions?.settleDepotAutoSales) await safe(ctx0, 'market-autosale', () => marketActions.settleDepotAutoSales(ctx0));
    // süresi dolan dağıtımlar
    const dists = await ctx0.ref.distributions().where('openUntilMs', '<=', ctx0.now).limit(200).get();
    for (const d of dists.docs) await safe(ctx0, `dist:${d.id}`, () => treasury.expireDistribution(ctx0, d.id));
    // savaş göstergesi uzlaştırma — gösterge sadece best-effort artırıldığı
    // için nadiren sapabilir; okuma maliyeti için saatte bir (ilk 5 dk) ya da
    // test dünyasında her çalışmada yapılır. Sonuçlar HER ZAMAN shard'lardan.
    const reconcileNow = ctx0.isTest || new Date(core.deps.realNow ? core.deps.realNow() : Date.now()).getUTCMinutes() < 5;
    const active = reconcileNow ? await ctx0.ref.wars().where('status', '==', 'active').limit(60).get() : { docs: [] };
    for (const w of active.docs) {
      await safe(ctx0, `reconcile:${w.id}`, async () => {
        const sh = await warActions.sumShards(ctx0, w.id);
        // v86: Pazar savaşında biat edenin gücü biat edilene katılır (ekran = sonuç)
        const links = w.data().type === 'trade' ? await readBiatLinks(ctx0) : null;
        const { totals, via } = links ? foldBiatTotals(sh.totals, sh.via, links) : sh;
        const disp = w.data().display || {};
        const differs = Object.keys({ ...totals, ...disp }).some((k) => (totals[k] || 0) !== (disp[k] || 0));
        const bd = w.data().biatDisplay || {};
        const biatDiffers = Object.keys({ ...via, ...bd }).some((k) => (via[k] || 0) !== (bd[k] || 0));
        const linksDiffer = links && JSON.stringify(links) !== JSON.stringify(w.data().biatLinks || {});
        if (differs || biatDiffers || linksDiffer) await w.ref.update({ display: totals, ...(biatDiffers ? { biatDisplay: via } : {}), ...(links ? biatWarPatch(w.data(), links) : {}) });
      });
    }
    // v157.4: tek seferlik — 2 yeni çete + 6 karargahın sahipleri (güce göre)
    if (!ctx0.isTest && !hqSlotsDone.has(ctx0.worldId)) await safe(ctx0, 'hq-slots-v1574', () => ensureHqSlots(ctx0));
    // v157.9: kıdemli kadrosu (seniors) olmayan çeteler bir kez doldurulur (sonra 00:00 / üyelik değişince güncellenir)
    if (!ctx0.isTest && !seniorsDone.has(ctx0.worldId)) {
      await safe(ctx0, 'seniors-v1579', async () => {
        const gs = await ctx0.ref.gangs().where('status', '==', 'active').limit(30).get();
        for (const g of gs.docs) if (!Array.isArray(g.data().seniors)) await core.refreshGangRoster(ctx0, g.id);
        seniorsDone.add(ctx0.worldId);
      });
    }
    // v157.9: tek seferlik — v157.4'te kurulan "Kara Kartallar" → "Kara Şahinler"
    if (!ctx0.isTest && !renameDone.has(ctx0.worldId)) await safe(ctx0, 'rename-v1579', () => renameKaraSahinler(ctx0));
    // dağılmış çeteler
    const dis = await ctx0.ref.gangs().where('status', '==', 'disbanded').where('cleanupDone', '==', false).limit(20).get();
    for (const g of dis.docs) await safe(ctx0, `cleanup:${g.id}`, () => cleanupGang(ctx0, g.id));
    core.flushLogs(ctx0);
    return { ticks: results, errors: ctx0.errors || [] };
  }

  // ---------------------------------------------------------------------------
  // v157.4 — KARARGAHLAR HARİTADA: hurdalıktaki 6 hangar çetelere ait. Tek seferlik (idempotent):
  //   • 2 yeni çete (üyesiz, Baba koltuğu boş) kurulur
  //   • mevcut çeteler son Pazar gücüne göre sıralanır: en güçlü 2 → girişteki hangarlar (0, 3),
  //     sonraki 2 → ortadakiler (1, 4); yeni 2 çete → en uzaktakiler (2, 5)
  //   gangs/{id}.hqSlot (0–5) — istemci hangarı buradan bulur. Bayrak: meta/hqSlots.
  // ---------------------------------------------------------------------------
  // v157.9 — karargah atamasıyla kurulan "Kara Kartallar" çetesinin adı "Kara Şahinler" olur (tek seferlik).
  // Sadece meta/hqSlots'ta kayıtlı (oyunun kurduğu) çete değişir; ad dizini (gangNames) de taşınır.
  async function renameKaraSahinler(ctx) {
    const OLD = 'Kara Kartallar';
    const NEW = 'Kara Şahinler';
    const metaRef = ctx.ref.world().collection('meta').doc('rename1579');
    const slotsRef = ctx.ref.world().collection('meta').doc('hqSlots');
    const res = await db.runTransaction(async (tx) => {
      const [meta, slotsMeta] = await Promise.all([tx.get(metaRef), tx.get(slotsRef)]);
      if (meta.exists && meta.data()?.done) return { skipped: true };
      if (!slotsMeta.exists || !slotsMeta.data()?.done) return { waiting: true }; // atama henüz yapılmadı (yeni ad zaten kullanılacak)
      const ids = Object.keys(slotsMeta.data().slots || {});
      const snaps = ids.length ? await Promise.all(ids.map((id) => tx.get(ctx.ref.gang(id)))) : [];
      const target = snaps.find((g) => g.exists && g.data()?.name === OLD);
      if (!target) {
        tx.set(metaRef, { done: true, atMs: ctx.now, renamed: null });
        return { renamed: null };
      }
      const newKey = core.nameKeyOf(NEW);
      const oldKey = target.data().nameKey || core.nameKeyOf(OLD);
      const taken = await tx.get(ctx.ref.gangName(newKey));
      if (taken.exists && taken.data()?.gangId !== target.id) {
        tx.set(metaRef, { done: true, atMs: ctx.now, renamed: null, reason: 'name-taken' });
        return { renamed: null, reason: 'name-taken' };
      }
      const oldIdx = await tx.get(ctx.ref.gangName(oldKey));
      if (oldIdx.exists && oldIdx.data()?.gangId === target.id) tx.delete(ctx.ref.gangName(oldKey));
      tx.set(ctx.ref.gangName(newKey), { gangId: target.id });
      tx.update(target.ref, { name: NEW, nameKey: newKey });
      tx.set(metaRef, { done: true, atMs: ctx.now, renamed: target.id });
      return { renamed: target.id };
    });
    if (!res?.waiting) renameDone.add(ctx.worldId);
    if (res && !res.skipped && !res.waiting) ctx.logs.push({ gang: 'rename_v1579', world: ctx.worldId, ...res });
    return res;
  }

  async function ensureHqSlots(ctx) {
    const metaRef = ctx.ref.world().collection('meta').doc('hqSlots');
    const res = await db.runTransaction(async (tx) => {
      const meta = await tx.get(metaRef);
      if (meta.exists && meta.data()?.done) return { skipped: true };
      const gs = await tx.get(ctx.ref.gangs().where('status', '==', 'active').limit(30));
      const NEW = [
        { name: 'Kara Şahinler', logo: { emoji: '🦅', color: '#ffd23f', bg: '#231c05' }, note: 'Gökyüzü bizim, şehir de bizim olacak.' }, // v157.9: eski adı Kara Kartallar
        { name: 'Gece Kurtları', logo: { emoji: '🐺', color: '#19e8ff', bg: '#06222b' }, note: 'Gece çökünce sokaklar bizim.' },
      ];
      const nameSnaps = await Promise.all(NEW.map((n) => tx.get(ctx.ref.gangName(core.nameKeyOf(n.name)))));
      const existing = gs.docs.map((d) => ({ id: d.id, ...d.data() })).filter((g) => !NEW.some((n) => n.name === g.name));
      existing.sort((a, b) => Number(b.lastSundayPower || 0) - Number(a.lastSundayPower || 0) || Number(b.memberCount || 0) - Number(a.memberCount || 0) || Number(a.createdAtMs || 0) - Number(b.createdAtMs || 0));
      const slots = {};
      const ORDER = [0, 3, 1, 4];
      existing.slice(0, 4).forEach((g, i) => {
        slots[g.id] = ORDER[i];
        tx.update(ctx.ref.gang(g.id), { hqSlot: ORDER[i] });
      });
      const unplaced = existing.slice(4).map((g) => g.id);
      NEW.forEach((n, i) => {
        const slot = [2, 5][i];
        // aynı adla zaten kurulmuşsa (yarım kalmış önceki deneme) sadece yer ata
        const prev = gs.docs.find((d) => d.data()?.name === n.name);
        if (prev) {
          slots[prev.id] = slot;
          tx.update(prev.ref, { hqSlot: slot });
          return;
        }
        if (nameSnaps[i].exists) return; // ad başka (kapalı) bir çetede — dokunma
        const ref = ctx.ref.gangs().doc();
        const nameKey = core.nameKeyOf(n.name);
        tx.set(ref, { name: n.name, nameKey, logo: n.logo, note: n.note, status: 'active', memberCount: 0, babaId: null, babaName: null, babaVacantSinceMs: ctx.now, routeProducts: [], createdAtMs: ctx.now, hqSlot: slot });
        tx.set(ctx.ref.gangState(ref.id), { kasa: 0, kasaAtMidnight: 0, midnightDateKey: ctx.dateKey, distributableLeft: 0, orderSpent: { dateKey: null, byProduct: {} } });
        tx.set(ctx.ref.depot(ref.id), { items: {}, capacity: 0, usedUnits: 0, reservedUnits: 0 });
        tx.set(ctx.ref.gangName(nameKey), { gangId: ref.id });
        slots[ref.id] = slot;
      });
      tx.set(metaRef, { done: true, atMs: ctx.now, slots, unplaced });
      return { slots, unplaced };
    });
    hqSlotsDone.add(ctx.worldId);
    if (!res?.skipped) ctx.logs.push({ gang: 'hq_slots', world: ctx.worldId, ...res });
    return res;
  }

  return { runClock, runDailyTick, cleanupGang, ensureHqSlots, renameKaraSahinler, resolveTruckTrip, productForSunday, dateKeyOf, processBets, resolveVoteEarly, safe, ensureSundayPowerOwnV111, ensureRouteSaturdayV136 };
}
