// v232: indeksli yuvarlak kutu — üçgenler three.js'in RoundedBoxGeometry'siyle birebir aynı olmalı
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { roundedBoxGeo } from '../../src/lib/roundedBox.js';

const cases = [
  [1, 1, 1, 2, 0.1],
  [4.2, 1.3, 1.9, 2, 0.25],
  [0.2, 0.14, 0.4, 2, 0.05],
  [2, 0.5, 1, 3, 0.2],
  [0.7, 0.12, 0.45, 1, 0.04],
];

test('aynı üçgenler, daha az köşe', () => {
  for (const c of cases) {
    const a = new RoundedBoxGeometry(...c);
    const b = roundedBoxGeo(...c);
    assert.ok(b.index, 'indeksli');
    assert.equal(b.index.count, a.attributes.position.count, 'üçgen sayısı aynı');
    if (c[3] > 0) assert.ok(b.attributes.position.count * 3 < a.attributes.position.count, 'köşe sayısı en az 3 kat az');
    for (const name of ['position', 'normal', 'uv']) {
      const A = a.attributes[name];
      const B = b.attributes[name];
      assert.equal(A.itemSize, B.itemSize);
      for (let k = 0; k < b.index.count; k++) {
        const v = b.index.array[k];
        for (let i = 0; i < A.itemSize; i++) assert.equal(B.array[v * B.itemSize + i], A.array[k * A.itemSize + i], `${name} ${k}`);
      }
    }
    assert.deepEqual(b.groups, a.groups, 'malzeme grupları aynı');
  }
});
