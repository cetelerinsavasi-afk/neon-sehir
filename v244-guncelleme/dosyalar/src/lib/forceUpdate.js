// =============================================================================
// v188 — ZORUNLU GÜNCELLEME
//
// Her sürümde BUILD bir artırılır (v188 → 188, v189 → 189 ...). public/neon-flags.json
// içindeki "minBuild" bundan büyükse bu istemci eskidir: sayfa, oyuncu bir işin ortasında
// DEĞİLKEN kendiliğinden yenilenir (index.html önbelleğe alınmadığı için yeni sürüm gelir).
//
// Ne zaman yenilenir?
//  • Açılışta: eski olduğu anlaşılırsa ve oyuncu henüz hiçbir şeye dokunmadıysa (ilk 30 sn) hemen.
//  • Uygulama arka plana alınınca (oyuncu başka uygulamaya geçti / ekranı kapattı).
//  • Açık ekranda: oyuncu 3 dakikadır hiçbir şeye dokunmuyorsa VE meşgul değilse.
//    Meşgul = araç sürüyor / yolcu, iş (kurye vb.) yapıyor, yarışta, arcade / slot / mini oyunda,
//    yayında, soygun ekranında, video izliyor ya da bir yazı alanına yazıyor (BUSY_SELECTOR).
// Döngü koruması: 10 dakikada en fazla 1 yenileme (CDN bir süre eski dosyayı verirse sayfa
// sürekli yenilenmesin).
// Kontrol: açılışta + açıkken 5 dakikada bir neon-flags.json (küçük statik dosya; Firestore /
// RTDB okuması YOK). Dosya yoksa / bozuksa / minBuild yoksa hiçbir şey yapılmaz.
// =============================================================================
export const BUILD = 244; // v244: kripto makinesi alımı (sahte sayı / sunucuya gitmeyen alım düzeldi), şehir sohbeti sadece yakındakiler (40 m), Tepe Mahallesi müstakil ev bahçesinde "Evler" düğmesi · v243: şüphe sekmesinde "Tamamlandı", sokak kedi / köpekleri kalktı, savaş hatırlatmaları en altta tek çerçevede, savaş şeridinde silah gücü, mekân içinden dışarıya dokunuş sadece kapının önüne, otopark girişinde otobüs cebi + oklar · v242: çarşı dükkânlarında düğme, pist girişi tek parça yol, şehir ↔ park / karargah birleşimi (yürüyüş yolları kaldırımda başlar, kenar şeridi), araba taklası / ters kalma / inince yoluna devam, gerçekçi yerden kalkma · v241: şehir ↔ park yürüyüş yolları, bisikletçi ana kapıda, park zemini şehre oturur, karargah yolu / 2. durak / gişe şeridi, otoyol gişeden sonra eski yüksekliğine iner (Neon Petrol ↔ pist), pist yolu asfaltı · v240: yeni dış cepheler (casino, belediye, camii, karakol, netkafe, spor, banka, haber, stadyum), parka / karargahlara geçiş, belediye düşmesi, araba çağırma, çimler, çardak / piknik oturma, otoyol geçişi · v239: Neon Şehir organik harita (kıvrımlı yollar, yokuşlar; meslek / hikâye / kurye verileri yeni haritaya göre) · v238: anında tepki veren işlemler (yasaklı madde, şüphe, fabrika, kadro) + tek sıra, paylaşılan dinleyiciler, çete siparişinde dolu tır / hazır sepet, belediye meydanı, pist zemininde ayak · v237: cami minderleri, çete / polis savaş hatırlatması ayrı, belediye ve pist girişinde ayak gömülmesi, gökyüzü fotoğrafı, menajer paneli + menajer 3 gün kuralı düzeltmesi · v236: girişteki ilk ~20 sn takılması (yakın bölgeler sakin anda), şehir dışı benzinlik marketleri birleşik (4.100 → ~80 parça), süs arabaları / market ürünleri sade, Kervankent parsel parsel kurulur · v235: bölgeler (şehir dışı yerler gidince / ışınlanınca kurulur — açılış ve bellek hafifler), yerde yatarken fotoğraf, nehir ağzında su, uzak bina renkleri · v234: uzak binalar kendi modelinin sade hâliyle (kutu silüet kalktı; stadyum yuvarlak, tribünler renkli) · v233: uyuyan nesneler (kare başına işlemci ~%40 az), uzak dokular bellekte sıkıştırılır (tuval belleği ~-40 MB) · v232: uzak şehir silüeti (helikopter / araçta şehir görünür), yuvarlak kutular indeksli (-%26 geometri belleği), parça yükleme takılması · v231: helikopter kilidi (pilot inip şehir durunca butonu gizliyordu) · v230: şüphe sekmesinde isimsiz kart, şampiyona ödülleri, cafe/bar hisseleri kalktı · v229: uçarken takılma, hastane düzeni, stüdyolarda koltuk + sayaç, marina, helikopter patlaması yakındakilere · v228: haber ajansı, resim atölyesi + müzik stüdyosu, teknoloji üssü, hastane (2 kat + pist), çatı / görünmez duvar düzeltmeleri · v227: bölge akışı (uzak parçalar bellekte sıkıştırılır) · v226: karargahta 3D avatar, atma / kasma düzeltmeleri, açılış hızı · v220: park, pazar, La Marea…
export const CHECK_MS = 5 * 60 * 1000;
export const IDLE_MS = 3 * 60 * 1000;
export const FIRST_TOUCH_MS = 30 * 1000;
export const RELOAD_GAP_MS = 10 * 60 * 1000;
export const RELOAD_KEY = 'ns.updReloadAt';
export const BUSY_SELECTOR = [
  '.ns-busy',
  '.cs-drive', // araç sürüyor
  '.cs-job.on', // iş (kurye, taksi...) sürüyor
  '.race-fullscreen',
  '.ta-root',
  '.gs-runner',
  '.arc-console',
  '.slot-screen',
  '.flappy-screen',
  '.gy-game',
  '.fsg-wrap',
  '.st-hostfs',
  '.cs-heist-wait',
  '.hx-result',
  'video',
  'input:focus',
  'textarea:focus',
  '[contenteditable="true"]:focus',
].join(', ');

