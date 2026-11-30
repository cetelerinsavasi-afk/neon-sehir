// =============================================================================
// v147 — Gezilebilir şehirde fotoğraf (Sixtagram 'cityPhoto' eki).
//
// Evlerdeki gibi GÖRSEL YÜKLENMEZ: deklanşöre basınca istemci o anki sahneyi
// (kamera + görünen oyuncular + arabalar) gönderir; sunucu bunu şehrin
// Realtime Database kayıtlarıyla doğrulayıp HMAC ile imzalar (cityPhotoShot).
// Paylaşımda imza doğrulanır → paylaşılan fotoğraf, çekilen kareyle BİREBİR aynı.
// Her cihaz sahneyi şehir motoruyla yeniden çizer.
//
// Güvenlik:
//   • Fotoğrafta sadece o an şehirde (RTDB city/p, son 60 sn) ve çekilen yere
//     yakın olan oyuncular bulunabilir — kimse başkasını sahte bir kareye koyamaz.
//   • Ad + avatar istemciden ALINMAZ; users/{uid} belgesinden okunur.
//   • Başkasının balonu sadece RTDB'deki gerçek son mesajıysa (city/m) görünür;
//     kendi balonun küfür süzgecinden geçer.
//   • Arabalar RTDB city/c kaydıyla (sahip + model + konum) eşleşmeli.
// Maliyet: çekim başına ≤ 12 Firestore okuması (users) + birkaç küçük RTDB okuması.
// =============================================================================
import { sanitizeOverlay, overlayText } from './photoOverlay.js';

export const CITY_CELL = 64;
const CELL_OFF = 3000; // v157: dünya otoyol + Kervankent'e kadar genişledi (istemci cityNet.js ile AYNI)
export const cityCellOf = (x, z) => `${Math.max(0, Math.floor((x + CELL_OFF) / CITY_CELL))}_${Math.max(0, Math.floor((z + CELL_OFF) / CITY_CELL))}`;
const MAX_PEOPLE = 12;
const MAX_CARS = 8;
const SHOT_MAX_AGO_MS = 10 * 60 * 1000;
const FRESH_P_MS = 60_000;
const FRESH_C_MS = 10 * 60_000;
const FRESH_M_MS = 30_000;
const NEAR_P = 20; // m — çekimdeki konum ile RTDB kaydı arası en fazla
const NEAR_C = 25;
const wrapYaw = (a) => Math.round(Math.atan2(Math.sin(a), Math.cos(a)) * 1000) / 1000;
const EMOTE_KEYS = ['dans', 'selam', 'alkis', 'zipla', 'kalp'];
const UID_RE = /^[A-Za-z0-9_-]{1,128}$/;
import { PHOTO_NPCS, PHOTO_NPC_NEAR, isPhotoNpc } from './storyNpcs.js'; // v168.1

const num = (v, min, max) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : null);
const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;
// v234: yerde yatan oyuncunun gövdesi [x, y, z, qx, qy, qz, qw] — kişinin 4 m içinde, makul yükseklikte, birim dörtlü
export function rgOk(rg, x, z) {
  if (!Array.isArray(rg) || rg.length !== 7 || !rg.every((v) => typeof v === 'number' && Number.isFinite(v))) return false;
  if (Math.hypot(rg[0] - x, rg[2] - z) > 4 || rg[1] < -6 || rg[1] > 300) return false;
  const l = Math.hypot(rg[3], rg[4], rg[5], rg[6]);
  return l > 0.9 && l < 1.1;
}

// v147.1: oyunun veritabanı adresi önce (FIREBASE_CONFIG'teki adres europe-west1
// örneği için yanlış olabiliyordu → kayıtlar bulunamıyor, "şehirde olmalısın" hatası)
export const CITY_RTDB_DEFAULT = 'https://neon-sehir-default-rtdb.europe-west1.firebasedatabase.app';
export function cityRtdbUrl() {
  return process.env.CITY_RTDB_URL || CITY_RTDB_DEFAULT;
}

