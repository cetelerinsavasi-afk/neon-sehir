// =============================================================================
// venue.js — v77 İşletmeler Faz 3: Cafe / Bar menüsü + İnternet Kafe
// =============================================================================
// shopAction üzerinden çağrılır (ayrı fonksiyon yayını gerekmez).
//
// CAFE / BAR
//   - Menü = mekândaki (satın alınmış) dolapların verdiği yiyecek/içecekler
//     (HOUSE_TAKEABLES). Ne kadar farklı mobilya, o kadar geniş menü.
//   - Fiyat: varsayılan 100, en az 10, en fazla 1.000 (houses.bizPrices.menu).
//   - Müşteri menüden dokununca anında alır; ürün eldeki ürün olur (2 dk,
//     ısmarlanabilir) — oyundaki etkisi aynı, yeni etki yok. Normalde ücretsiz
//     olan yiyecek/içecek işletmede ÜCRETLİ (houses.take müşteriye kapalı).
//   - Bir oyuncu bir mekânda günde en fazla 10.000 altınlık alışveriş yapar
//     (bizSpend/{houseId}_{uid}_{gün}).
//
// İNTERNET KAFE
//   - Sahip tüm cihazlar için tek dakika ücreti belirler (50–500, varsayılan 100).
//   - Cihaza oturup başlatınca ilk 60 sn ödenir; ödenen süre oyuncu + mekân
//     çiftine bağlı krediye dönüşür ve gerçek zamanda akar (netSessions/
//     {houseId}_{uid}). Cihaz değiştirmek / çıkıp gelmek yeniden ödetmez.
//   - Süre bitince oyuncu bir cihazda oturuyorsa (istemci netTick) yeni 60 sn
//     çekilir; oturmuyorsa çekilmez. Fiyat değişirse ödenmiş kredi eski fiyatla
//     biter, yeni fiyat sonraki dakikada geçerli olur. Altın yetmezse oturum biter.
//   - Kapasite: İnternet Kafe İstasyonu ve Konsol & TV 2 kişi, Oyuncu
//     Bilgisayarı ve Atari Makinesi 1 kişi.
//   - Kredi sürerken mekânın gerekli mobilyaları kaldırılamaz (bizLockUntilMs).
// =============================================================================

import { cafeDevicePrice } from './stream.js';
import { MENU_PRICES, NET_MINUTE_PRICE, V196_GONE_TEXT, GAME_VENUE_HOUSES, RESTORAN_MENU, GAME_STUDIOS, GAME_STUDIO_BIZ, gameStudioOf } from './v196Shared.js';
import { HOUSE_TAKEABLES, HOUSE_PRODUCTS } from './houseCatalogData.js';
import { midnightDayKey } from './businessCatalogData.js';
import { bizTax } from './tax.js';
import { goldTag } from './moneyLog.js';
import { CINEMA_PRICE, STUDIO_MINUTE, STUDIO_DEVICE_CAP } from './homeOfficeData.js';
import { activeOfficeKeys, officeMinuteOf, isMinuteKey } from './officeData.js';
// v135 — ofis dakika mobilyalarının (mikser · haber masası · tuval) para kaydı etiketi
const MINUTE_TAG = { mixer: 'studyo', newsdesk: 'haberStudyo', easel: 'resimAtolye' };

// v93: sinema (home ofis) da menülü mekân — içecek dolabı / patlamış mısır ücretli.
// Garson sadece cafe/bar'da.
// v196: oyunun mekânı mı (oyuncu mekânı kalmadı)
export const isGameHouse = (h) => Boolean(h && (h.ownerUid === '__game__' || h.bizGame));
// v198: v196 kişisel ev (houses/home_{uid}) — şehrin içinde; housePresence kaydı yok, sahibinin stüdyosu serbest
export const isOwnHome = (h, uid) => Boolean(h && h.kind === 'home' && uid && h.ownerUid === uid);
export const MENU_TYPES = ['cafe', 'bar', 'sinema'];
export const WAITER_TYPES = ['cafe', 'bar'];
export const MENU_PRICE = { def: 100, min: 10, max: 1000 };
export const menuBand = (type) => (type === 'sinema' ? CINEMA_PRICE : MENU_PRICE);
export const MENU_DAILY_LIMIT = 0; // v196: sınır yok (0 = sınırsız)
// v141 — Şüphe › Kafe & Bar (2000 altın harcayınca -10 şüphe). v154: KALDIRILDI;
// sabitler eski testler / ekranlar derlensin diye duruyor, hiçbir yerde kullanılmıyor.
export const CAFE_CALM_TYPES = ['cafe', 'bar'];
export const CAFE_CALM_AT = 2000;
export const CAFE_CALM_SUSPICION = 10;
export const WEAPON_PRODUCTS = ['tabanca', 'tufek', 'pompali', 'altinTabanca'];
export const isMenuProduct = (k) => Boolean(HOUSE_PRODUCTS[k]) && !WEAPON_PRODUCTS.includes(k);
// Mekândaki satın alınmış eşyalardan menü (ürün → onu veren eşya anahtarları)
export function menuOf(items) {
  const out = {};
  (items || []).forEach((it) => {
    if (it?.p !== 1) return;
    (HOUSE_TAKEABLES[it.k] || []).forEach((prod) => {
      if (!isMenuProduct(prod)) return;
      (out[prod] = out[prod] || []).push(it.k);
    });
  });
  return out;
}
export function menuPriceOf(h, product) {
  const band = menuBand(h?.biz?.type);
  const v = Number(h?.bizPrices?.menu?.[product]);
  return Number.isInteger(v) && v >= band.min && v <= band.max ? v : band.def;
}

