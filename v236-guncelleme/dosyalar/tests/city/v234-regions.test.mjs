// v234 (yayın: v235) — BÖLGELER: ağır dış bölgeler sonradan kurulunca dünya, açılışta kurulmuş olmasından FARKSIZ olmalı.
// Ayrıca Kervankent'in binasız harita verisi (world/townLayout.js) buildTown() ile birebir aynı olmalı.
// Çalıştır: node --test tests/city/v234-regions.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { installFakeDom } from './_fakeDom.mjs';

register('./_extLoader.mjs', import.meta.url);
installFakeDom();
const THREE = await import('three');
const OW = await import('../../src/components/City/world/outerWorld.js');
const { buildTown } = await import('../../src/components/City/world/town.js');
const { TOWN_LAYOUT } = await import('../../src/components/City/world/townLayout.js');
const { geo: rsGeo } = await import('../../src/components/City/world/roadsideGeo.js');

const r6 = (v) => Math.round(v * 1e6) / 1e6;

test('Kervankent harita verisi buildTown ile aynı (değiştiyse: node tests/city/townLayout-uret.mjs)', () => {
  const t = buildTown();
  assert.deepEqual(t.lots.map((l) => ({ name: l.name, x0: r6(l.x0), x1: r6(l.x1), z0: r6(l.z0), z1: r6(l.z1), mx: r6(l.mx), mz: r6(l.mz), face: l.face })), TOWN_LAYOUT.lots);
  assert.deepEqual(t.pois.map((p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, typeof v === 'number' ? r6(v) : v]))), TOWN_LAYOUT.pois);
  assert.deepEqual(Object.fromEntries(Object.entries(t.bay).map(([k, v]) => [k, typeof v === 'number' ? r6(v) : v])), TOWN_LAYOUT.bay);
});

// dünyanın özeti: mekânlar, engeller, NPC tanımları, kapılar, ve bölgelerde yürüme / araç engel haritası
function sig(W) {
  const r1 = (v) => Math.round(v * 10) / 10;
  const sum = (a, f) => r1(a.reduce((x, q) => x + f(q), 0));
  const areas = rsGeo().pads.filter((q) => OW.LAZY_PADS.includes(q.key)).map((q) => ({ x: q.mx, z: q.mz, r: q.r || 60 }));
  areas.push({ x: 2231, z: -2325, r: 140 });
  let h = 0;
  let n = 0;
  for (const g of areas) {
    for (let x = g.x - g.r; x <= g.x + g.r; x += 2.3) {
      for (let z = g.z - g.r; z <= g.z + g.r; z += 2.3) {
        const m = W.modeAt(x, z);
        const a = W.outerWalkBlocked(x, z, 0.3, m) ? 1 : 0;
        const b = W.outerCarBlocked(x, z, 1, m) ? 1 : 0;
        h = (h * 31 + a * 7 + b * 13 + (n++ % 89)) % 1000000007;
      }
    }
  }
  return {
    venues: W.venues.map((v) => `${v.type}@${r1(v.wx)},${r1(v.wz)}`).sort(),
    rsSolids: [W.rsSolids.length, sum(W.rsSolids, (q) => q.x + q.z)],
    townSolids: [W.townSolids.length, sum(W.townSolids, (q) => q.x + q.z)],
    npcs: [W.npcDefs.length, sum(W.npcDefs, (q) => q.x + q.z), W.npcDefs.map((q) => q.name).sort().join('|')],
    doors: [W.doorObjs.length, sum(W.doorObjs, (q) => q.x + q.z)],
    garages: W.garages.length,
    grid: [n, h],
  };
}

test('bölgeler sonradan kurulunca dünya açılıştakiyle aynı', () => {
  const full = OW.prepareCityWorldSync({ mobile: true, lazy: false });
  const s1 = new THREE.Scene();
  OW.finishCityWorld(full, s1);
  const a = sig(full);

  const lazy = OW.prepareCityWorldSync({ mobile: true, lazy: true });
  assert.ok(lazy.regions.length >= 6, 'bölge listesi');
  assert.ok(lazy.town.stub, 'Kervankent açılışta kurulmadı');
  const s2 = new THREE.Scene();
  OW.finishCityWorld(lazy, s2);
  for (const g of lazy.regions) {
    const b = OW.buildRegion(lazy, g.key);
    assert.ok(b, g.key);
    lazy.attachRegionWorld(b);
    OW.mergeRegion(lazy, b);
  }
  assert.equal(OW.buildRegion(lazy, 'kervankent'), null, 'ikinci kez kurulmaz');
  const b = sig(lazy);
  for (const k of Object.keys(a)) {
    if (k === 'npcs') {
      // NPC kimlikleri farklı (npc_dis_<bölge>_<i>) — sayı, konum ve adlar aynı
      assert.deepEqual(b[k], a[k], k);
    } else assert.deepEqual(b[k], a[k], k);
  }
});

test('doğma noktası bölgedeyse açılışta kurulur (prebuild) ve finish sonrası prebuild yapılmaz', () => {
  const W = OW.prepareCityWorldSync({ mobile: true, lazy: true });
  assert.equal(OW.prebuildRegion(W, 'pist'), true);
  assert.equal(W.regions.find((g) => g.key === 'pist').built, true);
  OW.finishCityWorld(W, new THREE.Scene());
  assert.equal(OW.prebuildRegion(W, 'pist_giris'), false);
});