// Kamera pozu (houses.js camOf ile aynı alanlar)
export function cleanCam(c) {
  if (!c || typeof c !== 'object') return null;
  const px = num(c.px, -3200, 3200);
  const py = num(c.py, -10, 700);
  const pz = num(c.pz, -3200, 3200);
  let dx = num(c.dx, -1, 1);
  let dy = num(c.dy, -1, 1);
  let dz = num(c.dz, -1, 1);
  if ([px, py, pz, dx, dy, dz].some((v) => v === null)) return null;
  const l = Math.hypot(dx, dy, dz);
  if (l < 0.2) return null;
  dx /= l;
  dy /= l;
  dz /= l;
  return { px: r2(px), py: r2(py), pz: r2(pz), dx: r3(dx), dy: r3(dy), dz: r3(dz), fov: r2(num(c.fov, 20, 100) ?? 60), a: r3(num(c.a, 0.4, 2.5) ?? 1), cw: Math.round(num(c.cw, 200, 2000) ?? 400), ...(c.td ? { td: 1 } : {}), ...interiorOf(c) };
}
// v198: İÇ KAMERA alanları (araç içinden çekilen fotoğraf: kokpit görünür, gövde gizli, yakın kesme küçük).
// v159'da istemci gönderiyordu ama burada atılıyordu → otobüsün / arabanın içinden çekilen fotoğraf
// gövdenin içinden, ekranda görülenden farklı çıkıyordu.
//   ic: 1 · io: aracın sahibi (uid) · ik: koltuk (0 şoför) · is: direksiyon açısı
function interiorOf(c) {
  if (c.ic !== 1 || typeof c.io !== 'string' || !UID_RE.test(c.io)) return {};
  const ik = Number.isInteger(c.ik) && c.ik >= 0 && c.ik <= 60 ? c.ik : 0;
  return { ic: 1, io: c.io, ik, is: r2(num(c.is, -1.5, 1.5) ?? 0) };
}

// v154 — maç anı (sadece görüntü): futbolcu / hakem / top konumları. Kamera çevresiyle sınırlı,
// renkler #rrggbb; bozuk girdi atılır. Kimse bu verilerle fotoğrafa "girmez" (gerçek kişi değiller).
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
export function cleanFb(fb, cam) {
  if (!fb || typeof fb !== 'object' || !cam) return null;
  const near = (x, z) => x !== null && z !== null && Math.hypot(x - cam.px, z - cam.pz) <= 160;
  const fig = (a) => {
    if (!Array.isArray(a) || a.length < 2) return null;
    const x = num(a[0], -3200, 3200);
    const z = num(a[1], -3200, 3200);
    if (!near(x, z)) return null;
    return [r2(x), r2(z), a[2] ? 1 : 0, a[3] ? 1 : 0, a[4] ? 1 : 0];
  };
  const p = [];
  const seen = new Set();
  (Array.isArray(fb.p) ? fb.p.slice(0, 12) : []).forEach((d) => {
    if (!Array.isArray(d)) return;
    const side = d[0] ? 1 : 0;
    const i = Number(d[1]);
    if (!Number.isInteger(i) || i < 0 || i > 5 || seen.has(`${side}_${i}`)) return;
    const f = fig(d.slice(2));
    if (!f) return;
    seen.add(`${side}_${i}`);
    p.push([side, i, ...f]);
  });
  const r = fig(fb.r);
  let b = null;
  if (Array.isArray(fb.b)) {
    const bx = num(fb.b[0], -3200, 3200);
    const by = num(fb.b[1], -2, 40);
    const bz = num(fb.b[2], -3200, 3200);
    if (by !== null && near(bx, bz)) b = [r2(bx), r2(by), r2(bz)];
  }
  if (!p.length && !r && !b) return null;
  return { hc: COLOR_RE.test(fb.hc) ? fb.hc : '#ff3fa0', ac: COLOR_RE.test(fb.ac) ? fb.ac : '#19e8ff', p, ...(r ? { r } : {}), ...(b ? { b } : {}) };
}

