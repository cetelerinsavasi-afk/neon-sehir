# v238 — Anında tepki, kasma / okuma analizi, belediye meydanı, pist zemini, çete siparişi

Kurallar, indeksler ve **fonksiyonlar DEĞİŞMEDİ** (deploy yok, sadece site). Oyuncu verisine dokunan
hiçbir geçiş yok. Sunucu her işlemin son sözü olmaya devam ediyor: ekrandaki "anında" değer yalnızca
görüntü; sunucu reddederse değer geri alınır ve hata gösterilir.

## 1. Analiz — neden "geç yükleniyor", neden kasıyor, okumalar nereye gidiyor

Kod üzerinden çıkarılan tablo (ölçüm değil; gerçek sayılar için aşağıdaki "Ölçüm" bölümüne bak):

| Bulgu | Etkisi | v238'de |
|---|---|---|
| Düğmeler sunucu fonksiyonunu çağırıp sonucun Firestore'dan dönmesini bekliyor (1–4 sn). Borsa hariç hiçbir ekranda iyimser görüntü yoktu. | "Basıyorum, bir şey olmuyor", ikinci basışta "zaten yaptın" / kilit | **İyimser katman + tek sıra** (`src/lib/optimistic.js`) |
| Aynı veriyi dinleyen kancalar her bileşende ayrı `onSnapshot` açıyor: `useInventory` 11 yerde, `useDailyActions` 9, `useVehicles` 9, `useWeapons` 6. Aynı ekranda 3–5 kopya olabiliyordu. | Her değişiklik × kopya sayısı kadar okuma; her kopya ayrı "yükleniyor" | **Paylaşılan dinleyici** (`src/lib/sharedLive.js`): anahtar başına 1 dinleyici |
| Fabrika ekranı sahibin tüm makine belgelerini (`machines` alt koleksiyonu) canlı dinliyordu — sadece adet ve "bugün çalıştı mı" için. | Fabrika her açılışta makine sayısı kadar okuma (büyük fabrikada ~200); dinleyici gelene kadar "Fabrika kur" ekranı görünüyordu | Adet **sayım sorgusuyla** (1000 makineye kadar 1 okuma), "bugün çalıştı" fabrika belgesinden |
| Kadro otomatik kaydı 900 ms bekliyordu; ekrandan çıkınca bekleyen kayıt **iptal** oluyordu. | Oto doldur → transfer ekranı eski kadroyu görüyordu | Çıkışta bekleyen kayıt gönderilir + iyimser görüntü |
| Çete siparişi: sipariş listesi sorgusu güncellenene kadar aynı tır "boş" görünüyordu; sepet boş açılıyordu. | Dolu tır tekrar seçili geliyordu | Tır anında listeden düşer, boştaki tıra geçer; sepet hazır gelir |
| Şehir motoru tek parça 846 kB (gzip 324 kB), firebase 628 kB. Açılış sırası (v167 `bootStage`) ve bölge akışı (v227–v236) zaten var. | İlk açılışta indirme + ayrıştırma | Bu sürümde dokunulmadı (aşağıda öneri) |
| Kodda 144 `onSnapshot`, 50 `getDoc(s)` noktası var. Çete sekmeleri (`useQueryData`) sekme başına kendi sorgusunu açıyor, `limit(100)` sorgular: Ticaret, Savaşlar, Operasyonlar, Liste, Çetem, Pazar, Biat, uyarılar. | Çete ekranında sekme değiştirince yeniden okuma (önbellek 30 dk içinde sadece değişenleri faturalar) | Sonraki adım (ölçümle önceliklendirilecek) |

### Önceki ölçüm altyapısı hazır
`okuma-raporu.bat` (v187) Cloud Logging'deki `ns_read_stats` kayıtlarını dinleyici başına toplar. Ölçüm
21 Kasım'da kendiliğinden kapandı. **Önerilen:** v238 yayından 1 gün sonra `public/neon-flags.json` içinde
`"readStats": true` yapıp 2–3 gün ölçmek, sonra `okuma-raporu.bat` çıktısını (okuma-raporu.csv) Claude'a
vermek. Böylece sıradaki iş (çete sorguları mı, sosyal mi, ev mi) tahminle değil sayıyla seçilir.

## 2. Anında tepki (iyimser katman + TEK SIRA)

- **Basınca hemen değişir:** altın, yasaklı madde adedi, şüphe, günlük haklar ekranda anında güncellenir.
- **Sıra:** bu altyapıdan geçen tüm işlemler basış sırasıyla, **tek tek** sunucuya gider. Şüphe düşür →
  hemen riskli sat: sunucu önce şüpheyi düşürür, **sonra** riskli satışın risk hesabını yapar. Bir işlem
  hata verirse sadece onun görüntüsü geri alınır, sıradaki işlem yine çalışır. Takılan bir çağrı sırayı en
  fazla 20 sn tutar.
