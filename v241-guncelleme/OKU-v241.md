# v241 — Şehir ↔ park uyumu, karargah / pist / gişe düzeltmeleri

v240'ın üstüne. Kurallar ve indeksler DEĞİŞMEDİ. Fonksiyon: `shopAction` (2. durak yer değiştirdi →
otobüs işinin durak verisi). Firestore okuma / yazma değişmedi.

## Şehir ↔ Neon Kent Ormanı
- **Yürüyüş yolları** (`organik/parkLinks.js`, parktaki toprak yollarla aynı görünüm, bank / lamba / çöp kutusu):
  - Park kenarı yolu: banka caddesinin ucundan doğuya, ana kapıdan (x 20) geçer.
  - Bulvardan (x 40) binaların arasından park kenarı yoluna.
  - Bulvardan (x 133) şantiye ile benzinlik arasından parka.
  - Bulvarın doğu ucundan (x 198) benzinliğin yanından parka.

  Parktaki yollar bu kapılardan başlıyor (`PARK_GATES` −60, 20, 133, 198). Yolların üstünde ağaç yok.
- **Zemin:** şehrin zemin kareleri parka 3 m taşar. O şeritte park zemini şehrinkini birebir izliyor,
  sonra yokuşla iniyor. Eskiden 30 cm aşağıda kalıyordu, kenarda basamak vardı.
- **Bisikletçi** ana kapının (x 20) yanına taşındı. Eskiden şantiyenin arkasında sıkışıktı.

## Diğer düzeltmeler
- **Karargah girişi:** çakıllı yol x 201'den başlıyordu; şehrin kaldırımının ve asfaltın üstüne taşıyordu,
  yol kenarındaki şev asfaltın içinden çim olarak çıkıyordu. Artık kaldırımın bittiği yerden (x 205,6)
  başlıyor.
- **2. durak (Silah Mağazası · Konteyner):** kavşaktaki yaya geçidinin üstündeydi, 14 m güneye alındı.
- **Gişe (HGS) geçişi:** otoyolla geçiş katmanı aynı yerden başlıyor. Arada 0,5 m'lik otoyol şeridi kalıyordu.
- **Pist girişi:** v239'da otoyol 400–470 arasında da 10,6 m'de kalınca Neon Petrol pistten 5,7 m yüksekte
  kalmıştı ve pist yolu dik yokuş olmuştu. Otoyol artık gişeden sonra iniyor; 400'den sonrası v238'deki gibi.
  Pist yolunun asfaltı da çiziliyor (önceden kumdan geçiliyordu) ve kapının altından pistin asfaltına
  kadar uzanıyor.

## Ölçüm
Çizim ~250, üçgen ~230 bin, geometri 30,9 MB, doku 65,2 MB, JS 274 MB (v240 ile aynı düzeyde).

## Testler
`tests/city` + `tests/ui` 166/166, meslek testleri 11/11, derleme sorunsuz.
