# v229 güncellemesi

## Uçma / çatılar
- Jetpack ve uçan kaykayla otobüs durağı, inşaat alanı, park etmiş araçlar, basket sahası, kaykay büfesi, marina korkulukları ve benzeri boyu bilinmeyen yapılarda takılma giderildi: görünen yüzey 32 m'lik bölge başına bir kez çıkarılan yükseklik haritasından okunur (yoklama O(1), uçarken çevre bölgeler karede en çok bir tane önceden hazırlanır).
- Şehir kenarındaki görünmez duvarlar (bölge sınırında bir anlık engel) aynı yöntemle giderildi.
- Bu yapıların üstüne konulabilir.
- Çatılar görünen yüzeyden ölçülür: belediye çatısında avatar / helikopter batmaz; çatıdaki kule / anten duvar sayılır.
- Çatı kenarından düşerken binanın içine girilmez (kenar payı + dışarı itme).

## Hastane
- 2. kattaki merdiven boşluğu açık (beyaz tavan kalktı).
- Zemin kat: hemşire bankosu (kayıt) girişte, acil yatakları arkada. 2. kat: servis + Dr. Levent'in masası.

## Oturma
- Kalkınca avatar takılmaz (üst kat / sahne bölgeleri ve park etmiş araçlar da hesaba katılır).
- Makam masasında (bilgisayarlı) ters oturma düzeldi; atölye tabureleri tuvale dönük.

## Stüdyolar (haber ajansı · resim atölyesi · müzik stüdyosu)
- Düğme sadece koltuğa oturunca çıkar; koltukta aynı anda tek kişi. Mikserlerin önünde oyuncu koltuğu.
- Panel açıkken internet kafedeki gibi dakika sayacı; açıkken koltuktan kalkılmaz.
- Evdeki mikser / tuval eskisi gibi (koltuk şartı yok).
- Botlar ve haber ajansındaki cam banko kaldırıldı; ajans tabelası iki satır, büyük; lobideki bele kadar gelen zemin kalktı.
- Müzik yapıcı: Adım 1–8 / 9–16 düğmeleri yok (hep 16 adım), "Kanal" → "Enstrüman".

## Diğer
- Marinada teknelerin arasındaki kum kaldırıldı (deniz).
- Helikopter patlaması sadece yakındakiler için (uzaktaysan ses, sarsıntı, bildirim yok).
- Helikopterdeyken yol tarifi dümdüz; binince / inince hemen değişir.
- Uçan kaykay: burun açısı, süzülürken açık kollar, hızlıyken zıplayınca 360° dönüş, inişte yaylanma.

Firestore: yeni okuma / yazma yok. Açılışa ek yük yok.

## v229 — ikinci tur
- Uçan kaykaydan inince avatarın yamuk kalması düzeldi.
- Müzik stüdyosu ve resim atölyesinin duvarlarından geçilemiyor (yan + arka duvar engel).
- Haber ajansının zemini gerçekten düzeldi (kulenin 0,7 m'lik taban kütlesi lobinin içini dolduruyordu).
- Karakoldaki Memur Kemal bankonun sandalyesinde oturuyor.
- İnşaat alanındaki iş makinesi "NEON TOWER" tabelasının önünden tuğlalar ile konteynerlerin arasına taşındı.
- Teknoloji Üssü: dükkân bölümü dev cam kubbe (iskeletli, içi her yerden görünür), girişte camlı hava kilidi tüneli; kule kubbenin tepesinden yükseliyor.
- Jetpack: dönüşte yana yatma, hızlıyken süpermen duruşu, kalkışta alev patlaması + toz, havada hafif salınım, yere yaklaşırken dizler hazırlanır, inişte yaylanma.

## v229 — üçüncü tur
- Haber ajansının lobi kuşağındaki kayan haber bandı (basık görünen "NEON 24" dokusu) düz kırmızı bant + düzgün yazı oldu.
- Şehir dışında (nehir kanyonu, vadiler) uçan kaykay / jetpack görünmez duvara takılmıyor: engel yokken zemin 0 m varsayılıyordu.
- Uçan kaykay çatıda binanın içine gömülmüyor (salınımla çatı yüzeyi kaçırılıyordu); bir şekilde içeride kalınırsa serbestçe çıkılır (jetpack için de).
