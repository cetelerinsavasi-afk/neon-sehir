# v233 — Uyuyan nesneler (kasma) + uzak dokular sıkıştırılır (bellek)

Yükleme: `v233-yayinla.bat` (v232'yi de içerir — v232 yüklenmediyse onu da yükler).
Firestore / RTDB kuralları, indeksler, Firebase fonksiyonları DEĞİŞMEDİ. Okuma / yazma yok — tamamen telefonun içinde.
Oyuncu verisine dokunan hiçbir şey yok.

## 1. Uyuyan nesneler (`City/matrixSleep.js`)
**Sorun (ölçüldü):** sahnede ~34.000 nesne var; three.js HER KAREDE hepsinin konumunu baştan hesaplıyordu. 3 saniyede
sadece ~50'si hareket ediyor. Üstelik sahnenin kökü her kare kendini "değişti" sayıp bütün ağacı zorla güncelletiyordu.
Bu, şehirde her yerde kare başına işlemcinin en büyük kalemiydi.

**Çözüm:** 3 sn kıpırdamayan nesnenin hesabı durur, içi tamamen durgun gruplar hiç gezilmez. Kıpırdayan / içine bir şey
eklenen nesne çizimden hemen önce fark edilip aynı karede uyanır (oyuncunun 60 m çevresi her kare, uzaklar ~0,3 sn'de bir tur).
Oyuncular, araçlar, NPC'ler, hayvanlar hiç uyumaz. Sahnenin kökü sabitlendi.

| (önizleme, telefon ayarı) | önce | sonra |
|---|---|---|
| Her karede gezilen nesne | 34.373 | ~3.100 |
| Her karede matris çarpımı | 34.718 | ~4.100 |
| Kare başına işlemci (sokak) | 30,6 ms | 17,7 ms |
| Kare başına işlemci (pazar) | 28,7 ms | 16,2 ms |
| Kare başına işlemci (stadyum önü) | 29,4 ms | 19,2 ms |
| Kare başına işlemci (otogar) | 25,3 ms | 14,8 ms |

Doğrulama: yürürken / ışınlanırken bütün dünya matrisleri uykusuz hesapla birebir aynı (`tests/city/matrix-sleep.test.mjs`
+ önizlemede 37.000 nesnelik karşılaştırma). Bellek farkı yok. Acil kapatma: `localStorage['neon.noSleep']='1'`.

## 2. Doku park alanı (`City/texPark.js`)
**Sorun (ölçüldü):** tabela / cephe / yazı dokuları için ~640 tuval, ~104 MB; çizildikten sonra oyun boyunca bellekte.
**Çözüm:** sadece birleşik şehir parçalarının kullandığı, değişmeyen dokular: kullanan parçaların hepsi uzaktaysa ya da
doku zaten ekran kartındaysa tuval PNG'ye sıkıştırılır ve bırakılır. Parça yeniden görünmeden önce doku açılır (o arada
uzak şehir silüeti yerini tutar). Başka bir yerden beklenmedik kullanılırsa yüklendiği an açılır. Soygun videosu ve
Sixtagram fotoğraf motoru çizmeden önce bütün dokuları açar; canlı şehirde fotoğraf, çekildiği yerin dokularını açar.

Ölçüm: tuval belleği **103,7 → 65,0 MB** (2,5 dk içinde, arka planda). Görünen hiçbir parçada eksik doku yok (ışınlanma
dahil, 5 yerde denendi). Acil kapatma: `localStorage['neon.noTexPark']='1'`.

## Zorunlu güncelleme
`BUILD 233`, `minBuild 233`.

## Testler
`tests/city/matrix-sleep.test.mjs` (yeni) + v232 testleri + bütün istemci testleri (156 / 156).

## Sıradaki (plan)
- v234: bölge sistemi — dış dünya gidilince kurulur; soygun videosu / fotoğraf sadece gereken bölgeyi kurar.
- v235: kullanılmayan bölge bellekten silinir + ağır yerlerin (festival, pist, benzinlikler) sadeleştirilmesi.
