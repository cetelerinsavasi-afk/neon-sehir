// v238 — iyimser katman + tek sıra: basış sırası korunur, hata katmanı geri alır, sunucu değeri gelince katman düşer
import test from 'node:test';
import assert from 'node:assert/strict';
import { optimistic, serial, overlayView, overlayBase } from '../../src/lib/optimistic.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('işlemler basış sırasıyla sunucuya gider (şüphe düşür → riskli sat)', async () => {
  const log = [];
  const a = optimistic([{ key: 'u/1', add: { suspicion: -5 }, min: { suspicion: 0 } }], async () => {
    await wait(30);
    log.push('pray');
  });
  const b = serial(async () => {
    log.push('risky');
  });
  await Promise.all([a, b]);
  assert.deepEqual(log, ['pray', 'risky']);
});

test('katman hemen görünür, alt sınır uygulanır', () => {
  overlayBase('u/2', { suspicion: 3, gold: 100 });
  optimistic([{ key: 'u/2', add: { suspicion: -5 }, min: { suspicion: 0 } }, { key: 'u/2', add: { gold: 50 } }], () => wait(5));
  const v = overlayView('u/2', { suspicion: 3, gold: 100 });
  assert.equal(v.suspicion, 0);
  assert.equal(v.gold, 150);
});

test('sunucu hata verirse katman geri alınır, sıra devam eder', async () => {
  overlayBase('u/3', { gold: 10 });
  const p = optimistic([{ key: 'u/3', add: { gold: 5 } }], async () => {
    throw new Error('red');
  });
  assert.equal(overlayView('u/3', { gold: 10 }).gold, 15);
  await assert.rejects(p);
  assert.equal(overlayView('u/3', { gold: 10 }).gold, 10);
  let ran = false;
  await serial(async () => (ran = true));
  assert.ok(ran);
});

test('beklenen değer belgeye gelince katman düşer (çift sayılmaz)', async () => {
  overlayBase('u/4', { gold: 10 });
  await optimistic([{ key: 'u/4', add: { gold: 5 } }], async () => {});
  overlayBase('u/4', { gold: 15 });
  assert.equal(overlayView('u/4', { gold: 15 }).gold, 15);
});
