# v228 — Haber Ajansı, Resim Atölyesi + Müzik Stüdyosu, Teknoloji Üssü, 2 katlı hastane, görünmez duvar / çatı düzeltmeleri

Yükleme: `v228-yayinla.bat` (dosyaları kopyalar → testler → derleme → **Firebase fonksiyonları** → commit → push).
Firestore / RTDB kuralları ve indeksler DEĞİŞMEDİ. Oyuncu verisine dokunan geçiş yok. Açılışta ek okuma yok.

## 1. Görünmez duvarlar (uçan kaykay / jetpack)
- Engellerin artık **boyu** var (eşyanın üst yüksekliği, açılışta eşya türü başına bir kez ölçülür): arabanın, bankın, çitin,
  masanın üstünden atlanır / uçulur; üstüne de konulur (içine gömülmez). Duvar / bina gibi boyu bilinmeyen engel yine duvar.
- Kod: `kit.js › itemHeight`, `cityEngine.js › hgrid + obstTop`, `cityExtras.js › gxFree`. Yürüyen oyuncu için hiçbir şey değişmedi.

## 2. Çatılar
- **Altında dükkân olan binalar** (banka, mağazalar, motor galerisi, oto tamirci…): dükkân oyuğunun üstündeki kütle çatı
  sayılmıyordu → çatının ön şeridinde durulmuyor, kenardan dükkânın içine düşülüp sadece ileri-geri yürünebiliyordu. Düzeldi.
- **Kenarda takılma**: kenardaki 12 cm'lik şeritte "düş-in" döngüsü vardı (hareket kilitleniyordu). Düzeldi.
- **Banka kulesi** (46 m) artık çatısında durulur. **Taksi durağı** çatısı görünen saçaklı tablaya oturdu (havada durma /
  saçaktan "görünmez" kenar yok). Çatıda duvar kontrolü artık kutunun değil görünen yüzeyin yüksekliğiyle.

## 3. Neon Haber Ajansı (hastane ile motor galerisinin arasındaki bina)
- Cam kule, cephede dev LED ekran + kayan bant, çatıda uydu antenleri ve verici direği (çatısında durulur).
- İçeride 2 haber stüdyosu (aynı anda 2 kişi), haber merkezi, danışma. Masaya yaklaşınca **🎙️ Röportaj ver · 1.000/dk**
  → mevcut röportaj altyapısı (Sixtagram'da yayınlanır).

## 4. Resim Atölyesi + Müzik Stüdyosu (camiinin çaprazı, pazar ile plaj arası — eski MARKET + BÜFE)
- Bloğun zemin katında iki geniş dükkân. Atölyede 2 tuval, stüdyoda 2 mikser (aynı anda 2'şer kişi), **dakikası 200**.
- Mevcut resim (DrawingPad) ve müzik (Beat Atölyesi, projeler, MP3) altyapısı; paylaşım Sixtagram'a.

## Stüdyoların ortak kuralları
- Sunucu: `functions/v196Shared.js › GAME_STUDIOS` (houses/game_haber · game_resim · game_muzik). Belgeler ilk kullanımda
  bir kez kurulur (`venueEnsureGame {studios:true}`; cafe / bar girişindeki çağrı stüdyolara dokunmaz).
- İlk dakika peşin, panel açık kaldıkça her dakika (internet kafe gibi), panel kapanınca kalkılır. Altın yetmezse durur.
- Ödenen altın **oyundan çıkar** (sahip / hisse yok — istenirse ileride Neon Borsa şirketi yapılabilir). Günlük sınır yok.

## 5. Teknoloji Üssü (sağ yakadaki isimsiz dağın tepesi)
- İnce uzun kule (gövde, ışıklı seyir küresi, verici direği, 78 m + direk), dibinde camlı salon, önünde helikopter pisti.
- Haritada **▲ Teknoloji Üssü**; dokununca salonun içine ışınlanılır. İçeride **🚀 Teknoloji Mağazası**:
  **Uçan Kaykay 99 💎 · Jetpack 199 💎** — bir kez alınır, süresiz (`users/{uid}.gadgets`, `shopAction › gadgetBuy`).
- Alınca Arabalarım › Motor'da çıkar (admin hepsini görür).

## 6. Hastane
- Boyu 2 katı (26 m), çatıda **helikopter pisti** — pistin kendi düz engel kutusu var: helikopter / avatar gömülmez, havada durmaz.
- İçi 2 katlı: zemin acil + kayıt (Tedavi ol / Hasta kaydı aynı), sağ duvardaki merdivenle 2. kat **servis** (yataklara uzanılır,
  hemşire bankosu, doktor köşesi, bekleme). 2. katta yürüme: `cityExtras.js › hsG / hsW` (spor salonu düzeni).

## Diğer
- **Cumhuriyet Bulvarı'ndaki şey** (spor salonunun yanı, yolun ortası): aktivite parkının futbol / basket topları, oyuncu parka
  yaklaşana kadar dünyanın merkezinde duruyordu (+ ufuk bandının küçük kopyası). Toplar ilk anda sahalarında.
- **Belediye**: danışmadaki Sekreter Ayşe ve cam banko kaldırıldı.
- **Toplantı masası**: yan sandalyelerde avatarlar masaya dönük oturur (şehirde ve 3D mekânlarda).
- **Çeteler › Tüm Çeteler sohbeti**: açılınca / kanal değişince / yeni mesajda hep en alta iner (yukarı kaydırdıysan bırakır).
- **Neon Borsa**: hisse ekranında "Anlık fiyat / Satılmış hisse" yerine **Alış fiyatı** (1 hisse alırken ödenen, komisyon dahil)
  ve **Satış fiyatı** (1 hisse satarken alınan). Hisse açılınca grafik **son 7 gün**.

## Firestore / akıcılık
- Açılışta yeni okuma / yazma yok. Stüdyo: sadece kullanılırken dakikada 1 işlem (internet kafe ile aynı). Mağaza: alışta 1 işlem.
- Yeni binalar mevcut birleştirme / bölge akışına girer. Engel yükseklik ızgarası yürüme ızgarasıyla aynı boyda (tek seferlik).

## Zorunlu güncelleme
`BUILD 228`, `minBuild 228`.

## Testler
`functions/scripts/v228.test.mjs` (stüdyo fiyatları, 2 kişi, dolu istasyon, altın bitince durma, paylaşım ekleri, zümrütle alım)
+ `tests/city`, `tests/ui` (145 test).
