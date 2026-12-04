// =============================================================================
// ORGANİK NEON ŞEHİR — PLAN v2 (sadece prototip). three.js yok: yollar, parseller, sanayi sitesi.
// Dünya: x → doğu, z → güney (oyundakiyle aynı). Sınırlar oyundaki şehirle aynı.
// Parsel ölçüleri oyunun mekân yapıcılarının gerçek ölçüleridir (taşma olmasın).
// =============================================================================
export const BOUNDS = { x0: -124, x1: 204, z0: -184, z1: 104 };

// --- yollar: w = asfalt eni, sw = kaldırım (iki yan) -----------------------------------------
export const ROADS = [
  // çevre: sahil bulvarı → marina caddesi → doğu çevre yolu → orman yolu (kapalı halka)
  // çevre: Banka Caddesi'nin ucundan batıya → sahil bulvarı → marina caddesi → doğu çevre yolu → O-77 ağzı.
  // v3: kuzeydeki 'Orman Yolu' kaldırıldı (benzinlik / otogarın ARKASINDAN geçiyordu); şehrin kuzey kenarı orman.
  { id: 'cevre', name: 'Sahil Bulvarı', w: 9, sw: 2.5, pts: [
    [-60, -181], [-80, -181], [-98, -179], [-112, -171], [-118, -150], [-117, -112], [-118, -72], [-119, -32], [-118, 8], [-117.5, 42], [-116.5, 64], [-104, 84], [-82, 95], [-40, 97.5],
    [10, 97.5], [60, 97.5], [110, 97.5], [160, 97.5], [189, 96], [197, 87], [198, 60], [199, 20], [198, -30], [198, -96], [199, -128], [199, -140],
  ] },
  { id: 'meydan', name: 'Cumhuriyet Meydanı', w: 9, sw: 2.5, circle: { x: -36, z: -106, r: 13 } },
  { id: 'iskele', name: 'İskele Caddesi', w: 8, sw: 2.5, pts: [[-49, -107], [-70, -105], [-95, -101], [-118, -99]] },
  { id: 'banka', name: 'Banka Caddesi', w: 9, sw: 2.5, pts: [[-36, -119], [-36, -140], [-38, -157], [-43, -170], [-51, -178], [-60, -181]] },
  { id: 'bulvar', name: 'Cumhuriyet Bulvarı', w: 12, sw: 3, median: 2.2, pts: [[-24, -112], [-9, -125], [8, -136], [32, -143], [80, -146], [130, -146], [168, -145.5], [188, -142.5], [199, -140]] },
  { id: 'cumhuriyet', name: 'Cumhuriyet Caddesi', w: 8, sw: 2.5, pts: [[-36, -93], [-38, -70], [-36, -45], [-37, -22], [-41, -2], [-45, 15]] },
  { id: 'stadbati', name: 'Stadyum Caddesi', w: 8, sw: 2.5, pts: [[19.5, -136], [20, -118], [18.5, -90], [19, -60], [19.5, -30], [19.5, -8]] },
  { id: 'belediyecd', name: 'Belediye Sokağı', w: 7, sw: 2, pts: [[-37, -50], [-15, -49], [5, -50], [20, -51]] },
  // v3: stadyumun kuzeyini ve doğusunu saran sokak (eski Hastane Caddesi hastane / sanayinin arkasından geçiyordu)
  { id: 'arena', name: 'Arena Sokağı', w: 7, sw: 2, pts: [[19.5, -89], [50, -89], [80, -89], [93.5, -89], [97, -88.06], [99.56, -85.5], [100.5, -82], [100.5, -70], [100.5, -50], [100.5, -28], [100.5, -8]] },
  { id: 'spor', name: 'Spor Caddesi', w: 7, sw: 2, pts: [[-39, -10], [-10, -8.5], [20, -8], [60, -7], [100, -8], [150, -7], [198, -8]] },
  // tepe mahallesi
  { id: 'tepe', name: 'Tepe Yolu', w: 6.5, sw: 2, superE: { x: -46, z: 43, hw: 30, hd: 27, e: 2.6 } },
  { id: 'kivrim', name: 'Kıvrımlı Sokak', w: 6, sw: 2, pts: [[-68, 63.5], [-80, 66], [-90, 72], [-96, 81], [-101, 88]] },
  { id: 'lale', name: 'Lale Sokağı', w: 6.5, sw: 2, pts: [[-15, 45], [0, 37], [25, 31], [55, 31], [86, 31.5], [120, 31], [160, 31], [198, 30]] },
  { id: 'gul', name: 'Gül Sokağı', w: 6, sw: 2, pts: [[-47, 69], [-46.5, 77], [-41, 86], [-31, 93], [-20, 97.5]] },
  { id: 'carsi', name: 'Çarşı Sokağı', w: 6, sw: 2, pts: [[86, 31.5], [87, 50], [85, 72], [86, 97]] },
  // şehrin dışına bağlantı: O-77 otoyolu ağzı (oyundaki gibi doğuda)
  { id: 'otoyol', name: 'O-77 Otoyolu', w: 12, sw: 0.6, pts: [[199, -140], [214, -140], [229, -141]] },
];

