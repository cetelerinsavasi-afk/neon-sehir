# v235 — Bölgeler + yerde yatarken fotoğraf + nehir ağzı + uzak bina renkleri

Yükleme: `v235-yayinla.bat` (v232 + v233 + v234'ü de içerir; hangisi yüklüyse üstüne kurar).
Firebase fonksiyonlarından sadece `cityAction` (fotoğraf) yeniden yüklenir. Kurallar / indeksler DEĞİŞMEDİ.
Firestore okuma / yazma sayısı DEĞİŞMEDİ. Oyuncu verisine dokunan hiçbir şey yok.

## 1. Bölgeler (şehir dışı yerler gerektiğinde kurulur)
Eskiden açılışta bütün dış dünya kuruluyordu: Kervankent, pist, benzinlikler, dinlenme tesisi.
Artık açılışta sadece yol, arazi, su ve yol tarifi altyapısı (harita, kasaba planı) kurulur.
- Bir bölge, oyuncu yaklaşınca (ya da sakin bir anda, açılıştan ~10 sn sonra arka planda) parça parça kurulur.
- Işınlanınca / oraya çekilen fotoğraf ve soygun videosunda o bölge hemen kurulur.
- Pistte doğan oyuncu için pist açılışta kurulur.
- Kurulan bölge birebir eskisi gibidir: mekânlar, kapılar, garajlar, oturma yerleri, NPC'ler, çarpışma
  (eşitlik testi: `tests/city/v234-regions.test.mjs`).
Ölçüm (telefon profili): ilk kare ~12,3 sn → ~9 sn; şehirde bellek ~523 MB → ~337 MB.
Acil kapatma (tek cihaz): `localStorage['neon.noLazy'] = '1'` (eski davranış: hepsi açılışta).

## 2. Yerde yatarken fotoğraf
Binekten fırlayıp yere düşmüş oyuncu fotoğrafta ayakta çıkıyordu. Artık gövdenin konumu ve yönü fotoğrafa
girer (`rg`), fotoğrafta yerde yatar. Sunucu bu bilgiyi sadece geçerliyse saklar (kişinin 4 m içinde, makul
yükseklik, birim dörtlü) — `functions/cityPhoto.js › rgOk`, test `functions/scripts/v235-photo-rg.test.mjs`.

## 3. Nehir ağzı
Nehrin denize döküldüğü yerde kanyonun son ~190 m'si susuzdu (su orada yüzülebiliyordu ama görünmüyordu).
Nehrin ucundan denize kadar su eklendi; kıyıda denizin seviyesine yumuşakça çıkar (`world/world.js › riverMouth`).

## 4. Uzak bina renkleri
- Doku ortalaması artık yarıya yarıya küçültülerek alınır (eskiden tek seferde 8×8: pencere çerçevesine denk
  gelip rengi griye / koyuya kaydırıyordu — şeftali binalar gri, cam kule siyah görünüyordu).
- Gündüz de kendi ışığı olan cepheler (cam kuleler) uzakta da o ışıkla.
- Pencere deseni ortalama rengi korur (duvar biraz açık, pencere biraz koyu).

## Zorunlu güncelleme
`BUILD 235`, `minBuild 235`.

## Sıradaki
Kullanılmayan bölgelerin bellekten atılması + ağır yerlerin sadeleştirilmesi (festival, pist, benzinlikler).
