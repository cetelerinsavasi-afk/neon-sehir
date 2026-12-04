// v239 — organik şehrin zemin ızgaralarını önceden hesaplar → src/components/City/organik/gridData.js
// Plan (yollar / parseller) değişince çalıştırın:  node scripts/organik-izgara.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureGrids, encodeGrids, planHash, prepareLots } from '../src/components/City/organik/gridCore.js';
import { district } from '../src/components/City/organik/fill.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const t0 = Date.now();
ensureGrids(null, district);
const bytes = encodeGrids();
const b64 = Buffer.from(bytes).toString('base64');
const hash = planHash();
const fillers = prepareLots().fillers.map((l) => ({ ...l }));
const out = path.join(here, '../src/components/City/organik/gridData.js');
fs.writeFileSync(out, `// v239 — organik şehir ızgaraları (hazır veri). ÜRETİLİR: node scripts/organik-izgara.mjs — elle değiştirmeyin.\n// Plan değişirse parmak izi tutmaz → oyun ızgarayı kendisi hesaplar (yavaş ama doğru).\nexport const BAKED = { hash: '${hash}', fillers: ${JSON.stringify(fillers)}, b64: '${b64}' };\n`);
console.log(`ızgara: ${bytes.length} bayt, b64 ${b64.length}, parmak izi ${hash}, ${Date.now() - t0} ms`);
