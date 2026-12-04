# v242 — Çarşı dükkânları, pist girişi, şehir ↔ park / karargah, araba taklası, yerden kalkma

v241'in üstüne. Firestore kuralları ve indeksler DEĞİŞMEDİ. Fonksiyon yüklenmez.
**RTDB kuralı:** araba kaydına `fl` alanı eklendi (takla / ters duran arabanın açısı, −3,2…3,2) → `firebase deploy --only database`.
Bat dosyası kuralı push'tan ÖNCE yükler (eski kuralla yeni alan reddedilirdi).

## Çarşı dükkânlarında düğme çıkmıyordu
Berber, butik, petshop, aksesuarcı, kostümcü, takı & şapka (ve resim / müzik stüdyosu) bölgeleri `y: 0,16` veriyordu.
Organik şehirde parseller 3–11 m yüksekte olduğu için oyuncu "1,6 m'den uzak" sayılıyor, düğme hiç çıkmıyordu.
Bölgenin yüksekliği artık kitin zeminine göre (`cityEngine` › bölge listesi).

## Pist girişi: şerit şerit farklı yol parçaları
Neon Petrol → pist kapısı arasında üst üste iki yol vardı (köy yolu dokulu şerit + pist asfaltı), ayrıca köy yolu
petrolün zemininden ~0,56 m aşağıdan başlıyordu. Artık tek parça pist asfaltı: Neon Petrol'ün zemininden pist
girişinin asfaltına yumuşakça iner, başı petrolün asfaltına kadar uzanır (`world/pist.js`, `world/roadsideGeo.js`).

## Şehir ↔ Neon Kent Ormanı / karargahlar
- **Kenar şeridi:** şehrin zemin kareleri kuzeyde ve doğuda kenardan ~3 m dışarı taşıyordu ve şehrin yüksekliğinde
  düz devam ediyordu → parkın zemininin 15–20 cm üstünde kalıp parkın yollarını örtüyor, ucunda basamak bırakıyor,
  yürürken ayak gömülüyordu. Şerit artık kenardan dışarı doğru 1 m iner (dış arazinin altına girer); fizik de aynı
  yüksekliği kullanır (`gridCore › cityLipH`, `outerWorld › W.groundAt`).
- **Yürüyüş yolları kaldırıma çıkmıyor:** yolların ucu kaldırımın / asfaltın üstündeyse kırpılır, yol kaldırımın arka
  kenarında başlar (kaldırımın altına 1 m girer, boşluk yok). Yol zemine oturur.
- **Park yolları şehirdeki yollara değiyor:** kapı yolları şehrin kenarından başlar (eskiden 1,2 m içeriden başlayıp
  taşan zeminin altında kalıyordu → iki yol arasında çim boşluk).
- **Yolun başında bank yok:** şehirdeki yürüyüş yollarında ilk / son 12 m, parkın kapı yollarında ilk ~20 m boş.
- **Karargah yolu:** çakıl kaldırımın kenarından başlar (arada çim şerit / çentik kalıyordu). Yolun düzlemesi şehrin
  altında araziyi yükseltmiyor (caddenin asfaltının içinden çim üçgen çıkıyordu).

## Araba fiziği
- **Takla:** yana kayarken (drift / savrulma) bordüre, basamağa, duvara takılınca, arazide hızla yan kayınca ya da sert
  yan çarpmada araba kayma yönüne devrilir; rampadan yana yatarak uçunca havada yuvarlanır. Gövde kutu gibi
  yuvarlanır: her yüzüne çarptığında hız kaybeder, tekerleklerine, yanına ya da tavanına yerleşir (`carFlip.js`).
- **Ters kalma:** yan / ters kalan arabada gaz tutmaz, yerde kayarak durur. Sola / sağa basılı tutunca gövde sallanıp
  döndürülür (tekerleklerine gelince yeniden sürülür). Ekranda kısa ipucu çıkar. Diğer oyuncular da ters görür (`fl`).
  İki teker, at, deve, bisiklet hariç (onların fırlaması v216'daki gibi).
- **Giderken inince:** araba durmaz, gazı bırakılmış gibi yoluna devam eder (yokuş, sürtünme, duvara çarpma). 30 km/sa
  üstünde inilirse sürücü kapıdan atlar: yere düşer, yuvarlanır, kalkar. Işınlanma / mekâna girme gibi otomatik
  inişlerde araba eskisi gibi durur.

## Yerden kalkma
Eskiden gövde 1,1 sn'de yattığı açıdan dimdik duruşa dönüyordu. Artık yattığı yöne göre (`getUp.js`):
- yüzüstü: eller omuzların altına → itip dizlerin üstüne → tek dize kalkış (bir ayak önde) → ayağa (~2 sn)
- sırtüstü: doğrulup oturma (eller arkada) → dizleri çekip çömelme (kollar önde) → ayağa (~1,75 sn)

## Testler
`tests/city` + `tests/ui` 173/173 (yeni: `carflip.test.mjs`, 7 test), meslek testleri 11/11, derleme sorunsuz.
