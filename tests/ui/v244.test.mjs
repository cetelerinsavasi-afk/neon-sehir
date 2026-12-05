// v244 — kripto makinesi alımı, yakın sohbet, müstakil ev bahçesinde Evler düğmesi (kaynak kontrolleri)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const code = (p) => read(p).replace(/\/\/.*$/gm, '');

test('kripto alımı: tanımsız setTick yok, sayı sadece sunucu onayıyla kalıcı artar', () => {
  const f = code('src/components/FactoryScreen/FactoryScreen.jsx');
  assert.doesNotMatch(f, /setTick/);
  assert.doesNotMatch(f, /bumpMiningCount/);
  assert.match(f, /miningBuyStart\(uid\)/);
  assert.match(f, /buyFactoryMachine\('mining', price\)/);
  assert.match(f, /goldNow\(\) < price/);
  const h = code('src/hooks/useMyFactory.js');
  assert.match(h, /export function miningBuyEnd\(uid, ok\)/);
  assert.match(h, /if \(!pendingMin\.get\(uid\)\) refetchMiningCount\(uid\)/);
  assert.match(code('src/lib/optimistic.js'), /export function overlayNumber\(key, path\)/);
});

test('şehir sohbeti: uzaktaki oyuncunun mesajı gösterilmez', () => {
  assert.match(code('src/components/City/CityScreen.jsx'), /eng\.canHear && !eng\.canHear\(id\)\) return/);
  const e = code('src/components/City/cityEngine.js');
  assert.match(e, /const CHAT_HEAR = 40\b/);
  assert.match(e, /canHear\(uid\) \{/);
});

test('organik şehir: Tepe Mahallesi müstakil ev bahçelerinde Evler bölgesi', () => {
  const e = code('src/components/City/cityEngine.js');
  assert.match(e, /l\.dist !== 'tepe' \|\| l\.venue \|\| l\.picnic/);
  assert.match(e, /Math\.abs\(dx \* z\.c - dz \* z\.s\) < z\.hw/);
});
