# v236 — Girişteki takılma, şehir dışı benzinlikler, sade süs arabaları

Yükleme: `v236-yayinla.bat` (v232–v235'i de içerir; hangisi yüklüyse üstüne kurar).
v235'ten bu yana sunucu (fonksiyon / kural) değişikliği YOK; v235 yüklenmemişse bat `cityAction`'ı da yükler.
Firestore okuma / yazma sayısı DEĞİŞMEDİ. Oyuncu verisine dokunan hiçbir şey yok.

## 1. Girişteki ilk ~20 sn takılması
Ölçüm (telefon profili): ilk 20 sn kare başına JS ~35 ms → ~18 ms (sonrasıyla aynı).
- Yakın bölgeler (pist, festival, benzinlik, dinlenme) artık girişten ~30 sn sonra ve sadece sakin bir anda
  kurulur: oyuncu yürümüyor / sürmüyor VE ekranı çevirmiyor. Eskiden 10 sn'de, etrafa bakarken bile kuruluyordu
  (her biri tek karede 100–300 ms). Araçta / binekte giderken önceden kurma eskisi gibi; görünecek kadar yakın
  bölge her zaman hemen.
- Uzak şehir katmanı ilk ~30 sn kare başına yarı bütçeyle kurulur.

## 2. Şehir dışı mekânlar birleşik
Yol benzinliklerinin ve Kervankent mekânlarının parçaları hiç birleştirilmiyordu (şehirdekiler v157'den beri
birleşik): her benzinlik marketi ~4.100 ayrı parça → yaklaşınca ~4.100 çizim. Artık şehirdekiler gibi
(~80 parça). Telefonda içleri şehirdekiler gibi yaklaşınca kurulur, uzaklaşınca bırakılır.

## 3. Sadeleştirmeler (sadece görüntü)
- Market rafları: telefonda ürünler daha az dilimli, arka sıra (ön sıranın arkasında kalan) yok →
  market içi 168 bin → 58 bin üçgen.
- Süs arabaları (festival / pist otoparkı, yol cepleri, tır parkı, hurdalık): köşe yuvarlağı ve jant dilimi az
  (`buildVehicleLite`) → araba başına ~11–12 bin → ~6 bin üçgen. Oyuncuların sürdüğü araçlar aynı.
- Festival alanı 440 bin → 309 bin, pist görünen üçgen ~360 bin → ~250 bin.

## 4. Kervankent parsel parsel kurulur
Araçla yaklaşırken kasaba tek karede (250–600 ms) değil, karede bir parsel kurulur. Işınlanma / fotoğrafta
eskisi gibi hemen.

## Bellek
Bütün bölgeler gezildikten sonra: geometri 152 → 115 MB, nesne 37 bin → 22 bin, JS belleği ~400 → ~310 MB.
Bu yüzden "kullanılmayan bölgeyi bellekten atma" yapılmadı (kazanç birkaç MB, risk büyük).

## Zorunlu güncelleme
`BUILD 236`, `minBuild 236`.
