// v235 — fotoğrafta yerde yatan oyuncu: sunucu gövde bilgisini (rg) sadece geçerliyse saklar
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rgOk } from '../cityPhoto.js';

test('rg doğrulama', () => {
  assert.equal(rgOk([10, 0.4, 20, 0, 0, 0.707, 0.707], 10.5, 20), true);
  assert.equal(rgOk([10, 0.4, 20, 0, 0, 0.707, 0.707], 30, 20), false, 'kişiden uzak');
  assert.equal(rgOk([10, 0.4, 20, 0, 0, 0, 0], 10, 20), false, 'dörtlü sıfır');
  assert.equal(rgOk([10, 0.4, 20, 0, 0, 0.7], 10, 20), false, 'eksik');
  assert.equal(rgOk([10, 999, 20, 0, 0, 0, 1], 10, 20), false, 'yükseklik');
  assert.equal(rgOk('x', 10, 20), false);
  assert.equal(rgOk([10, 0, 20, 0, 0, NaN, 1], 10, 20), false);
});