export const NET_MINUTE = { def: 100, min: 50, max: 200 }; // v93: tavan 500 → 200
export const NET_SLOT_MS = 60_000;
export const NET_DEVICE_CAP = { pcstation: 2, console: 2, pc: 1, arcade: 1 };
export const NET_SEEN_MS = 45_000; // cihazda oturan sayılmak için son nabız
// v93: müzik stüdyosu da dakika ücretli (mikser konsolu, tek kişi)
export const NET_TYPES = ['internet', 'studyo'];
export const minuteBand = (type) => (type === 'studyo' ? STUDIO_MINUTE : NET_MINUTE);
export const deviceCapOf = (type, key) => (type === 'studyo' ? STUDIO_DEVICE_CAP[key] : NET_DEVICE_CAP[key]) || 0;
export function netPriceOf(h) {
  if (isGameHouse(h)) return NET_MINUTE_PRICE.play; // v196: oyunun internet kafesi
  const band = minuteBand(h?.biz?.type);
  const v = Number(h?.bizPrices?.minute);
  // v93: eski (yeni tavanın üstündeki) fiyatlar aralığa çekilir
  return Number.isInteger(v) && v > 0 ? Math.min(band.max, Math.max(band.min, v)) : band.def;
}

const HELD_MS = 120_000;
// v92 — garson: sipariş başına süre ve maaş oranı (100 altın → 10 vergi, 10 maaş, 80 sahibe)
export const WAITER_ORDER_MS = 20_000;
export const WAITER_GRACE_MS = 1_500; // ağ gecikmesi payı
export const WAITER_SALARY_RATE = 0.1;
export const waiterSalary = (price) => Math.max(0, Math.round((Number(price) || 0) * WAITER_SALARY_RATE));
const PRESENCE_ACTIVE_MS = 2 * 60 * 1000;
export const NET_LOCK_PAD_MS = 5 * 60 * 1000;

