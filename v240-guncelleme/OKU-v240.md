# v240 — Yeni dış cepheler + organik şehir düzeltmeleri

v239'un (organik Neon Şehir) üstüne. Kurallar ve indeksler DEĞİŞMEDİ. Fonksiyon: `shopAction`
(v239'daki meslek değişikliği; v239 yüklendiyse tekrar yüklemek zararsız). Firestore okuma / yazma değişmedi.

## Yeni dış cepheler (prototip v8)
Casino, belediye, camii, karakol, internet kafe, spor salonu, banka, haber ajansı ve stadyum kabuğu.
İç mekânlar, kapılar, ATM'ler, stüdyolar ve spor salonunun 2. katı oyundaki gibi.
`organik/venueSkins.js` cepheyi çizer, `world/venues.js` kabuğu ve içini kurar (`lot.skin`).
Ölçüm: çizim ~249 (+6), üçgen ~236 bin (+8 bin), geometri 30,8 MB (+0,9), doku 63,5 MB (−2,5).

## Düzeltmeler
- **Belediyeye girerken düşme:** basamak / revak yükseklikleri parselin zeminine göre hesaplanıyor.
  Aynı düzeltme stadyum tribünü ve çardaklar için de geçerli.
- **Şehir ↔ kuzeydeki park:** park kenarı 0 m'ye çekiliyordu, şehrin kenarı 7–11 m yüksekte olduğu için
  arada uçurum vardı. Artık 45 m'lik yumuşak bir yokuş var. Parka açılan yollar şantiye ve benzinlik
  parsellerinin dışına kaydırıldı.
- **Karargahlara (hurdalık) giriş:** çakıllı yol şehrin kenarındaki yükseklikten (~3 m) başlayıp iniyor.
- **Araba şehre konmuyordu:** araç çağırınca en yakın yolun sağ şeridine konuyor (eskiden ızgara şehrin
  yollarını arıyordu).
- **Asfalttaki boşluklar:** yolun 2 m'lik karelerle 1 m'lik hücrelerin birleştiği yerde ince yarıklar
  vardı. Kenar noktaları artık ortak.
- **5. durak (Neon Marina) kumu:** şehrin altındaki dış arazi bazı yerlerde yüzeye çıkıyordu. Arazi
  1,2 m aşağıda, şehrin altında kum rengi yok. Kaldırım karışımı da keskin kenarlı.
- **Çimler:** dış dünya, pist, cepler, mekân bahçeleri ve evin önü şehrin yeni çimiyle aynı.
- **Çarşı / dükkân önlerinde ayak gömülmesi:** parsel içinde zemin, parselin döşemesi.
- **Motor galerisi:** kapı boşluğu camsız, kapı yaklaşınca açılıyor.
- **Dondurmacının altındaki kare:** satıcıların yerdeki ışık lekesi organik şehirde kaldırıldı.
- **Uçan kaykay:** inince açık kalan bacaklar her karede sıfırlanıyor.
- **Oturma:** çardak bankları (yüz ortaya dönük) ve piknik masası bankları oturulabilir; bir yere bir
  kişi oturabiliyor. Çardak korkulukları geçilmiyor, tabana ayak gömülmüyor, ortadaki masa engel.
- **Fotoğrafta "NaN" hatası:** sonlu olmayan sayılar gönderilmeden önce 0'a çekiliyor.
- **Otoyol ↔ şehir birleşimi:** otoyol şehir asfaltının bittiği yerden başlıyor. Şehrin asfaltı
  otoyolun ilk 18 m'sine yavaşça karışıyor.

## Testler
`tests/city` + `tests/ui` 166/166. Derleme sorunsuz.
