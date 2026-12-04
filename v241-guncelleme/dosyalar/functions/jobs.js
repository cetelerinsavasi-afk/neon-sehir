// =============================================================================
// v151 — MESLEKLER (shopAction op'ları): jobStart / jobDone / jobInfo
//
//   Ticari aracın SAHİBİ şehirde araca binip "İşe başla" der → jobStart: sunucu
//   işi seçer (tır: hangi depo; taksi: yolcu nereden nereye; ambulans: vaka yeri;
//   polis: kovalamaca ya da devriye; otobüs: 10 durak) ve başlangıç anını yazar.
//   İş bitince jobDone: süre ve çarpma sayısı → kazanç (vehicleKinds.jobPerf).
//   Hile koruması: işin en kısa mümkün süresi (mesafe / araç azami hızı) dolmadan
//   bitirilemez; süre ve çarpma çarpanı sınırlıdır (×0,6 – ×1,35 · en az ×0,5).
//   Günlük hak OYUNCU + MESLEK başına: 10 tır alan da günde toplam 10 sevkiyat yapar
//   (users/{uid}.jobs = { day, n: { tir: 3, … } }). Süren iş araçta: vehicles/{id}.job.run
//   Firestore: iş başına 2 yazma (başla + bitir) — şehirdeki hareket RTDB'de.
// =============================================================================
import { JOBS, jobOf, jobPerf, jobReward, jobCountKey, jobDailyOf } from './vehicleKinds.js';
import { MADEN_TIR_LEN, FAR_BACK_TIR_LEN, LIMAN_BAY, DEPOTS, HOSPITAL, BUS_STOPS, ROAD_SPOTS, dist2, busRouteLen, busRouteAir, KURYE_PICKUPS, KURYE_DROPS, KURYE_MIN_LEN, kuryeMul, OTOGARS, FAR_TIR_LEN, FAR_BUS_LEN, FAR_DEPOT } from './cityJobsData.js';
import { roadDist } from './cityRoadDist.js'; // v239: organik şehirde gerçek yol mesafeleri
import { goldTag } from './moneyLog.js';
import { fleetOfJob, splitDriverIncome, isRetiredVehicle } from './fleet.js';
import { vendorIncomeSplit } from './borsa.js';

const isId = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(v);
const dayKey = (ms = Date.now()) => new Date(ms + 3 * 3600_000).toISOString().slice(0, 10); // İstanbul günü

// yük çeşitleri (tır) — çarpan kazancı değiştirir (ortalama ≈ 1)
export const CARGO = [
  ['Elektronik', 1.15],
  ['Tekstil', 0.95],
  ['Mobilya', 1.0],
  ['Makine Parçası', 1.1],
  ['Dondurulmuş Gıda', 1.05],
  ['Kereste', 0.85],
  ['Oyuncak', 0.9],
];
const CRIMES = ['Araç hırsızlığı', 'Banka soygunu şüphelisi', 'Hız ihlali + kaçma', 'Kırmızı ışık + kaçma', 'Kapkaç şüphelisi'];
const CASES = [
  ['Trafik kazası', 'Yaralı yerde, bilinci açık'],
  ['Kalp krizi şüphesi', 'Yaşlı hasta, acil!'],
  ['Düşme', 'Bacağı kırık olabilir'],
  ['Bayılma', 'Sıcaktan bayılmış'],
  ['Spor sakatlığı', 'Maçta sakatlandı'],
];
const PAX = ['Ayşe Hanım', 'Mehmet Bey', 'Turist Hans', 'Kerem', 'Zeynep', 'İş insanı', 'Teyze', 'Öğrenci Ece', 'Ahmet Usta'];

// araçların azami hızı (m/s) — en kısa süre sınırı için (şehir motorundaki değerlerle aynı / biraz üstü)
// v161: otobüs ve tır ~%50 hızlandı (istemci: City/vehicles.js) → süre sınırı ve hedef süre (par) da aynı oranda
const VMAX = { tir: 33, otobus: 30, taksi: 32, polis: 40, ambulans: 30, kurye: 34 };