// deps: { db, rtdb: () => Promise<Database>, HttpsError, assertCanSpeak, isProduct(key), now? }
export function createCityPhoto({ db, rtdb, HttpsError, assertCanSpeak, isProduct = () => false, now = () => Date.now() }) {
  const fail = (code, msg) => {
    throw new HttpsError(code, msg);
  };
  const cryptoP = () => import('node:crypto');
  let keyP = null;
  const shotKey = () =>
    (keyP ||= db
      .collection('serverKeys')
      .doc('cityPhoto')
      .get()
      .then(async (d) => {
        const k = d.exists && typeof d.data()?.k === 'string' ? d.data().k : null;
        if (k) return k;
        const nk = (await cryptoP()).randomBytes(32).toString('hex');
        await db.collection('serverKeys').doc('cityPhoto').set({ k: nk });
        return nk;
      })
      .catch((e) => {
        keyP = null;
        throw e;
      }));
  const sign = async (body) => (await cryptoP()).createHmac('sha256', await shotKey()).update(body).digest('hex');

  // 3×3 hücre komşuluğunun RTDB kayıtları (p: konum, c: araba, m: son mesaj)
  async function readCells(cx, cz) {
    const [a, b] = cityCellOf(cx, cz).split('_').map(Number);
    const cells = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (a + i >= 0 && b + j >= 0) cells.push(`${a + i}_${b + j}`);
    const d = await rtdb();
    const out = { p: new Map(), c: new Map(), m: new Map() };
    await Promise.all(
      ['p', 'c', 'm'].flatMap((k) =>
        cells.map(async (cell) => {
          const v = (await d.ref(`city/${k}/${cell}`).get()).val() || {};
          Object.entries(v).forEach(([id, rec]) => {
            if (!rec || typeof rec !== 'object') return;
            const cur = out[k].get(id);
            if (!cur || Number(rec.t || 0) > Number(cur.t || 0)) out[k].set(id, rec);
          });
        })
      )
    );
    return out;
  }

  // v153: stadyum reklam panoları — 1. lig takımlarının sponsor fabrikaları (oyundaki
  // panolarla aynı liste: src/hooks/useStadiumMatches.js). Fotoğrafa yazılır ki her cihazda
  // çekildiği andaki sponsorlar görünsün. Sunucu örneğinde 30 dk saklanır.
  let spCache = { at: 0, list: null };
  async function sponsorList() {
    if (spCache.list && now() - spCache.at < 30 * 60_000) return spCache.list;
    const ls = await db.collection('futbolLeagues').get();
    const top = ls.docs.filter((d) => (Number(d.data()?.tier) || 9) === 1).map((d) => d.id);
    const names = [];
    for (const id of top) {
      const ts = await db.collection('futbolTeams').where('leagueId', '==', id).get();
      ts.docs.forEach((d) => {
        const n = d.data()?.sponsorFactoryName;
        if (n) names.push(String(n).slice(0, 40));
      });
    }
    const list = [...new Set(names)].slice(0, 8);
    spCache = { at: now(), list };
    return list;
  }

  // Deklanşör: sahneyi doğrula + imzala (Firestore'a YAZILMAZ)
  async function photoShot(uid, p) {
    const cam = cleanCam(p?.cam);
    if (!cam) fail('invalid-argument', 'Geçersiz kamera.');
    const t = now();
    const reqPeople = Array.isArray(p?.people) ? p.people.slice(0, 40) : [];
    const me = reqPeople.find((q) => q && q.uid === uid);
    const mx = num(me?.x, -3200, 3200);
    const mz = num(me?.z, -3200, 3200);
    if (mx === null || mz === null) fail('invalid-argument', 'Fotoğrafta sen yoksun.');
    let rt;
    try {
      rt = await readCells(mx, mz);
    } catch (e) {
      console.error('cityPhotoShot rtdb', e);
      rt = { p: new Map(), c: new Map(), m: new Map() };
    }
    const fresh = (rec, ms) => rec && typeof rec.x === 'number' && typeof rec.z === 'number' && t - Number(rec.t || 0) <= ms;
    if (Math.hypot(cam.px - mx, cam.pz - mz) > 60) fail('invalid-argument', 'Geçersiz kamera.');
    // v147.1: kendi kaydın bulunamasa da (bağlantı anlık koptu vb.) fotoğraf çekilir —
    // sadece sen + doğrulanabilen kişiler/arabalar görünür (başkası sahte kareye giremez)
    const myRec = rt.p.get(uid);
    if (!fresh(myRec, FRESH_P_MS) || Math.hypot(myRec.x - mx, myRec.z - mz) > NEAR_P) rt.p.set(uid, { x: mx, z: mz, t });

    // arabalar
    const cars = [];
    const carOwners = new Set();
    const carSlackOf = new Map();
    (Array.isArray(p?.cars) ? p.cars.slice(0, 20) : []).forEach((c) => {
      if (!c || typeof c.o !== 'string' || !UID_RE.test(c.o) || carOwners.has(c.o) || cars.length >= MAX_CARS) return;
      // v168.1: Rıza Amca'nın arabası (sadece oyuncunun cihazında; RTDB'de yok) — çekene yakınsa ve doğru modelse
      if (isPhotoNpc(c.o)) {
        const x = num(c.x, -3200, 3200);
        const z = num(c.z, -3200, 3200);
        if (x === null || z === null || Number(c.v) !== PHOTO_NPCS[c.o].carId || Math.hypot(x - mx, z - mz) > PHOTO_NPC_NEAR) return;
        carOwners.add(c.o);
        carSlackOf.set(c.o, 0);
        cars.push({ o: c.o, v: PHOTO_NPCS[c.o].carId, x: r2(x), z: r2(z), y: r2(num(c.y, -6, 300) ?? 0), r: r3(wrapYaw(num(c.r, -1e4, 1e4) ?? 0)), st: r2(num(c.st, -1, 1) ?? 0) });
        return;
      }
      const x = num(c.x, -3200, 3200);
      const z = num(c.z, -3200, 3200);
      const v = Number(c.v);
      const rec = rt.c.get(c.o);
      // v152: ticari araçlar (11-15) ve motorlar (21-24) de fotoğrafa girer
      if (x === null || z === null || !Number.isInteger(v) || v < 1 || v > 30) return;
      // v154: giden araba — sunucu kaydı okuyana kadar araba yol alır; hıza göre pay (en çok +45 m)
      const carSlack = rec ? Math.min(45, Math.abs(Number(rec.s) || 0) * 1.6) : 0;
      if (!fresh(rec, FRESH_C_MS) || Number(rec.v) !== v || Math.hypot(rec.x - x, rec.z - z) > NEAR_C + carSlack) return;
      carOwners.add(c.o);
      carSlackOf.set(c.o, carSlack);
      // v152: modifiye (m) ve iş hâli (j: dorse / yolcular / tepe lambası) RTDB kaydından — sahte olamaz
      const m = typeof rec.m === 'string' && rec.m.length <= 700 ? rec.m : '';
      const j = Math.max(0, Math.min(40, Math.floor(Number(rec.j) || 0)));
      // v193: tır dorsesinin açısı (sadece görüntü; dorse takılıysa — j > 0)
      const th = j ? num(c.th, -1.35, 1.35) : null;
      cars.push({ o: c.o, v, x: r2(x), z: r2(z), y: r2(num(c.y, -6, 300) ?? 0), r: r3(wrapYaw(num(c.r, -1e4, 1e4) ?? 0)), st: r2(num(c.st, -1, 1) ?? 0), ...(m ? { m } : {}), ...(j ? { j } : {}), ...(th ? { th: r3(th) } : {}) });
    });

    // kişiler
    // v215: 3D avatarın baktığı yön (yw, radyan) — yoksa fotoğrafta herkes kameraya dönük çıkıyordu
    const yawOf = (q) => (num(q.yw, -4, 4) !== null ? { yw: Math.round(q.yw * 1000) / 1000 } : {});
    const picked = [];
    const seen = new Set();
    for (const q of reqPeople) {
      if (picked.length >= MAX_PEOPLE) break;
      if (!q || typeof q.uid !== 'string' || !UID_RE.test(q.uid) || seen.has(q.uid)) continue;
      // v168.1: Rıza Amca — ad ve görünüş sunucunun listesinden (istemciden alınmaz), konuşma balonu yok
      if (isPhotoNpc(q.uid)) {
        const x = num(q.x, -3200, 3200);
        const z = num(q.z, -3200, 3200);
        if (x === null || z === null || Math.hypot(x - mx, z - mz) > PHOTO_NPC_NEAR) continue;
        seen.add(q.uid);
        const car = typeof q.c === 'string' && carOwners.has(q.c) ? { c: q.c, k: Math.round(num(q.k, 0, 40) ?? 0) } : {};
        picked.push({ uid: q.uid, x: r2(x), z: r2(z), y: r2(num(q.y, -6, 300) ?? 0), l: q.l ? 1 : 0, m: q.m ? 1 : 0, wp: q.wp ? 1 : 0, ...yawOf(q), ...(num(q.sy, -6, 300) !== null && !car.c ? { sy: r2(q.sy) } : {}), ...car, npc: true, said: [] });
        continue;
      }
      const rec = rt.p.get(q.uid);
      const x = num(q.x, -3200, 3200);
      const z = num(q.z, -3200, 3200);
      // v154: araçtaki kişi (şoför / yolcu) aracın payını alır — giderken çekilen fotoğrafta arabadan "düşmesin"
      const pSlack = typeof q.c === 'string' && carOwners.has(q.c) ? carSlackOf.get(q.c) || 0 : 0;
      if (x === null || z === null || !fresh(rec, FRESH_P_MS) || Math.hypot(rec.x - x, rec.z - z) > NEAR_P + pSlack) continue;
      seen.add(q.uid);
      const em = q.e && EMOTE_KEYS.includes(q.e.k) && num(q.e.at, 0, 3200) !== null ? { k: q.e.k, at: Math.round(q.e.at) } : null;
      const car = typeof q.c === 'string' && carOwners.has(q.c) ? { c: q.c, k: Math.round(num(q.k, 0, 40) ?? 0) } : {};
      const said = Array.isArray(q.says) ? q.says.filter((s) => typeof s === 'string').slice(-2) : [];
      picked.push({
        uid: q.uid,
        x: r2(x),
        z: r2(z),
        y: r2(num(q.y, -6, 300) ?? 0),
        l: q.l ? 1 : 0,
        m: q.m ? 1 : 0,
        wp: q.wp ? 1 : 0,
        ...yawOf(q),
        ...(num(q.sy, -6, 300) !== null && !car.c ? { sy: r2(q.sy), ...(q.lz === 1 ? { lz: 1 } : {}) } : {}), // v221: lz = yatakta uzanıyor
        // v223: kaykayda (sk: 1 itiyor / 2 çömelik) + kaykayın yönü (sb) — sadece görüntü
        ...((q.sk === 1 || q.sk === 2) && !car.c && num(q.sy, -6, 300) === null ? { sk: q.sk, ...(num(q.sb, -4, 4) !== null ? { sb: r3(q.sb) } : {}) } : {}),
        // v225: jetpack (gx: 2) / uçan kaykay (gx: 3) + yönü (sb) — sadece görüntü
        ...((q.gx === 2 || q.gx === 3) && q.sk == null && !car.c && num(q.sy, -6, 300) === null ? { gx: q.gx, ...(num(q.sb, -4, 4) !== null ? { sb: r3(q.sb) } : {}) } : {}),
        ...car,
        ...(em ? { e: em } : {}),
        ...(typeof q.h === 'string' && isProduct(q.h) ? { h: q.h } : {}),
        // v234: yere düşmüş / fırlamış oyuncunun gövdesi (konum + yön) — sadece görüntü, kişinin yanında olmalı
        ...(!car.c && rgOk(q.rg, x, z) ? { rg: [r2(q.rg[0]), r2(q.rg[1]), r2(q.rg[2]), r3(q.rg[3]), r3(q.rg[4]), r3(q.rg[5]), r3(q.rg[6])] } : {}),
        ...(num(q.px, -3200, 3200) !== null && num(q.pz, -3200, 3200) !== null && Math.hypot(q.px - x, q.pz - z) < 4 ? { px: r2(q.px), pz: r2(q.pz) } : {}),
        said,
      });
    }
    if (!seen.has(uid)) fail('invalid-argument', 'Fotoğraf çekilemedi, tekrar dene.');

    // balonlar: kendi sözün küfür süzgecinden; başkasınınki sadece gerçek son mesajıysa
    for (const q of picked) {
      const said = q.said.map((s) => s.trim().slice(0, 200)).filter(Boolean);
      delete q.said;
      if (!said.length) continue;
      if (q.uid === uid) {
        try {
          await assertCanSpeak(uid, said.join(' · '));
          q.says = said;
        } catch {
          /* uygunsuz söz fotoğrafa girmez */
        }
        continue;
      }
      const msg = rt.m.get(q.uid);
      if (msg && typeof msg.x === 'string' && t - Number(msg.t || 0) <= FRESH_M_MS && said.includes(msg.x.trim().slice(0, 200))) q.says = [msg.x.trim().slice(0, 200)];
    }

    // ad + avatar sunucudan (istemciden alınmaz) — v168.1: senaryo karakteri okuma yapmaz
    const real = picked.filter((q) => !q.npc);
    const snaps = real.length ? await db.getAll(...real.map((q) => db.collection('users').doc(q.uid))) : [];
    snaps.forEach((s, i) => {
      const u = s.exists ? s.data() : {};
      real[i].n = String(u.displayName || 'Oyuncu').slice(0, 40);
      real[i].a = u.avatar || null;
    });
    picked.forEach((q) => {
      if (!q.npc) return;
      q.n = PHOTO_NPCS[q.uid].name;
      q.a = PHOTO_NPCS[q.uid].avatar;
      delete q.npc;
    });

    // v147.4: çekildiği saatin gökyüzü (gündüz / gün batımı / gece / gün doğumu)
    const tod = ['day', 'sunset', 'night', 'sunrise'].includes(p?.tod) ? p.tod : null;
    let sp = null;
    try {
      sp = await sponsorList();
    } catch {
      sp = null; // reklam panosu varsayılan yazıyla çizilir
    }
    const fb = cleanFb(p?.fb, cam);
    const att = { type: 'cityPhoto', cam, people: picked, cars, vert: true, ...(tod ? { tod } : {}), ...(sp ? { sp } : {}), ...(fb ? { fb } : {}) };
    const body = JSON.stringify({ uid, at: t, att });
    if (body.length > 120_000) fail('resource-exhausted', 'Fotoğraf çok kalabalık.');
    return { shot: body, sig: await sign(body), att };
  }

  async function verify(uid, a) {
    if (typeof a?.shot !== 'string' || typeof a?.sig !== 'string' || a.shot.length > 130_000 || !/^[0-9a-f]{64}$/.test(a.sig)) return null;
    try {
      const { timingSafeEqual } = await cryptoP();
      const want = Buffer.from(await sign(a.shot), 'hex');
      const got = Buffer.from(a.sig, 'hex');
      if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
      const s = JSON.parse(a.shot);
      if (s?.uid !== uid || s?.att?.type !== 'cityPhoto' || !(now() - Number(s.at) <= SHOT_MAX_AGO_MS)) return null;
      return s.att;
    } catch {
      return null;
    }
  }

  // Paylaşım (createSixtagramPost › buildSixtagramAttachment)
  async function buildAttachment(uid, a) {
    const att = await verify(uid, a);
    if (!att) fail('failed-precondition', 'Fotoğrafın süresi doldu, tekrar çek.');
    if (a?.asPost === true) return { ...att, sq: true };
    const ov = sanitizeOverlay(a?.overlay);
    if (ov.error) fail('invalid-argument', ov.error);
    const text = overlayText(ov.overlay);
    if (text) await assertCanSpeak(uid, text);
    return { ...att, ...(ov.overlay ? { overlay: ov.overlay } : {}) };
  }

  return { photoShot, buildAttachment, verify };
}
