# v232 — Uzak şehir silüeti, daha az bellek, parça yükleme takılması

Yükleme: `v232-yayinla.bat` (kontrol → kopyala → testler → derleme → commit → push).
Firestore / RTDB kuralları, indeksler, Firebase fonksiyonları DEĞİŞMEDİ. Okuma / yazma yok — tamamen telefonun içinde.
Oyuncu verisine dokunan hiçbir şey yok.

## Analiz (önizlemede telefon ayarıyla ölçüldü)
| Konu | Bulgu |
|---|---|
| Helikopter / uçak / hızlı araçta şehir görünmüyor | Telefonda gerçek binalar ~100 m'ye kadar çiziliyor, sis 120 m'de tamamen kapanıyordu. Sis kameradan ölçüldüğü için 100 m yükseklikteki helikopterden altındaki şehir bile sise gömülüyordu. Görüşü uzatmak (gerçek binalarla) 650 bin üçgen + 1.100 çizim çağrısı demek → telefon kaldırmaz. |
| Bellek (atma) | Birleşik şehir geometrisi ~194 MB. Bunun %37'si (2,5 milyon köşe) **yuvarlak kutulardı** (park etmiş arabalar + mekân eşyaları): three.js'in yuvarlak kutusu köşe paylaşmıyor, aynı kutu 900 yerine 216 köşeyle yapılabiliyor. |
| Gezerken takılma | Uzaklaşan parçanın ekran kartı kopyası 5 sn sonra bırakılıyor, sınırda dönünce aynı parça yeniden yükleniyordu; yeniden yükleme bütçesi parça SAYISIYLA (11 MB'lık parça ile 20 KB'lık aynı sayılıyordu). |
| Açılış | Süre çoğunlukla şehrin kurulması / birleştirilmesi (köşe sayısıyla orantılı) + ilk karede gölgelendirici derlemesi. |
| Mobilya / iç mekân | Zaten yapılıyor: eşyalar yakında tam, uzakta hiç çizilmiyor; telefonda mekân içi sadece 32 m'ye yaklaşınca kuruluyor, 110 m'de bırakılıyor. |

## Ne değişti
### 1. Uzak şehir silüeti (`City/farProxy.js`)
Oyun açıldıktan ~1 sn sonra, boşta, parça parça (telefonda ~1 sn işlemci, kareler arasına yayılarak) her bina
parçasından düşük ayrıntılı bir blok silüeti çıkarılır: çatıların yüksekliği, çatı ve duvar renkleri, gölgelendiricide
pencere deseni, gece bazı pencereler yanar. Bütün dünya için ~13 bin üçgen, **tek çizim çağrısı**.
- Gerçek parça tam çizildiği yerde silüet gizlenir; gerçek parça uzakta, bellekte sıkıştırılmış ya da henüz
  yükleniyorsa silüet onun yerini tutar → bina yok olmaz / birden belirmez.
- Sis ve görüş artık silüetin mesafesine kadar (kademe başına 1200 / 1000 / 800 / 650 m). Gerçek binalar eskisi gibi
  yakında (kalite seviyesine göre). Arazi de silüetle birlikte uzağa çizilir (ağaçlar eskisi gibi).
- Aynı karenin (32 / 96 m) parçaları artık birlikte görünür / gizlenir (yarım kare kalmaz).
- Mekân içindeyken ve karargahta silüet yok (eskisi gibi).
- Acil kapatma (tek cihazda): `localStorage['neon.noFar'] = '1'`.

### 2. Bellek: yuvarlak kutular indeksli (`lib/roundedBox.js`)
Görüntü birebir aynı (aynı köşe konumları, normaller, uv'ler — testte doğrulandı). Arabalar (`vehicles.js`) ve eşya
kataloğu (`houseCatalog.js`). Ayrıca telefonda kıvrımlı gövde parçaları (araba gövdesi, bazı eşyalar) daha az parçalı.
Ölçüm: birleşik geometri **194 → 144 MB** (−%26); ekran kartına giden veri de aynı oranda azalır. Şehir kurulumu da kısalır.

### 3. Takılma
- Görüş sınırının hemen dışındaki parça (40 m pay) hemen bırakılmaz (en geç 20 sn) → sınırda dönünce yeniden yükleme yok.
- Yeniden yükleme bütçesi boyutla: bir turda en çok ~2,5 MB (küçükler birlikte, dev parça tek başına).
- Silüetin gölgelendiricisi arka planda derlenir (eklendiği anda donma olmaz).

## Ölçümler (önizleme, telefon ayarı, aynı makine)
| | v231 | v232 |
|---|---|---|
| Birleşik geometri (bellek) | 194 MB | 144 MB |
| Açılış (ilk kare) | 12,0 sn | 10,6 sn |
| Motor kurulumu (tek blok) | 4,6 sn | 3,9 sn |
| Silüet kurulumu | — | ~0,3 sn işlemci (arka planda) |
| Helikopterden şehir | sis | şehrin tamamı görünür |

## Bu sürümde OLMAYAN
Açılışta dış dünya hâlâ tek seferde kuruluyor. Asıl büyük kazanç uzak bölgeleri hiç kurmadan başlamak; yürüme / araç
ızgaraları, kapılar, NPC'ler bu bölgelere bağlı olduğu için ayrı ve prototipli bir adım olmalı.

## Testler
`tests/city/rounded-box.test.mjs` (yuvarlak kutu birebir aynı), `tests/city/far-proxy.test.mjs` (bina yüksekliği,
düz tepe, direk / yol sütun olmaz) + mevcut bütün istemci testleri (154 / 154).

## Zorunlu güncelleme
`BUILD 232`, `minBuild 232`.
