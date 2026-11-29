# v227 — Bölge akışı: gittiğin yer açılır, uzakta kalan yer bellekten çıkar

Yükleme: `v227-yayinla.bat` (v226'nın değişikliklerini de içerir; v226 yüklenmemişse onu da yükler).
Firestore / RTDB kuralları, indeksler DEĞİŞMEDİ. Okuma / yazma yok — tamamen telefonun içinde.

## Ne değişti
Şehrin ve dış dünyanın sabit binaları, yolları, ağaçları "birleşik parçalar" hâlinde durur (şehirde 32 m,
dışarıda 96 m'lik kareler, toplam ~2.600 parça). Ekran kartı tarafında uzak parçalar zaten bırakılıyordu, ama
telefonun normal belleğinde HEPSİ oyun boyunca duruyordu (telefonda ölçülen: ~190 MB geometri).

Artık uzaktaki parça **soğutulur**: geometrisi kayıpsız sıkıştırılıp (gzip, ~4,7 kat küçük) tarayıcının ayrı
deposuna konur, ham hâli bellekten çıkar. Yaklaşınca **açılır** — görüntü birebir aynı.
Sadece telefonda (bilgisayarda bellek bol, eskisi gibi). Kod: `src/components/City/chunkStream.js` + `cityEngine.js › streamTick`.

Ölçüm (önizleme, telefon ayarı):
- Karargah / ev / işletme şehrin üstündeyken: geometri **190 → 105 MB** (15 sn içinde).
- Şehirde dolaşırken: şehir dışının uzak kısımları (~15-25 MB) zamanla soğur; şehirden çıkınca şehrin uzak kısımları da.

## Olası sorunlar → çözümleri
| Sorun | Çözüm |
|---|---|
| Hızlı araç (otoyol, 300 km/s'ye kadar), helikopter: parça açılmadan önüne gelir | Açma mesafesi hıza göre büyür (`hotRange`: görüş + 150 m + hız × 7 sn). Test: 85 m/sn'de şehirden çıkış → görüş içinde hiç kapalı parça yok. |
| Ticari araçlar (tır uzun yol / Kervankent, otobüs, taksi, ambulans) | İş rotaları, duraklar, teslim noktaları geometriye bağlı değil (rota verisi ayrı) — etkilenmez. Görüntü yukarıdaki hız kuralıyla gelir. |
| Işınlanma / haritadan mekâna tıklama | Varılan yerin parçaları hemen açılır (en yakın 24'ü aynı anda); bu sırada en çok 0,7 sn eski kare ekranda kalır, bina "sonradan belirmez". Test: şehir dışından şehre ışınlanma → ~0,15 sn'de tamam. |
| Şehir içinde harita tıklamaları / hikâye sahneleri | Sen şehirdeyken şehrin parçaları hiç soğutulmaz. Şehir dışından dönünce şehrin kalanı da yavaş yavaş açılır. |
| Şehirden çıkınca görüş birden uzuyor (100 → 380 m) | Şehirdeyken de dış dünya için uzak görüşün %70'i esas alınır → kapıya vardığında parçalar zaten açık. |
| Sınırda gidip gelme (sürekli aç-kapa) | Soğutma sınırı açma sınırından 200 m dışarıda; yeni açılan parça 30 sn soğutulmaz; parça ancak 20 sn görünmeyip ekran kartından da bırakıldıysa soğur. |
| Çarpışma, yürüme, çatıya çıkma, araç engelleri | Bunlar ayrı ızgaralardan ve birleştirilmemiş parçalardan; birleşik parçalara hiç bakmaz → etkilenmez. Soğuk parça sahneden çıkarılır (ışın atılmaz). |
| Sixtagram şehir fotoğrafları (başka bir yerde çekilmiş) | Çizimden önce fotoğrafın çekildiği yerin parçaları açılır (en çok 3,5 sn). Test edildi. |
| Karargah / ev / işletme açıkken | Şehir zaten çizilmiyor: yakın çevre dışındaki her şey soğutulur (en büyük kazanç). Dönünce kapının çevresi hemen açılır. |
| Diğer oyuncular, arabaları, NPC'ler, hayvanlar | Birleşik parça değil → etkilenmez. |
| İşlemci: sıkıştırma / açma takılma yapmasın | Sıkıştırma tarayıcının kendi (yerel) işi; aynı anda en çok 3 soğutma, açılacak parça varken soğutma bekler, önce yakın / bakılan yön. |
| Bellek bekçisi (v225) baskı görürse | 45 sn boyunca uzak parçalar daha erken soğutulur. |
| Eski telefon (Android WebView < 80, iOS < 16.4) | Tarayıcı desteklemiyorsa akış kapalı, eskisi gibi çalışır. |
| Beklenmedik hata | Sıkıştırılamayan parça bir daha denenmez (bellekte kalır); açılamayan 3 kez yeniden denenir. Acil kapatma: cihazda `localStorage['neon.noStream'] = '1'`. |
| Soygun videosu, fotoğraf motoru | Kendi ayrı motorları; akış onlarda kapalı. |
| Çökme kaydı | `neon.mem` kaydına `cold` (soğuk parça) ve `svd` (kazanılan MB) eklendi; admin uyarısında görünür. |

## Bu sürümde OLMAYAN
Açılışta dünya hâlâ tek seferde **kuruluyor** (sonra uzaklar soğuyor). Açılışı hızlandırmak için uzak bölgelerin
hiç kurulmadan beklemesi gerekir; bu, bölge kurucularının (otoyol kenarı, pist, Kervankent) bölünmesi demek ve
yürüme / araç ızgaraları, mekân kapıları, NPC'ler onlara bağlı. Ayrı adım olarak, önce prototiple yapılmalı.

## Zorunlu güncelleme
`BUILD 227`, `minBuild 227`.

## Testler
`tests/city/chunk-stream.test.mjs` (kayıpsız paketleme, karar mesafeleri) + v226 testleri.
