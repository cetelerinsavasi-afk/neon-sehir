// v154 → v239 — motokurye noktaları organik şehrin planıyla aynı yerde mi?
import test from 'node:test';
import assert from 'node:assert/strict';
import { KURYE_DROPS, KURYE_PICKUPS } from '../../functions/cityJobsData.js';
import { ensureGrids, fieldA } from '../../src/components/City/organik/gridCore.js';
import { BAKED } from '../../src/components/City/organik/gridData.js';
import { district } from '../../src/components/City/organik/fill.js';
import { BOUNDS } from '../../src/components/City/organik/plan.js';

ensureGrids(BAKED, district);

test('teslim noktaları yolun asfaltında, alma noktaları şehir içinde', () => {
  KURYE_DROPS.forEach((d) => assert.ok(fieldA(d.x, d.z) < 0, `${d.key} asfaltta olmalı (${d.x}, ${d.z})`));
  KURYE_PICKUPS.forEach((p) => assert.ok(p.x > BOUNDS.x0 && p.x < BOUNDS.x1 && p.z > BOUNDS.z0 && p.z < BOUNDS.z1, p.key));
});
