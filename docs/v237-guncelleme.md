# v237 — Cami minderleri, savaş hatırlatmaları, ayak gömülmesi, gök fotoğrafı, menajer paneli

Yükleme: `v237-guncelleme/v237-yayinla.bat` (dosyalar projede; kopyalamaz). `BUILD 237`, `minBuild 237`.
Sunucu değişikliği VAR: `functions/index.js` (menajer 3 gün kuralı + çekim SMS'i) — fonksiyonlar yüklenmeli.

1. **Cami minderleri** — rahle önündeki minderler kapıya bakıyordu → rahleye / kıbleye (−z); dilenci köşesindekiler
   kapı tarafına. Minderde oturan rahleye döner (`TABLE_RE` + rahle). `layouts.js MOVE.camii`, `cityEngine.js`.
2. **Savaşa katıl** — çete ve polis savaşı ayrı hatırlatma. İkisi de açıksa üstte "⚠️ Sadece biri için savaşabilirsin",
   altında "Çeten için…" (→ çete paneli) ve "Polisler için…" (→ teşkilat paneli). Hak ortak (3 saatlik dilim):
   birine katılınca ikisi de söner. `alerts.jsx`, `useOnboarding.js`, `OnboardingPanel.jsx/.css`.
3. **Ayak gömülmesi** — belediye revakı (30 cm) + basamaklar yürüme yüksekliği olarak kayıtlı (`venues.js`, kit.height);
   pist girişi araç kapısının önündeki asfalt yama (9 cm) yürüme zemini (`roadsideGeo.js`).
4. **Gökyüzü fotoğrafı** — fotoğraf karesinde gök kubbesi canlı kameranın yerinde / ölçeğinde kalıyordu (çizim
   mesafesinin dışında → kesik, düz renk). Artık fotoğraf kamerasına konur, sonra geri alınır (`cityEngine.js shoot`).
5. **Menajer paneli** yeniden tasarım (`FutbolMenajer.jsx` + yeni `FutbolMenajer.css`).
6. **Menajer "3 gün düzenlemedi" hatası** — 19:00 kontrolü sadece tarihe bakıyordu; 19:00–24:00 arası yapılan işlemler
   hiç sayılmıyordu. Artık son kontrolden beri yapılan her işlem sayılır (`managerLastActiveAtMs`,
   `managerActivityCheckedAtMs`). Haksız atılan menajerin cezası Menajer › Cezalı Menajerler › ✕ ile kaldırılabilir.
7. **Başkan** — bağışta cüzdan bakiyesi; "%20 Payını Çek" + "%20 Üstü Talep" → tek "Kasadan Para Çek" (hakkın içindeyse
   "Kasadan Çek", üstündeyse not alanı + "Menajere Talep Gönder"). İşten atma onayı zaten vardı (aynen).
