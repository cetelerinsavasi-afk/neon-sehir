// v228 — oyunun stüdyoları (haber ajansı · resim atölyesi · müzik stüdyosu: dakika ücreti, 2 istasyon,
// Sixtagram paylaşımı) + teknoloji üssü (uçan kaykay / jetpack zümrütle).
// Çalıştır: node --test functions/scripts/v228.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeFirestore, FieldValue } from '../gang/test/fakeFirestore.js';
import { createBusiness } from '../business.js';
import { createShop } from '../shop.js';
import { createVenue } from '../venue.js';
import { createOffice } from '../office.js';
import { createStable, GADGETS } from '../stable.js';
import { buildNewsInterviewAttachment, buildPaintingAttachment, buildSongAttachment } from '../homeOffice.js';
import { GAME_STUDIOS } from '../v196Shared.js';

class HttpsError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}
const split = (debt, amount) => ({ goldDelta: amount, debtDelta: 0 });

function setup() {
  const db = new FakeFirestore({ yieldEvery: false });
  const S = (p, d) => db._store.set(p, { data: d, version: 1 });
  const G = (p) => db._store.get(p)?.data;
  const clock = { now: Date.UTC(2026, 10, 29, 9) };
  const now = () => clock.now;
  const business = createBusiness({ db, FieldValue, now });
  const office = createOffice({ db, FieldValue, HttpsError, splitIncomeForDebt: split, now });
  const venue = createVenue({ db, FieldValue, HttpsError, splitIncomeForDebt: split, business, office, now });
  const stable = createStable({ db, FieldValue, HttpsError, goldTag: (s) => s, statWrite: () => {}, newVehicleDoc: () => ({}), dayKey: () => 'd', now });
  const shop = createShop({ db, FieldValue, HttpsError, requireAuth: (r) => r.auth.uid, onCall: (fn) => fn, splitIncomeForDebt: split, business, now, extraOps: { ...venue.ops, ...office.ops, ...stable.ops } });
  S('users/ali', { displayName: 'Ali', gold: 5000, emerald: 300, avatar: { gender: 'erkek' } });
  S('users/veli', { displayName: 'Veli', gold: 1500, emerald: 50, avatar: { gender: 'erkek' } });
  S('users/can', { displayName: 'Can', gold: 900, avatar: { gender: 'erkek' } });
  const act = (uid, data) => shop.shopAction({ auth: { uid }, data });
  return { db, S, G, clock, act };
}

test('v228 stüdyo belgeleri: sadece istenince kurulur (cafe / bar girişindeki çağrı stüdyolara dokunmaz)', async () => {
  const { act, G } = setup();
  await act('ali', { op: 'venueEnsureGame' });
  assert.equal(G('houses/game_haber'), undefined);
  const r = await act('ali', { op: 'venueEnsureGame', studios: true });
  assert.equal(r.houses.haber, 'game_haber');
  assert.equal(G('houses/game_resim').studio, 'resim');
  assert.equal(G('houses/game_muzik').items.length, 2);
});

test('v228 haber ajansı: dakikası 1.000, altın oyundan çıkar, röportaj paylaşılır', async () => {
  const { act, G, clock, db } = setup();
  await act('ali', { op: 'venueEnsureGame', studios: true });
  await assert.rejects(() => act('ali', { op: 'netStart', houseId: 'game_haber', itemId: 'hb_d1', expect: 500 }), /price-changed:1000/);
  const r = await act('ali', { op: 'netStart', houseId: 'game_haber', itemId: 'hb_d1', expect: 1000 });
  assert.equal(r.charged, 1000);
  assert.equal(G('users/ali').gold, 4000);
  // aynı masa dolu (tek kişilik); yandaki masa boş
  await assert.rejects(() => act('veli', { op: 'netStart', houseId: 'game_haber', itemId: 'hb_d1', expect: 1000 }), /device-full/);
  const v = await act('veli', { op: 'netStart', houseId: 'game_haber', itemId: 'hb_d2', expect: 1000 });
  assert.equal(v.charged, 1000);
  // süre bitince yeni dakika
  clock.now += 58_000;
  const t = await act('ali', { op: 'netTick', houseId: 'game_haber' });
  assert.equal(t.charged, 1000);
  assert.equal(G('users/ali').gold, 3000);
  // altın yetmezse durur
  clock.now += 60_000;
  const t2 = await act('veli', { op: 'netTick', houseId: 'game_haber' });
  assert.equal(t2.stopped, 'gold');
  // paylaşım eki (oturum açılmış haber masası)
  const att = await buildNewsInterviewAttachment(db, 'ali', { houseId: 'game_haber', text: 'Merhaba Neon Şehir!' }, clock.now);
  assert.equal(att.type, 'interview');
  assert.equal(att.channel, 'Neon Haber Ajansı');
  const none = await buildNewsInterviewAttachment(db, 'can', { houseId: 'game_haber', text: 'x' }, clock.now);
  assert.ok(none.error);
});

