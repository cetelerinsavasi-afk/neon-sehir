# v239 — Neon Şehir organik harita (kıvrımlı yollar, yokuşlar)

Neon Şehir'in içi prototipteki (organik-sehir-prototip-v8) yeni yerleşimle değişti. Şehrin dışı
(otoyol, köyler, Kervankent, pist, maden, karargahlar…) **aynı**. Mekânların dış görünüşü oyunun kendi
binaları (prototipteki yeni dış cepheler bu sürümde yok).

Kurallar ve indeksler DEĞİŞMEDİ. **Fonksiyon: sadece `shopAction`** (meslek işleri yeni haritanın
noktalarını ve yol mesafelerini kullanıyor). Oyuncu verisine dokunan geçiş yok. Firestore okuma /
yazma sayısı değişmedi (harita verisi pakette, sunucudan okunmuyor).

## 1. Ne değişti (oyuncunun gördüğü)
- Kıvrımlı caddeler, yokuşlar / inişler, kaldırımlar, refüjler, merdivenler; sanayi ayrı bölge.
- Mekânlar yeni yerlerinde, kapıları yola bakıyor. Ev kendi yükseltisinde (içi aynı).
- Otobüs hattı 13 durak. İstek üzerine: bar önündeki durak **cafenin önüne**, berber–dönerci
  arasındaki 12. durak **eczane–terzi arasına** alındı.
- Meslekler (otobüs, taksi, tır, ambulans, kurye, çekici…): alış / bırakış noktaları yeni yollarda;
  ücret yolun **gerçek uzunluğuna** göre (kuş uçuşu değil). Liman yükleme cebi rıhtımda (sarı YÜKLEME).
- Amca hikâyesi, soygun kaçışı, aktivite parkı (basket / kaykay), otoyol bağlantısı yeni haritaya göre.
- Mini harita ve büyük harita yeni yolları çiziyor.

## 2. Performans — telefonu zorlamadan
Prototip olduğu gibi oyuna girseydi: **444 çizim çağrısı, 1,37 milyon üçgen, 74 MB geometri.**
Oyundaki altyapı (bölgeler, parça akışı, uyuyan nesneler, uzak katman, doku park) korunup yeni harita
ona uyduruldu:

| Ölçüm (telefon, varsayılan kalite, 8 nokta × 2 yön ort.) | Eski şehir | v239 |
|---|---|---|
| Çizim çağrısı | 195 | ~243 |
| Üçgen | 182 bin | ~228 bin |
| Geometri belleği (GPU) | 22 MB | ~30 MB |
| Doku belleği | ~67 MB | ~66 MB |
| JS belleği (oyun içi) | ~276 MB | ~270 MB |
| Şehir kurulumu (masaüstü) | 2,4 sn | ~3,3 sn |
| İlk görüntü | ~5,5 sn | ~6,2 sn |

Yapılanlar:
- **Zemin / yol ızgaraları önceden hesaplandı** (`organik/gridData.js`, gzip ~150 KB): telefonda açılışta
  hesap yok. Harita değişirse `node scripts/organik-izgara.mjs` yeniden üretir (test eski kalırsa uyarır).
- Arazi 64 m'lik karolar (yol altı boş), yol yüzeyi paylaşılan köşeli tek ağ, otoyol çizgileri yok.
- Yollar / kaldırımlar / bordürler 64 m karolar; renkli parçalar birleştirilir (renk korunur);
  uzak katmana girmesi gereksiz zemin parçaları uzak katmandan çıkarıldı.
- Durak tabelaları tek doku, gökyüzü ve konteyner dokuları yarım boy (görünür fark yok).
- Kalite kademeleri **değişmedi**: kimse en düşüğe zorlanmıyor.

Not: tepeden bakınca çizim sayısının arttığı birkaç nokta Ev'in hareketli parçalarından (kapı, ışıklar).

## 3. Eski sürümde kalan oyuncu
- `minBuild 239`: açık sayfalar boşta iken bir kez yenilenir.
- Sunucu: eski sürüm iş başlatmak isterse "Şehrin yeni haritası geldi. Oyunu yenileyip tekrar dene."
  (eski noktalarla iş yapılamaz). Yarıda kalan eski iş kaydı (tarayıcıda) devam ettirilmez.

## 4. Açık kalanlar (sonraki adım önerisi)
- **Ana ekrandaki resimli şehir haritası** (`sehir-haritasi.webp`) eski yerleşimi gösteriyor; tıklayınca
  ışınlanma doğru yere gider ama resim yeni haritayla uyuşmuyor. Yeni resim gerekiyor.
- Prototipteki yeni dış cepheler (casino, belediye, camii, karakol, netkafe, spor, banka, haber) ayrı
  sürümde eklenebilir.
- Pazar prototipteki gibi kalktı. MADEN / FAR iş uzunlukları aynı bırakıldı.

## Testler
- `tests/city` + `tests/ui`: 166/166.
- Fonksiyonlar: 532 geçti; başarısız 4 test (v145 ×3, fleet ×1) v238'de de aynı şekilde başarısız.
- Yeni: `tests/city/organik.test.mjs` (ızgara güncel, duraklar, noktalar asfaltta, yol ağı bağlı,
  kenar yükseklikleri), `tests/city/kurye.test.mjs` yeni haritaya göre.

## Değişen dosyalar
- Yeni: `src/components/City/organik/*`, `functions/cityOrganicData.js`, `functions/cityRoadDist.js`,
  `scripts/organik-izgara.mjs`, `scripts/organik-isler.mjs`, `tests/city/organik.test.mjs`
- Şehir: `world/outerWorld.js`, `world/route.js`, `world/map.js`, `cityEngine.js`, `cityJobs.js`,
  `cityHeist.js`, `cityExtras.js`, `CityScreen.jsx`, `story/storyData.js`, `preview/city-app.jsx`
- Sunucu: `functions/cityJobsData.js`, `functions/jobs.js` (+ testleri)
- Sürüm: `src/lib/forceUpdate.js` (239), `public/neon-flags.json` (minBuild 239)