- **Katman ne zaman düşer:** sunucunun yazdığı değer belgeye gelince (beklenen değer görüldü ya da işlem
  bittikten sonra yeni belge geldi), en geç 8 sn sonra. Böylece değer iki kez sayılmaz.

Kapsam:
- **Yasaklı madde – risksiz satış:** 10 kez art arda basılabilir; her basış altını ve adedi anında değiştirir.
- **Riskli satış:** düğme kilitlenmez, "Sat (N sırada)" gösterir; sonucu (yakalandın / sattın) sunucudan gelir.
- **Şüphe sekmesi:** ibadet, rüşvet, satıcıya bağış → şüphe anında düşer, kart anında "yapıldı" olur.
- **Fabrika:** "Fabrikan yükleniyor…" (artık "Fabrika kur" yanıp sönmüyor), makine al / elmas makine al /
  makineleri çalıştır anında yansır; ikinci basışta "zaten çalıştı" hatası çıkmaz, düğme zaten kapanır.
- **Futbol kadro:** kaydet ve oto doldur anında; ekrandan çıkınca bekleyen kayıt gönderilir.

## 3. Çete siparişi
- Sipariş verdiğin tır **o an** "siparişli" sayılır: panel tekrar açılınca seçili gelmez, listede
  görünmez; boştaki ilk tır seçilir. Sunucu reddederse tır geri gelir.
- Harcanan tutar günlük limitten ve kasadan **hemen** düşülür (sunucu listesi gelene kadar).
- **Sepet hazır gelir:** kasa, günlük limit ve tır kapasitesi içinde pahalıdan ucuza en dolu sepet
  (100.000 limit + 25.000'lik en pahalı silah → 4 adet). "✨ En dolu sepet" ve "🧹 Boşalt" düğmeleri var;
  oyuncu istediği gibi değiştirebilir. Sunucu kuralları aynı (limit / kasa / kapasite yine sunucuda denetlenir).

## 4. Şehir
- **Pist girişi / vale asfaltı ve pist yolları:** ayaklar artık asfaltın üstünde (yürünen yükseklik yol
  şeritleri ve yamalarla birebir; ışın testiyle doğrulandı).
- **Belediye meydanı:** düz gri zemin yerine girişe uzanan beyaz mermer yürüyüş yolu, altın şeritler,
  ortada halka, iki yanda çiçekli saksılar, kenarda koyu bordür ve otobüs durağı.
- Zemin yükseklik tablosu yeni yüklenen bölgelerde yenilenir; tablo boşta (requestIdleCallback) kurulur.

## Değişen dosyalar
`src/lib/optimistic.js` (yeni), `src/lib/sharedLive.js` (yeni), `src/lib/fastActions.js` (yeni),
`src/hooks/usePlayer.js`, `useInventory.js`, `useDailyActions.js`, `useVehicles.js`, `useWeapons.js`,
`useMyFactory.js`, `useMyFutbolTeam.js`, `src/services/gameActions.js`,
`src/components/ShadyDeal/ShadyDealPanel.jsx`, `City/CityScreen.jsx`, `Venue3D/venueParts.jsx`,
`ParkWorldScreen/ParkWorldScreen.jsx`, `MekanlarScreen/SuspicionTab.jsx`, `FactoryScreen/FactoryScreen.jsx`,
`FutbolScreen/FutbolKadro.jsx`, `Gangs/tabs/TradeTab.jsx`, `City/cityEngine.js`, `City/world/pist.js`,
`City/world/roadsideGeo.js`, `City/world/venues.js`, `src/lib/forceUpdate.js` (BUILD 238),
`public/neon-flags.json` (minBuild 238), `tests/ui/v238-optimistic.test.mjs` (yeni).

## Geri alma
`git revert` ile v238 commit'i geri alınır ve gönderilir (sunucu değişmediği için başka adım yok).

## Kontrol listesi (yayından sonra)
- [ ] Parkta 10 kez hızlı risksiz sat: altın ve adet her basışta değişiyor, sonunda sunucu değeri aynı.
- [ ] Şüphe sekmesinde ibadet → hemen riskli sat: şüphe anında düştü, satış düşmüş şüpheyle hesaplandı.
- [ ] Fabrika: "Fabrika kur" ekranı yanıp sönmüyor; makineleri çalıştır tek basışta.
- [ ] Kadro: oto doldur → hemen transfer ekranına geç → yeni kadro görünüyor.
- [ ] Çete: sipariş ver → panel tekrar aç → başka tır seçili, sepet dolu.
- [ ] Belediye önü ve pist girişinde avatarın ayakları asfaltın üstünde.
