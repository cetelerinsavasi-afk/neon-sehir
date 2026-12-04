// v239 — ORGANİK ŞEHİR: hazır ızgara verisi güncel mi, meslek noktaları planla aynı mı, yol ağı bağlı mı?
import test from 'node:test';
import assert from 'node:assert/strict';
import { BAKED } from '../../src/components/City/organik/gridData.js';
import { district } from '../../src/components/City/organik/fill.js';
import * as GC from '../../src/components/City/organik/gridCore.js';
import { STOPS } from '../../src/components/City/organik/busline.js';
import { findPath } from '../../src/components/City/organik/nav.js';
import { BUS_STOPS, ROAD_SPOTS, HOSPITAL, KURYE_PICKUPS, KURYE_DROPS, LIMAN_BAY, HWY_ENTRY } from '../../functions/cityJobsData.js';
import { roadDist } from '../../functions/cityRoadDist.js';
import { naturalH } from '../../src/components/City/world/route.js';

test('hazır ızgara verisi planla aynı (yoksa: node scripts/organik-izgara.mjs)', () => {
  assert.ok(BAKED && BAKED.b64, 'gridData.js boş');
  GC.prepareLots(BAKED.fillers);
  assert.equal(BAKED.hash, GC.planHash(), 'plan değişmiş — ızgarayı yeniden üretin');
  // çözülen ızgara ile hesaplanan ızgara aynı (1 cm)
  GC.decodeGrids(new Uint8Array(Buffer.from(BAKED.b64, 'base64')));
  const dec = { G: GC.G.slice(), FA: GC.FA.slice(), FS: GC.FS.slice() };
  GC.computeGrid(GC.prepareLots().lots);
  for (const k of ['G', 'FA', 'FS']) {
    let worst = 0;
    for (let i = 0; i < dec[k].length; i += 7) worst = Math.max(worst, Math.abs(Math.max(-327, Math.min(327, GC[k][i])) - dec[k][i]));
    assert.ok(worst < 0.011, `${k} farkı ${worst}`);
  }
});

test('otobüs durakları organik hatla aynı (yoksa: node scripts/organik-isler.mjs)', () => {
  assert.equal(BUS_STOPS.length, STOPS.length);
  STOPS.forEach((s, i) => {
    assert.ok(Math.hypot(s.x - BUS_STOPS[i].x, s.z - BUS_STOPS[i].z) < 0.05, s.name);
    assert.equal(s.name, BUS_STOPS[i].name);
  });
});

test('noktalar asfaltta / kaldırımda; mesafe tablosu dolu ve yol ağı bağlı', () => {
  GC.ensureGrids(BAKED, district);
  ROAD_SPOTS.forEach((s) => assert.ok(GC.fieldA(s.x, s.z) < 0, `yol kenarı ${s.i} şeritte değil`));
  BUS_STOPS.forEach((s) => assert.ok(GC.fieldA(s.x, s.z) < 0, `durak ${s.n} şeritte değil`));
  assert.ok(GC.fieldA(HOSPITAL.x, HOSPITAL.z) < 0.5, 'hastane cebi');
  assert.ok(GC.fieldA(HWY_ENTRY.x, HWY_ENTRY.z) < 0, 'otoyol ağzı');
  assert.ok(LIMAN_BAY.z > 104, 'liman yükleme rıhtımda');
  for (const a of KURYE_PICKUPS)
    for (const b of KURYE_DROPS) {
      const d = roadDist(`k${a.i}`, `d${b.i}`);
      assert.ok(d > 0 && d < 1500, `${a.key} → ${b.key}: ${d}`);
      assert.ok(d >= Math.hypot(a.x - b.x, a.z - b.z) * 0.9, `${a.key} → ${b.key} kuş uçuşundan kısa`);
    }
  const r = findPath(-110, -124, 190, 60);
  assert.ok(Number.isFinite(r.len) && r.len > 300, 'cafe → silahçı yolu');
});

test('şehrin dışındaki arazi kenara oturur (otoyol ağzında plato)', () => {
  assert.ok(Math.abs(naturalH(206, -120) - GC.groundAt(204, -120)) < 0.8);
  assert.ok(Math.abs(naturalH(60, -188) - GC.groundAt(60, -184)) < 0.8);
});