// --- OTO SANAYİ SİTESİ: duvarla çevrili, oyundaki gibi 2 kapılı düz cadde: batıda GİRİŞ (Arena Sokağı),
// doğuda ÇIKIŞ (Doğu Çevre Yolu). Kuzey / güney duvarlarının arkasında yol yok.
export const SANAYI = { x0: 105.4, x1: 190.4, z0: -86, z1: -15, gateZ: -51, gateW: 6.2 };
ROADS.push({ id: 'sanayiic', name: 'Oto Sanayi Sitesi', w: 9, sw: 1.5, inner: true, pts: [[100.5, -51], [130, -51], [160, -51], [198, -51]] });

// --- parseller: tür, x, z, yön(°: önün baktığı yön; 0 = güney/+z, 90 = doğu, 180 = kuzey, -90 = batı), w (ön eni), d (derinlik)
// ent: girişin türü — 'arac' (araç girer: kaldırım indirilir, asfalt bağlantı), 'yaya' (kapıdan kaldırıma yol)
// entX: girişin parsel içindeki yanal konumu (ön kenarda), entW: genişliği, side: 'on' | 'sag' | 'sol'
// mekân yapıcılarının ön döşeme taşması (m): teras / pist alanı / giriş meydanı — kaldırıma kadar uzanır
export const APRON = { cafe: 3.5, bar: 4.0, benzinlik: 0, stadyum: 3.1, bos: 1.5 }; // v4: büyük benzinliğin pisti parselin içinde
export const SIDE_OVER = { stadyum: 1.3, park: 1.8 };
export const LOTS = [];
export function lotAdd(type, x, z, face, w, d, extra = {}) {
  LOTS.push({ type, x, z, face, w, d, ...extra });
}
const faceTo = (x, z, tx, tz) => Math.round((Math.atan2(tx - x, tz - z) * 180) / Math.PI);
const MX = -36, MZ = -106; // meydan

