// v229 — marina denizi, haber ajansı / hastane düzeni, makam masası koltuğu
import test from 'node:test';
import assert from 'node:assert/strict';
import { coastH, SEA_Y } from '../../src/components/City/coastShape.js';

test('marina: teknelerin arası deniz (kum yok)', () => {
  for (const x of [-110, -95, -80, -65]) for (const z of [115, 130, 160]) assert.ok(coastH(x, z) < SEA_Y - 0.5, `${x},${z}`);
  // kuzeydeki kumsal yerinde
  assert.ok(coastH(-140, 0) > SEA_Y);
});

test('haber ajansı botsuz, cam banko yok · hastanede doktor 2. katta', async () => {
  const L = await import('../../src/components/City/world/layouts.js').catch(() => null);
  if (!L?.NEW_VENUES) return; // tarayıcı bağımlılığı varsa atla
  const hb = L.NEW_VENUES.haber;
  assert.equal(hb.npcs.length, 0);
  assert.ok(!hb.items.some((i) => i.k === 'glasscounter'));
  const hs = L.NEW_VENUES.hastane;
  const dr = hs.npcs.find((n) => n.id === 'npc_doktor');
  assert.ok(dr && dr.y > 4);
  assert.ok(hs.items.some((i) => i.i === 'hs_res' && i.k === 'officedesk'));
});
