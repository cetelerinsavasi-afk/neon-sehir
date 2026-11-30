// v234: Kervankent harita verisini (world/townLayout.js) buildTown() çıktısından yeniden üretir. Çalıştır: node tests/city/townLayout-uret.mjs
import { register } from 'node:module';
import { writeFileSync } from 'node:fs';
import { installFakeDom } from './_fakeDom.mjs';
register('./_extLoader.mjs', import.meta.url);
installFakeDom();
const { buildTown } = await import('../../src/components/City/world/town.js');
const t = buildTown();
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const lots = t.lots.map((l) => ({ name: l.name, x0: r6(l.x0), x1: r6(l.x1), z0: r6(l.z0), z1: r6(l.z1), mx: r6(l.mx), mz: r6(l.mz), face: l.face }));
const pois = t.pois.map((p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, typeof v === 'number' ? r6(v) : v])));
const bay = Object.fromEntries(Object.entries(t.bay).map(([k, v]) => [k, typeof v === 'number' ? r6(v) : v]));
const src = `// =============================================================================
// v234 — KERVANKENT HARİTA VERİSİ (binasız)
//
// Kervankent artık oyuncu oraya gidince kuruluyor. Haritanın parselleri, simgeleri ve tır teslim alanı
// kasaba kurulmadan da bilinsin diye burada. buildTown() ile birebir aynı olmalı — test:
// tests/city/v234-regions.test.mjs (Kervankent değişirse test başarısız olur → bu dosya güncellenir:
// node tests/city/townLayout-uret.mjs).
// =============================================================================
export const TOWN_LAYOUT = ${JSON.stringify({ lots, pois, bay, H: t.H, Z0: t.Z0, Z1: t.Z1, ST: t.ST }, null, 2)};
`;
writeFileSync(new URL('../../src/components/City/world/townLayout.js', import.meta.url), src);
console.log('yazıldı', lots.length, pois.length);
