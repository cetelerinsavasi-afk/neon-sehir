// =============================================================================
// YENİ MEKÂN İÇLERİ — oyundaki venueLayouts.js biçiminde (oyuna eklenince oraya
// taşınabilir). Oda 18 × 14 m (x: −9…9, z: −7…7), kapı ön duvarda (z = 7) ortada.
// r: 45° adım (0 = önü +z / kapıya bakar, 2 = +x, 4 = −z, 6 = −x).
// Kapı önü (|x| < 1,4 · z > 4,5) boş bırakıldı.
// =============================================================================
import { VENUES, NPC_AVATARS as AV } from '../../../../functions/venueLayouts.js';

const it = (i, k, x, z, r = 0, c = 0) => ({ i, k, x, z, r, c, p: 1 });
const P = {
  kasiyer: { gender: 'kadin', build: 'standart', skin: '#e0ac69', hairStyle: 'ponytail', hairColor: '#3b2a1a', clothing: 'vest', clothColor: '#1d8a4a', neckAcc: 'none', pantsColor: '#22262f' },
  barista: { gender: 'erkek', build: 'zayif', skin: '#d9a066', hairStyle: 'short', hairColor: '#2b2118', facialHair: 'goatee', clothing: 'vest', clothColor: '#5a3a24', neckAcc: 'none', pantsColor: '#1f2430' },
  doktor: { gender: 'erkek', build: 'standart', skin: '#c68863', hairStyle: 'slick', hairColor: '#4a4a4a', facialHair: 'mustache', clothing: 'jumpsuit', clothColor: '#f4f4f2', neckAcc: 'tie', pantsColor: '#f4f4f2' },
  hemsire: { gender: 'kadin', build: 'zayif', skin: '#f1c27d', hairStyle: 'bun', hairColor: '#5c3a21', clothing: 'jumpsuit', clothColor: '#7fd0c8', neckAcc: 'none', pantsColor: '#7fd0c8' },
  hoca: { gender: 'erkek', build: 'iri', skin: '#a86b3c', hairStyle: 'short', hairColor: '#0d0a08', clothing: 'tanktop', clothColor: '#e8742a', neckAcc: 'none', pantsColor: '#1f2430' },
  netci: { gender: 'erkek', build: 'zayif', skin: '#e0ac69', hairStyle: 'short', hairColor: '#171310', faceAcc: 'glasses', clothing: 'hawaii', clothColor: '#2a7ab8', neckAcc: 'none', pantsColor: '#1f2430' },
};

