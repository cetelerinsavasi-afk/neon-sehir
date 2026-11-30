# v230 güncellemesi

Yükleme: `v230-yayinla.bat` (dosyaları kopyalar → testler → derleme → **Firebase fonksiyonları** → commit → push).

## Şüphe sekmesi (Mekanlar › Şüphe)
- Listenin en üstünde isimsiz, emojisiz bir "Bağış Yap (1.000 altın)" kartı çıkıyordu. Sebep: v221'de eklenen
  yol kenarı satıcıları (`yol_satici`, bağış / haraç yok) satıcı listesine girmişti. Artık sadece 6 seyyar satıcı listelenir.
  Sunucu zaten bu kartla yapılan bağışı reddediyordu; kimse altın kaybetmedi.

## Şampiyona ödülleri
- En büyük 4 ödül: 25 sn altı **400.000** (500.000 idi) · 26 sn altı **300.000** (350.000 idi) · 27 sn altı 200.000 · 28 sn altı 150.000.
  Diğer kademeler aynı.
- "Üstün Cabrio şampiyonu" başarısı: 26 sn altı ödülü artık 300.000 (açıklama: 300.000 / 400.000).

## Neon Borsa — Cafe ve Bar hisseleri kalktı
- İki hisse listeden ve borsadan çıktı (alım-satım yok).
- **Tek seferlik ödeme** (fonksiyonlar yüklendikten sonraki ilk saat başı, xx:01):
  - Hissenin toplam değeri = herkes sırayla satsa piyasadan çıkacak tutarın tamamı (komisyonsuz).
    Hisse başı = toplam değer / hisse sayısı. Herkes elindeki hisse kadar alır (önce satan avantajı yok).
    Örnek: 30 hisse satılmışsa hisse başı 15.500 altın.
  - Toplanmamış hisse geliri de ödenir (borcu olanın gelirinin yarısı borca — toplamadaki kural; hisse parası borca gitmez).
  - Her hissedara SMS: "Cafe ve Bar hisseleri oyundan kalktı. Elindeki 10 Cafe + 5 Bar hissen için … altın ödendi."
- Güvenlik: her oyuncu kendi işleminde ödenir ve cafe/bar alanları aynı yazmada silinir → iş yarıda kalıp tekrar çalışsa
  da kimse iki kez ödenmez. Diğer hisseler, biriken gelirleri ve 20 gün sayacı dokunulmaz. Ödeme bitmeden 20 gün
  tasfiyesi çalışmaz; gece gelir dağıtımı beklemez. Bitince `borsa/piyasa`dan iki hisse silinir, `kafeBarKapandi` bayrağı konur
  (`borsa/kafeBarKapanis`: plan + ödenen oyuncu sayısı).
- Cafe ve Bar mekânları oyunda aynen duruyor (gelirleri zaten v219'dan beri hissedarlara gitmiyordu).

Firestore: tek seferlik — hissedar sayısı kadar okuma + oyuncu başı 1 yazma + 1 SMS. Sonra saatte yalnızca 1 okuma
(bayrak kontrolü, piyasa belgesi).

`minBuild` 230: eski sürümdeki oyuncular boştayken sayfa bir kez yenilenir.