export function createVenue({ db, FieldValue, HttpsError, splitIncomeForDebt, business, office = null, now = () => Date.now(), rtdb = null, isBlockedBy = null }) {
  const fail = (code, msg) => {
    throw new HttpsError(code, msg);
  };
  const houseRef = (id) => db.collection('houses').doc(id);
  const userRef = (uid) => db.collection('users').doc(uid);
  const isId = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(v);

  async function txHouse(tx, houseId, types) {
    if (!isId(houseId)) fail('invalid-argument', 'Geçersiz mekân.');
    const s = await tx.get(houseRef(houseId));
    if (!s.exists) fail('not-found', 'Mekân bulunamadı.');
    const h = s.data();
    if (!h.biz?.type || !types.includes(h.biz.type)) fail('failed-precondition', 'biz-closed');
    // v196: oyuncu mekânı kalmadı — sadece oyunun mekânları
    if (!isGameHouse(h)) fail('failed-precondition', V196_GONE_TEXT);
    return h;
  }
  async function txPresence(tx, uid, houseId) {
    const ref = db.collection('housePresence').doc(uid);
    const p = await tx.get(ref);
    const d = p.exists ? p.data() : null;
    if (!d || d.houseId !== houseId) return null;
    const at = d.updatedAt?.toMillis?.() ?? Number(d.updatedAt || 0);
    if (at && now() - at > PRESENCE_ACTIVE_MS) return null;
    return ref;
  }
  function payOwnerTx(tx, ownerSnap, ownerUid, amount, tag = 'isletme') {
    const { goldDelta, debtDelta } = splitIncomeForDebt(ownerSnap.data()?.debtToState, amount);
    tx.update(userRef(ownerUid), { gold: FieldValue.increment(goldDelta), debtToState: FieldValue.increment(debtDelta), goldTag: goldTag(tag) });
  }

  // ---- CAFE / BAR ------------------------------------------------------------------------
  async function menuPrices(uid, p) {
    const houseId = String(p.houseId || '');
    const input = p.prices && typeof p.prices === 'object' ? p.prices : {};
    let result = null;
    await db.runTransaction(async (tx) => {
      const h = await txHouse(tx, houseId, MENU_TYPES);
      if (h.ownerUid !== uid) fail('permission-denied', 'Bu mekân senin değil.');
      const out = { ...(h.bizPrices?.menu || {}) };
      const band = menuBand(h.biz.type);
      for (const [k, v] of Object.entries(input)) {
        if (!isMenuProduct(k)) fail('invalid-argument', 'Geçersiz ürün.');
        const n = Number(v);
        if (!Number.isInteger(n) || n < band.min || n > band.max) fail('invalid-argument', `price-band:${k}`);
        out[k] = n;
      }
      tx.update(houseRef(houseId), { 'bizPrices.menu': out, bizPricesAtMs: now() });
      result = { ok: true, menu: out };
    });
    return result;
  }

  async function menuBuy(uid, p) {
    const houseId = String(p.houseId || '');
    const product = String(p.product || '');
    if (!isMenuProduct(product)) fail('invalid-argument', 'Geçersiz ürün.');
    let result = null;
    await db.runTransaction(async (tx) => {
      const h = await txHouse(tx, houseId, MENU_TYPES);
      // v196: oyunun cafe / bar'ı — sabit menü (MENU_PRICES), bot garson; içeride ya da önündeki masalarda
      if (!Object.prototype.hasOwnProperty.call(MENU_PRICES, product)) fail('failed-precondition', 'not-on-menu');
      const presRef = await txPresence(tx, uid, houseId); // şehirdeki mekânda housePresence olmayabilir (yok sayılır)
      const t = now();
      const isOwner = false;
      const price = MENU_PRICES[product];
      if (!isOwner && Number(p.expect) !== price) fail('aborted', `price-changed:${price}`);
      const dayKey = midnightDayKey(t);
      const spendRef = db.collection('bizSpend').doc(`${houseId}_${uid}_${dayKey}`);
      // v92 — mekânda (içeride olan) bir garson varsa sipariş garsona gider
      // v132: oyuncu garsonluğu kaldırıldı (garson artık bot) — sipariş hep anında
      const ws = null;
      const waiter = ws?.exists ? ws.data() : null;
      const waiterHere = waiter && waiter.uid !== uid ? await txPresence(tx, waiter.uid, houseId) : null;
      // v154: Kafe & Bar şüphe düşürme kaldırıldı — harcama artık biriktirilmiyor (ek okuma yok)
      // v196: cafe / bar günlük 10.000 harcama sınırı KALKTI (sayaç da tutulmuyor: okuma + yazma ↓)
      const us = await tx.get(userRef(uid));
      const spent = 0;
      void spendRef;
      if (!isOwner) {
        if (Number(us.data()?.gold || 0) < price) fail('failed-precondition', 'gold');
        const upd = { gold: FieldValue.increment(-price), goldTag: goldTag(h.biz.type === 'sinema' ? 'sinema' : 'menu') };
        tx.update(userRef(uid), upd);
      }
      if (waiter && !waiterHere && waiter.uid !== uid) tx.delete(waiterRef(houseId)); // garson mekândan çıkmış → görev düşer
      if (!isOwner && waiterHere) {
        // ödeme alındı (emanette); ürün ve gelir dağıtımı garson teslim edince / süre dolunca
        const orderRef = db.collection('venueOrders').doc();
        const name = String(us.data()?.displayName || 'Müşteri').slice(0, 40);
        tx.set(orderRef, {
          houseId,
          ownerUid: h.ownerUid,
          customerUid: uid,
          customerName: name,
          customerAvatar: us.data()?.avatar || null,
          product,
          price,
          status: 'pending',
          waiterUid: waiter.uid,
          waiterName: waiter.name || 'Garson',
          createdAtMs: t,
          deadlineMs: t + WAITER_ORDER_MS,
        });
        result = { ok: true, queued: true, orderId: orderRef.id, deadlineMs: t + WAITER_ORDER_MS, waiterName: waiter.name || 'Garson', product, label: HOUSE_PRODUCTS[product].label, price, spent: spent + price, limit: MENU_DAILY_LIMIT };
        return;
      }
      business?.recordGameIncomeTx?.(tx, { type: h.biz.type, amount: price, kind: 'menu', customerUid: uid, products: { [product]: 1 } });
      tx.set(db.collection('heldItems').doc(uid), { itemId: product, venue: 'ev', houseId, untilMs: t + HELD_MS, boughtAtMs: t });
      if (presRef) tx.update(presRef, { holding: product });
      result = { ok: true, product, label: HOUSE_PRODUCTS[product].label, price, spent: spent + price, limit: MENU_DAILY_LIMIT, untilMs: t + HELD_MS };
    });
    return result;
  }

  // ---- v219: La Marea Restoran — { product, expect, to? } -----------------------------------------
  // Sadece masaya oturan sipariş verir (istemci); garson ürünü masaya koyar. Para yok olur (hisse / vergi yok).
  // to: ısmarlanan oyuncu (o da oturuyor ve masası boş olmalı — istemci listeler); haber RTDB kutusuyla
  // (cityBox/{to}/r) gider, Firestore'a ek yazım yok.
  async function restoranBuy(uid, p) {
    const product = String(p?.product || '');
    if (!Object.prototype.hasOwnProperty.call(RESTORAN_MENU, product) || !HOUSE_PRODUCTS[product]) fail('invalid-argument', 'Geçersiz ürün.');
    const price = RESTORAN_MENU[product];
    if (Number(p.expect) !== price) fail('aborted', `price-changed:${price}`);
    const to = p?.to == null ? null : String(p.to);
    if (to !== null && (!/^[A-Za-z0-9_-]{1,128}$/.test(to) || to === uid)) fail('invalid-argument', 'Geçersiz oyuncu.');
    if (to && !rtdb) fail('unavailable', 'Şu an yapılamıyor.');
    if (to && isBlockedBy) {
      const [a, b] = await Promise.all([isBlockedBy(uid, to), isBlockedBy(to, uid)]);
      if (a || b) fail('failed-precondition', 'Bu oyuncuya ısmarlanamıyor.');
    }
    const t = now();
    let name = '';
    await db.runTransaction(async (tx) => {
      const us = await tx.get(userRef(uid));
      if (Number(us.data()?.gold || 0) < price) fail('failed-precondition', 'gold');
      name = String(us.data()?.displayName || 'Bir oyuncu').slice(0, 40);
      tx.update(userRef(uid), { gold: FieldValue.increment(-price), goldTag: goldTag('menu') });
    });
    if (to) {
      const rt = await rtdb();
      await rt.ref(`cityBox/${to}/r`).set({ f: uid, n: name, i: product, t });
    }
    return { ok: true, product, label: HOUSE_PRODUCTS[product].label, price, to };
  }

  // ---- v92 GARSON ----------------------------------------------------------------------
  // venueWaiters/{houseId} = { uid, name, sinceMs } · venueOrders/{id} (sipariş)
  // Mekânda (içeride olan) tek garson olur. Garson çıkınca görev düşer (bir sonraki
  // siparişte / başvuruda sunucu da kontrol eder). Sipariş 20 sn içinde teslim
  // edilmezse müşteriye otomatik gelir, garson görevden alınır (hemen tekrar
  // başvurabilir) ve maaş ödenmez — sahip sadece vergi öder.
  const waiterRef = (houseId) => db.collection('venueWaiters').doc(houseId);
  const ordersQ = (houseId) => db.collection('venueOrders').where('houseId', '==', houseId).where('status', '==', 'pending').limit(50);

  // v132: oyuncular artık garsonluk yapamaz (garsonluk botlarda)
  // eslint-disable-next-line no-unused-vars
  async function waiterJoin(uid, p) {
    return fail('failed-precondition', 'waiter-closed');
  }
  async function waiterQuit(uid, p) {
    const houseId = String(p.houseId || '');
    if (!isId(houseId)) fail('invalid-argument', 'Geçersiz mekân.');
    await db.runTransaction(async (tx) => {
      const ws = await tx.get(waiterRef(houseId));
      if (ws.exists && ws.data().uid === uid) tx.delete(waiterRef(houseId));
    });
    return { ok: true };
  }

  // Ürünü müşterinin eline verir + geliri dağıtır. YAZMA (okumalar önceden).
  // served: garson teslim etti mi (maaş) · auto: süre doldu (maaş yok)
  function fulfillTx(tx, { o, orderRef, h, os, ws2, custPres, served, t }) {
    const price = Math.max(0, Math.round(Number(o.price) || 0));
    const tax = bizTax(price, h?.biz?.type); // v127: oran türüne göre
    // v92 — mekân sahibi de garson olabilir; kendine maaş almaz (gider de yazılmaz)
    const salary = served && o.waiterUid !== o.ownerUid ? waiterSalary(price) : 0;
    if (h && os?.exists) payOwnerTx(tx, os, o.ownerUid, price - tax - salary, 'isletme');
    if (salary > 0 && ws2?.exists) {
      const { goldDelta, debtDelta } = splitIncomeForDebt(ws2.data()?.debtToState, salary);
      tx.update(userRef(o.waiterUid), { gold: FieldValue.increment(goldDelta), debtToState: FieldValue.increment(debtDelta), goldTag: goldTag('garson') });
    }
    // v195: sipariş pasiflikten önce ödendi (emanet) → kullanıcı kararı: tamamlanır, para sahibine
    if (h) business?.recordIncomeTx(tx, { houseId: o.houseId, h, amount: price, kind: 'menu', customerUid: o.customerUid, products: { [o.product]: 1 }, tax, salary, allowPassive: true });
    tx.set(db.collection('heldItems').doc(o.customerUid), {
      itemId: o.product,
      venue: 'ev',
      houseId: o.houseId,
      untilMs: t + HELD_MS,
      boughtAtMs: t,
      // istemci bildirimi: garson getirdi / süre doldu, otomatik geldi
      servedAtMs: t,
      servedBy: served ? o.waiterName || 'Garson' : null,
    });
    if (custPres) tx.update(custPres, { holding: o.product });
    tx.update(orderRef, { status: served ? 'delivered' : 'auto', resolvedAtMs: t, salary });
  }

  async function orderDeliver(uid, p) {
    const orderId = String(p.orderId || '');
    if (!isId(orderId)) fail('invalid-argument', 'Geçersiz sipariş.');
    let result = null;
    await db.runTransaction(async (tx) => {
      const orderRef = db.collection('venueOrders').doc(orderId);
      const os0 = await tx.get(orderRef);
      if (!os0.exists) fail('not-found', 'Sipariş bulunamadı.');
      const o = os0.data();
      if (o.status !== 'pending') fail('failed-precondition', 'order-done');
      if (o.waiterUid !== uid) fail('permission-denied', 'Bu sipariş sana gelmedi.');
      const t = now();
      const late = t > Number(o.deadlineMs || 0) + WAITER_GRACE_MS;
      const ws = await tx.get(waiterRef(o.houseId));
      const stillWaiter = ws.exists && ws.data().uid === uid;
      const here = await txPresence(tx, uid, o.houseId);
      const hs = await tx.get(houseRef(o.houseId));
      const h = hs.exists && hs.data().biz?.type && MENU_TYPES.includes(hs.data().biz.type) ? hs.data() : null;
      const [own, wus, custPres] = await Promise.all([ownerGet(tx, o.ownerUid), tx.get(userRef(uid)), txPresence(tx, o.customerUid, o.houseId)]);
      const served = !late && stillWaiter && Boolean(here) && Boolean(h);
      // geç kaldıysa (ya da artık garson değilse) sipariş otomatik teslim edilir
      fulfillTx(tx, { o, orderRef, h, os: own, ws2: wus, custPres, served, t });
      if (!served && stillWaiter) tx.delete(waiterRef(o.houseId));
      result = served ? { ok: true, served: true, salary: o.waiterUid === o.ownerUid ? 0 : waiterSalary(o.price) } : { ok: false, late: true };
    });
    return result;
  }

  // Süresi dolmuş siparişler: müşteriye otomatik, garson görevden alınır.
  // Mekândaki herkesin istemcisi süre dolunca çağırabilir (sunucu süreyi kendi kontrol eder).
  async function orderSweep(uid, p) {
    const houseId = String(p.houseId || '');
    if (!isId(houseId)) fail('invalid-argument', 'Geçersiz mekân.');
    const t = now();
    const snap = await ordersQ(houseId).get();
    const due = snap.docs.filter((d) => t > Number(d.data().deadlineMs || 0) + WAITER_GRACE_MS);
    let n = 0;
    let fired = false;
    for (const d of due.slice(0, 20)) {
      await db.runTransaction(async (tx) => {
        const s = await tx.get(d.ref);
        if (!s.exists || s.data().status !== 'pending') return;
        const o = s.data();
        const hs = await tx.get(houseRef(o.houseId));
        const h = hs.exists && hs.data().biz?.type && MENU_TYPES.includes(hs.data().biz.type) ? hs.data() : null;
        const ws = await tx.get(waiterRef(o.houseId));
        const [own, custPres] = await Promise.all([ownerGet(tx, o.ownerUid), txPresence(tx, o.customerUid, o.houseId)]);
        fulfillTx(tx, { o, orderRef: d.ref, h, os: own, ws2: null, custPres, served: false, t });
        if (ws.exists && ws.data().uid === o.waiterUid) {
          tx.delete(waiterRef(o.houseId));
          fired = true;
        }
        n += 1;
      });
    }
    return { ok: true, resolved: n, fired };
  }

  // ---- İNTERNET KAFE -------------------------------------------------------------------------
  // v81: yayın setindeki bilgisayar (oyuncu koltuğu yanında) yayın seti ücretiyle;
  // diğer cihazlar normal dakika ücretiyle
  const devicePriceOf = (h, deviceId) => cafeDevicePrice(h, deviceId, netPriceOf(h));
  const sessRef = (houseId, uid) => db.collection('netSessions').doc(`${houseId}_${uid}`);

  async function netPrice(uid, p) {
    const houseId = String(p.houseId || '');
    const price = Number(p.price);
    await db.runTransaction(async (tx) => {
      const h = await txHouse(tx, houseId, NET_TYPES);
      const band = minuteBand(h.biz.type);
      if (!Number.isInteger(price) || price < band.min || price > band.max) fail('invalid-argument', 'price-band:minute');
      if (h.ownerUid !== uid) fail('permission-denied', 'Bu mekân senin değil.');
      tx.update(houseRef(houseId), { 'bizPrices.minute': price, bizPricesAtMs: now() });
    });
    return { ok: true, price };
  }

  // v81 — Bu kafede canlı yayındaysa oyun süresi ücretsiz (yayın setinin dakika
  // ücreti zaten ödeniyor). OKUMA — yazmalardan önce çağrılmalı.
  const STREAM_FRESH_MS = 90_000;
  async function txStreamingHere(tx, us, houseId, t) {
    const sid = us?.data()?.streamId;
    if (!sid || typeof sid !== 'string') return false;
    const ss = await tx.get(db.collection('streams').doc(sid));
    const s = ss.exists ? ss.data() : null;
    return Boolean(s && s.status === 'live' && s.houseId === houseId && t - Number(s.lastBeatMs || 0) < STREAM_FRESH_MS);
  }

  // Bir dakikalık ücreti çeker (yazmalar). Sahip (ve v81: burada yayında olan) ücret ödemez.
  function chargeMinuteTx(tx, { houseId, h, uid, os, sess, price, t, free = false }) {
    const from = Math.max(t, Number(sess?.creditUntilMs || 0));
    const creditUntilMs = from + NET_SLOT_MS;
    if (!free) {
      tx.update(userRef(uid), { gold: FieldValue.increment(-price), goldTag: goldTag('internet') });
      // v196: oyunun internet kafesi — dakika 100 (oyun) / 200 (yayın bilgisayarı), gelir mekânın paylaşımına
      business?.recordGameIncomeTx?.(tx, { type: 'internet', amount: price, kind: 'service', customerUid: uid, products: { dakika: 1 } });
    }
    // kredi sürerken gerekli mobilyalar kaldırılamaz.
    // v79 maliyet: kilit 5 dk payla uzatılır → ev belgesi her dakika değil ~5 dk'da
    // bir yazılır (her yazma içerideki herkese ve listelere okuma demekti).
    if (Number(h.bizLockUntilMs || 0) < creditUntilMs) tx.update(houseRef(houseId), { bizLockUntilMs: creditUntilMs + NET_LOCK_PAD_MS });
    return creditUntilMs;
  }

  // v100 — mikser konsolu (ofis): her evde. Sahip ücretsiz kullanır; başkaları sadece
  // sahip mikseri ücretli yaptıysa (dakika ücreti ofis kazancına, günde 10.000 sınırı).
  // v196: oyunun mekânlarının sahibi '__game__' — Firestore'da __…__ kimlikli belge okunamaz (hata = "internal").
  // Sahip belgesi gereken yerlerde oyunun mekânı için okuma yapılmaz (gelir mekân paylaşımına gider).
  const ownerGet = (tx, ownerUid) => (!ownerUid || /^__.*__$/.test(String(ownerUid)) ? Promise.resolve(null) : tx.get(userRef(ownerUid)));
  async function txNetHouse(tx, houseId, deviceId) {
    if (!isId(houseId)) fail('invalid-argument', 'Geçersiz mekân.');
    const s = await tx.get(houseRef(houseId));
    if (!s.exists) fail('not-found', 'Mekân bulunamadı.');
    const h = s.data();
    const dev = deviceId ? (h.items || []).find((it) => it.i === deviceId && it.p === 1) : null;
    const mix = isMinuteKey(dev?.k) && (dev.k !== 'mixer' || h.biz?.type !== 'studyo') && !h.venue;
    if (!mix && (!h.biz?.type || !NET_TYPES.includes(h.biz.type))) fail('failed-precondition', 'biz-closed');
    return { h, mix };
  }
  async function mixStart(tx, { uid, houseId, h, dev, deviceId, p }) {
    const isOwner = h.ownerUid === uid;
    const key = dev.k;
    const gs = gameStudioOf(h); // v228: oyunun stüdyoları (sabit dakika ücreti, herkese açık)
    if (gs && key !== gs.key) fail('invalid-argument', 'Cihaz bulunamadı.');
    if (!gs && !isOwner && !activeOfficeKeys(h).includes(key)) fail('failed-precondition', 'mixer-private');
    if (!isGameHouse(h) && !isOwnHome(h, uid) && !(await txPresence(tx, uid, houseId))) fail('failed-precondition', 'not-present');
    const t = now();
    const occ = await tx.get(db.collection('netSessions').where('houseId', '==', houseId).where('deviceId', '==', deviceId));
    const others = occ.docs.filter((d) => d.data().uid !== uid && t - Number(d.data().lastSeenMs || 0) < NET_SEEN_MS).length;
    if (others >= (STUDIO_DEVICE_CAP.mixer || 1)) fail('failed-precondition', 'device-full');
    const ref = sessRef(houseId, uid);
    const [ss, us, os] = await Promise.all([tx.get(ref), tx.get(userRef(uid)), ownerGet(tx, h.ownerUid)]);
    const sess = ss.exists ? ss.data() : null;
    let creditUntilMs = Number(sess?.creditUntilMs || 0);
    let charged = 0;
    // v135: cihaz değişince (mikser → haber masası) kalan kredi yeni cihazın fiyatıyla sayılmaz
    if (sess?.deviceKey && sess.deviceKey !== key) creditUntilMs = Math.min(creditUntilMs, t);
    const price = gs ? gs.price : isOwner ? 0 : officeMinuteOf(h, key);
    if (creditUntilMs <= t) {
      if (gs) {
        // v228: oyunun stüdyosu — altın oyundan çıkar (sahip / hisse / günlük sınır yok)
        if (Number(p.expect) !== price) fail('aborted', `price-changed:${price}`);
        if (Number(us.data()?.gold || 0) < price) fail('failed-precondition', 'gold');
        tx.update(userRef(uid), { gold: FieldValue.increment(-price), goldTag: goldTag(MINUTE_TAG[key] || 'studyo') });
        charged = price;
      } else if (!isOwner) {
        if (Number(p.expect) !== price) fail('aborted', `price-changed:${price}`);
        if (Number(us.data()?.gold || 0) < price) fail('failed-precondition', 'gold');
        const c = await office.chargeMinuteTx(tx, { houseId, h, uid, us, os, price, t, tag: MINUTE_TAG[key] });
        if (c.limit) fail('failed-precondition', `office-limit:${c.spent}`);
        charged = price;
      }
      creditUntilMs = Math.max(t, creditUntilMs) + NET_SLOT_MS;
    }
    tx.set(ref, { houseId, uid, deviceId, deviceKey: dev.k, creditUntilMs, lastPrice: charged ? price : Number(sess?.lastPrice || price), lastSeenMs: t, updatedAtMs: t });
    return { ok: true, creditUntilMs, charged, price };
  }

  async function netStart(uid, p) {
    const houseId = String(p.houseId || '');
    const deviceId = String(p.itemId || '');
    let result = null;
    await db.runTransaction(async (tx) => {
      const { h, mix } = await txNetHouse(tx, houseId, deviceId);
      const dev = (h.items || []).find((it) => it.i === deviceId && it.p === 1);
      if (mix) {
        result = await mixStart(tx, { uid, houseId, h, dev, deviceId, p });
        return;
      }
      const cap = dev ? deviceCapOf(h.biz.type, dev.k) : 0;
      if (!cap) fail('invalid-argument', 'Cihaz bulunamadı.');
      if (!isGameHouse(h) && !(await txPresence(tx, uid, houseId))) fail('failed-precondition', 'not-present');
      const t = now();
      const occ = await tx.get(db.collection('netSessions').where('houseId', '==', houseId).where('deviceId', '==', deviceId));
      const others = occ.docs.filter((d) => d.data().uid !== uid && t - Number(d.data().lastSeenMs || 0) < NET_SEEN_MS).length;
      if (others >= cap) fail('failed-precondition', 'device-full');
      const ref = sessRef(houseId, uid);
      const [ss, us, os] = await Promise.all([tx.get(ref), tx.get(userRef(uid)), ownerGet(tx, h.ownerUid)]);
      const sess = ss.exists ? ss.data() : null;
      const streaming = h.ownerUid !== uid && h.biz.type === 'internet' && (await txStreamingHere(tx, us, houseId, t));
      const isOwner = h.ownerUid === uid || streaming;
      let creditUntilMs = Number(sess?.creditUntilMs || 0);
      let charged = 0;
      const price = devicePriceOf(h, deviceId);
      if (creditUntilMs <= t) {
        // yeni dakika: istemcinin gördüğü fiyatla onay
        if (!isOwner) {
          if (Number(p.expect) !== price) fail('aborted', `price-changed:${price}`);
          if (Number(us.data()?.gold || 0) < price) fail('failed-precondition', 'gold');
        }
        creditUntilMs = chargeMinuteTx(tx, { houseId, h, uid, us, os, sess, price, t, free: streaming });
        charged = isOwner ? 0 : price;
      }
      tx.set(ref, { houseId, uid, deviceId, deviceKey: dev.k, creditUntilMs, lastPrice: charged ? price : Number(sess?.lastPrice || price), lastSeenMs: t, updatedAtMs: t });
      result = { ok: true, creditUntilMs, charged, price };
    });
    return result;
  }

  // Oturan oyuncunun nabzı: kredi bitmek üzereyse yeni dakikayı (güncel fiyatla) çeker
  async function netTick(uid, p) {
    const houseId = String(p.houseId || '');
    let result = null;
    await db.runTransaction(async (tx) => {
      const ref = sessRef(houseId, uid);
      const ss = await tx.get(ref);
      const sess = ss.exists ? ss.data() : null;
      if (!sess?.deviceId) {
        result = { ok: true, stopped: 'none' };
        return;
      }
      const { h, mix } = await txNetHouse(tx, houseId, sess.deviceId);
      const t = now();
      const present = isGameHouse(h) || (mix && isOwnHome(h, uid)) ? true : await txPresence(tx, uid, houseId); // v198: şehirdeki kendi evinin mikseri (evde housePresence yok) // v196: oyunun kafesi şehirde (housePresence yok)
      if (!present) {
        tx.update(ref, { deviceId: null, updatedAtMs: t });
        result = { ok: true, stopped: 'left', creditUntilMs: Number(sess.creditUntilMs || 0) };
        return;
      }
      if (mix) {
        // v100 — ofis mikseri: sahip ücretsiz; mikser kapatıldıysa / sınır dolduysa biter
        const isOwner = h.ownerUid === uid;
        const key = sess.deviceKey || 'mixer';
        let creditUntilMs = Number(sess.creditUntilMs || 0);
        let charged = 0;
        const gs = gameStudioOf(h); // v228
        const price = gs ? gs.price : isOwner ? 0 : officeMinuteOf(h, key);
        if (creditUntilMs - t <= 3000) {
          if (gs) {
            const us = await tx.get(userRef(uid));
            if (Number(us.data()?.gold || 0) < price) {
              tx.update(ref, { deviceId: null, lastSeenMs: t, updatedAtMs: t });
              result = { ok: true, stopped: 'gold', creditUntilMs };
              return;
            }
            tx.update(userRef(uid), { gold: FieldValue.increment(-price), goldTag: goldTag(MINUTE_TAG[key] || 'studyo') });
            charged = price;
          } else if (!isOwner) {
            const [us, os] = await Promise.all([tx.get(userRef(uid)), ownerGet(tx, h.ownerUid)]);
            const stop = (why) => {
              tx.update(ref, { deviceId: null, lastSeenMs: t, updatedAtMs: t });
              result = { ok: true, stopped: why, creditUntilMs };
            };
            if (!activeOfficeKeys(h).includes(key)) return stop('closed');
            if (Number(us.data()?.gold || 0) < price) return stop('gold');
            const c = await office.chargeMinuteTx(tx, { houseId, h, uid, us, os, price, t, tag: MINUTE_TAG[key] });
            if (c.limit) return stop('limit');
            charged = price;
          }
          creditUntilMs = Math.max(t, creditUntilMs) + NET_SLOT_MS;
        }
        tx.update(ref, { creditUntilMs, lastSeenMs: t, updatedAtMs: t, ...(charged ? { lastPrice: price } : {}) });
        result = { ok: true, creditUntilMs, charged, price };
        return;
      }
      const [us, os] = await Promise.all([tx.get(userRef(uid)), ownerGet(tx, h.ownerUid)]);
      let creditUntilMs = Number(sess.creditUntilMs || 0);
      let charged = 0;
      const price = devicePriceOf(h, sess.deviceId);
      if (creditUntilMs - t <= 3000) {
        const streaming = h.ownerUid !== uid && h.biz.type === 'internet' && (await txStreamingHere(tx, us, houseId, t));
        const isOwner = h.ownerUid === uid || streaming;
        if (!isOwner && Number(us.data()?.gold || 0) < price) {
          tx.update(ref, { deviceId: null, lastSeenMs: t, updatedAtMs: t });
          result = { ok: true, stopped: 'gold', creditUntilMs };
          return;
        }
        creditUntilMs = chargeMinuteTx(tx, { houseId, h, uid, us, os, sess, price, t, free: streaming });
        charged = isOwner ? 0 : price;
      }
      tx.update(ref, { creditUntilMs, lastSeenMs: t, updatedAtMs: t, ...(charged ? { lastPrice: price } : {}) });
      result = { ok: true, creditUntilMs, charged, price };
    });
    return result;
  }

  async function netLeave(uid, p) {
    const houseId = String(p.houseId || '');
    if (!isId(houseId)) fail('invalid-argument', 'Geçersiz mekân.');
    const ref = sessRef(houseId, uid);
    const s = await ref.get();
    if (s.exists) await ref.update({ deviceId: null, updatedAtMs: now() });
    return { ok: true };
  }

  // Eski oturum / harcama kayıtlarını temizler (saatlik — business rollover ile)
  async function cleanup() {
    const t = now();
    const old = await db.collection('netSessions').where('creditUntilMs', '<', t - 24 * 60 * 60 * 1000).limit(300).get();
    const today = midnightDayKey(t);
    const spend = await db.collection('bizSpend').where('dayKey', '<', today).limit(300).get();
    // v92 — sonuçlanmış eski siparişler (1 günden eski) silinir
    const doneOrders = await db.collection('venueOrders').where('createdAtMs', '<', t - 24 * 60 * 60 * 1000).limit(300).get();
    const batch = db.batch();
    old.docs.forEach((d) => batch.delete(d.ref));
    spend.docs.forEach((d) => batch.delete(d.ref));
    let orders = 0;
    const stuck = [];
    doneOrders.docs.forEach((d) => {
      if (d.data().status === 'pending') stuck.push(d.data().houseId);
      else {
        batch.delete(d.ref);
        orders += 1;
      }
    });
    if (old.size || spend.size || orders) await batch.commit();
    // kimsenin süpürmediği bekleyen siparişler (mekân boşaldıysa): müşteriye otomatik
    for (const hid of [...new Set(stuck)].slice(0, 20)) await orderSweep('__system__', { houseId: hid }).catch(() => {});
    return { sessions: old.size, spend: spend.size, orders };
  }

  // v154 — Kafe & Bar şüphe düşürme KALDIRILDI. Eski istemciler çağırırsa anlaşılır mesaj.
  async function cafeCalm() {
    fail('failed-precondition', 'Kafe & Bar şüphe düşürme kaldırıldı.');
  }

  // v196 — oyunun cafe / bar / internet kafe belgeleri (yoksa kurulur; varsa 1 okuma)
  // v228: studios → sadece stüdyo belgeleri (istemci ilk stüdyo kullanımında "bulunamadı" alırsa çağırır;
  // cafe / bar girişindeki eski çağrı fazladan okuma yapmasın)
  async function venueEnsureGame(studios = false) {
    const out = {};
    for (const [type, g] of Object.entries(studios ? {} : GAME_VENUE_HOUSES)) {
      const ref = houseRef(g.id);
      const s = await ref.get();
      if (!s.exists) {
        await ref.set({ ownerUid: '__game__', ownerName: 'Neon Şehir', ownerAvatar: null, name: g.name, privacy: 'public', items: g.items, biz: { type, openedAtMs: now() }, bizType: type, bizGame: true, createdAtMs: now() });
      } else if (type === 'internet' && JSON.stringify(s.data().items || []) !== JSON.stringify(g.items)) {
        await ref.update({ items: g.items });
      }
      out[type] = g.id;
    }
    // v228 — oyunun stüdyoları (haber ajansı · resim atölyesi · müzik stüdyosu)
    for (const [studio, g] of Object.entries(studios ? GAME_STUDIOS : {})) {
      const ref = houseRef(g.id);
      const s = await ref.get();
      if (!s.exists) {
        await ref.set({ ownerUid: '__game__', ownerName: 'Neon Şehir', ownerAvatar: null, name: g.name, privacy: 'public', items: g.items, biz: { type: GAME_STUDIO_BIZ, openedAtMs: now() }, bizType: GAME_STUDIO_BIZ, bizGame: true, studio, createdAtMs: now() });
      } else if (JSON.stringify(s.data().items || []) !== JSON.stringify(g.items) || s.data().studio !== studio) {
        await ref.update({ items: g.items, studio, name: g.name });
      }
      out[studio] = g.id;
    }
    return { ok: true, houses: out };
  }
  const ops = { cafeCalm, menuPrices, menuBuy, restoranBuy, netPrice, netStart, netTick, netLeave, waiterJoin, waiterQuit, orderDeliver, orderSweep, venueEnsureGame: (uid, p) => venueEnsureGame(Boolean(p?.studios)) };
  return { ops, cleanup, venueEnsureGame };
}