export const NEW_VENUES = {
  // --- BENZİNLİK MARKETİ ---------------------------------------------------------------
  market: {
    name: 'Neon Market 7/24',
    icon: '🛒',
    wall: 'boya_beyaz',
    floor: 'zemin_beyaz',
    items: [
      ...[-7.6, -6.7, -5.8, -4.9, -4.0, -3.1].map((x, n) => it(`mk_df${n}`, 'drinkfridge', x, -6.62)),
      it('mk_ic1', 'icecream', 0.6, -6.4),
      it('mk_ic2', 'icecream', 2.2, -6.4),
      ...[-3.8, -1.3, 1.2].flatMap((z, n) => [it(`mk_sl${n}`, 'shelf', -7.0, z), it(`mk_sr${n}`, 'shelf', -5.0, z, 4), it(`mk_ql${n}`, 'shelf', 5.0, z), it(`mk_qr${n}`, 'shelf', 7.0, z, 4)]),
      it('mk_fr', 'fruitstand', 0, -3.0),
      it('mk_ck', 'checkout', -3.6, 4.6, 4), // v222: tezgâh ters çevrildi (kasiyer tezgâhın kasa tarafında)
      it('mk_ck2', 'beltcheckout', 3.8, 4.6),
      it('mk_ct1', 'cart', 6.6, 5.6),
      it('mk_ct2', 'cart', 7.3, 5.8),
      it('mk_atm', 'atm', 8.5, 3.2, 6),
      it('mk_cl', 'clock', 4.8, -7),
      it('mk_pl1', 'plantb', -8.3, 6.3),
      it('mk_ex', 'extinguisher', -9, 4.6, 2),
      it('mk_tr', 'trash', 8.4, 6.4), // v157.4: kapı girişinden alındı
    ],
    stations: { mk_ck: [{ act: 'market', label: '🛒 Alışveriş' }], mk_atm: [{ act: 'atm', label: '🏧 ATM' }] },
    npcs: [{ id: 'npc_kasiyer', name: 'Kasiyer Ayşe', x: -3.6, z: 3.85, av: P.kasiyer, station: 'mk_ck', lines: ['Hoş geldiniz!', 'Poşet ister misiniz?', 'Kartla mı ödeyeceksiniz?', 'İyi yolculuklar!'] }],
  },
  // --- CAFE ------------------------------------------------------------------------------
  cafe: {
    name: 'Neon Cafe',
    icon: '☕',
    wall: 'tugla',
    floor: 'parke_mese',
    items: [
      // v221: iç tasarım — tezgâh arkasında raf + saat, pencere önünde masalar, köşede kanepeli okuma köşesi,
      // tavanda vantilatörler; kapıdan tezgâha orta yol boş (garsonun yolu da)
      it('cf_cnt', 'cafecounter', -2.2, -5.9),
      it('cf_cake', 'cakecase', 0.4, -5.9),
      it('cf_cake2', 'cakecase', 1.5, -5.9),
      it('cf_kc', 'kcoffee', 3.4, -6.6),
      it('cf_menu', 'menuboard', -2.2, -7),
      it('cf_clk', 'clock', 0.9, -7),
      it('cf_ws', 'wallshelf', 5.6, -7),
      it('cf_bst1', 'stool', -3.3, -4.85),
      it('cf_bst2', 'stool', -1.1, -4.85),
      // okuma köşesi (sol arka)
      it('cf_rug', 'rugkilim', -7.0, -3.4),
      it('cf_sofa', 'sofa2', -8.35, -3.4, 2),
      it('cf_tc', 'tcoffee', -7.0, -3.4, 2),
      it('cf_ac2', 'armchair', -7.0, -5.6),
      it('cf_bs2', 'bookshelf', -6.2, -6.75),
      // masalar
      it('cf_t1', 'cafetable', -6.4, 0.4),
      it('cf_t2', 'cafetable', -6.4, 3.9),
      it('cf_t4', 'cafetable', 5.4, -2.6),
      it('cf_t5', 'cafetable', 5.6, 0.9),
      it('cf_t6', 'cafetable', 5.6, 4.4),
      it('cf_t7', 'cafetable', 1.4, -1.8),
      // sağ arka: kitaplık + koltuk
      it('cf_bs', 'bookshelf', 8.4, -5.0, 6),
      it('cf_ac', 'armchair', 7.5, -3.4, 6),
      it('cf_sd', 'tside', 7.6, -4.4),
      // duvarlar
      it('cf_w1', 'win_kafe', -9, -0.6, 2),
      it('cf_w2', 'win_kafe', 9, 2.6, 6),
      it('cf_pt', 'painting2', -9, 5.6, 2),
      it('cf_pt2', 'painting3', 9, -1.2, 6),
      it('cf_fan1', 'fanc', -4, 0.8),
      it('cf_fan2', 'fanc', 3.6, 0.8),
      it('cf_lmp', 'lamp', -8.3, -6.3),
      it('cf_pl1', 'plantb', 8.3, 6.3),
      it('cf_pl2', 'plants', -8.3, 6.3),
      it('cf_pl3', 'palm', 8.3, -6.3),
    ],
    stations: { cf_cnt: [{ act: 'cafe', label: '☕ Sipariş ver' }] },
    npcs: [{ id: 'npc_bot_cafe', name: 'Garson Elif', x: 0, z: 2, av: { gender: 'kadin', build: 'zayif', skin: '#e8c2a0', hairStyle: 'bun', hairColor: '#3b2416', clothing: 'vest', clothColor: '#1c1c1f', neckAcc: 'bow', pantsColor: '#1c1c1f', mouthShape: 'smile', eyelash: 'natural' }, route: [[-5, -2], [4, 1.5], [0, 6.2], [-4.5, 9.6], [4.5, 9.6], [0, 6.2]], lines: ['Siparişin hemen geliyor.', 'Masalar dışarıda da var.', 'Ne alırdınız?', 'Afiyet olsun!'] }, { id: 'npc_barista', name: 'Barista Can', x: -2.2, z: -6.6, av: P.barista, station: 'cf_cnt', lines: ['Türk kahvesi mi filtre mi?', 'Pasta da taze geldi.', 'Afiyet olsun!'] }],
  },
  // --- BAR -------------------------------------------------------------------------------
  bar: {
    name: 'Neon Bar',
    icon: '🍸',
    wall: 'boya_antrasit',
    floor: 'parke_ceviz',
    items: [
      // v221: iç tasarım — uzun bar (2 tezgâh, 5 tabure), arkasında raflar, solda kanepeli köşe,
      // sağda bilardo + langırt, masalar garsonun yolunu kesmiyor
      it('br_bar', 'bar', -1.0, -5.8),
      it('br_bar2', 'bar', 1.75, -5.8),
      ...[-2.0, -0.8, 0.4, 1.6, 2.8].map((x, n) => it(`br_s${n + 1}`, 'stool', x, -4.85)),
      it('br_ws1', 'wallshelf', -1.0, -7),
      it('br_ws2', 'wallshelf', 1.75, -7),
      it('br_df1', 'drinkfridge', 4.6, -6.62),
      it('br_df2', 'drinkfridge', 5.5, -6.62),
      it('br_n', 'neon4', -5.4, -7),
      it('br_n2', 'neon2', 7.4, -7),
      it('br_jb', 'jukebox', -8.4, -4.4, 2),
      // kanepeli köşe (sol)
      it('br_rug', 'rugshag', -7.2, 1.2),
      it('br_sofa', 'sofa3', -8.35, 1.2, 2),
      it('br_tc', 'tcoffee', -7.0, 1.2, 2),
      it('br_gr', 'goldrecords', -9, 4.8, 2),
      // masalar
      it('br_bt1', 'bartable', -5.0, -2.6),
      it('br_bt2', 'bartable', -4.4, 0.8),
      it('br_bt3', 'bartable', -4.4, 4.4),
      ...[[-5.7, -2.6], [-4.3, -2.6], [-5.1, 0.8], [-3.7, 0.8], [-5.1, 4.4], [-3.7, 4.4]].map(([x, z], n) => it(`br_ts${n}`, 'stool', x, z)),
      // oyun köşesi (sağ)
      it('br_pool', 'pool', 5.0, 0.4),
      it('br_fz', 'foosball', 5.8, 4.6),
      it('br_dart', 'dart', 9, -3.6, 6),
      it('br_tv', 'tvwall', 9, 3.0, 6),
      it('br_sp1', 'speaker', -8.4, 6.2),
      it('br_sp2', 'speaker', 8.4, 6.2),
      it('br_db', 'discoball', 0, 1.6),
      it('br_pl', 'plantb', -8.3, -6.3),
      it('br_pl2', 'palm', 8.3, -6.2),
    ],
    stations: { br_bar: [{ act: 'bar', label: '🍸 Bar' }], br_pool: [{ act: 'pool', label: '🎱 Bilardo' }] },
    npcs: [{ id: 'npc_bot_bar', name: 'Garson Murat', x: 0, z: 2, av: { gender: 'erkek', build: 'standart', skin: '#d9a77c', hairStyle: 'slick', hairColor: '#1f140d', clothing: 'vest', clothColor: '#1a1a1a', neckAcc: 'bow', pantsColor: '#141414', mouthShape: 'smile', facialHair: 'short' }, route: [[-3.6, -3.4], [3.2, -2.6], [2.6, 2.6], [0, 6.2], [-4.5, 9.6], [4.5, 9.6], [0, 6.2]], lines: ['Siparişin hemen geliyor.', 'Masalar dışarıda da var.', 'Ne alırdınız?', 'Afiyet olsun!'] }, { id: 'npc_barmen2', name: 'Barmen Selim', x: -1.0, z: -6.6, av: AV.barmen, station: 'br_bar', lines: ['Ne içersin?', 'Bu akşam müzik bizden.', 'Bilardo masası boş, buyur.'] }],
  },
  // --- v219: LA MAREA RESTORAN (lüks; fiyatlar barın 2–3 katı — functions/restoran.js) --------------------
  restoran: {
      name: `La Marea Restoran`,
      icon: `🍽️`,
      wall: `damask`,
      floor: `mermer_beyaz`,
      items: [
        it(`lm_rug`, `rugrunner`, 0, 3.6),
        it(`lm_rug2`, `rugr`, 0, -1.2),
        it(`lm_bar`, `bar`, -5.4, -5.8),
        it(`lm_s1`, `stool`, -6.6, -4.85),
        it(`lm_s2`, `stool`, -5.4, -4.85),
        it(`lm_s3`, `stool`, -4.2, -4.85),
        it(`lm_df1`, `drinkfridge`, -8.45, -6.62),
        it(`lm_df2`, `drinkfridge`, -7.55, -6.62),
        it(`lm_ws`, `wallshelf`, -2.4, -6.95),
        it(`lm_st`, `stove`, 2.6, -6.6),
        it(`lm_kc`, `kcounter`, 3.9, -6.6),
        it(`lm_ks`, `ksink`, 5.2, -6.6),
        it(`lm_ku`, `kupper`, 3.9, -6.95),
        it(`lm_fr`, `fridge`, 7.9, -6.55),
        it(`lm_ki`, `kisland`, 4.6, -4.3),
        it(`lm_t1`, `diningset`, -5.6, -1.3),
        it(`lm_t2`, `diningset`, -5.6, 2.6),
        it(`lm_t3`, `diningset`, 5.6, -0.6),
        it(`lm_t4`, `diningset`, 5.6, 3.2),
        it(`lm_ch1`, `chandelier`, -5.6, 0.6),
        it(`lm_ch2`, `chandelier`, 5.6, 1.3),
        it(`lm_ch3`, `chandelier`, 0, -2.8),
        it(`lm_pi`, `piano`, -7.2, 5.4, 2),
        it(`lm_aq`, `aquarium`, 8.55, 5.4, 6),
        it(`lm_host`, `checkout`, 2.9, 5.7, 4),
        it(`lm_fp`, `fireplace`, -8.9, 0.6, 2),
        it(`lm_w1`, `win_deniz`, -9, -3.3, 2),
        it(`lm_w2`, `win_deniz`, 9, -3, 6),
        it(`lm_w3`, `win_deniz`, 9, 1.3, 6),
        it(`lm_p1`, `painting3`, -0.2, -6.98),
        it(`lm_p2`, `triptych`, -9, 3.6, 2),
        it(`lm_pl1`, `palm`, -1.7, 6.25),
        it(`lm_pl2`, `palm`, 1.7, 6.25),
        it(`lm_pl3`, `plantb`, 8.4, -4.6),
        it(`lm_vs`, `vase`, -3, -5.6),
        it(`lm_cl`, `clock`, 9, -5.3, 6),
      ],
      stations: {}, // v219: ayakta sipariş yok — masaya / bar taburesine oturunca "🍽️ Sipariş ver"
      npcs: [
        {
          id: `npc_lm_maitre`,
          name: `Şef Garson Kerem`,
          x: 2.9,
          z: 4.6,
          yaw: Math.PI,
          av: {
            gender: `erkek`,
            build: `standart`,
            skin: `#d9a77c`,
            hairStyle: `slick`,
            hairColor: `#1f140d`,
            clothing: `tuxedo`,
            clothColor: `#0d0d0d`,
            neckAcc: `bow`,
            pantsColor: `#0d0d0d`,
            mouthShape: `smile`,
          },
          station: `lm_host`,
          lines: [`La Marea'ya hoş geldiniz, masanız hazır.`, `Bugünün spesiyali: ızgara levrek.`, `Deniz manzaralı masamıza buyurun.`],
        },
        {
          id: `npc_lm_garson`,
          name: `Garson Selin`,
          x: 0,
          z: 1.6,
          av: {
            gender: `kadin`,
            build: `zayif`,
            skin: `#e8c2a0`,
            hairStyle: `bun`,
            hairColor: `#3b2416`,
            clothing: `vest`,
            clothColor: `#0d0d0d`,
            neckAcc: `bow`,
            pantsColor: `#0d0d0d`,
            mouthShape: `smile`,
            eyelash: `natural`,
          },
          route: [
            [-3, -1.3],
            [3, -0.6],
            [2.8, 3.2],
            [-3, 2.6],
            [0, 1.6],
          ],
          lines: [`Şarabınız birazdan geliyor.`, `Afiyet olsun!`, `Tatlı olarak sufle öneririm.`],
        },
        {
          id: `npc_lm_barmen`,
          name: `Sommelier Can`,
          x: -5.4,
          z: -6.6,
          av: {
            gender: `erkek`,
            build: `zayif`,
            skin: `#e0ac69`,
            hairStyle: `short`,
            hairColor: `#2b2118`,
            facialHair: `short`,
            clothing: `vest`,
            clothColor: `#3a0f18`,
            neckAcc: `bow`,
            pantsColor: `#141414`,
          },
          station: `lm_bar`,
          lines: [`Balığın yanına beyaz şarap öneririm.`, `Mahzenimizde 1998 rezervimiz var.`],
        },
        {
          id: `npc_lm_sef`,
          name: `Şef Deniz`,
          x: 4.6,
          z: -5.6,
          av: {
            gender: `erkek`,
            build: `iri`,
            skin: `#d9a066`,
            hairStyle: `short`,
            hairColor: `#3b2a1a`,
            clothing: `suit`,
            clothColor: `#f4f1e8`,
            pantsColor: `#2a2a2a`,
            hat: `none`,
          },
          lines: [`Levrek tam kıvamında!`, `Mutfak açık, istediğinizi hazırlarız.`],
        },
        // v220: Piyanist Elif kaldırıldı
      ],
    },
  // --- İNTERNET KAFE ---------------------------------------------------------------------
  netkafe: {
    name: 'Neon İnternet Kafe',
    icon: '🖥️',
    wall: 'boya_lacivert',
    floor: 'epoksi_siyah',
    // v196: 8 bilgisayar (koltuklu), 2 yayın seti, 2 PlayStation + karşılarında 2'li koltuk. Kimlikler sunucuyla
    // aynı (functions/v196Shared.js GAME_VENUE_HOUSES.internet).
    // v197: ayakta oynanmaz / yayın açılmaz — bilgisayarın karşısındaki koltuğa (konsolda kanepeye) oturunca
    // "🎮 Oyun oyna", yayın setinin koltuğuna oturunca "🔴 Yayın aç" (cityEngine: seatOnly istasyonlar)
    items: [
      // v220: cam cepheye (ön) asılı kalan dart / grafiti / menü panosu yan duvarlara alındı; duvardan taşanlar içeri çekildi
      // v219: cam cepheli yeni düzen — bilgisayarlar arka duvara yaslandı, kasa kapının yanına, oyun salonu köşesi
      ...[-7.6, -5.6, -3.6, -1.6].flatMap((x, n) => [it(`npc${n + 1}`, 'pcstation', x, -6.6), it(`nkc${n + 1}`, 'gamer', x, -5.65, 4), it(`npc${n + 5}`, 'pcstation', x, -3), it(`nkc${n + 5}`, 'gamer', x, -2.05, 4)]),
      // v222: yayın setleri arka duvardan dışarı taşıyordu (z −6,9 → −6,6)
      it('nspc', 'pc', 3.6, -6.6), it('nsch', 'gamer', 3.6, -5.65, 4), it('nsrl', 'ringlight', 2.7, -6.5),
      it('nspc2', 'pc', 7, -6.6), it('nsch2', 'gamer', 7, -5.65, 4), it('nsrl2', 'ringlight', 8.1, -6.5),
      it('nk_neon', 'neon3', 5.3, -7, 0),
      it('nk_rug', 'rugshag', 5.3, -0.3),
      it('nps1', 'console', 3.6, -2.2), it('nss1', 'sofa2', 3.6, 0.9, 4), it('nps2', 'console', 7, -2.2), it('nss2', 'sofa2', 7, 0.9, 4),
      it('nk_ar1', 'armchair', 1.6, -0.4, 2), it('nk_ar2', 'armchair', 8.45, -0.4, 6), // v222: sağ duvardan taşıyordu
      it('nk_ck', 'checkout', 7.2, 4.4, 0), // v221: tezgâh kapıya dönük (eskiden ters: kasiyer kapıya sırtını dönüyordu)
      it('nk_df', 'drinkfridge', 8.6, 3.3, 6), // v222: duvardan taşıyordu
      it('nk_mb', 'menuboard', 9, 5.4, 6),
      it('nk_bt1', 'bartable', 5.6, 4.7, 0), it('nk_bs1', 'stool', 5.1, 5.3, 0), it('nk_bs2', 'stool', 6.1, 5.3, 0),
      // v222: atari makineleri sol duvardan taşıyordu (x −8,75 → −8,55)
      it('nk_am1', 'arcade', -8.55, 0.9, 2), it('nk_am2', 'arcade', -8.55, 2.35, 2), it('nk_am3', 'arcade', -8.55, 3.8, 2), it('nk_am4', 'arcade', -8.55, 5.25, 2),
      it('nk_am5', 'arcade', -3.2, 1.2, 6), it('nk_am6', 'arcade', -3.2, 2.6, 6),
      it('nk_dart', 'dart', -9, 6.4, 2),
      it('nk_jb', 'jukebox', -1.4, 6.5, 4),
      it('nk_gr', 'graffiti', -9, -1.5, 2),
      it('nk_neon2', 'neon4', -9, -4.2, 2),
      it('nk_sp', 'speaker', -8.4, 6.4, 3), // v222: köşeden içeriye dönük (eskiden cama / dışarıya bakıyordu)
      it('nk_pl', 'plantb', 8.5, 6.5),
    ],
    stations: {
      ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((n) => [`npc${n}`, [{ act: `play:npc${n}`, label: '🎮 Oyun oyna' }]])),
      nps1: [{ act: 'play:nps1', label: '🎮 PlayStation oyna' }],
      nps2: [{ act: 'play:nps2', label: '🎮 PlayStation oyna' }],
      nsch: [{ act: 'stream:nsch', label: '🔴 Yayın aç' }],
      nsch2: [{ act: 'stream:nsch2', label: '🔴 Yayın aç' }],
    },
    // v222: kasiyer tezgâhın öbür (kasa) tarafında, salona dönük — tezgâhın duruşu aynı
    npcs: [{ id: 'npc_netci', name: 'Kasada Emre', x: 7.2, z: 5.3, yaw: Math.PI, av: P.netci, lines: ['Hoş geldin, boş bilgisayar var.', 'Turnuva cumartesi!', 'Kulaklık rafta.'] }],
  },
  // --- SPOR SALONU -----------------------------------------------------------------------
  spor: {
    name: 'Neon Spor Salonu',
    icon: '🏋️',
    wall: 'beton_duvar',
    floor: 'spor_zemin',
    items: [
      ...[-7.4, -6.2, -5.0, -3.8].map((x, n) => it(`sp_tm${n}`, 'treadmill', x, -5.6)),
      it('sp_bk1', 'bike', -2.2, -5.8),
      it('sp_bk2', 'bike', -1.2, -5.8),
      it('sp_bn1', 'bench', 2.4, -5.2),
      it('sp_bn2', 'bench', 6.2, -5.2),
      it('sp_db', 'dumbbells', 8.4, -4.3, 6), // v219: merdivenin yanından alındı
      it('sp_pu', 'pullup', 5.4, -1.2),
      it('sp_bag1', 'bag', 2.6, 1.8),
      it('sp_bag2', 'bag', 5.6, 2.4),
      it('sp_ym1', 'yogamat', -6.4, 0.4),
      it('sp_ym2', 'yogamat', -6.4, 2.6),
      it('sp_ym3', 'yogamat', -4.2, 1.5),
      it('sp_mr1', 'mirrorfull', -9, -2.0, 2),
      it('sp_mr2', 'mirrorfull', -9, 1.4, 2),
      it('sp_wc', 'watercooler', 8.3, 5.8, 6),
      it('sp_sp', 'speaker', -8.4, 6.0),
      it('sp_clk', 'clock', 0, -7),
    ],
    stations: { sp_bn1: [{ act: 'gym', label: '🏋️ Antrenman' }], sp_bag1: [{ act: 'gym', label: '🥊 Kum torbası' }] },
    npcs: [{ id: 'npc_hoca', name: 'Hoca Murat', x: 4.2, z: -3.2, av: P.hoca, station: 'sp_bn1', lines: ['Bir set daha!', 'Nefesini kontrol et.', 'Su içmeyi unutma.'] }],
  },
  // --- FABRİKA ---------------------------------------------------------------------------
  fabrika: {
    name: 'Neon Fabrika',
    icon: '🏭',
    wall: 'beton_blok',
    floor: 'beton',
    items: [
      it('fb_kv1', 'konveyor', -2.6, -3.6),
      it('fb_kv2', 'konveyor', 2.6, -3.6),
      it('fb_pr1', 'pres', -6.8, -5.4),
      it('fb_pr2', 'pres', 6.8, -5.4),
      it('fb_wb', 'workbench', -6.6, 1.4),
      it('fb_tw', 'toolwall', -9, 1.4, 2),
      it('fb_tc', 'toolchest', -8.4, 4.6, 2),
      it('fb_c1', 'crate', 7.4, 3.6),
      it('fb_c2', 'crate', 8.3, 3.6),
      it('fb_c3', 'crate', 7.85, 4.5),
      it('fb_br1', 'barrel', 8.2, 6.2),
      it('fb_br2', 'barrel', 7.4, 6.4),
      it('fb_pal', 'pallets', -6.4, 5.6),
      it('fb_fl', 'forklift', 4.6, 1.4, 6),
      it('fb_ex', 'extinguisher', 9, -2, 6),
      it('fb_clk', 'clock', 0, -7),
    ],
    stations: { fb_kv1: [{ act: 'factory', label: '🏭 Fabrika' }] },
    npcs: [{ id: 'npc_usta', name: 'Usta Kemal', x: -2.6, z: -2.4, av: AV.usta, station: 'fb_kv1', lines: ['Bant durmasın!', 'Kask tak, öyle gir.', 'Vardiya sekizde biter.'] }],
  },
  // --- EV — sadece ALTINLA alınan, en ucuz eşyalar; duvar/zemin bedava olanlar ---------------
  // (fiyatlar functions/houseCatalogData.js: puf 8.000, yuvarlak masa 8.000, ahşap sandalye 4.000,
  //  mutfak tezgâhı 9.000, tek kişilik yatak 60.000, komodin 7.000, klozet 5.000, lavabo 10.000 …)
  ev: {
    name: 'Ev',
    icon: '🏠',
    wall: 'boya_krem',
    floor: 'parke_ceviz',
    items: [
      // SALON (sol ön): TV duvarı, L oturma, sehpa, kitaplık
      it('ev_rug', 'rug', -5.8, 3.6, 2),
      it('ev_tvs', 'tvstand', -8.7, 3.6, 2),
      it('ev_tv', 'tvwall', -8.95, 3.6, 2),
      it('ev_sp1', 'speaker', -8.7, 1.9, 2),
      it('ev_sp2', 'speaker', -8.7, 5.3, 2),
      it('ev_sofa', 'sofa2', -3.6, 3.6, 6),
      it('ev_ac1', 'armchair', -6.0, 6.0, 4),
      it('ev_ac2', 'armchair', -6.0, 1.2),
      it('ev_tc', 'tcoffee', -5.9, 3.6, 2),
      it('ev_lmp', 'lamp', -3.3, 6.2),
      it('ev_bk', 'bookshelf', -1.8, 6.65, 4),
      it('ev_pb1', 'plantb', -8.4, 6.4),
      it('ev_pt2', 'painting2', -6.0, 7, 4),
      // YEMEK (orta)
      it('ev_td', 'tdining', 1.0, 1.4),
      it('ev_c1', 'chairm', 0.4, 0.55),
      it('ev_c2', 'chairm', 1.6, 0.55),
      it('ev_c3', 'chairm', 0.4, 2.25, 4),
      it('ev_c4', 'chairm', 1.6, 2.25, 4),
      it('ev_vz', 'vase', -0.6, 2.8),
      // MUTFAK (sol arka): tezgâh hattı + ada + bar tabureleri
      it('ev_fr', 'fridge', -8.5, -6.62),
      it('ev_kc1', 'kcounter', -7.55, -6.62),
      it('ev_st', 'stove', -6.65, -6.62),
      it('ev_ks', 'ksink', -5.65, -6.62),
      it('ev_kc2', 'kcounter', -4.55, -6.62),
      it('ev_kco', 'kcoffee', -3.65, -6.62),
      it('ev_ku1', 'kupper', -7.55, -7),
      it('ev_ku2', 'kupper', -4.55, -7),
      it('ev_ki', 'kisland', -5.8, -3.9),
      it('ev_sb1', 'stool', -6.6, -2.95, 4),
      it('ev_sb2', 'stool', -5.8, -2.95, 4),
      it('ev_sb3', 'stool', -5.0, -2.95, 4),
      // BANYO (arka orta, kapılı bölme)
      it('ev_bw1', 'wall4', -2.4, -5, 2),
      it('ev_bw2', 'wall4', 1.6, -5, 2),
      it('ev_bdo', 'walldoor', -1.4, -3),
      it('ev_bw3', 'wall2', 0.6, -3),
      it('ev_sh', 'shower', -1.7, -6.4),
      it('ev_wm', 'washer', -0.2, -6.6),
      it('ev_wc', 'toilet', 0.9, -6.55),
      it('ev_pl2', 'plants', 1.1, -3.5),
      // YATAK ODASI (sağ arka, kapılı bölme)
      it('ev_yw1', 'wall4', 3.6, -0.6),
      it('ev_ydo', 'walldoor', 6.6, -0.6),
      it('ev_yw2', 'wall2', 8.4, -0.6),
      it('ev_bed', 'bed2', 5.3, -5.6),
      it('ev_ns1', 'nightst', 3.95, -6.5),
      it('ev_ns2', 'nightst', 6.65, -6.5),
      it('ev_wr', 'wardrobe', 8.65, -3.2, 6),
      it('ev_rg2', 'rugshag', 5.3, -3.4),
      it('ev_pt3', 'painting3', 5.3, -7),
      it('ev_lm2', 'lamp', 2.3, -1.4),
      it('ev_pl3', 'plants', 2.2, -6.4),
      // GİRİŞ (sağ ön): piyano, akvaryum, saat
      it('ev_pia', 'piano', 6.6, 2.0, 2),
      it('ev_aq', 'aquarium', 8.5, 4.6, 6),
      it('ev_pb2', 'plantb', 8.4, 6.4),
      it('ev_clk', 'clock', 2.0, 7, 4),
    ],
    stations: { ev_tc: [{ act: 'houses', label: '🏠 Evlerim' }] },
    npcs: [],
  },
  // --- LİMAN & DEPO ----------------------------------------------------------------------
  liman: {
    name: 'Liman & Depo',
    icon: '⚓',
    wall: 'beton_blok',
    floor: 'beton',
    items: [
      it('lm_co1', 'container', -4.8, -5.9, 0, 1),
      it('lm_co2', 'container', 4.6, -5.9, 0, 4),
      it('lm_co3', 'container', -7.9, 0.6, 2, 2),
      it('lm_pal1', 'pallets', -0.6, -6.0),
      it('lm_pal2', 'pallets', 0.9, -6.0),
      it('lm_fl', 'forklift', 1.8, -2.2, 4),
      it('lm_cr1', 'crates', -4.2, 1.8),
      it('lm_cr2', 'crates', -4.2, 4.6),
      it('lm_c1', 'crate', 7.8, 6.2),
      it('lm_br1', 'barrel', 8.4, 4.8),
      it('lm_br2', 'barrel', 7.6, 4.6),
      it('lm_boss', 'bosstable', 5.8, 1.6, 6),
      it('lm_bulb', 'bulb', 5.8, 1.6),
      it('lm_tw', 'toolwall', 9, -1.8, 6),
      it('lm_pl', 'portlight', -8.4, 6.2),
    ],
    stations: { lm_boss: [{ act: 'liman', label: '⚓ Liman işleri' }] },
    npcs: [
      { id: 'npc_liman', name: 'Liman Ağası Rıfat', x: 7.0, z: 1.6, left: true, av: AV.supheli, station: 'lm_boss', lines: ['Mal geldi mi?', 'Gümrük bize bakmaz.', 'Konuşacaksan içeri gel.'] },
      { id: 'npc_hamal', name: 'Hamal Cemal', x: -1.6, z: 0.4, av: AV.usta, lines: ['Ağır bu kasalar…', 'Vinç yine bozuk.'] },
    ],
  },
  // --- HASTANE -------------------------------------------------------------------------
  // v156 — OTOGAR: arka duvarda 3 firma gişesi, ortada bekleme koltukları, çay ocağı, kalkış ekranı
  otogar: {
    name: 'Neon Şehir Otogarı',
    icon: '🚌',
    wall: 'boya_beyaz',
    floor: 'zemin_beyaz',
    items: [
      it('og_g1', 'glasscounter', -6.2, -5.4),
      it('og_g2', 'glasscounter', -1.6, -5.4),
      it('og_sef', 'glasscounter', 3.0, -5.4),
      it('og_w1', 'waitseats', -5.0, 1.4),
      it('og_w2', 'waitseats', -5.0, -1.0),
      it('og_w3', 'waitseats', 4.4, 1.4),
      it('og_w4', 'waitseats', 4.4, -1.0),
      it('og_cay', 'cafecounter', 7.7, -3.6, 6),
      it('og_kahve', 'kcoffee', 8.4, -6.2, 6),
      it('og_buz', 'drinkfridge', 8.4, 2.4, 6),
      it('og_su', 'watercooler', 8.4, 4.4, 6),
      it('og_atm', 'atm', -8.4, 4.6, 2),
      it('og_tv', 'tvwall', -9, -1.2, 2),
      it('og_clk', 'clock', 9, 0.4, 6),
      it('og_pl1', 'plantb', -8.3, 6.3),
      it('og_pl2', 'plantb', 8.3, 6.3),
      it('og_pl3', 'plantb', -8.4, -6.3),
      it('og_tr', 'trash', 2.2, 4.8),
      it('og_ex', 'extinguisher', -9, 2.6, 2),
    ],
    stations: {
      og_g1: [{ act: 'bilet', label: '🎫 Bilet al · Kervan Seyahat' }],
      og_g2: [{ act: 'bilet', label: '🎫 Bilet al · Anadolu Ekspres' }],
      og_sef: [{ id: 'otobus_is', label: '🚌 Şoför ol · sefere çık' }, { id: 'otobus_bitir', label: '🏁 Mesaiyi bitir' }],
      og_cay: [{ id: 'cay', label: '☕ Çay iç' }],
      og_atm: [{ act: 'atm', label: '🏧 ATM' }],
    },
    npcs: [
      { id: 'npc_gise1', name: 'Gişe · Kervan Seyahat', x: -6.2, z: -6.3, av: P.kasiyer, station: 'og_g1', lines: ['Kervankent 14:30, cam kenarı var.', 'Öğrenci indirimi var mı? Var!'] },
      { id: 'npc_sef', name: 'Hareket Memuru Rıza', x: 3.0, z: -6.3, av: P.barista, station: 'og_sef', lines: ['Şoför arıyoruz, ehliyetin var mı?', 'Kervankent seferi peronda bekliyor.', 'Yolcular bilet almış, gecikme olmasın!'] },
      { id: 'npc_cayci', name: 'Çaycı Hasan', x: 8.3, z: -3.6, av: P.hoca, station: 'og_cay', lines: ['Taze demlendi abi!', 'Yolculuk uzun, bir çay iç.'] },
      { id: 'npc_yolcu1', name: 'Yolcu', x: -3.0, z: 3.2, av: P.netci, lines: ['Otobüs ne zaman kalkıyor?', 'Kervankent\'te teyzemler var.'] },
      { id: 'npc_yolcu2', name: 'Yolcu', x: 6.0, z: 3.0, av: P.hemsire, lines: ['Peron 3 nerede acaba?', 'Bavulum çok ağır…'] },
    ],
  },
  // v157.4 — OFİS BİNASI lobisi: danışma, bekleme koltukları, asansörler (ofis listesi üstteki düğmede)
  ofis: {
    name: 'Neon Plaza Ofisler',
    icon: '🏢',
    wall: 'boya_beyaz',
    floor: 'zemin_beyaz',
    items: [
      it('of_dsk', 'officedesk', 0, -4.6, 4),
      it('of_gc1', 'glasscounter', -1.9, -4.6),
      it('of_gc2', 'glasscounter', 1.9, -4.6),
      it('of_tv', 'tvwall', 0, -6.95),
      it('of_el1', 'door_metal', -6.2, -6.95),
      it('of_el2', 'door_metal', -4.4, -6.95),
      it('of_el3', 'door_metal', 4.4, -6.95),
      it('of_el4', 'door_metal', 6.2, -6.95),
      it('of_w1', 'waitseats', -8.3, 0.6, 2),
      it('of_w2', 'waitseats', -8.3, 3.0, 2),
      // v157.9: bekleme köşesi — koltuk sağ duvara yaslı, önünde cam sehpa, karşısında berjer
      it('of_s1', 'sofa2', 8.2, 1.4, 6),
      it('of_tb', 'tcoffee', 6.7, 1.4, 2),
      it('of_a1', 'armchair', 5.2, 1.4, 2),
      it('of_wc', 'watercooler', 8.4, -2.6, 6),
      it('of_clk', 'clock', -9, -3.0, 2),
      it('of_pl1', 'plantb', -8.3, 5.9),
      it('of_pl2', 'plantb', 8.3, 5.9),
      it('of_pl3', 'plantb', -8.4, -6.2),
      it('of_pl4', 'plantb', 8.4, -6.2),
    ],
    stations: {},
    npcs: [
      { id: 'npc_danisma', name: 'Danışma · Selin', x: 0, z: -5.6, av: P.kasiyer, lines: ['Hoş geldiniz, hangi ofise gidiyorsunuz?', 'Ofis listesi yukarıda.', 'Asansörler sağda ve solda.'] },
      { id: 'npc_guvenlik', name: 'Güvenlik', x: 3.4, z: 5.2, av: P.barista, lines: ['Kimlik kartınız lütfen.', 'Ziyaretçiler danışmaya uğrasın.'] },
      { id: 'npc_ziyaretci', name: 'Ziyaretçi', x: -7.2, z: 1.8, av: P.netci, lines: ['Toplantım 10 dakika sonra.', 'Bu bina çok güzel!'] },
    ],
  },
  // v157 — TAKSİ DURAĞI bekleme salonu (sadece gezilir, işlem yok)
  taksi: {
    name: 'Taksi Durağı',
    icon: '🚕',
    wall: 'boya_beyaz',
    floor: 'zemin_beyaz',
    items: [
      it('tx_desk', 'officedesk', -5.0, -5.4, 4),
      it('tx_tv', 'tvwall', 9, -0.5, 6),
      it('tx_s1', 'sofa2', 3.6, -6.3),
      it('tx_a1', 'armchair', 7.6, -4.6, 6),
      it('tx_tb', 'cafetable', 1.6, -1.6),
      it('tx_w1', 'waitseats', -8.3, 1.2, 2),
      it('tx_w2', 'waitseats', -8.3, 3.6, 2),
      it('tx_wc', 'watercooler', 8.3, 2.6, 6),
      it('tx_fr', 'drinkfridge', 8.3, 4.6, 6),
      it('tx_clk', 'clock', -9, -2.2, 2),
      it('tx_pl1', 'plantb', -8.3, 6.3),
      it('tx_pl2', 'plantb', 8.3, 6.3),
      it('tx_pl3', 'plantb', -8.4, -6.3),
    ],
    stations: {},
    npcs: [
      { id: 'npc_durakci', name: 'Durakçı Cemil', x: -5.0, z: -6.3, av: P.hoca, lines: ['Sıradaki araç hemen çıkıyor!', 'Nereye gidiyoruz abi?', 'Telsizden çağırayım mı?'] },
      { id: 'npc_taksici1', name: 'Taksici Ahmet', x: 0.6, z: -0.6, av: P.barista, lines: ['Bugün yollar çok kalabalık.', 'Bir çay daha söyleyelim mi?'] },
      { id: 'npc_taksici2', name: 'Taksici Selim', x: 2.7, z: -0.6, av: P.netci, lines: ['Sahil tarafı boş, oraya geçeceğim.', 'Plakam 34 T 1907, unutma!'] },
    ],
  },
  // v228 — HABER AJANSI (hastane ile motor galerisinin arasındaki bina): iki haber stüdyosu (röportaj, dakikası
  // 1.000 — functions/v196Shared.js GAME_STUDIOS.haber, istasyon kimlikleri aynı), haber merkezi, danışma.
  haber: {
    name: 'Neon Haber Ajansı',
    icon: '📺',
    wall: 'boya_lacivert',
    floor: 'epoksi_siyah',
    items: [
      // stüdyolar (arka): haber masası + ışıklar + kamera
      it('hb_d1', 'newsdesk', -4.6, -4.4),
      it('hb_d2', 'newsdesk', 4.6, -4.4),
      it('hb_c1', 'streamcam', -4.6, -0.9, 4),
      it('hb_c2', 'streamcam', 4.6, -0.9, 4),
      it('hb_s1', 'softbox', -7.4, -1.6, 3),
      it('hb_s2', 'softbox', -1.8, -1.6, 5),
      it('hb_s3', 'softbox', 1.8, -1.6, 3),
      it('hb_s4', 'softbox', 7.4, -1.6, 5),
      it('hb_oa1', 'onair', -4.6, -7),
      it('hb_oa2', 'onair', 4.6, -7),
      // haber merkezi (sol ön): masalar + bilgisayarlar
      it('hb_od1', 'officedesk', -7.0, 2.4),
      it('hb_od2', 'officedesk', -4.4, 2.4),
      it('hb_od3', 'officedesk', -7.0, 4.9),
      it('hb_od4', 'officedesk', -4.4, 4.9),
      it('hb_fc', 'filecab', -8.6, 6.3, 2),
      // danışma (sağ ön) + bekleme
      it('hb_dn', 'glasscounter', 5.6, 3.0),
      it('hb_sf', 'sofa3', 7.9, 5.4, 6),
      it('hb_tc', 'tcoffee', 6.4, 5.4, 6),
      it('hb_wc', 'watercooler', 8.5, 1.6, 6),
      it('hb_pl1', 'plantb', -2.2, 6.4),
      it('hb_pl2', 'plantb', 2.2, 6.4),
      it('hb_pl3', 'plantb', 8.4, -1.0),
      it('hb_pl4', 'plantb', -8.4, -1.0),
      it('hb_clk', 'clock', 0, -7),
      it('hb_rug', 'rugplainl', 0, 3.2),
    ],
    stations: {},
    npcs: [
      { id: 'npc_hb_dn', name: 'Danışma · Spiker Selin', x: 5.6, z: 2.2, yaw: Math.PI, av: { gender: 'kadin', build: 'zayif', skin: '#e0ac69', hairStyle: 'ponytail', hairColor: '#2b1a10', clothing: 'suit', clothColor: '#1d2a4a', neckAcc: 'none', pantsColor: '#1d2a4a' }, lines: ['Neon Haber Ajansı\'na hoş geldin!', 'Stüdyolar arkada, mikrofon hazır.', 'Röportajın Sixtagram\'da yayınlanır.', 'Kameraya gülümse!'] },
      { id: 'npc_hb_muh', name: 'Muhabir Kaan', x: -5.7, z: 3.6, av: { gender: 'erkek', build: 'standart', skin: '#d9a066', hairStyle: 'short', hairColor: '#171310', faceAcc: 'glasses', clothing: 'jacket', clothColor: '#3a4a5e', neckAcc: 'tie', pantsColor: '#22262f' }, lines: ['Son dakika! Şehirde yine bir şeyler oluyor.', 'Kaynağım sağlam, merak etme.', 'Manşet hazır!'] },
    ],
  },
  // v228 — TEKNOLOJİ ÜSSÜ salonu (kulenin dibi): sergi kaideleri ve dolaplar world/venues.js'te çizilir
  tekno: {
    name: 'Teknoloji Üssü',
    icon: '🚀',
    wall: 'boya_lacivert',
    floor: 'epoksi_siyah',
    items: [
      it('tk_ck', 'checkout', 5.6, 4.2, 4),
      it('tk_pl1', 'plantb', -8.4, 6.3),
      it('tk_pl2', 'plantb', 8.4, 6.3),
      it('tk_ar1', 'armchair', -5.6, 4.6, 2),
      it('tk_ar2', 'armchair', -3.6, 4.6, 6),
      it('tk_tc', 'tround', -4.6, 4.6),
    ],
    stations: {},
    npcs: [
      { id: 'npc_tekno', name: 'Teknisyen Nova', x: 5.6, z: 5.1, yaw: Math.PI, av: { gender: 'kadin', build: 'zayif', skin: '#f1c27d', hairStyle: 'bun', hairColor: '#e9e4f5', faceAcc: 'glasses', clothing: 'jumpsuit', clothColor: '#1a2a3a', neckAcc: 'none', pantsColor: '#1a2a3a' }, lines: ['Teknoloji Üssü\'ne hoş geldin!', 'Uçan kaykay da jetpack de bir kez alınır, hep senin.', 'Buradan bütün şehir görünüyor.', 'Jetpack\'in yakıtı yerde kendiliğinden dolar.'] },
    ],
  },
  hastane: {
    name: 'Neon Şehir Hastanesi',
    icon: '🏥',
    wall: 'boya_beyaz',
    floor: 'zemin_beyaz',
    items: [
      ...[-7.0, -3.9, 2.6, 5.7].map((x, n) => it(`hs_b${n}`, 'hastaneyatak', x, -5.3)),
      ...[-5.45, -2.35, 1.05, 4.15, 7.25].map((x, n) => it(`hs_p${n}`, 'perdebolme', x, -5.2, 2)),
      ...[-6.0, -2.9, 3.6, 6.7].map((x, n) => it(`hs_s${n}`, 'serum', x, -6.3)),
      it('hs_ilac', 'ilacdolabi', -0.6, -6.7),
      it('hs_res', 'glasscounter', -5.4, 4.2),
      it('hs_w1', 'waitseats', 5.0, 5.0, 4),
      it('hs_w2', 'waitseats', 5.0, 2.8, 4),
      it('hs_wc', 'watercooler', -8.3, -0.8, 2), // v228: sağ duvarda merdiven var
      it('hs_ex', 'extinguisher', -9, 1.2, 2),
      it('hs_clk', 'clock', 9, 5.4, 6),
      it('hs_pl1', 'plantb', -8.3, 6.3),
      it('hs_pl2', 'plantb', 8.3, 6.3),
      it('hs_tv', 'tvwall', -9, -2.9, 2),
    ],
    stations: { hs_b0: [{ act: 'heal', label: '🏥 Tedavi ol' }], hs_res: [{ act: 'kayit', label: '📋 Hasta kaydı' }] },
    npcs: [
      { id: 'npc_hemsire', name: 'Hemşire Zeynep', x: -5.4, z: 3.45, av: P.hemsire, station: 'hs_res', lines: ['Geçmiş olsun.', 'Sıra numaranızı alın.', 'Doktor birazdan bakacak.'] },
      { id: 'npc_doktor', name: 'Dr. Levent', x: -0.6, z: -3.0, av: P.doktor, station: 'hs_b0', lines: ['Nerende ağrı var?', 'Serum takalım.', 'Bol su için, dinlenin.'] },
    ],
  },
};

