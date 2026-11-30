// v234 — uzak şehir görünümü: binanın KENDİ modelinden (kutuya çevrilmeden); küçük parçalar ve yer
// seviyesindeki küçük döşemeler atılır, büyük yüzeyler (saha) kalır; uzak görünüm için hazır sade model alınır.
// Çalıştır: node --test tests/city/far-proxy.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createFarProxy } from '../../src/components/City/farProxy.js';

function baked(geo, x, y, z, mat = new THREE.MeshStandardMaterial({ color: '#d8c8a8' })) {
  geo.translate(x, y, z);
  const m = new THREE.Mesh(geo, mat);
  m.updateMatrixWorld(true);
  return m;
}
function build(meshes) {
  const p = createFarProxy([{ items: [], meshes, cx: 16, cz: 16, half: 16 }]);
  let n = 0;
  while (!p.step(50) && n++ < 1000);
  return p;
}
const allPos = (p) => {
  const out = [];
  p.mesh?.traverse((o) => o.isMesh && out.push(...o.geometry.attributes.position.array));
  return out;
};

test('bina kendi şekliyle: köşeler gerçek modelin köşeleri', () => {
  const box = baked(new THREE.BoxGeometry(20, 30, 16), 16, 15, 16);
  const p = build([box]);
  const pos = allPos(p);
  assert.ok(pos.length > 0);
  // her köşe gerçek kutunun bir köşesi (kutu: x 6..26, y 0..30, z 8..24)
  for (let i = 0; i < pos.length; i += 3) {
    assert.ok([6, 26].includes(Math.round(pos[i])), `x ${pos[i]}`);
    assert.ok([0, 30].includes(Math.round(pos[i + 1])), `y ${pos[i + 1]}`);
    assert.ok([8, 24].includes(Math.round(pos[i + 2])), `z ${pos[i + 2]}`);
  }
  // alt yüz (aşağı bakan) atılır: 6 yüz − taban = 5 yüz = 10 üçgen
  assert.equal(p.stats().tris, 10);
  p.dispose();
});

test('ince direk, küçük döşeme atılır; büyük saha kalır (zeminin 10 cm üstünde)', () => {
  const pole = baked(new THREE.CylinderGeometry(0.1, 0.1, 7, 8), 10, 3.5, 10);
  const tile = baked(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), 20, 0.05, 20);
  const pitch = baked(new THREE.PlaneGeometry(30, 20).rotateX(-Math.PI / 2), 16, 0.05, 16);
  const p = build([pole, tile, pitch]);
  assert.equal(p.stats().tris, 2, 'sadece sahanın iki üçgeni');
  const pos = allPos(p);
  for (let i = 1; i < pos.length; i += 3) assert.ok(Math.abs(pos[i] - 0.15) < 1e-5);
  p.dispose();
});

test('cam / parlama atılır; uzak görünüm için hazır sade model (farKeep) küçük de olsa alınır', () => {
  const glass = baked(new THREE.BoxGeometry(10, 10, 10), 16, 5, 16, new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.3 }));
  const glow = baked(new THREE.BoxGeometry(10, 10, 10), 16, 5, 16, new THREE.MeshBasicMaterial({ color: '#f0f', blending: THREE.AdditiveBlending }));
  const seats = baked(new THREE.BoxGeometry(0.4, 0.4, 0.4), 16, 3, 16);
  seats.userData.farKeep = true;
  const detail = baked(new THREE.BoxGeometry(0.4, 0.4, 0.4), 18, 3, 16);
  detail.userData.farSkip = true;
  const p = build([glass, glow, seats, detail]);
  assert.equal(p.stats().tris, 10, 'sadece sade koltuk kutusu (taban hariç)');
  p.setHidden(0, true);
  assert.equal(p.mesh.children[0].visible, false, 'gerçeği çizilen parça hiç çizilmez');
  p.setHidden(0, false);
  assert.equal(p.mesh.children[0].visible, true);
  p.dispose();
});
