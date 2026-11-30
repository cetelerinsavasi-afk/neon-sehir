// v230 — cafe/bar hisselerinin kaldırılması (tek seferlik ödeme), şampiyona ödülleri, şüphe sekmesi satıcıları
import test from 'node:test';
import assert from 'node:assert/strict';
import { BORSA_CO_IDS, REMOVED_CO_IDS, removedPlanOf, removedPayout, removedSmsText, sellQuote, BORSA_UNITS as U, BORSA_Q } from '../borsa.js';
import { CHAMP_PRIZE_TIERS, championshipTimePrize, CABRIO_ACH_MIN_PRIZE } from '../championshipPrizes.js';
import { VENDOR_IDS, VENDORS } from '../vendorData.js';

test('cafe / bar borsadan çıktı, diğer mekânlar duruyor', () => {
  assert.deepEqual(REMOVED_CO_IDS, ['mk_cafe', 'mk_bar']);
  for (const id of REMOVED_CO_IDS) assert.ok(!BORSA_CO_IDS.includes(id));
  for (const id of ['seyyar', 'mk_spor', 'mk_silahci', 'mk_internet', 'hastane']) assert.ok(BORSA_CO_IDS.includes(id));
});

test('kapanış ödemesi: toplam değer / hisse sayısı — herkes hisse başı aynı, toplam havuzu aşmaz', () => {
  const market = { v: 2, distDay: '2026-11-29', co: { mk_cafe: { u: 30 * U, h: 3, A: '0' }, mk_bar: { u: 7.5 * U, h: 2, A: '0' } } };
  const plan = removedPlanOf(market);
  // havuz = herkes sırayla satsa (komisyonsuz) çıkacak tutar
  assert.equal(BigInt(plan.mk_cafe.T), BigInt(sellQuote(30 * U, 30 * U).base));
  const users = [
    { borsa: { mk_cafe: { v: 2, u: 20 * U, a: '0', pq: '0', c: 400000 } } },
    { borsa: { mk_cafe: { v: 2, u: 10 * U, a: '0', pq: '0', c: 300000 }, mk_bar: { v: 2, u: 7.5 * U, a: '0', pq: '0', c: 50000 } } },
  ];
  const pays = users.map((u) => removedPayout(u, market, plan, 0));
  const cafeTotal = pays.reduce((a, p) => a + (p.lines.find((l) => l.id === 'mk_cafe')?.pay || 0), 0);
  assert.ok(cafeTotal <= Number(plan.mk_cafe.T) && cafeTotal >= Number(plan.mk_cafe.T) - 2);
  // hisse başı eşit: 20 hisse = 2 × 10 hisse
  assert.ok(Math.abs(pays[0].lines[0].pay - 2 * pays[1].lines[0].pay) <= 1);
  // 30 satılmış hissede hisse başı ≈ 500 × 31 = 15.500
  assert.equal(pays[1].lines[0].pay, 155000);
  assert.equal(pays[1].lines[1].pay, Number(plan.mk_bar.T)); // tek bar hissedarı havuzun tamamını alır
});

test('kapanış: biriken gelir de ödenir, borç varsa gelirin yarısı borca (hisse parası değil)', () => {
  const market = { v: 2, distDay: '2026-11-29', co: { mk_cafe: { u: 10 * U, h: 1, A: '0' } } };
  const plan = removedPlanOf(market);
  const user = { borsa: { mk_cafe: { v: 2, u: 10 * U, a: '0', pq: String(8000n * BORSA_Q), c: 1 } } };
  const p = removedPayout(user, market, plan, 1_000_000);
  assert.equal(p.sale, Number(plan.mk_cafe.T));
  assert.equal(p.inc, 8000);
  assert.equal(p.toDebt, 4000);
  assert.equal(p.total, p.sale + 4000);
  assert.match(removedSmsText(p), /Elindeki 10 Cafe hissen/);
  // hissesi olmayan (sadece biriken geliri kalan) oyuncu
  const only = removedPayout({ borsa: { mk_bar: { v: 2, u: 0, a: '0', pq: String(500n * BORSA_Q), c: 0 } } }, market, plan, 0);
  assert.equal(only.total, 500);
  assert.equal(removedPayout({ borsa: {} }, market, plan, 0).total, 0);
});

test('şampiyona: en büyük 4 ödül 400.000 / 300.000 / 200.000 / 150.000, gerisi aynı', () => {
  assert.deepEqual(CHAMP_PRIZE_TIERS.slice(0, 4).map(([, p]) => p), [400000, 300000, 200000, 150000]);
  assert.equal(championshipTimePrize(24999), 400000);
  assert.equal(championshipTimePrize(25500), 300000);
  assert.equal(championshipTimePrize(29500), 75000);
  assert.equal(CABRIO_ACH_MIN_PRIZE, 300000);
});

test('şüphe sekmesi: yol kenarı satıcıları bağış listesinde yok', () => {
  const list = VENDOR_IDS.filter((id) => !VENDORS[id]?.road);
  assert.equal(list.length, 6);
  assert.ok(!list.includes('yol_satici'));
});
