# v243 — Şüphe "Tamamlandı", sokak hayvanları, hatırlatıcı düzeni, savaşta silah gücü, mekân içi dokunuş, otopark girişi

v242'nin üstüne. Firestore / RTDB kuralları, indeksler ve fonksiyonlar DEĞİŞMEDİ (sadece istemci).
`v243-yayinla.bat` → kontrol → kopyalama → testler → derleme → commit → push.

## Şüphe sekmesi: basınca hemen kaybolmuyor
İbadet / rüşvet / bağış düğmesine basınca kart yerinde kalır, düğme yeşil **"✓ Tamamlandı"** olur (~2,5 sn), sonra
kart sayaçlı hâline geçip alta iner. Bu sürede o karta tekrar basılamaz (çift dokunuş da tek işlem sayılır).
Sunucu işlemi reddederse yazı hemen kalkar, kart eski hâline döner ve hata mesajı çıkar.
(`MekanlarScreen/SuspicionTab.jsx`, `.css`)

## Sokak kedileri / köpekleri kaldırıldı
Şehirdeki sokak kedileri ve köpekleri (camii, park, meydan, liman, kafe, ev, bar, belediye, stadyum, fabrika önü)
artık yok. Köy hayvanları (inek, koyun, keçi, tavuk, çoban / çiftlik köpekleri), orman ve vadi hayvanları duruyor.
(`world/outerWorld.js › buildAnimals`)

## Hatırlatıcılar: savaş en altta, tek çerçevede
- "Savaşa katıl" satırları her zaman listenin **en altında** (spor salonu vb. işletme hatırlatmaları üstte).
- Çete + polis savaşı ikisi birden varsa: "⚠️ Sadece biri için savaşabilirsin" uyarısı ve iki düğme turuncu
  çerçeveli tek bir kutuda, aralarında "ya da" yazar. Tek savaş varsa düz satır.
(`hooks/useOnboarding.js`, `OnboardingPanel/OnboardingPanel.jsx`, `.css`)

## Savaş sekmesi: hakkın varken silah gücün de yazar
"⚔️ 1 savaş hakkın var · 🔫 Silah gücün: 250" — sadece hak varken. Güç, sunucudaki gibi satışta olmayan, ömrü
bitmemiş en güçlü silah (Soygun ekranındaki "Gücün" ile aynı). 0 ise kırmızı. (`Gangs/tabs/WarsTab.jsx`)

## Mekânın içinden dışarıya yanlış dokunuş
Eskiden içerideyken (silahçı vb.) kapının ~4 m çevresine ya da duvarın hemen dışına (0,3 m pay) dokununca avatar
dışarı yürüyordu; duvara yakın dokunuşta en yakın boş yer duvarın dışına düşüp kapıdan dolanabiliyordu. Şimdi
(`City/venueTap.js`, `cityEngine › handleTap / walkTo`):
- Odanın içine dokunuş → hedef duvarlardan 0,45 m içeri çekilir, yol oda içinde kalır (dışarı çıkmaz).
- Dışarı sadece **kapının tam önüne** dokununca çıkılır: kapı ekseninden ±2 m, duvardan dışarı 5 m'lik şerit.
- Duvarın arkası, yan cephe, köşe, karşı kaldırım, başka bina → dokunuş yok sayılır.
- İçerideyken mekânın kendi engel kutuları (banka üst katı gibi) dokunuşu yutmaz; başka binaya dokunuş o binanın
  kapısına götürmez.
- Ev (katlı) içi dokunuşlar eskisi gibi evTap'te.

## Otopark girişi: sarı şeritler
- "Otopark · Karakol" durağının 14 m'lik sarı otobüs cebi (zikzak + iki çizgi) otoparkın bariyerli girişinin
  önündeki asfaltın üstüne boyanıyordu. Artık cep girişlere 0,5 m kala biter (Liman ve Belediye / taksi durağı
  önündeki aynı taşma da düzeldi). Durakların yeri değişmedi → sunucudaki otobüs görevi verisi aynı.
  (`organik/busline.js › bayExtent`, `organik/world3d.js`)
- Bariyerin içindeki sarı "giriş" okları bozuktu (gövdeyi kesen tek çapraz çubuk → çarpı gibi). Artık iki kollu
  düzgün ok. (`organik/world3d.js › fixOtopark`)

## Testler
`tests/city` + `tests/ui` 177/177 (yeni: `v243-venue-tap.test.mjs`, 4 test — 32 mekânın hepsinde kapı kuralı),
derleme sorunsuz, lint uyarı sayısı aynı. Şüphe sekmesi ve hatırlatıcı paneli ayrıca DOM'da denendi
(Tamamlandı süresi, çift dokunuş, hata geri alma, savaş çerçevesinin yeri).

BUILD 243, minBuild 243.
