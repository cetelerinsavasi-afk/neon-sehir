// v231 — helikopter: pilot inip şehir durunca (telefon / mekân / arka plan) kalan kilit butonu gizliyordu
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ex = readFileSync(new URL('../../src/components/City/cityExtras.js', import.meta.url), 'utf8');
const eng = readFileSync(new URL('../../src/components/City/cityEngine.js', import.meta.url), 'utf8');
const rules = JSON.parse(readFileSync(new URL('../../database.rules.json', import.meta.url), 'utf8'));

test('eskimiş kilit başkası sayılmaz: düğme, binme ve devralma', () => {
  assert.match(ex, /const HSTALE = 125000/);
  assert.match(ex, /const other = otherPilot\(HN\.node\)/);
  assert.match(ex, /if \(otherPilot\(nd\)\) \{\s*\/\/ pilot var → yolcu ol/);
  assert.match(ex, /if \(otherPilot\(cur\)\) return undefined;/);
});

test('şehir durunca indiğim helikopterin kilidi bırakılır', () => {
  assert.match(eng, /paused = true;\s*extras\?\.pause\?\.\(\);/);
  assert.match(ex, /pause: \(\) => \{[\s\S]{0,120}HN\.mine && !HX\.on && !paxCount\(\) && H\.gnd && !H\.auto && !H\.wreck\) heliRelease\(\)/);
});

test('RTDB kuralı: 2 dakikadır yazılmayan kilit devralınabilir', () => {
  assert.match(rules.rules.city.heli['.write'], /data\.child\('t'\)\.val\(\) < now - 120000/);
});
