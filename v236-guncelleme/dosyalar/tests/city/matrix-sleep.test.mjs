// v233 — uyuyan nesneler: görüntü (dünya matrisleri) uykusuz hesapla birebir aynı kalmalı
// Çalıştır: node --test tests/city/matrix-sleep.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createMatrixSleep } from '../../src/components/City/matrixSleep.js';

function world() {
  const scene = new THREE.Scene();
  const city = new THREE.Group();
  scene.add(city);
  const blds = [];
  for (let i = 0; i < 50; i++) {
    const b = new THREE.Group();
    b.position.set(i * 10, 0, 0);
    b.rotation.y = i * 0.1;
    for (let k = 0; k < 4; k++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
      m.position.set(k, k * 2, 0);
      b.add(m);
    }
    city.add(b);
    blds.push(b);
  }
  const door = blds[3].children[1];
  const car = new THREE.Group();
  car.position.set(5, 0, 5);
  const wheel = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
  wheel.position.set(1, 0, 0);
  car.add(wheel);
  scene.add(car);
  return { scene, blds, door, car, wheel };
}
function worlds(scene) {
  const out = [];
  scene.traverse((o) => out.push(...o.matrixWorld.elements));
  return out;
}
const close = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-9);

test('uyku: aynı matrisler, uyuyan nesne kıpırdayınca aynı karede uyanır, çocuk eklenince görünür', () => {
  const A = world();
  const B = world();
  let t = 0;
  const sl = createMatrixSleep(B.scene, { stillMs: 100, nearR: 1e9, now: () => t });
  const frame = (fn) => {
    fn(A);
    fn(B);
    A.scene.updateMatrixWorld();
    sl.tick(0, 0);
    B.scene.updateMatrixWorld();
    assert.ok(close(worlds(A.scene), worlds(B.scene)), 'dünya matrisleri aynı');
  };
  B.scene.updateMatrixWorld();
  sl.scan();
  for (let f = 0; f < 20; f++) {
    t += 16;
    frame(() => {});
  }
  t += 200;
  frame(() => {});
  sl.prune();
  const s = sl.stats();
  assert.ok(s.asleep > 200, `uyuyan ${s.asleep}`);
  assert.ok(s.pruned > 0, 'budanan grup var');
  // kapı açılıyor (uyuyan, budanmış grubun içinde)
  for (let f = 0; f < 10; f++) {
    t += 16;
    frame((w) => (w.door.rotation.y += 0.1));
  }
  // araba hareket ediyor, tekerlek (uyumuş) arabayla gelmeli
  t += 500;
  frame(() => {});
  sl.prune();
  for (let f = 0; f < 10; f++) {
    t += 16;
    frame((w) => (w.car.position.x += 0.5));
  }
  // budanmış binaya sonradan eşya eklenir
  t += 500;
  frame(() => {});
  sl.prune();
  frame((w) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    m.position.set(0, 3, 1);
    w.blds[7].add(m);
  });
  // elle yazılan matris (matrixAutoUpdate=false olan)
  frame((w) => {
    const o = w.blds[9].children[0];
    o.matrixAutoUpdate = false;
    o.updateMatrix();
  });
  sl.scan();
  t += 500;
  frame(() => {});
  sl.prune();
  frame((w) => {
    const o = w.blds[9].children[0];
    o.matrix.makeTranslation(9, 9, 9);
    o.matrixWorldNeedsUpdate = true;
  });
  // grup sahneden çıkar / geri girer
  frame((w) => w.blds[11].removeFromParent());
  for (let f = 0; f < 3; f++) frame(() => {});
  frame((w) => w.scene.children[0].add(w.blds[11]));
  frame((w) => (w.blds[11].position.y = 5));
});

test('kapatma: her şey eski hâline döner', () => {
  const B = world();
  let t = 0;
  const sl = createMatrixSleep(B.scene, { stillMs: 10, nearR: 1e9, now: () => t });
  B.scene.updateMatrixWorld();
  sl.scan();
  t += 100;
  sl.tick(0, 0);
  sl.prune();
  sl.dispose();
  let pr = 0;
  let off = 0;
  B.scene.traverse((o) => {
    if (Object.prototype.hasOwnProperty.call(o, 'updateMatrixWorld')) pr += 1;
    if (!o.matrixAutoUpdate) off += 1;
  });
  assert.equal(pr, 0);
  assert.equal(off, 0);
});
