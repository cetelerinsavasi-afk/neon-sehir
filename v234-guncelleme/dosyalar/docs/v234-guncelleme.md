# v234 — Uzak binalar kendi modelinin sade hâliyle (kutu silüet kalktı)

Yükleme: `v234-yayinla.bat` (v232 + v233'ü de içerir; hangisi yüklüyse üstüne kurar).
Firestore / RTDB kuralları, indeksler, Firebase fonksiyonları DEĞİŞMEDİ. Oyuncu verisine dokunan hiçbir şey yok.

## Sorun
v232'deki uzak şehir katmanı binaları 4 m'lik kutu bloklarına çeviriyordu: stadyum gibi yuvarlak / özel binalar
"küp küp" görünüyor, mekânlar orijinal hâlinden çok farklı bir bina formuna dönüşüyor, oyunun havasına uymuyordu.

## Çözüm (`City/farProxy.js`)
Uzak görünüm artık binanın KENDİ modelinden çıkarılıyor, kutuya çevrilmiyor:
- aynı üçgenler aynı yerde (stadyum yuvarlak, belediyenin kulesi, vinçler, çatı üstündeki kutular… birebir şekil),
- sadece uzaktan seçilemeyen küçük parçalar atılır (< 0,6 m²: yazı, korkuluk, lamba direği, eşya…),
- yer seviyesindeki küçük döşemeler atılır; büyük yüzeyler (saha, meydan) kalır,
- cam, ışık hüzmesi, parlama lekeleri, kesik desenli (yaprak / tel örgü) dokular atılır,
- renk = parçanın gerçek rengi (dokusu varsa dokunun ortalaması); ışık gerçek binalarla aynı; iki yüzü çizilen
  parçalar (stadyum duvarı) iki yüzüyle,
- pencere deseni sadece gerçekten pencereli cephe dokusu olan duvarlarda; neon / tabela gece parlar,
- stadyum tribünleri stadyumun kendi uzak koltuk modeliyle (renkli bloklar).
Bütün dünya için ~88 bin üçgen; 128 m'lik parçalara bölünmüş — kamera dışındaki ve gerçek binası tam çizilen
parça hiç çizilmez. Kurulumu ~0,2-0,3 sn işlemci (arka planda, parça parça).
Acil kapatma (tek cihaz): `localStorage['neon.noFar'] = '1'`.

## Zorunlu güncelleme
`BUILD 234`, `minBuild 234`.

## Not
Bölge sistemi (dış dünya gidilince kurulur) bir sonraki sürüm: v235.