const pick = (a, r = Math.random) => a[Math.floor(r() * a.length) % a.length];
// v239: iki nokta arası yol uzunluğu — tablodaki noktalar (yol kenarı / hastane / kurye) için gerçek yol,
// diğerleri (oyuncunun bulunduğu yer) için kuş uçuşunun 1,25 katı (organik yolların ortalama dolanması)
const keyOf = (p) => (p === HOSPITAL ? 'h' : p && Number.isInteger(p.i) && ROAD_SPOTS[p.i] === p ? `r${p.i}` : null);
function roadLen(a, b) {
  const ka = keyOf(a);
  const kb = keyOf(b);
  const d = ka && kb ? roadDist(ka, kb) : null;
  return d != null ? d : dist2(a, b) * 1.25;
}
function spotAway(from, min, max, not = []) {
  const pool = ROAD_SPOTS.filter((s) => {
    if (not.includes(s.i)) return false;
    if (!from) return true;
    const d = roadLen(s, from);
    return d >= min && d <= max;
  });
  return pick(pool.length ? pool : ROAD_SPOTS);
}

// v157: uzak işler sadece tır ve otobüste
export const hasFar = (job) => Boolean(JOBS[job]?.dailyFar);

// İşi seç: istemcinin göstereceği her şey + sunucunun süre sınırları
export function planJob(job, near = null, far = false) {
  const at = near && Number.isFinite(near.x) && Number.isFinite(near.z) ? { x: near.x, z: near.z } : null;
  if (far && job === 'tir') {
    // v157: liman → O-77 otoyolu → Kervankent Lojistik Terminali (ortalama ~3 kat kazanç)
    // v158: oyuncu Kervankent'e daha yakınsa yük Kervankent Lojistik Terminali'nden alınır, Neon Şehir'deki
    // Doğu Lojistik Deposu'na götürülür (Kervankent'e mal bırakan tırcı dönüşte boş gitmez)
    const [cargo, mul] = pick(CARGO);
    const back = Boolean(at && dist2(at, FAR_DEPOT) < dist2(at, LIMAN_BAY));
    const len = back ? FAR_BACK_TIR_LEN : FAR_TIR_LEN; // v219: dönüş Kervankent → Elmas Madeni
    return { task: { type: 'tir', far: true, cargo, ton: 14 + Math.floor(Math.random() * 12), ...(back ? { from: 1 } : {}) }, mul: mul * JOBS.tir.farMul, len, par: len / 22.5 + 70, minT: len / VMAX.tir + 6 };
  }
  if (far && job === 'otobus') {
    // v157: şehirlerarası sefer — yakın otogardan öbür otogara (~1,5 kat kazanç)
    let from = 0;
    if (at && dist2(at, OTOGARS[1]) < dist2(at, OTOGARS[0])) from = 1;
    const len = FAR_BUS_LEN;
    return { task: { type: 'otobus', far: true, from, pax: 18 + Math.floor(Math.random() * 11) }, mul: JOBS.otobus.farMul, len, par: len / 19.5 + 60, minT: len / VMAX.otobus + 6 };
  }
  if (job === 'tir') {
    const d = Math.floor(Math.random() * DEPOTS.length);
    const [cargo, mul] = pick(CARGO);
    const len = MADEN_TIR_LEN; // v219: liman → Neon Elmas Madeni (şehir dışı, gerçek yol)
    return { task: { type: 'tir', depot: d, cargo, ton: 6 + Math.floor(Math.random() * 18) }, mul, len, par: len / 12 + 25, minT: len / VMAX.tir + 4 };
  }
  if (job === 'otobus') {
    // en yakın duraktan başlar, 10 durağın hepsini sırayla gezer
    let s = 0;
    if (at) {
      let bd = Infinity;
      BUS_STOPS.forEach((st, i) => {
        const d = dist2(st, at);
        if (d < bd) {
          bd = d;
          s = i;
        }
      });
    }
    const len = busRouteLen(s);
    // v239: en kısa süre kuş uçuşu uzunluktan (çimden kestirme yapan dürüst şoför "çok hızlı" sayılmasın)
    return { task: { type: 'otobus', start: s, waiting: BUS_STOPS.map(() => 1 + Math.floor(Math.random() * 4)) }, mul: 1, len, par: len / 10.5 + BUS_STOPS.length * 6, minT: busRouteAir(s) / VMAX.otobus + BUS_STOPS.length * 3 };
  }
  if (job === 'taksi') {
    const from = spotAway(at, 30, 220);
    const to = spotAway(from, 110, 420, [from.i]);
    const len = roadLen(from, to);
    return { task: { type: 'taksi', from: from.i, to: to.i, pax: pick(PAX), rush: Math.random() < 0.35 }, mul: 1, len, par: len / 9 + 12, minT: dist2(from, to) / VMAX.taksi + 2 };
  }
  if (job === 'ambulans') {
    const from = spotAway(at, 60, 300);
    const len = roadLen(from, HOSPITAL);
    const [title, desc] = pick(CASES);
    return { task: { type: 'ambulans', from: from.i, title, desc }, mul: 1, len, par: len / 10 + 12, minT: dist2(from, HOSPITAL) / VMAX.ambulans + 3 };
  }
  if (job === 'kurye') {
    // v154: 6 satıcıdan rastgele biri → rastgele bir mekân (en az 70 m). Ücret: mesafe çarpanı × performans
    const from = pick(KURYE_PICKUPS);
    const pool = KURYE_DROPS.filter((d) => dist2(d, from) >= KURYE_MIN_LEN);
    const to = pick(pool.length ? pool : KURYE_DROPS);
    const len = roadDist(`k${from.i}`, `d${to.i}`) ?? dist2(from, to) * 1.25;
    return { task: { type: 'kurye', from: from.i, to: to.i, food: from.food, client: pick(PAX) }, mul: kuryeMul(len), len, par: len / 9 + 12, minT: dist2(from, to) / VMAX.kurye + 2 };
  }
  if (job === 'polis') {
    if (Math.random() < 0.6) {
      const sp = spotAway(at, 70, 220);
      return { task: { type: 'polis', mode: 'chase', from: sp.i, crime: pick(CRIMES), car: pick([2, 4, 5, 6, 7]) }, mul: 1.08, len: 0, par: 75, minT: 12 };
    }
    const a = spotAway(at, 60, 200);
    const b = spotAway(a, 80, 220, [a.i]);
    const c = spotAway(b, 80, 220, [a.i, b.i]);
    const len = roadLen(a, b) + roadLen(b, c);
    return { task: { type: 'polis', mode: 'patrol', pts: [a.i, b.i, c.i] }, mul: 0.88, len, par: len / 10 + 20, minT: (dist2(a, b) + dist2(b, c)) / VMAX.polis + 2 };
  }
  return null;
}

