// v226 — şehir arkada beklerken (karargah / ev / işletme üstte) çevre dinlemesi bırakılır, dönünce yeniden başlar.
// Sahte RTDB ile, gerçek Firebase'e bağlanmadan. Çalıştır: node --test tests/city/city-net-away.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadCityNet } from './_rtdbStub.mjs';

const FILE = fileURLToPath(new URL('../../src/components/City/cityNet.js', import.meta.url));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('örtülünce 3 sn sonra dinleme bırakılır, oyuncular kalkar; dönünce geri gelir', async () => {
  const { createCityNet, cellOf, fake } = await loadCityNet(FILE);
  fake.data.set('city/u/a', { n: 'A', a: '{}' });
  const shown = new Set();
  const net = createCityNet({ uid: 'me', name: 'Ben', avatar: {}, onPlayer: (id) => shown.add(id), onPlayerGone: (id) => shown.delete(id), onCar: () => {}, onCarGone: () => {} });
  net.tick({ x: 1, z: 1, p: 'w' }, null);
  await wait(30);
  await fake.set({ path: `city/p/${cellOf(1, 1)}/a` }, { x: 2, z: 2, p: 'w', t: fake.serverTimestamp() });
  await wait(150);
  assert.ok(shown.has('a'), 'yakındaki oyuncu görünür');

  // örtüldü (karargah): 3 sn sonra dinleme bırakılır, ~3,5 sn sonra oyuncu kalkar
  net.setAway(true, true);
  await wait(3200);
  const cbs0 = fake.stats.cbs;
  await fake.set({ path: `city/p/${cellOf(1, 1)}/a` }, { x: 3, z: 3, p: 'w', t: fake.serverTimestamp() });
  await wait(100);
  assert.equal(fake.stats.cbs, cbs0, 'örtülüyken çevre güncellemesi inmez');
  await wait(5200);
  assert.ok(!shown.has('a'), 'örtülüyken oyuncu şehirden kalkar (belleği bırakılır)');

  // dönüş: yeniden abone olunur, oyuncu geri gelir
  net.setAway(false, false);
  await wait(200);
  assert.ok(shown.has('a'), 'dönünce çevredeki oyuncu geri gelir');
  net.stop();
});

test('sadece "görünmez" (hikâye sahnesi) iken dinleme sürer', async () => {
  const { createCityNet, cellOf, fake } = await loadCityNet(FILE);
  fake.data.set('city/u/b', { n: 'B', a: '{}' });
  const shown = new Set();
  const net = createCityNet({ uid: 'me', name: 'Ben', avatar: {}, onPlayer: (id) => shown.add(id), onPlayerGone: (id) => shown.delete(id), onCar: () => {}, onCarGone: () => {} });
  net.tick({ x: 1, z: 1, p: 'w' }, null);
  await wait(30);
  net.setAway(true, false);
  await wait(3300);
  await fake.set({ path: `city/p/${cellOf(1, 1)}/b` }, { x: 2, z: 2, p: 'w', t: fake.serverTimestamp() });
  await wait(150);
  assert.ok(shown.has('b'));
  net.stop();
});