test('v228 resim atölyesi + müzik stüdyosu: dakikası 200, aynı anda 2 kişi', async () => {
  const { act, G, db, clock } = setup();
  await act('ali', { op: 'venueEnsureGame', studios: true });
  assert.equal(GAME_STUDIOS.resim.price, 200);
  assert.equal(GAME_STUDIOS.muzik.price, 200);
  await act('ali', { op: 'netStart', houseId: 'game_resim', itemId: 'rs_e1', expect: 200 });
  await act('veli', { op: 'netStart', houseId: 'game_resim', itemId: 'rs_e2', expect: 200 });
  await assert.rejects(() => act('can', { op: 'netStart', houseId: 'game_resim', itemId: 'rs_e1', expect: 200 }), /device-full/);
  assert.equal(G('users/ali').gold, 4800);
  assert.equal(G('users/veli').gold, 1300);
  const sanitize = (a) => ({ drawing: { type: 'drawing', bg: 0, strokes: a.strokes || [] } });
  const p = await buildPaintingAttachment(db, 'ali', { houseId: 'game_resim', strokes: [] }, sanitize, clock.now);
  assert.equal(p.drawing.atelier, 'Neon Resim Atölyesi');
  // müzik: iki mikser
  await act('ali', { op: 'netStart', houseId: 'game_muzik', itemId: 'mz_m1', expect: 200 });
  const m2 = await act('can', { op: 'netStart', houseId: 'game_muzik', itemId: 'mz_m2', expect: 200 });
  assert.equal(m2.charged, 200);
  assert.equal(G('users/can').gold, 700);
  const song = await buildSongAttachment(db, 'can', { houseId: 'game_muzik', song: { title: 'x' } }, clock.now);
  assert.notEqual(song.error, 'Şarkılar müzik stüdyolarında yapılıyor. Stüdyoda projeni açıp oradan paylaş.');
  // yanlış cihaz (atölyede mikser kimliği) reddedilir
  await assert.rejects(() => act('ali', { op: 'netStart', houseId: 'game_resim', itemId: 'mz_m1', expect: 200 }));
});

test('v228 teknoloji üssü: uçan kaykay 99, jetpack 199 zümrüt — bir kez, süresiz', async () => {
  const { act, G } = setup();
  assert.equal(GADGETS.hover.price, 99);
  assert.equal(GADGETS.jet.price, 199);
  await assert.rejects(() => act('ali', { op: 'gadgetBuy', kind: 'hover', expect: 50 }), /price-changed:99/);
  const r = await act('ali', { op: 'gadgetBuy', kind: 'hover', expect: 99 });
  assert.equal(r.price, 99);
  assert.equal(G('users/ali').emerald, 201);
  assert.ok(G('users/ali').gadgets.hover > 0);
  await assert.rejects(() => act('ali', { op: 'gadgetBuy', kind: 'hover', expect: 99 }), /zaten/);
  await act('ali', { op: 'gadgetBuy', kind: 'jet', expect: 199 });
  assert.equal(G('users/ali').emerald, 2);
  assert.equal(G('users/ali').gold, 5000); // altına dokunulmaz
  await assert.rejects(() => act('veli', { op: 'gadgetBuy', kind: 'jet', expect: 199 }), /Yetersiz zümrüt/);
  await assert.rejects(() => act('veli', { op: 'gadgetBuy', kind: 'araba' }), /Geçersiz/);
});
