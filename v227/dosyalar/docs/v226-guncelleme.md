# v226 — Çete yasaklı madde ekonomisi, karargahta 3D avatar, atma / kasma düzeltmeleri, açılış hızı

Yükleme: `v226-yayinla.bat` (dosyaları kopyalar → testler → derleme → **Firebase fonksiyonları** → commit → push → Cloudflare).
Firestore / RTDB kuralları ve indeksler DEĞİŞMEDİ. Oyuncu verisine dokunan geçiş yok. Firestore okuma / yazması artmaz (azalır).

## 1. Çete yasaklı madde
- **1.250 hatası**: sunucu siparişte tanesi 1.000 alıyordu ama sipariş ekranı mağaza fiyatının yarısını (2.500 / 2 = 1.250)
  gösterip limiti de 1.250'ye göre hesaplıyordu → üye başına 3.000'lik hakta sadece 2 adet seçilebiliyordu. Silahta da ekran
  %50 gösteriyordu (sunucu %25 alıyor). Artık ekran sunucunun hesabının aynısını kullanır (`gangConstants.js › orderUnitPrice`).
- Üye başına sipariş hakkı **3.000 → 5.000** (= 5 adet).
- Tır ulaşınca otomatik satış **1.500 → 2.000** (1.000'e al, 2.000'e sat — silah / araba gibi 2 kat).
- Şüpheli adama **güvenli satışta çeteye 500 → 1.000**.
- v196 geçişinin (bir kez çalıştı) hesabı eski fiyatta sabitlendi — geçmiş etkilenmez.

## 2. Karargahta (ve teşkilatta) 3D avatar + hızlı yürüyüş
- Karargah / teşkilat / 3D mekân ekranındaki oyuncular artık şehirdeki **3D avatarın aynısı** (`City/avatarLook3.js`).
  Yürüme yönüne döner, oturunca koltuğun yönüne bakar, dans / selam vb. hareketler, eldeki yiyecek / silah elde.
- Yürüme hızı şehirdeki gibi **6,2 m/sn** (eskiden 3). Diğer oyuncuların takibi de buna göre.
- 3D görünüm hazırlanırken (en çok 2,5 sn) 2D figür gösterilmez; hazırlanamazsa (eski cihaz) 2D figür yedek olarak çizilir.

## 3. Atma / kasma / donma
- **Şehir arkada beklerken dinlemeyi bırakır**: karargah / ev / işletme şehrin üstündeyken şehir, kapının önünden geçen herkesi
  indirip (görünmeyen şehirde) figür / doku kurmaya devam ediyordu. Artık 3 sn sonra dinleme bırakılır, giden oyuncuların
  dokuları 10 sn'de bir süpürülür; dönünce ~1 sn içinde herkes geri gelir. (RTDB indirmesi azalır.)
- **Mekânda kalıcı Firestore'a düşme kalktı**: telefonda 3 kısa ağ kopması (zaman aşımı) mekândaki canlı konumu oturumun
  sonuna kadar Firestore'a çeviriyordu (her ~0,65 sn yazım + odadaki herkese okuma → kasma ve maliyet). Artık sadece 30 sn
  ara verilir; ayrıca aynı anda tek konum yazımı gider (ağ yavaşken yazımlar birikip sonra topluca gitmez).
- **Karargahta kalabalık kasması**: her konum kaydında odadaki herkesin avatarı (~8 KB) metne çevriliyor ve ad etiketleri
  yeniden yazılıyordu (5 kişide saniyede ~75 kez). Aynı avatar / ad gelince hiçbir şey yapılmaz.
- **Bellek**: 3D mekânda 2D figür dokuları baştan çizilmez (sadece yedek); telefonda küçük (208×377); önbellekten düşen doku
  ekran kartından da bırakılır. 3D mekânlarda telefonlar ilk kez gölgesiz "düşük" seviyeden başlar (rahatsa kendiliğinden yükselir).
- **Mekândan düşme**: nabız yazımı başarısız olursa 60 sn yerine ~5 sn sonra yeniden denenir; kayıt düşerse yeniden girişte
  geçici hata (soğuk başlangıç / ağ) 3 kez daha denenir (eskiden hemen "Evden ayrıldın").
- **Çökme kaydı** karargah / mekânda da tutulur (v225'teki gibi, `st: 'karargah' | 'mekân'`). Admin şehre girince önceki
  oturum ön plandayken kapandıysa özeti görür. Sunucuya hiçbir şey gönderilmez.

## 4. Açılış
- Şehrin dünyası oturum (giriş) beklenmeden hazırlanmaya başlar — ikisi art arda değil aynı anda.
- Avatar önce varsayılan → 2D → 3D dönüşmez: oyuncu belgesi en çok 3 sn beklenir, kendi avatarının 3D görünümü sıranın en
  başından hazırlanır ve 2D figür gösterilmez (en çok 3 sn; sonra yedek 2D).
- Yakındaki oyuncular da doğrudan 3D belirir (en çok 2,5 sn; uzaktan gelip yaklaşan figür hiç gizlenmez).
- Mini haritanın ilk kurulumu şehrin göründüğü ilk andan ~0,6–1,5 sn sonraya (telefon boştayken) ertelendi.
- Diğer oyuncular / SMS / bildirimler zaten aşamalı geliyordu (v167 açılış sırası) — değişmedi.

## 5. Zorunlu güncelleme
`BUILD 226`, `minBuild 226` — eski sürümdeki oyuncu boştayken sayfası bir kez yenilenir.

## Testler
- `functions`: `scripts/v196-economy.test.mjs` (5.000 hak, 2.000 satış), `scripts/park-safe-sale.test.mjs` (çeteye 1.000).
- `tests/ui/v195-ui.test.mjs` (istemci fiyatı = sunucu), `tests/city/city-net-away.test.mjs` (örtülüyken dinleme).
