// v232 — uzak şehir silüeti: bina kutusundan doğru yükseklikte, kapalı bir blok çıkmalı;
// ince direkler / yollar sütun olmamalı; gizleme dokusu çalışmalı.
// Çalıştır: node --test tests/city/far-proxy.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createFarProxy } from '../../src/components/City/farProxy.js';

function baked(geo, x, y, z) {
  geo.translate(x, y, z);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#d8c8a8' }));
  m.updateMatrixWorld(true);
  return m;
}
function build(meshes) {
  const p = createFarProxy([{ items: [], meshes, cx: 16, cz: 16, half: 16, fine: 4, flat: true }]);
  let n = 0;
  while (!p.step(50) && n++ < 1000);
  return p;
}

test('bina: doğru yükseklikte blok', () => {
  const p = build([baked(new THREE.BoxGeometry(20, 30, 16), 16, 15, 16), baked(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), 16, 0.05, 16)]);
  const g = p.mesh.geometry;
  g.computeBoundingBox();
  assert.ok(p.stats().tris > 0);
  assert.ok(Math.abs(g.boundingBox.max.y - 30) < 0.5, `tepe ${g.boundingBox.max.y}`);
  assert.ok(g.boundingBox.max.x - g.boundingBox.min.x <= 24 && g.boundingBox.max.x - g.boundingBox.min.x >= 16, 'genişlik binaya yakın');
  // üst yüz tek düzlem (küp küp değil): bütün tepe köşeleri aynı yükseklikte
  const pos = g.attributes.position.array;
  const tops = new Set();
  for (let i = 1; i < pos.length; i += 3) if (pos[i] > 5) tops.add(pos[i].toFixed(2));
  assert.equal(tops.size, 1, 'tek tepe yüksekliği');
  assert.equal(g.attributes.aGrp.array.every((v) => v === 0), true);
  p.dispose();
});

test('direk ve yol: sütun yok', () => {
  const p = build([baked(new THREE.CylinderGeometry(0.1, 0.1, 7, 8), 10, 3.5, 10), baked(new THREE.BoxGeometry(30, 0.1, 6), 16, 0.05, 16)]);
  assert.equal(p.stats().tris, 0);
  p.dispose();
});

test('gizleme bayrağı', () => {
  const p = build([baked(new THREE.BoxGeometry(10, 12, 10), 16, 6, 16)]);
  p.setHidden(0, true);
  p.setHidden(0, false);
  assert.ok(p.mesh.material);
  p.dispose();
});
