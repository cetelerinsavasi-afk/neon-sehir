# v231 güncellemesi — helikopterin yanında "🚁 Helikoptere bin" çıkmıyordu

Yükleme: `v231-yayinla.bat` (kontrol → kopyala → testler → derleme → **RTDB kuralları** → commit → push).

## Sebep
Pilot helikopteri indirip indikten hemen sonra telefonu açarsa, bir mekâna / eve / karargaha girerse ya da uygulamayı
arka plana atarsa şehir motoru duruyordu. Rotor durmadan motor durduğu için helikopterin kilidi (`city/heli.by`)
hiç bırakılmıyordu. Diğer herkes için helikopter "havada, başkası kullanıyor" sayılıyor ve buton hiç çıkmıyordu —
o pilot oyundan tamamen çıkana kadar (bağlantı kopunca kilit kalkar).

## Düzeltme
- Şehir durunca, indiğim ve yolcusu olmayan helikopterin kilidi hemen bırakılır.
- 2 dakikadır konum yazmayan kilit sahipsiz sayılır (uçan pilot 8 sn'de bir yazar): helikopter son yerinin altındaki
  zeminde park etmiş görünür, yanına gelen "🚁 Helikoptere bin" ile alır, eski yolcu koltukları boşalır.
  10 dakika kullanılmayan helikopter de eskisi gibi piste döner (artık eski kilitliler de).
- RTDB kuralı: `city/heli` 2 dakikadır yazılmamışsa kilit devralınabilir.
- Gerçekten uçan bir pilot varken hiçbir şey değişmedi.

Firestore: değişiklik yok. RTDB: yeni okuma/yazma yok.
`minBuild` 231: eski sürümdeki oyuncular boştayken sayfa bir kez yenilenir.