// v177: stateWrite + taxFrac + companyStatKey verilirse taksi / otobüs / tır / ambulans gelirinden şoförlük
// vergisi (Ticaret) ve %10 şirket payı kesilir (functions/fleet.js); motokurye kesintisiz.
export function createJobs({ db, FieldValue, HttpsError, splitIncomeForDebt, stateWrite = null, taxFrac = null, vendorTaxFrac = null, companyTaxFrac = null, companyStatKey = null, now = () => Date.now() }) {
  const fail = (code, msg) => {
    throw new HttpsError(code, msg);
  };
  const vRef = (id) => db.collection('vehicles').doc(id);
  const uRef = (uid) => db.collection('users').doc(uid);

  function ownedWorkVehicle(v, uid) {
    if (!v || v.ownerId !== uid) fail('permission-denied', 'Bu araç senin değil.');
    const job = jobOf(v.catalogId);
    if (!job || !JOBS[job]) fail('failed-precondition', 'not-work-vehicle');
    if (v.listed) fail('failed-precondition', 'listed');
    if (v.seizedByBank) fail('failed-precondition', 'seized');
    if ((v.lifeDays ?? 20) <= 0) fail('failed-precondition', 'life0');
    if (isRetiredVehicle(v.catalogId)) fail('failed-precondition', 'retired'); // v177: polis arabası kalktı
    return job;
  }
  // oyuncunun bugün bu meslekte tamamladığı iş sayısı (araç sayısından bağımsız; v157: uzak ayrı)
  const todayCount = (u, job, far = false) => (u?.jobs?.day === dayKey(now()) ? Number(u.jobs.n?.[jobCountKey(job, far)]) || 0 : 0);

  // { vehicleId, x?, z? } → { run: { id, job, task, par }, left }
  async function jobStart(uid, p) {
    if (!isId(p?.vehicleId)) fail('invalid-argument', 'Geçersiz araç.');
    // v239: şehir haritası değişti (organik şehir) — eski sürümdeki oyuncu yanlış yerleri görmesin
    if (Number(p.map) !== 2) fail('failed-precondition', 'Şehrin yeni haritası geldi. Oyunu yenileyip tekrar dene.');
    return db.runTransaction(async (tx) => {
      const [s, us] = await Promise.all([tx.get(vRef(p.vehicleId)), tx.get(uRef(uid))]);
      const v = s.exists ? s.data() : null;
      const job = ownedWorkVehicle(v, uid);
      const far = p.range === 'far' && hasFar(job);
      const n = todayCount(us.data(), job, far);
      const daily = jobDailyOf(job, far);
      if (n >= daily) fail('resource-exhausted', 'job-limit');
      const plan = planJob(job, { x: Number(p.x), z: Number(p.z) }, far);
      const id = `${now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      const run = { id, job, at: now(), task: plan.task, mul: plan.mul, len: Math.round(plan.len), par: Math.round(plan.par), minT: Math.round(plan.minT * 10) / 10, ...(far ? { far: true } : {}) };
      tx.update(vRef(p.vehicleId), { job: { run } });
      return { ok: true, run: { id, job, task: plan.task, par: run.par, len: run.len, far }, left: daily - n, daily };
    });
  }

  // { vehicleId, runId, t (sn, ölçülen bölüm), hits } → { total, perf, left }
  async function jobDone(uid, p) {
    if (!isId(p?.vehicleId) || typeof p?.runId !== 'string') fail('invalid-argument', 'Geçersiz iş.');
    return db.runTransaction(async (tx) => {
      const [s, us] = await Promise.all([tx.get(vRef(p.vehicleId)), tx.get(uRef(uid))]);
      const v = s.exists ? s.data() : null;
      const job = ownedWorkVehicle(v, uid);
      const run = v.job?.run;
      if (!run || run.id !== p.runId) fail('failed-precondition', 'no-run');
      const J = JOBS[job];
      const u = us.data() || {};
      const far = Boolean(run.far);
      const n = todayCount(u, job, far);
      const daily = jobDailyOf(job, far);
      if (n >= daily) fail('resource-exhausted', 'job-limit');
      const elapsed = (now() - Number(run.at)) / 1000;
      if (elapsed < (run.minT || 0)) fail('failed-precondition', 'too-fast');
      // ölçülen süre: istemcinin bildirdiği (en az minT, en çok gerçek geçen süre)
      const tRaw = Number(p.t);
      const t = Math.min(elapsed, Math.max(run.minT || 0, Number.isFinite(tRaw) ? tRaw : elapsed));
      const hits = Math.max(0, Math.min(50, Math.floor(Number(p.hits) || 0)));
      const perf = jobPerf(t, run.par, hits);
      const total = jobReward(J.avg, Number(run.mul) || 1, perf);
      // v177: şoförlük vergisi + şirket payı, kalan net gelir borç kuralına girer
      // v199: kurye de vergi öder; payı (%10 sipariş parası) malı aldığı seyyar satıcının hissedarlarına
      const vendorKey = job === 'kurye' ? KURYE_PICKUPS[Number(run.task?.from)]?.key || null : null;
      const fl = stateWrite && taxFrac ? (fleetOfJob(job) || (vendorKey ? { co: vendorKey, vendor: true } : null)) : null;
      const cut = fl ? splitDriverIncome(job, total, taxFrac(dayKey(now()))) : { gross: total, tax: 0, share: 0, net: total };
      const { goldDelta, debtDelta } = splitIncomeForDebt(u.debtToState, cut.net);
      const nn = n + 1;
      const day = dayKey(now());
      const counts = u.jobs?.day === day ? { ...(u.jobs.n || {}) } : {};
      counts[jobCountKey(job, far)] = nn;
      tx.update(uRef(uid), { gold: FieldValue.increment(goldDelta), goldTag: goldTag('meslek'), debtToState: FieldValue.increment(debtDelta), jobs: { day, n: counts } });
      tx.update(vRef(p.vehicleId), {
        job: { run: null, last: { at: now(), total, t: Math.round(t), hits } },
        jobEarned: FieldValue.increment(cut.net),
      });
      if (fl) {
        const sk = companyStatKey?.(fl.co);
        const vsk = fl.vendor && sk ? sk.slice(3) : null; // hs_kk → kk (seyyar satıcı ciro sayacı)
        // v200: satıcının sipariş parası satıcı geliri (seyyar satıcı vergisi) · v201: şirket payı şirket geliri (şirket
        // vergisi) — ikisinde de %50 masraf + vergi, kalan hissedarlara
        const frac = fl.vendor ? (vendorTaxFrac ? vendorTaxFrac(day) : 0) : companyTaxFrac ? companyTaxFrac(day) : 0;
        const vs = cut.share ? vendorIncomeSplit(cut.share, frac) : null;
        const toCo = vs ? vs.share : 0;
        const sh = Math.floor(Math.random() * 8) * 2; // iki kalem ayrı parçalara (aynı işlemde aynı belgeye iki yazma olmasın)
        stateWrite(tx, db, FieldValue, { kind: 'in', cat: 'vergi_sofor', amount: cut.tax, atMs: now(), dayKey: day, shard: sh, stat: { ...(sk && toCo ? { [sk]: toCo } : {}), ...(vsk && cut.share ? { [`sy_${vsk}_ciro`]: cut.share, sy_siparis_n: 1 } : {}), [`sf_${job}_n`]: 1, [`sf_${job}_brut`]: total } });
        if (vs?.tax) stateWrite(tx, db, FieldValue, { kind: 'in', cat: fl.vendor ? 'vergi_seyyar' : 'vergi_sirket', amount: vs.tax, atMs: now(), dayKey: day, shard: sh + 1 });
      }
      return { ok: true, total, gross: total, tax: cut.tax, share: cut.share, net: cut.net, toDebt: cut.net - goldDelta, perf: { speed: Math.round(perf.speed * 100) / 100, dmg: Math.round(perf.dmg * 100) / 100 }, t: Math.round(t), hits, left: daily - nn, daily, far };
    });
  }

  // iş bırakıldı (hak harcanmaz)
  async function jobCancel(uid, p) {
    if (!isId(p?.vehicleId)) fail('invalid-argument', 'Geçersiz araç.');
    return db.runTransaction(async (tx) => {
      const s = await tx.get(vRef(p.vehicleId));
      const v = s.exists ? s.data() : null;
      if (!v || v.ownerId !== uid) fail('permission-denied', 'Bu araç senin değil.');
      if (v.job?.run) tx.update(vRef(p.vehicleId), { 'job.run': null });
      return { ok: true };
    });
  }

  return { ops: { jobStart, jobDone, jobCancel } };
}