// KUZEYBATI · sahil şeridi (önleri Sahil Bulvarı'na bakar; terasları kaldırıma taşar — oyundaki gibi)
lotAdd('cafe', -95, -124, -90, 26, 30);
lotAdd('bar', -95.5, -79, -90, 26, 30, { noAlign: true });
lotAdd('restoran', -95.5, -52.3, -90, 26, 30, { noAlign: true });
lotAdd('shops2', -96.5, -24.3, -90, 28, 26, { shops: ['resim', 'muzik'], noAlign: true });
lotAdd('aktivite', -95.5, 23.3, -90, 66, 26, { noAlign: true });
// MERKEZ · Cumhuriyet Meydanı
lotAdd('casino', -58, -142, 90, 26, 30);
lotAdd('taksi_duragi', -59, -74, 90, 26, 30, { ent: 'arac', entW: 10 });
lotAdd('banka', -17, -155, -90, 26, 26);
lotAdd('belediye', -9.5, -82, faceTo(-9.5, -82, MX, MZ), 30, 30, { noAlign: true, noSnap: true });
lotAdd('karakol', -15, -30, -90, 26, 26);
lotAdd('otopark2', -58, -31, 90, 30, 26, { ent: 'arac', entX: 6.6, entW: 6.4 }); // gişe + bariyer önde (oyunun yapıcısı)
// KUZEY · bulvarın iki yanı. Şehir girişi (O-77'den batıya girerken, oyundaki gibi): SAĞDA benzinlik, SOLDA otogar
lotAdd('bos', 70, -168, 0, 66, 26, { ent: 'arac', entX: -20, entW: 8 });
lotAdd('benzinlik', 164, -170, 0, 46, 32, { ent: 'arac', drives: [{ x: -17.5, w: 7 }, { x: 17.5, w: 7 }], big: true });
lotAdd('haber', 42, -120, 180, 26, 26);
lotAdd('hastane', 108.5, -120, 180, 26, 26, { ent: 'arac', entW: 12, bays: 4 });
lotAdd('otogar', 152.6, -120, 180, 60, 30, { ent: 'arac', entX: -6, entW: 30, noAlign: true });
// STADYUM
lotAdd('stadyum', 60.3, -53, 0, 66, 66);
// OTO SANAYİ SİTESİ (duvarın içinde)
lotAdd('motor', 125, -71, 0, 30, 26, { ent: 'arac', entW: 10, sanayi: true, noAlign: true });
lotAdd('modifiye', 168, -71, 0, 34, 26, { ent: 'arac', entW: 12, sanayi: true, noAlign: true });
lotAdd('galeri', 119.3, -31, 180, 26, 26, { ent: 'arac', entW: 10, sanayi: true, noAlign: true });
lotAdd('tamir', 147.9, -31, 180, 30, 26, { ent: 'arac', entW: 12, sanayi: true, noAlign: true });
lotAdd('fabrika', 176.5, -31, 180, 26, 26, { ent: 'arac', entW: 8, sanayi: true, noAlign: true });
// GÜNEY · spor caddesi, tepe mahallesi, çarşı, liman
lotAdd('spor', 41, 11.5, 90, 26, 24, { noSnap: true, noAlign: true, walk: 'sporyolu' });
lotAdd('netkafe', 73, 11.5, -90, 26, 24, { noSnap: true, noAlign: true, walk: 'sporyolu' });
lotAdd('camii', 26.5, 51.6, 180, 26, 30); // oyundaki boyutu (iç tasarım bozulmasın) // v7: bizim evle yer değiştirdi
lotAdd('ev', -46, 38, 180, 26, 26, { ent: 'arac', entX: 9.5, entW: 5 }); // v7: camiiyle yer değiştirdi
lotAdd('park', 39, 80, 0, 66, 20); // v7: camiiye yer açmak için daha sığ (marinaya yaslı)
lotAdd('shops3b', 66, 51, 90, 26, 24, { shops: ['ozel', 'kostum', 'aksesuar'] });
lotAdd('shops3a', 106, 50.5, -90, 26, 26, { shops: ['berber', 'giyim', 'petshop'] });
lotAdd('konteyner', 140, 50, 180, 30, 26, { ent: 'arac', entW: 10 });
lotAdd('silah', 175, 50, 180, 30, 26);
lotAdd('liman', 152, 77.5, 0, 66, 26, { ent: 'arac', entX: 12, entW: 14 });

// spor salonu ile internet kafe arasındaki yaya yolu (Spor Caddesi ↔ Lale Sokağı; araç giremez)
export const WALKWAYS = [
  { id: 'sporyolu', name: 'Spor Yaya Yolu', x0: 53.2, x1: 60.8, z0: -3, z1: 27 },
  // v5: evimizin yanındaki boşluk → Lale Sokağı'ndan parka yürüme yolu
  { id: 'parkyolu', name: 'Park Yolu', x0: 44, x1: 50, z0: 35.8, z1: 70.4, endLot: 'park' },
];

// belediyenin yanındaki (bulvara bakan) küçük dolgu binası yerine iki yuvarlak çardaklı küçük park
export const PARKLETS = [{ x: 0, z: -112.2, r: 8 }];

// cami ile basket sahası (aktivite parkı) arasındaki müstakil ev yerine denize dönük piknik alanı
export const PICNICS = [{ x: -72, z: 25, r: 34 }]; // cami ile basket sahasının ortasına en yakın müstakil ev