export function isOutdated(flags, build = BUILD) {
  const min = Number(flags?.minBuild);
  return Number.isFinite(min) && min > build;
}

// Saf mantık: tarayıcı bağımlılıkları dışarıdan verilir (test edilebilir).
export function createForceUpdate({ now, fetchFlags, reload, isBusy, isHidden, storage, build = BUILD, startedAt = now() }) {
  let pending = false;
  let lastInput = 0; // hiç dokunulmadıysa 0
  let checking = false;

  const canReload = () => {
    let last = 0;
    try {
      last = Number(storage?.getItem(RELOAD_KEY)) || 0;
    } catch {
      last = 0;
    }
    return now() - last >= RELOAD_GAP_MS || last > now();
  };
  const doReload = (why) => {
    if (!canReload()) return false;
    try {
      storage?.setItem(RELOAD_KEY, String(now()));
    } catch {
      /* yoksay */
    }
    reload(why);
    return true;
  };
  const idleNow = () => {
    if (isHidden()) return true;
    const quiet = lastInput ? now() - lastInput >= IDLE_MS : now() - startedAt >= IDLE_MS;
    return quiet && !isBusy();
  };
  // Eski sürümse ve uygun anse yenile. Dönüş: yenilendi mi
  const tryNow = (why) => {
    if (!pending) return false;
    if (why === 'start' && !lastInput && now() - startedAt <= FIRST_TOUCH_MS && !isBusy()) return doReload('start');
    if (idleNow()) return doReload(why);
    return false;
  };
  const check = async (why = 'check') => {
    if (checking) return pending;
    checking = true;
    try {
      const flags = await fetchFlags();
      if (isOutdated(flags, build)) pending = true;
    } catch {
      /* ağ yok: sonra tekrar */
    } finally {
      checking = false;
    }
    if (pending) tryNow(why);
    return pending;
  };
  return {
    check,
    tryNow,
    input: () => {
      lastInput = now();
    },
    hidden: () => tryNow('hidden'),
    tick: () => tryNow('idle'),
    _state: () => ({ pending, lastInput }),
  };
}

export function installForceUpdate(win = typeof window !== 'undefined' ? window : null) {
  if (!win?.document || win.__nsForceUpdate) return null;
  const doc = win.document;
  const fu = createForceUpdate({
    now: () => Date.now(),
    fetchFlags: () => win.fetch(`/neon-flags.json?t=${Date.now()}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
    reload: () => win.location.reload(),
    isBusy: () => {
      try {
        return Boolean(doc.querySelector(BUSY_SELECTOR) || doc.fullscreenElement);
      } catch {
        return true;
      }
    },
    isHidden: () => doc.visibilityState === 'hidden',
    storage: (() => {
      try {
        return win.localStorage;
      } catch {
        return null;
      }
    })(),
  });
  win.__nsForceUpdate = fu;
  const onInput = () => fu.input();
  for (const t of ['pointerdown', 'keydown', 'wheel', 'touchstart']) win.addEventListener(t, onInput, { capture: true, passive: true });
  doc.addEventListener('visibilitychange', () => {
    if (doc.visibilityState === 'hidden') fu.hidden();
    else fu.check('visible');
  });
  win.setTimeout(() => fu.check('start'), 1500);
  win.setInterval(() => {
    if (doc.visibilityState !== 'hidden') fu.check('check');
  }, CHECK_MS);
  win.setInterval(() => fu.tick(), 15_000);
  return fu;
}
