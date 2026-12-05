// v243 — MEKÂNIN İÇİNDEYKEN DOKUNUŞ: duvarın arkasına / cephenin yanına / köşeye dokunuş avatarı dışarı yürütmez;
// sadece odanın içi ve kapının tam önü sayılır. Kural (venueTap.js) gerçek dünyadaki bütün mekânlarda denenir.
// Çalıştır: node --test tests/city/v243-venue-tap.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { installFakeDom } from './_fakeDom.mjs';

register('./_extLoader.mjs', import.meta.url);
installFakeDom();
const THREE = await import('three');
const OW = await import('../../src/components/City/world/outerWorld.js');
const { venueTapTarget, inDoorStrip, roomHW, roomHD, ROOM_MARGIN } = await import('../../src/components/City/venueTap.js');

const W = OW.prepareCityWorldSync({ mobile: true, lazy: false });
const venues = W.venues.filter((v) => !v.ml);
const at = (v, lx, lz) => OW.fromRoom(v, lx, lz);

test('her mekânın kapısı oda yerelinde +z duvarında, x = doorX (kuralın dayanağı)', () => {
  assert.ok(venues.length > 10);
  for (const v of venues) {
    v.root.updateWorldMatrix(true, false);
    const p = v.root.localToWorld(new THREE.Vector3(v.door.x, 0, v.door.z));
    const l = OW.toRoom(v, p.x, p.z);
    assert.ok(Math.abs(l.x - (v.doorX ?? 0)) < 0.6, `${v.type}: kapı x ${l.x}`);
    assert.ok(l.z > roomHD(v) - 0.5 && l.z < roomHD(v) + 3, `${v.type}: kapı z ${l.z}`);
    assert.ok(inDoorStrip(v, l.x, l.z), `${v.type}: kapı noktası şeritte değil`);
  }
});

test('silahçı: duvarın arkası, yan cephe, köşe, uzak yer → yok sayılır', () => {
  const v = W.venues.find((q) => q.type === 'silah');
  assert.ok(v, 'silahçı mekânı yok');
  const hw = roomHW(v);
  const hd = roomHD(v);
  const dx = v.doorX ?? 0;
  const ignored = [
    [0, -hd - 1], // arka duvarın hemen arkası
    [0, -hd - 6], // arka duvarın çok arkası
    [-hw - 0.2, 0], // sol duvarın hemen dışı (eski kuralda +0,3 pay → "içeride" sayılıyordu)
    [hw + 3, -2], // sağ yan
    [-hw - 1, hd + 1], // ön köşe
    [dx + 3.2, hd + 1.5], // cephenin önü ama kapının 3 m yanı (eski kuralda kapının 4 m çevresi → yürüyordu)
    [dx - 3.5, hd + 0.5],
    [dx, hd + 9], // kapının karşısı ama çok uzak (karşı kaldırım)
  ];
  for (const [lx, lz] of ignored) {
    const p = at(v, lx, lz);
    assert.equal(venueTapTarget(v, p.x, p.z), null, `(${lx}, ${lz}) yok sayılmalıydı`);
  }
});

test('silahçı: odanın içi → oda içinde kalan hedef; kapının önü → dışarı çıkılır', () => {
  const v = W.venues.find((q) => q.type === 'silah');
  const hw = roomHW(v);
  const hd = roomHD(v);
  const dx = v.doorX ?? 0;
  for (const [lx, lz] of [[0, 0], [hw - 0.05, -hd + 0.05], [-hw + 0.1, hd - 0.1], [3, -2]]) {
    const p = at(v, lx, lz);
    const t = venueTapTarget(v, p.x, p.z);
    assert.ok(t && t.stay === v, `(${lx}, ${lz}) içeride sayılmalıydı`);
    const l = OW.toRoom(v, t.x, t.z);
    assert.ok(Math.abs(l.x) <= hw - ROOM_MARGIN + 1e-6 && Math.abs(l.z) <= hd - ROOM_MARGIN + 1e-6, 'hedef duvardan içeri çekilmeli');
  }
  for (const [lx, lz] of [[dx, hd + 1], [dx + 1.5, hd + 3], [dx - 1, hd + 4.5]]) {
    const p = at(v, lx, lz);
    const t = venueTapTarget(v, p.x, p.z);
    assert.ok(t && t.stay === null, `kapının önü (${lx}, ${lz}) yürünmeli`);
  }
});

test('bütün mekânlar: dışarıda kabul edilen her nokta kapı şeridinde', () => {
  for (const v of venues) {
    const hw = roomHW(v);
    const hd = roomHD(v);
    for (let lx = -hw - 8; lx <= hw + 8; lx += 0.7) {
      for (let lz = -hd - 8; lz <= hd + 8; lz += 0.7) {
        const p = at(v, lx, lz);
        const t = venueTapTarget(v, p.x, p.z);
        const inside = Math.abs(lx) < hw && Math.abs(lz) < hd;
        if (inside) {
          assert.ok(t && t.stay === v, `${v.type} (${lx}, ${lz}) içeride`);
        } else if (t) {
          assert.ok(Math.abs(lx - (v.doorX ?? 0)) < 2 && lz > hd - 0.3, `${v.type}: (${lx.toFixed(1)}, ${lz.toFixed(1)}) kapı önü değil ama kabul edildi`);
        }
      }
    }
  }
});
