// =============================================================================
// v226 — 3D AVATAR GÖRÜNÜMÜ (şehir dışındaki 3D ekranlar için: karargah, teşkilat, ev motoru)
// Şehir motoru (cityEngine.js › requestLook3) ile AYNI yöntem: avatarın önden / arkadan çizimi
// (saçsız + şapkasız ya da kostüm için 3D'ye özel çizim) kuyrukta resme çevrilir ve
// makeAvatar3DLook ile 3D görünüme giydirilir. Böylece karargahtaki avatar şehirdekinin aynısıdır.
//
// Performans:
//   • İş kuyrukta: karede ~5 ms bütçe (en az bir iş) — kalabalık odaya girince takılma olmaz.
//   • Aynı avatarı giyen herkes aynı görünümü paylaşır (sayaçlı). Kimse kullanmıyorsa 60 sn sonra
//     bellekten bırakılır (sweepLook3).
//   • Çizim / kurulum hatasında 3 sn sonra tekrar (en çok 4 kez); olmazsa 2D figür kalır.
// Okuma / yazma yok — tamamen cihazda.
// =============================================================================
import * as THREE from 'three';
import { buildFullAvatarSvgMarkup, buildFullAvatarBackSvgMarkup, buildAvatarBackLayerMarkup, buildAvatarHairCardMarkup, DEFAULT_AVATAR } from '../../lib/avatarShapes';
import { AVATAR_3D_ENABLED, makeAvatar3DLook, avatar3DPlain, avatar3DUsesPlain, avatar3DBackSrc } from './avatar3d.js';

const IS_MOBILE = typeof navigator !== 'undefined' && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '');
const W3 = IS_MOBILE ? 208 : 320;
const H3 = IS_MOBILE ? 377 : 580;
const SHADOW_RE = /<ellipse cx="160" cy="562"[^>]*\/>/;

// --- iş kuyruğu (karede ~5 ms) ---------------------------------------------------------
const q = [];
let pumping = false;
function pump() {
  pumping = false;
  const t0 = performance.now();
  let n = 0;
  while (q.length && (n === 0 || performance.now() - t0 < 5)) {
    const job = q.shift();
    n += 1;
    try {
      job();
    } catch (err) {
      console.warn('3d avatar (kuyruk):', err);
    }
  }
  if (q.length) sched();
}
function sched() {
  if (pumping) return;
  pumping = true;
  if (typeof document !== 'undefined' && document.hidden) setTimeout(pump, 16);
  else requestAnimationFrame(pump);
}
const queue = (job) => {
  q.push(job);
  sched();
};
// SVG → (kuyrukta) resim → (kuyrukta) tuval dokusu
function raster(markup, w, h, done, isDead, onFail) {
  queue(() => {
    if (isDead()) return;
    let src;
    try {
      src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markup());
    } catch (err) {
      onFail?.(err);
      return;
    }
    const img = new Image();
    img.onerror = () => onFail?.();
    img.onload = () =>
      queue(() => {
        if (isDead()) return;
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        done(t);
      });
    img.src = src;
  });
}

// --- görünüm önbelleği -------------------------------------------------------------------
const cache = new Map(); // anahtar → { full, look3, refs, last, busy, tries, disposed, retryAt }

function build(e) {
  if (e.look3 || e.busy || e.disposed) return;
  if (e.retryAt && performance.now() < e.retryAt) return;
  e.busy = true;
  const full = e.full;
  const dead = () => e.disposed;
  let failed = false;
  const fail = () => {
    if (failed) return;
    failed = true;
    e.busy = false;
    e.tries = (e.tries || 0) + 1;
    e.retryAt = e.tries < 4 ? performance.now() + 3000 : Infinity;
  };
  const make = (f, b, plain, bo, hc) =>
    queue(() => {
      if (e.disposed) {
        [f, b, bo, hc].forEach((t) => t?.dispose());
        return;
      }
      try {
        e.look3 = makeAvatar3DLook(f, b, full, { plain, backOnly: bo, hairCard: hc });
      } catch (err) {
        console.warn('3d avatar:', err);
      }
      // resimler 3D dokuya kopyalandı → ekran kartına hiç yüklenmeden bırakılır
      [f, b, bo, hc].forEach((t) => t?.dispose());
      if (e.look3) e.busy = false;
      else fail();
    });
  const plainUse = avatar3DUsesPlain(full);
  let boSvg = '';
  try {
    boSvg = buildAvatarBackLayerMarkup(avatar3DBackSrc(full));
  } catch {
    boSvg = '';
  }
  let hcSvg = '';
  if (!plainUse) {
    try {
      hcSvg = buildAvatarHairCardMarkup(full);
    } catch {
      hcSvg = '';
    }
  }
  const src = plainUse ? avatar3DPlain(full) : full;
  const o3 = { pose: 'idle', for3d: true };
  const got = { bo: boSvg ? undefined : null, hc: hcSvg ? undefined : null };
  const all = () => got.f && got.b && got.bo !== undefined && got.hc !== undefined && make(got.f, got.b, plainUse, got.bo, got.hc);
  if (boSvg) raster(() => boSvg, W3, H3, (t) => ((got.bo = t), all()), dead, () => ((got.bo = null), all())); // pelerin çizilemezse onsuz
  raster(() => buildFullAvatarSvgMarkup(src, o3).replace(SHADOW_RE, ''), W3, H3, (t) => ((got.f = t), all()), dead, fail);
  raster(() => buildFullAvatarBackSvgMarkup(src, o3).replace(SHADOW_RE, ''), W3, H3, (t) => ((got.b = t), all()), dead, fail);
  if (hcSvg) raster(() => hcSvg, Math.round(W3 / 2), Math.round(H3 / 2), (t) => ((got.hc = t), all()), dead, () => ((got.hc = null), all()));
}

// Avatarın 3D görünümünü iste (sayaç +1). Dönen nesnenin .look3'ü hazır olunca dolar.
export function acquireLook3(avatar) {
  if (!AVATAR_3D_ENABLED) return null;
  const av = avatar || DEFAULT_AVATAR;
  let key;
  try {
    key = JSON.stringify(av);
  } catch {
    return null;
  }
  let e = cache.get(key);
  if (!e) {
    e = { key, full: { ...DEFAULT_AVATAR, ...av }, look3: null, refs: 0, last: performance.now(), busy: false, tries: 0, disposed: false };
    cache.set(key, e);
  }
  e.refs += 1;
  build(e);
  return e;
}
// Hazır değilse (hata sonrası bekleme bittiyse) yeniden dener; görünümü döner (yoksa null)
export function look3Of(e) {
  if (!e || e.disposed) return null;
  if (!e.look3) build(e);
  return e.look3;
}
export function releaseLook3(e) {
  if (!e) return;
  e.refs = Math.max(0, e.refs - 1);
  e.last = performance.now();
}
// Kimsenin kullanmadığı görünümler bırakılır (ekran kapanınca / ara sıra çağrılır)
export function sweepLook3(idleMs = 60_000, now = performance.now()) {
  for (const [k, e] of cache) {
    if (e.refs > 0 || now - e.last < idleMs) continue;
    e.disposed = true;
    try {
      e.look3?.dispose();
    } catch {
      /* yoksay */
    }
    cache.delete(k);
  }
}