// oyundaki mekânlar (camii, banka, gazino, karakol, belediye, galeri, silahçı) — kapı
// gerçek olduğu için içteki dekor kapı (doordeco) kaldırılır; kapısı ortaya alınanlarda
// kapının önündeki eşyalar kaydırılır.
// v222: [x, z, r?] — üçüncü değer verilirse eşyanın yönü de değişir (r: 45° adım)
const MOVE = {
  camii: { cm_ak1: [2.6, 6.6], cm_ak2: [-2.6, 6.6], cm_clk: [5.5, 7] },
  belediye: {},
  // v222: makam masaları ters duruyordu (koltuk ziyaretçi tarafındaydı) — koltuk duvar tarafına alındı
  karakol: { kr_od: [5.8, -5.6, 4] },
  araba_galerisi: { gl_od: [7.2, -1.2, 2] },
};
// v222: mekân NPC'leri — yer / yön / oturma düzeltmeleri (oyunun mekân dosyası sunucuyla ortak, ona dokunulmaz)
const NPC_FIX = {
  karakol: { npc_komiser: { x: 5.8, z: -6.5, chair: true } }, // makam koltuğunda oturur
  silah_magazasi: { npc_silahci: { yaw: 0 } }, // iki vitrinin arasında kapıya / müşteriye dönük (eskiden yan duruyordu)
};
export function gameVenue(key, moveKey = key) {
  const v = VENUES[key];
  const mv = MOVE[moveKey] || {};
  const nf = NPC_FIX[moveKey] || {};
  return {
    ...v,
    items: v.items.filter((d) => d.k !== 'doordeco').map((d) => (mv[d.i] ? { ...d, x: mv[d.i][0], z: mv[d.i][1], ...(mv[d.i].length > 2 ? { r: mv[d.i][2] } : {}) } : d)),
    ...(v.npcs ? { npcs: v.npcs.map((n) => (nf[n.id] ? { ...n, ...nf[n.id] } : n)) } : {}),
  };
}

