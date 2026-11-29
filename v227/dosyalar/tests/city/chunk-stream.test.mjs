// v227 — bölge akışı: parça paketleme kayıpsız mı, karar mesafeleri tutarlı mı?
// Çalıştır: node --test tests/city/chunk-stream.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { streamSupported, packable, flatten, unflatten, packGeometry, unpackGeometry, hotRange, coldRange } from '../../src/components/City/chunkStream.js';

const attr = (array, itemSize, normalized = false) => ({ array, itemSize, normalized });
function fakeGeo() {
  const n = 5000;
  const pos = new Float32Array(n * 3).map((_, i) => Math.sin(i) * 100);
  const nor = new Int8Array(n * 3).map((_, i) => (i % 255) - 127);
  const col = new Uint16Array(n * 3).map((_, i) => (i * 37) % 65535);
  const rm = new Uint8Array(n * 2).map((_, i) => i % 256);
  const idx = new Uint32Array(n * 2).map((_, i) => i % n);
  return { attributes: { position: attr(pos, 3), normal: attr(nor, 3, true), color: attr(col, 3, true), rm: attr(rm, 2, true) }, index: { array: idx }, userData: {} };
}

test('tarayıcı API var (Node 22 / Chrome)', () => {
  assert.equal(streamSupported(), true);
});

test('düzleştir → geri kur: diziler birebir aynı, hizalı', () => {
  const g = fakeGeo();
  const { bytes, meta } = flatten(g);
  meta.forEach((m) => assert.equal(m.offset % 4, 0));
  const back = unflatten(bytes.buffer, meta);
  for (const p of back) {
    const src = p.name === '__index' ? g.index.array : g.attributes[p.name].array;
    assert.equal(p.array.constructor.name, src.constructor.name);
    assert.deepEqual(Array.from(p.array), Array.from(src));
    if (p.name !== '__index') {
      assert.equal(p.itemSize, g.attributes[p.name].itemSize);
      assert.equal(p.normalized, g.attributes[p.name].normalized);
    }
  }
});

test('sıkıştır → aç: kayıpsız ve küçülür', async () => {
  const g = fakeGeo();
  const pack = await packGeometry(g);
  assert.ok(pack.blob.size < pack.raw, `${pack.blob.size} < ${pack.raw}`);
  const parts = await unpackGeometry(pack);
  for (const p of parts) {
    const src = p.name === '__index' ? g.index.array : g.attributes[p.name].array;
    assert.deepEqual(Array.from(p.array), Array.from(src));
  }
});

test('paketlenemeyenler: paylaşılan / iç içe / morf', () => {
  const g = fakeGeo();
  assert.equal(packable(g), true);
  assert.equal(packable({ ...g, userData: { shared: true } }), false);
  assert.equal(packable({ ...g, attributes: { ...g.attributes, position: { isInterleavedBufferAttribute: true, array: new Float32Array(3) } } }), false);
  assert.equal(packable({ ...g, morphAttributes: { position: [1] } }), false);
  assert.equal(packable({ attributes: {} }), false);
});

test('karar: hızlandıkça önden daha erken açılır; soğutma sınırı her zaman açma sınırının 200 m dışında', () => {
  for (const lim of [100, 380, 700]) {
    for (const v of [0, 10, 30, 60, 90, 500]) {
      assert.ok(hotRange(lim, v) >= lim + 150);
      assert.equal(coldRange(lim, v) - hotRange(lim, v), 200);
    }
    assert.ok(hotRange(lim, 50) > hotRange(lim, 10));
    assert.equal(hotRange(lim, 500), hotRange(lim, 90)); // ışınlanma sıçraması sınırsız büyütmez
    // otoyolda 180 km/s (50 m/sn): görünür sınırdan en az 6 sn önce açılmaya başlar
    assert.ok(hotRange(lim, 50) - lim >= 50 * 6);
  }
});
