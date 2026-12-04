// v242 — araba taklası / ters kalma ve yerden kalkma (saf fizik)
import test from 'node:test';
import assert from 'node:assert/strict';
import { startTip, stepFlipGround, stepFlipAir, landFlip, flipLift, isOver, wrapA } from '../../src/components/City/carFlip.js';
import { getUpPlan, getUpPose } from '../../src/components/City/getUp.js';

const V = { halfW: 0.95, len: 4.4, flipH: 1.5 };
const run = (c, secs, steer = 0) => {
  let rest = null;
  for (let t = 0; t < secs && rest === null; t += 1 / 30) rest = stepFlipGround(c, V, 1 / 30, steer);
  return rest;
};

test('yavaş devrilme tekerleklerine geri döner', () => {
  const c = { fr: 0 };
  startTip(c, 1.2);
  assert.equal(run(c, 10), 0);
  assert.equal(c.fr, 0);
  assert.equal(isOver(c), false);
});

test('hızlı yuvarlanma bir yüzüne yerleşir (yan ya da tavan), dönüş durur', () => {
  for (const w of [5, 7, 9, -8]) {
    const c = { fr: 0 };
    startTip(c, w);
    const r = run(c, 20);
    assert.notEqual(r, null, `w=${w} durmadı`);
    const q = Math.abs(r) / (Math.PI / 2);
    assert.ok(Math.abs(q - Math.round(q)) < 1e-6, `yüz değil: ${r}`);
    assert.equal(c.frv, 0);
  }
});

test('tavanda duran araba direksiyonla döndürülür', () => {
  const c = { fr: Math.PI, frv: 0 };
  assert.equal(isOver(c), true);
  let t = 0;
  while (t < 15 && isOver(c)) {
    const steer = Math.abs(wrapA(c.fr)) > 0.6 && Math.abs(c.frv || 0) < 3 ? 1 : 0;
    stepFlipGround(c, V, 1 / 30, steer);
    t += 1 / 30;
  }
  assert.equal(isOver(c), false, `hâlâ ters: ${c.fr}`);
});

test('tavanına düşen öne takla yuvarlanmaya çevrilir (yön π döner)', () => {
  const c = { fr: 0, fp: 3.0, fpv: 2, frv: 0 };
  const r = landFlip(c, 6);
  assert.equal(r.yawFlip, true);
  assert.ok(Math.abs(Math.abs(c.fr) - Math.PI) < 0.01);
  assert.equal(c.fp, 0);
});

test('havada dönüş sürer', () => {
  const c = { fr: 0, frv: 4 };
  for (let i = 0; i < 15; i++) stepFlipAir(c, 1 / 30);
  assert.ok(c.fr > 1.8);
  assert.equal(c.tum, true);
});

test('ters dururken gövde tavanının üstünde (yükseklik kadar kalkar)', () => {
  assert.ok(Math.abs(flipLift(V, 0, Math.PI) - V.flipH) < 1e-6);
  assert.ok(Math.abs(flipLift(V, 0, Math.PI / 2) - V.halfW * 0.95) < 1e-6);
  assert.equal(flipLift(V, 0, 0), 0);
});

test('kalkış: yüzüstü / sırtüstü sırası, sonunda ayakta', () => {
  const prone = getUpPlan([1, 0, 0], [0, -1, 0]);
  assert.equal(prone.prone, true);
  assert.ok(Math.abs(prone.yaw - Math.PI / 2) < 1e-6); // baş +x yönünde → +x'e dönük kalkar
  const sup = getUpPlan([1, 0, 0], [0, 1, 0]);
  assert.equal(sup.prone, false);
  assert.ok(Math.abs(Math.abs(sup.yaw) - Math.PI / 2) < 1e-6);
  for (const plan of [prone, sup]) {
    const a = getUpPose(plan, 0, 0.63);
    const z = getUpPose(plan, plan.dur, 0.63);
    assert.ok(a.h < 0.2);
    assert.ok(Math.abs(z.h - 0.63) < 1e-6);
    assert.ok(Math.abs(z.pitch) < 1e-6);
    assert.ok(z.k < 1e-6);
    // ara karelerde sıçrama yok
    let prev = a;
    for (let t = 0.02; t <= plan.dur; t += 0.02) {
      const p = getUpPose(plan, t, 0.63);
      assert.ok(Math.abs(p.h - prev.h) < 0.08 && Math.abs(p.pitch - prev.pitch) < 0.2, `sıçrama t=${t}`);
      prev = p;
    }
  }
});