// v221 — BELEDİYE SALONU (şehirdeki bina): oda 26 × 19 m (x: −13…13, z: −9,5…9,5), tavan 4,6 m.
// Kapı ön duvarın ortasında (x = 0) — kapıdan makama kadar orta koridor boş. Zabıta kaldırıldı;
// girişte danışma (sekreter) + bekleme koltukları, çay ocağında Çaycı Hasan (siparişi kendi getirir).
const BV = VENUES.belediye;
export const BELEDIYE_HALL = {
  ...BV,
  items: [
    // makam (arka orta)
    it('bl_amb', 'belediyeamblem', 0, -9.5),
    it('bl_by1', 'bayrak', -3.2, -8.8),
    it('bl_by2', 'bayrak', 3.4, -8.8),
    it('bl_bm', 'baskanmasa', 0, -7.2),
    it('bl_rug', 'rugkilim', 0, -4.2),
    it('bl_ch1', 'chester', -2.8, -4.1, 2),
    it('bl_ch2', 'chester', 2.8, -4.1, 6),
    it('bl_tc', 'tcoffee', 0, -4.1),
    it('bl_av1', 'chandelier', 0, -4.4),
    it('bl_av2', 'chandelier', -8, 1.6),
    it('bl_av3', 'chandelier', 8, 1.2),
    it('bl_av4', 'chandelier', 0, 4.2),
    // meclis toplantı köşesi (sol)
    it('bl_tm', 'toplantimasa', -8, 1.6),
    it('bl_kr', 'kursu', -8, -4.6),
    it('bl_mp', 'meclispano', -13, 1.6, 2),
    it('bl_bk1', 'bookshelf', -12, -8.9),
    it('bl_bk2', 'bookshelf', -10.6, -8.9),
    it('bl_fc', 'filecab', -9.1, -8.9),
    it('bl_clk', 'clock', -6.4, -9.5),
    // şehir maketi (sağ)
    it('bl_mk', 'sehirmaketi', 8, -2.2),
    it('bl_map', 'cityframe', 8, -9.5),
    it('bl_wn1', 'win_bogaz', 13, -5.2, 6),
    it('bl_wn2', 'win_bogaz', 13, 0.8, 6),
    it('bl_wn3', 'win_bogaz', -13, -5.2, 2),
    it('bl_pt1', 'painting2', -13, 6.4, 2), // v221: yeni — eski başkanların portresi
    // giriş: özel kalem + danışma + bekleme (v221: yeni)
    it('bl_od', 'officedesk', -4.6, 6.4),
    it('bl_fc2', 'filecab', -6.4, 8.9, 4),
    it('bl_ws1', 'waitseats', 11.6, 6.4, 6),
    it('bl_ws2', 'waitseats', 11.6, 3.4, 6),
    it('bl_wc', 'watercooler', 12.3, 8.7, 6),
    it('bl_lmp1', 'lamp', 12.3, -8.8),
    it('bl_lmp2', 'lamp', -12.3, 8.7),
    // çay ocağı
    it('bl_cay', 'caysemaver', -9.6, 8.7, 4),
    it('bl_pl1', 'plantb', 2.6, 8.8),
    it('bl_pl2', 'plantb', 12.3, -6.6),
    it('bl_pl3', 'plantb', -2.6, 8.8),
    it('bl_pl4', 'plantb', -12.3, -2.4),
    it('bl_pl5', 'plantb', 12.3, 1.8),
  ],
  npcs: [], // v228: danışma (Sekreter Ayşe + cam banko) kaldırıldı
  bots: (BV.bots || []).map((b) => (b.i === 'bl_bot_cay' ? { ...b, x: -8.6, z: 7.6 } : b)),
};
