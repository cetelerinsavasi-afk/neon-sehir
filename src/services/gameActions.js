import { invalidateCachedQueries } from '../lib/cachedQuery';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase';
import { serial } from '../lib/optimistic';

/**
 * gameActions — Faz 2 kapsamındaki oyun-kritik işlemler.
 * Hepsi Cloud Functions üzerinden çalışır; istemci asla gold/suspicion
 * gibi alanları doğrudan Firestore'a yazmaz (Bölüm 15).
 */
// v109: polislik başvurusu Polis Teşkilatının başvuru formuyla (gangAction
// 'applyIntel' — components/Gangs/PoliceApplySheet). İstifa: anında.
export const resignFromPolice = () => httpsCallable(functions, 'resignFromPolice')();

export const cancelPendingPoliceChange = () =>
  httpsCallable(functions, 'cancelPendingPoliceChange')();

export const createFactory = (expect) => httpsCallable(functions, 'createFactory')({ expect });

// v169: expect = ekranda yazan toplam (fiyat + vergi); sunucu farklıysa almaz, yeni fiyatı söyler
export const buyFactoryMachine = (machineType, expect) =>
  httpsCallable(functions, 'buyFactoryMachine')({ machineType, ...(Number.isFinite(expect) ? { expect } : {}) });

export const setFactorySalary = (salary) =>
  httpsCallable(functions, 'setFactorySalary')({ salary });

export const setFactoryName = (name) =>
  httpsCallable(functions, 'setFactoryName')({ name });

export const setFactoryLogo = (logo) =>
  httpsCallable(functions, 'setFactoryLogo')({ logo });

export const joinFactoryMachine = (factoryId, machineId) =>
  httpsCallable(functions, 'joinFactoryMachine')({ factoryId, machineId });

export const autoJoinFactory = (factoryId) =>
  httpsCallable(functions, 'autoJoinFactory')({ factoryId });

export const produceAtFactory = () => httpsCallable(functions, 'produceAtFactory')();

export const resignFromFactory = () => httpsCallable(functions, 'resignFromFactory')();

export const triggerAllMining = () => httpsCallable(functions, 'triggerAllMining')();

export const runFactoryMachines = () => httpsCallable(functions, 'runFactoryMachines')();
export const factoryWork = () => httpsCallable(functions, 'factoryWork')(); // v196: Çalış butonu (günde 1 kez 5.000)

export const fireEmployee = (machineId) =>
  httpsCallable(functions, 'fireEmployee')({ machineId });

export const reassignEmployee = (machineId, targetMachineId) =>
  httpsCallable(functions, 'reassignEmployee')({ machineId, targetMachineId });

// --- Fabrika Hisse (Stok) Piyasası ---

export const listFactoryShare = (percent, days, price) =>
  httpsCallable(functions, 'listFactoryShare')({ percent, days, price });

export const cancelFactoryShareListing = (shareId) =>
  httpsCallable(functions, 'cancelFactoryShareListing')({ shareId });

export const buyFactoryShare = (factoryId, shareId) =>
  httpsCallable(functions, 'buyFactoryShare')({ factoryId, shareId });

// --- Faz 3: Araba ve Silah Sistemi ---

// v132: expect = ekranda görünen fiyat (oyuncu galerisinden satılıyorsa daha ucuz olabilir)
export const buyVehicle = (catalogId, expect) =>
  httpsCallable(functions, 'buyVehicle')({ catalogId, ...(expect ? { expect } : {}) });

export const upgradeVehicle = (vehicleId, upgradeType) =>
  httpsCallable(functions, 'upgradeVehicle')({ vehicleId, upgradeType });

// Kullanıcı revizesi: araçlara özel isim verme (aynı modelden birden
// fazla araca sahip olununca hangisinin hangisi olduğunu ayırt etmek
// için) — boş string gönderilirse isim silinir, katalog adına döner.
export const renameVehicle = (vehicleId, name) =>
  httpsCallable(functions, 'renameVehicle')({ vehicleId, name });

export const sellMaterial = (materialType, quantity) =>
  httpsCallable(functions, 'sellMaterial')({ materialType, quantity });

// v124: Amazor kaldırıldı (buyFromAmazor sunucuda kapalı)

export const buyWeapon = (catalogId, expect) =>
  httpsCallable(functions, 'buyWeapon')({ catalogId, ...(expect ? { expect } : {}) });

export const upgradeWeapon = (weaponId) =>
  httpsCallable(functions, 'upgradeWeapon')({ weaponId });

export const repairItem = (itemType, itemId) =>
  httpsCallable(functions, 'repairItem')({ itemType, itemId });


export const sellSilahMaterial = (quantity) =>
  httpsCallable(functions, 'sellSilahMaterial')({ quantity });

// --- Faz 4: Banka ve Yatırım ---

export const depositToBank = (amount) =>
  httpsCallable(functions, 'depositToBank')({ amount });

export const withdrawFromBank = (amount) =>
  httpsCallable(functions, 'withdrawFromBank')({ amount });

export const buyInvestment = (assetType, amount) =>
  httpsCallable(functions, 'buyInvestment')({ assetType, amount });

export const sellInvestment = (assetType, amount) =>
  httpsCallable(functions, 'sellInvestment')({ assetType, amount });

export const sellAllInvestment = (assetType) =>
  httpsCallable(functions, 'sellInvestment')({ assetType, all: true });

// --- Banka Kredisi: Araç İpoteği (Bölüm 8.4) ---


export const repayVehicleLoan = (vehicleId, amount) =>
  httpsCallable(functions, 'repayVehicleLoan')({ vehicleId, amount });

export const repayStateDebt = (amount) =>
  httpsCallable(functions, 'repayStateDebt')({ amount });

// --- Casino: Piyango (Bölüm 11) ---

// v124 Faz 6: casinoId — oyuncu gazinosunun kendi piyangosu ('game' = Neon Gazino)
export const buyLotteryTicket = (quantity, casinoId = 'game', expect = null) =>
  httpsCallable(functions, 'buyLotteryTicket')(casinoId === 'game' ? { quantity } : { quantity, casinoId, ...(expect != null ? { expect } : {}) });

export const spinSlot = (casinoId = 'game', expect = null) => httpsCallable(functions, 'spinSlot')(expect == null ? { casinoId } : { casinoId, expect });
// v124 — rulet: bahisler { red|black|green|n1..n12: altın }, sonuç sunucuda
export const spinRoulette = (bets, casinoId = 'game') => httpsCallable(functions, 'spinRoulette')({ bets, casinoId });

// --- Telefon: Flappy Bird mini oyunu ---

export const submitFlappyScore = (score) =>
  httpsCallable(functions, 'submitFlappyScore')({ score });

// --- Telefon: "2." İkinci El Satış (Bölüm 9.1) ---

export const createListing = (payload) => httpsCallable(functions, 'createListing')(payload);

export const instantSellListing = (payload) =>
  httpsCallable(functions, 'instantSellListing')(payload);

// v115: confirmPenalty — 00:00 geçtikten sonra araç/silah ilanı iptali (ömür −1) onayı
export const cancelListing = (listingId, { confirmPenalty = false } = {}) =>
  httpsCallable(functions, 'cancelListing')({ listingId, ...(confirmPenalty ? { confirmPenalty: true } : {}) });

// advertiseListing — kullanıcı revizesi: "Reklam Ver" butonu, 24 saatlik
// reklam 1000 altın, kabul edilirse ilan 24 saat "Reklam Verilen
// Ürünler" panelinde sergilenir; ürün kaldırılırsa (satılır/iptal
// edilirse) reklam parası geri ödenmez.
export const advertiseListing = (listingId, expect) =>
  httpsCallable(functions, 'advertiseListing')({ listingId, ...(expect != null ? { expect } : {}) });

// --- Telefon: Sixtagram (mini sosyal medya) ---

// v160.2: image — ev / şehir fotoğrafının son karesi (JPEG data URL, bkz. lib/sixImage.js)
export const createSixtagramPost = (text, attachment, image = null) =>
  httpsCallable(functions, 'createSixtagramPost')({ text, attachment, ...(image ? { image } : {}) });

// captureCameraSnapshot — fotoğraf makinesi AÇILDIĞI anda çağrılır, o ANKİ
// kareyi (kendim + yakındaki oyuncular) sunucuda dondurur; "Paylaş"a
// basıldığında createSixtagramPost bu dondurulmuş kareyi kullanır, böylece
// paylaşılan fotoğraf makine açıldığında görülenden farklı olmaz.
export const captureCameraSnapshot = (payload) =>
  httpsCallable(functions, 'captureCameraSnapshot')(payload);

export const toggleSixtagramLike = (postId) =>
  httpsCallable(functions, 'toggleSixtagramLike')({ postId });

export const deleteSixtagramPost = (postId) =>
  httpsCallable(functions, 'deleteSixtagramPost')({ postId });

export const createSixtagramComment = (postId, text, parentCommentId) =>
  httpsCallable(functions, 'createSixtagramComment')({ postId, text, parentCommentId });

export const markAllSixtagramNotificationsRead = () =>
  httpsCallable(functions, 'markAllSixtagramNotificationsRead')();

// --- Telefon: Altın Mağazası (Shopier Dükkan üzerinden gerçek para) ---

export const getMyRedemptionCode = () => httpsCallable(functions, 'getMyRedemptionCode')();

// quantity sadece malzeme ilanlarında kullanılır — istenen kadar adet
// satın almak için (bkz. functions/index.js buyListing).
export const buyListing = (listingId, quantity) =>
  httpsCallable(functions, 'buyListing')({ listingId, quantity });

// Eski (adet-fiyatlı/birleştirme sisteminden önce açılmış, rastgele
// ID'li) malzeme ilanlarını canonical ilanla birleştirir. Zararsız/
// idempotent — MarketplaceScreen açılınca otomatik bir kez çağrılıyor.
export const runMergeLegacyMaterialListings = () =>
  httpsCallable(functions, 'runMergeLegacyMaterialListings')();

// Depo + Vites Geliştirme Malzemeleri'ni TEK malzemede (Araba Geliştirme
// Malzemesi) birleştiren bir kerelik geçiş — envanterler, fabrika
// makineleri, açık 2. el ilanları, Liman siparişleri. Zararsız/
// idempotent — uygulama açılınca otomatik bir kez çağrılıyor (bkz.
// App.jsx GameShell).
export const migrateArabaGelistirmeUnification = () =>
  httpsCallable(functions, 'migrateArabaGelistirmeUnification')();

// Araç/silah ömür tavanı 50'den 30 güne düştüğünde, eski (50 güne göre
// yaşlanmış) kayıtları yeni tavana (29) çeken bir kerelik geçiş.
// Zararsız/idempotent — uygulama açılınca otomatik bir kez çağrılıyor.
export const migrateVehicleWeaponLifeCap = () =>
  httpsCallable(functions, 'migrateVehicleWeaponLifeCap')();

export const migrateVehicleWeaponLifeCap20 = () =>
  httpsCallable(functions, 'migrateVehicleWeaponLifeCap20')();

// v58: silah ömür tavanı 20 → 10 (tek seferlik, sunucuda bayrakla korunur)
export const migrateWeaponLifeCap10 = () =>
  httpsCallable(functions, 'migrateWeaponLifeCap10')();

// --- Faz 5: Şüphe Yönetimi ve Soygun ---

// v238: şüpheyi değiştiren işlemler (ibadet, rüşvet, bağış, park satışı) oyuncunun TEK işlem sırasından
// geçer (lib/optimistic › serial) → nereden basılırsa basılsın sunucuda basış sırasıyla işlenir
// (önce şüphe düşer, sonra riskli satışın riski hesaplanır). raw* : sıranın İÇİNDEN çağrılacak ham hâller.
export const rawPrayAtMosque = () => httpsCallable(functions, 'prayAtMosque')();
export const prayAtMosque = () => serial(rawPrayAtMosque);

export const becomeBeggar = (note) => httpsCallable(functions, 'becomeBeggar')({ note });

export const donateToBeggar = (beggarUid, amount) =>
  httpsCallable(functions, 'donateToBeggar')({ beggarUid, amount });

export const applyForImam = () => httpsCallable(functions, 'applyForImam')();
// v108.1 — imamlıktan istifa (anında; 24 saat yeniden başvurulamaz)
export const resignImam = () => httpsCallable(functions, 'resignImam')();

export const giveNasihat = (text) => httpsCallable(functions, 'giveNasihat')({ text });

// v108: imam maaşı her gece 00:00'da otomatik yatar (sunucu artık elle almayı reddeder)
export const claimImamSalary = () => httpsCallable(functions, 'claimImamSalary')();
// v108 — Belediye raporu (sadece admin)
export const getStateReport = () => httpsCallable(functions, 'getStateReport')();

export const rawBribePolice = () => httpsCallable(functions, 'bribePolice')();
export const bribePolice = () => serial(rawBribePolice);

export const claimPoliceSalary = () => httpsCallable(functions, 'claimPoliceSalary')();

export const applyReferralCode = (referralCode) =>
  httpsCallable(functions, 'applyReferralCode')({ referralCode });

// v145: itemId verilirse seyyar satıcının menüsünden (ürün ele gelir, günlük sınır yok)
export const rawBuyFromVendor = (vendorId, itemId) =>
  httpsCallable(functions, 'buyFromVendor')(itemId ? { vendorId, itemId } : { vendorId });
export const buyFromVendor = (vendorId, itemId) => (itemId ? rawBuyFromVendor(vendorId, itemId) : serial(() => rawBuyFromVendor(vendorId)));

export const attemptHeist = (target) =>
  httpsCallable(functions, 'attemptHeist')({ target });

// --- Faz 6: Depo, Park, Liman (kaçakçılık) ---


export const sellContrabandToDepo = (quantity) =>
  httpsCallable(functions, 'sellContrabandToDepo')({ quantity });

// v103: mode 'risky' (5.000, yakalanma riski, +5 şüphe) | 'safe' (2.500 + çeteye 500, risksiz, günde 10)
export const rawSellContrabandAtPark = (mode = 'risky') => httpsCallable(functions, 'sellContrabandAtPark')({ mode });
export const sellContrabandAtPark = (mode = 'risky') => serial(() => rawSellContrabandAtPark(mode));

// --- Park Dünyası ---

export const enterPark = () => httpsCallable(functions, 'enterPark')();

export const buyFromBufe = (itemId) => httpsCallable(functions, 'buyFromBufe')({ itemId });

// --- Gazino Dünyası (madde 7-9) ---

export const buyFromGazinoBar = (itemId) => httpsCallable(functions, 'buyFromGazinoBar')({ itemId });
// v64: elindeki yiyecek/içeceği aynı mekândaki oyuncuya ısmarla (venue: 'park' | 'gazino')
export const giftHeldItem = (targetUid, venue) => httpsCallable(functions, 'giftHeldItem')({ targetUid, venue }).then((r) => r.data);

// --- Girilebilir mekanlar: canlı/çok oyunculu (madde 17) ---

export const enterInterior = (locationId) =>
  httpsCallable(functions, 'enterInterior')({ locationId });

// v124: Liman kaldırıldı (placeLimanOrder sunucuda kapalı; bekleyen siparişler iade edildi)



// --- Faz 7: Ekip Soygunu ---
// (Polisin rolü sızmaktır — kendi soygun/plan başlatamaz, ama başkasının
// planına joinHeistPlan ile katılabilir. Ayrı bir "nöbet" mekaniği yok.)

export const createHeistPlan = (target) =>
  httpsCallable(functions, 'createHeistPlan')({ target });

export const joinHeistPlan = (planId) =>
  httpsCallable(functions, 'joinHeistPlan')({ planId });

export const refreshHeistPlanParticipants = (planId) =>
  httpsCallable(functions, 'refreshHeistPlanParticipants')({ planId });

export const updateHeistPlanNote = (planId, note) =>
  httpsCallable(functions, 'updateHeistPlanNote')({ planId, note });

export const leaveHeistPlan = (planId) =>
  httpsCallable(functions, 'leaveHeistPlan')({ planId });

export const kickFromHeistPlan = (planId, targetUid) =>
  httpsCallable(functions, 'kickFromHeistPlan')({ planId, targetUid });

export const cancelHeistPlan = (planId) =>
  httpsCallable(functions, 'cancelHeistPlan')({ planId });

export const executeHeistPlan = (planId) =>
  httpsCallable(functions, 'executeHeistPlan')({ planId });

// --- SMS gelen kutusu ---

export const markMessageRead = (messageId) =>
  httpsCallable(functions, 'markMessageRead')({ messageId });
export const markAllMessagesRead = () => httpsCallable(functions, 'markAllMessagesRead')({});

// --- ChatsApp (genel sohbet) ---

export const sendChatMessage = (text, replyToId = null) =>
  httpsCallable(functions, 'sendChatMessage')(replyToId ? { text, replyToId } : { text });
// v72 — genel sohbette mesaja emoji tepkisi (aynı emoji tekrar → kaldırır)
export const reactChatMessage = (msgId, emoji) => httpsCallable(functions, 'reactChatMessage')({ msgId, emoji });

// v33: "Bi fikrin mi var?" — fikir / hata / soru gönder (7 gün listelenir)
export const submitFeedback = (kind, text) => httpsCallable(functions, 'submitFeedback')({ kind, text });

// --- Ev: oyuncu profili ---

export const setDisplayName = (displayName) =>
  httpsCallable(functions, 'setDisplayName')({ displayName });

export const setAvatar = (avatar) => httpsCallable(functions, 'setAvatar')({ avatar });

// --- Faz 9: Yarış Pisti ---

export const createRaceRoom = (vehicleId, betAmount) =>
  httpsCallable(functions, 'createRaceRoom')({ vehicleId, betAmount });

export const joinRaceRoom = (roomId, vehicleId) =>
  httpsCallable(functions, 'joinRaceRoom')({ roomId, vehicleId });

export const declineOpponent = (roomId) =>
  httpsCallable(functions, 'declineOpponent')({ roomId });

export const leaveRaceRoomAsJoiner = (roomId) =>
  httpsCallable(functions, 'leaveRaceRoomAsJoiner')({ roomId });

export const startRace = (roomId) => httpsCallable(functions, 'startRace')({ roomId });

export const cancelRaceRoom = (roomId) =>
  httpsCallable(functions, 'cancelRaceRoom')({ roomId });

export const forfeitRace = (roomId) => httpsCallable(functions, 'forfeitRace')({ roomId });

// NOT (performans/maliyet): zar atma, vites, nitro, benzin, antrenman ve
// şampiyona aksiyonlarının HEPSİ artık tek bir Cloud Function'a
// (raceHubAction) gidiyor — her biri ayrı fonksiyon olduğunda ilk
// kullanımda ayrı ayrı "cold start" (birkaç saniyelik uyanma) yaşanıyor,
// bu da yarışa ilk girişte kasma/tepkisizlik olarak hissediliyordu. Tek
// fonksiyona indirince sadece ilk aksiyon bu gecikmeyi yaşıyor, ondan
// sonraki tüm yarış aksiyonları aynı sıcak instance'ı paylaşıyor —
// minInstances gibi sürekli bir maliyet gerektirmez.
const raceHub = (action, data) => httpsCallable(functions, 'raceHubAction')({ action, ...data });

// warmUpRaceHub — RaceRoom ekranı açılır açılmaz, kullanıcı henüz
// hiçbir butona basmadan sessizce gönderilir; amaç raceHubAction'ı
// kullanıcı ilk zarı atmadan ÖNCE ısıtmak (cold start'ı gizlemek).
// Hata olursa (offline vs.) sessizce yutulur, kullanıcıya yansımaz.
export const warmUpRaceHub = () => raceHub('ping').catch(() => {});

export const rollDice = (roomId, useNitro, useTurbo) =>
  raceHub('rollDice', { roomId, useNitro, useTurbo });

export const autoRoll = (roomId) => raceHub('autoRoll', { roomId });

export const createTrainingRace = (vehicleId, level) =>
  raceHub('createTrainingRace', { vehicleId, level });

export const createChampionshipRace = (vehicleId) =>
  raceHub('createChampionshipRace', { vehicleId });

// NOT (mimari değişikliği — bkz. src/hooks/useLocalRace.js): antrenman ve
// şampiyona artık zar/vites/nitro/benzin mekaniğinin TAMAMINI istemcide
// çalıştırıyor, sunucuya tur başına hiç istek gitmiyor. finishSoloRace,
// yarış bitince (kazanınca/benzin bitince) TEK SEFERLİK çağrılıp sonucu
// sunucuya bildiren fonksiyon — ödül/liderlik tablosu gibi gerçek
// ekonomik etkisi olan her şey hâlâ sunucuda karara bağlanıyor.
export const finishSoloRace = (payload) => raceHub('finishSoloRace', payload);

// v78 — Zamana karşı yarış (bkz. functions/raceSim.js):
//   taStart: GO'dan önce tek deneme kaydı · taFinish: tuş kaydı (sunucu yarışı
//   yeniden oynatıp süreyi hesaplar) · taTimeout: bahisli yarışta süre doldu
export const taStart = (roomId) => raceHub('taStart', { roomId });
export const taFinish = (roomId, runs, dnf = false) => raceHub('taFinish', { roomId, runs: dnf ? null : runs, dnf });
export const taTimeout = (roomId) => raceHub('taTimeout', { roomId });

export const raceRefuel = (roomId) => raceHub('raceRefuel', { roomId });

export const raceBuyNitro = (roomId) => raceHub('raceBuyNitro', { roomId });

export const raceChangeGear = (roomId, delta) => raceHub('raceChangeGear', { roomId, delta });

// --- Casino: "10 Numara" ---

export const createOnNumaraTable = (capacity, betAmount, casinoId = 'game') =>
  httpsCallable(functions, 'createOnNumaraTable')(casinoId === 'game' ? { capacity, betAmount } : { capacity, betAmount, casinoId });

export const joinOnNumaraTable = (tableId) =>
  httpsCallable(functions, 'joinOnNumaraTable')({ tableId });

export const leaveOnNumaraTable = (tableId) =>
  httpsCallable(functions, 'leaveOnNumaraTable')({ tableId });

export const dealOnNumaraCards = (tableId) =>
  httpsCallable(functions, 'dealOnNumaraCards')({ tableId });

export const onNumaraHit = (tableId) => httpsCallable(functions, 'onNumaraHit')({ tableId });

export const onNumaraStand = (tableId) => httpsCallable(functions, 'onNumaraStand')({ tableId });

export const onNumaraAutoStand = (tableId) =>
  httpsCallable(functions, 'onNumaraAutoStand')({ tableId });

export const sendOnNumaraEmoji = (tableId, emoji) =>
  httpsCallable(functions, 'sendOnNumaraEmoji')({ tableId, emoji });

export const pingOnNumaraTable = (tableId) =>
  httpsCallable(functions, 'pingRoom')({ collectionName: 'onNumaraTables', docId: tableId });

export const pingRaceRoom = (roomId) =>
  httpsCallable(functions, 'pingRoom')({ collectionName: 'raceRooms', docId: roomId });

export const sendRaceEmoji = (roomId, emoji) =>
  httpsCallable(functions, 'sendRaceEmoji')({ roomId, emoji });

// --- Faz Futbol ---

export const seedFutbolWorld = () => httpsCallable(functions, 'seedFutbolWorld')();

export const resetFutbolTransferMarket = () =>
  httpsCallable(functions, 'resetFutbolTransferMarket')();

export const forceRefreshFutbolTransferMarket = () =>
  httpsCallable(functions, 'forceRefreshFutbolTransferMarket')();

export const runFutbolBotTreasuryFixNow = () =>
  httpsCallable(functions, 'runFutbolBotTreasuryFixNow')();

// v38: yasaklı madde makinelerinin tek seferlik kaldırılması (idempotent, sessiz)
export const ensureFactoryMigrationsV38 = () => httpsCallable(functions, 'ensureFactoryMigrationsV38')();

export const ensureFutbolBotTreasuryFix = () =>
  httpsCallable(functions, 'ensureFutbolBotTreasuryFix')();

export const runFutbolBotPlayerBoostNow = () =>
  httpsCallable(functions, 'runFutbolBotPlayerBoostNow')();

// --- Faz Futbol: Faz 4 (takım satın alma / satma) ---

export const listFutbolBuyableTeams = () => httpsCallable(functions, 'listFutbolBuyableTeams')();

export const getMyFutbolTeamFinance = () => httpsCallable(functions, 'getMyFutbolTeamFinance')();

export const buyFutbolTeam = (teamId) => httpsCallable(functions, 'buyFutbolTeam')({ teamId });

export const sellFutbolTeam = (teamId) => httpsCallable(functions, 'sellFutbolTeam')({ teamId });

// --- Faz Futbol: Faz 5 (kadro/taktik, transfer piyasası, forma) ---

export const setFutbolLineup = (teamId, formation, tactic, lineup, mucadele) =>
  httpsCallable(functions, 'setFutbolLineup')({ teamId, formation, tactic, lineup, mucadele });

// assignFutbolDoctor — sakat bir oyuncuyu 5000 altın karşılığında o gece
// bir gün daha hızlı iyileştir (doktor kutusu 00:00'da her halükarda
// boşalır, bkz. dailyReset).
export const assignFutbolDoctor = (teamId, playerId) =>
  httpsCallable(functions, 'assignFutbolDoctor')({ teamId, playerId });

// cancelFutbolDoctor — tedavi henüz gece 00:00'da uygulanmadan iptal eder,
// ödenen altını tam iade eder ve doktor kutusunu boşaltır.
export const cancelFutbolDoctor = (teamId) => httpsCallable(functions, 'cancelFutbolDoctor')({ teamId });

export const listFutbolTransferMarket = () => httpsCallable(functions, 'listFutbolTransferMarket')();

export const instantSellFutbolPlayer = (playerId) =>
  httpsCallable(functions, 'instantSellFutbolPlayer')({ playerId });

export const listFutbolPlayerForSale = (playerId, price) =>
  httpsCallable(functions, 'listFutbolPlayerForSale')({ playerId, price });

export const cancelFutbolPlayerListing = (playerId) =>
  httpsCallable(functions, 'cancelFutbolPlayerListing')({ playerId });

// buyFutbolPlayer — KULLANICI REVİZESİ (Menajerlik Sistemi): artık bir
// oyuncu hem SAHİBİ olduğu hem de MENAJERLİĞİNİ yaptığı takıma sahip
// olabildiği için "benim takımım" artık tek anlamlı değil — hangi takım
// için alındığı sunucuya AÇIKÇA teamId ile bildirilir.
// v146: expectTax — ekranda gösterilen transfer vergisi (oran değiştiyse sunucu durdurur)
export const buyFutbolPlayer = (playerId, teamId, expectTax) =>
  httpsCallable(functions, 'buyFutbolPlayer')(expectTax == null ? { playerId, teamId } : { playerId, teamId, expectTax });

export const setFutbolTeamLogo = (teamId, shape, pattern, icon, primary, secondary) =>
  httpsCallable(functions, 'setFutbolTeamLogo')({ teamId, shape, pattern, icon, primary, secondary });

// --- Faz Futbol: Faz 6 (antrenman) ---

export const addFutbolTraining = (teamId, playerId) =>
  httpsCallable(functions, 'addFutbolTraining')({ teamId, playerId });

export const removeFutbolTraining = (teamId, playerId) =>
  httpsCallable(functions, 'removeFutbolTraining')({ teamId, playerId });

// --- Faz Futbol: Faz 7 (İddaa Bayii) ---

// placeFutbolBet — KULLANICI REVİZESİ (Çoklu Maç Kuponu): kupon artık TEK
// bir maça değil, `selections` dizisiyle (1 ya da daha fazla) istenildiği
// kadar maça birden yapılabiliyor. Her eleman { matchId, pick } şeklinde —
// gerçek oran istemciden GÖNDERİLMEZ, sunucu her maç için o gece dondurulmuş
// oranı kendisi okur ve çarpar (bkz. functions/index.js placeFutbolBet).
export const placeFutbolBet = (selections, stake) =>
  httpsCallable(functions, 'placeFutbolBet')({ selections, stake });

export const listFutbolTeamForSale = (teamId, price) =>
  httpsCallable(functions, 'listFutbolTeamForSale')({ teamId, price });

export const cancelFutbolTeamListing = (teamId) =>
  httpsCallable(functions, 'cancelFutbolTeamListing')({ teamId });

// --- Faz Futbol: Faz 10 (Kulüpler dizini) ---

export const listFutbolClubs = (leagueId) => httpsCallable(functions, 'listFutbolClubs')({ leagueId });

export const getFutbolTeamDetail = (teamId) =>
  httpsCallable(functions, 'getFutbolTeamDetail')({ teamId });

// --- Faz Futbol: Stadyum (kapasite yükseltme + bilet fiyatı) ---

export const upgradeFutbolStadium = (teamId) =>
  httpsCallable(functions, 'upgradeFutbolStadium')({ teamId });

export const setFutbolTicketPrice = (teamId, ticketPrice) =>
  httpsCallable(functions, 'setFutbolTicketPrice')({ teamId, ticketPrice });

// --- Kupa modülü ---

// placeFutbolCupBet — KULLANICI İSTEĞİ: kupa iddaasında da istenildiği
// kadar maça kupon yapılabilsin — placeFutbolBet İLE AYNI çoklu seçim
// deseni (selections: [{matchId, pick}]).
export const placeFutbolCupBet = (selections, stake) =>
  httpsCallable(functions, 'placeFutbolCupBet')({ selections, stake });

// --- Fabrika ↔ Futbol Kulübü Sponsorluk Sistemi ---

export const sendFactorySponsorshipOffer = (teamId, dailyAmount) =>
  httpsCallable(functions, 'sendFactorySponsorshipOffer')({ teamId, dailyAmount });

export const sendClubSponsorshipOffer = (factoryOwnerUid, dailyAmount) =>
  httpsCallable(functions, 'sendClubSponsorshipOffer')({ factoryOwnerUid, dailyAmount });

export const respondSponsorshipOffer = (offerId, accept) =>
  httpsCallable(functions, 'respondSponsorshipOffer')({ offerId, accept });

export const withdrawSponsorshipOffer = (offerId) =>
  httpsCallable(functions, 'withdrawSponsorshipOffer')({ offerId });

export const cancelSponsorship = (teamId) =>
  httpsCallable(functions, 'cancelSponsorship')({ teamId });

// withdrawSponsorshipCancellation — KULLANICI İSTEĞİ: yanlışlıkla ya da
// vazgeçerek feshedilen bir sponsorluğu 19:00 (sponsorluk saati) gelmeden geri al.
export const withdrawSponsorshipCancellation = (teamId) =>
  httpsCallable(functions, 'withdrawSponsorshipCancellation')({ teamId });

export const raiseSponsorshipFee = (teamId, newDailyAmount) =>
  httpsCallable(functions, 'raiseSponsorshipFee')({ teamId, newDailyAmount });

// requestSponsorshipFeeRaise/respondSponsorshipFeeRaiseRequest —
// KULLANICI İSTEĞİ: "takımlar da ücreti yükseltme talebi gönderebilsin".
export const requestSponsorshipFeeRaise = (teamId, requestedAmount) =>
  httpsCallable(functions, 'requestSponsorshipFeeRaise')({ teamId, requestedAmount });

export const respondSponsorshipFeeRaiseRequest = (teamId, accept) =>
  httpsCallable(functions, 'respondSponsorshipFeeRaiseRequest')({ teamId, accept });

export const updateSponsorshipNote = (factoryOwnerUid, teamId, note) =>
  httpsCallable(functions, 'updateSponsorshipNote')({ factoryOwnerUid, teamId, note });

export const listSponsorshipTeamsForFactory = () =>
  httpsCallable(functions, 'listSponsorshipTeamsForFactory')();

export const listSponsorshipFactoriesForTeam = () =>
  httpsCallable(functions, 'listSponsorshipFactoriesForTeam')();

// --- Onboarding (görev listesi / hatırlatıcı paneli) ---

export const checkOnboardingProgress = (data) =>
  httpsCallable(functions, 'checkOnboardingProgress')(data || {});

// completeOnboardingChecklist — 15 görev tamamlandığında checklist'i
// kapatır (onboardingRewardClaimed = true). ARTIK ALTIN ÖDÜLÜ YOK —
// kullanıcı revizesi: sadece "tamamlandı" onayı, checklist hatırlatıcıya
// dönüşür (bkz. functions/index.js).
export const completeOnboardingChecklist = () =>
  httpsCallable(functions, 'completeOnboardingChecklist')();

// migrateOnboardingPoliceRule — TEK SEFERLİK migrasyon, kendi kendini
// koruyan (idempotent) bir Firestore transaction ile atomik olarak
// "claim" edilir — bkz. functions/index.js
// runOnboardingPoliceRuleMigration. Herhangi bir giriş yapmış kullanıcı
// tetikleyebilir (App.jsx'te sessizce, oturum başına bir kere çağrılır);
// admin'e özel DEĞİL — kullanıcı revizesi: "tek seferlik çalışan bi kod
// yaz, push ettiğimde otomatik çalışsın."
export const migrateOnboardingPoliceRule = () =>
  httpsCallable(functions, 'migrateOnboardingPoliceRule')();

// =============================================================================
// Futbol Menajerlik Sistemi — İşe alım/devralma/ayrılış + sahipli devir
// araçları + keşif (bkz. functions/index.js aynı adlı fonksiyonlar).
// =============================================================================

export const applyFutbolManager = (teamId) => httpsCallable(functions, 'applyFutbolManager')({ teamId });

export const respondFutbolManagerApplication = (teamId, applicantUid, accept) =>
  httpsCallable(functions, 'respondFutbolManagerApplication')({ teamId, applicantUid, accept });

export const requestFutbolManagerHandover = (teamId) =>
  httpsCallable(functions, 'requestFutbolManagerHandover')({ teamId });

export const respondFutbolManagerHandover = (teamId, accept) =>
  httpsCallable(functions, 'respondFutbolManagerHandover')({ teamId, accept });

export const resignFutbolManager = (teamId) => httpsCallable(functions, 'resignFutbolManager')({ teamId });

export const fireFutbolManager = (teamId) => httpsCallable(functions, 'fireFutbolManager')({ teamId });

export const withdrawFutbolTreasury20Percent = (teamId, amount) =>
  httpsCallable(functions, 'withdrawFutbolTreasury20Percent')({ teamId, amount });

export const openFutbolTreasuryWithdrawRequest = (teamId, amount, note) =>
  httpsCallable(functions, 'openFutbolTreasuryWithdrawRequest')({ teamId, amount, note });

export const respondFutbolTreasuryWithdrawRequest = (teamId, accept) =>
  httpsCallable(functions, 'respondFutbolTreasuryWithdrawRequest')({ teamId, accept });

export const donateFutbolTreasury = (teamId, amount) =>
  httpsCallable(functions, 'donateFutbolTreasury')({ teamId, amount });

export const listFutbolTeamForManagers = (teamId) =>
  httpsCallable(functions, 'listFutbolTeamForManagers')({ teamId });

export const cancelFutbolManagerListing = (teamId) =>
  httpsCallable(functions, 'cancelFutbolManagerListing')({ teamId });

export const emptyFutbolTreasuryAndReclaim = (teamId) =>
  httpsCallable(functions, 'emptyFutbolTreasuryAndReclaim')({ teamId });

export const listFutbolManagerOpportunities = () =>
  httpsCallable(functions, 'listFutbolManagerOpportunities')();

export const listFutbolManagerApplications = (teamId) =>
  httpsCallable(functions, 'listFutbolManagerApplications')({ teamId });

// v142 — başkan, cezalı (bu sezon tekrar başvuramayan) menajerin cezasını kaldırır
export const unbanFutbolManager = (teamId, managerUid) =>
  httpsCallable(functions, 'unbanFutbolManager')({ teamId, managerUid });

export const markFutbolTeamNotificationsRead = (teamId) =>
  httpsCallable(functions, 'markFutbolTeamNotificationsRead')({ teamId });

export const markFactoryNotificationsRead = () =>
  httpsCallable(functions, 'markFactoryNotificationsRead')();

// --- UGC moderasyonu (Faz D1/D2): şikâyet ve engelleme ---
// reportContent: { targetType, targetPath, reason, note?, platform? } — bkz. functions/moderation.js
export const reportContent = (payload) => httpsCallable(functions, 'reportContent')(payload);
export const blockUser = (targetUid) => httpsCallable(functions, 'blockUser')({ targetUid });
export const unblockUser = (targetUid) => httpsCallable(functions, 'unblockUser')({ targetUid });

// v53 — Oyuncu Kartı: herkese açık özet (çete, fabrika, takım, Sixtagram). Bkz. functions/playerCard.js
export const getPlayerCard = (uid) => httpsCallable(functions, 'getPlayerCard')({ uid }).then((r) => r.data);

// v60 — Arkadaşlık + özel sohbet (functions/social.js). action:
// sendFriendRequest · cancelFriendRequest · respondFriendRequest · removeFriend · sendDm · markDmRead
// v62 — Hesap silme talebi (oyuncu) ve Yönetim Paneli silme işlemleri (yönetici)
export const requestAccountDeletion = () => httpsCallable(functions, 'requestAccountDeletion')({}).then((r) => r.data);
// Silme uzun sürebilir (sunucuda 9 dk sınırı) — istemci de bekler
export const adminAccountDeletion = (action, payload = {}) =>
  httpsCallable(functions, 'adminAccountDeletion', { timeout: 540_000 })({ action, payload }).then((r) => r.data);

export const socialAction = (action, payload = {}) =>
  httpsCallable(functions, 'socialAction')({ action, payload }).then((r) => r.data);

// UGC D3 — Yönetim Paneli: tek callable, { action, payload } (bkz. functions/adminPanel.js).
// Yetki sunucuda kontrol edilir; sonuç doğrudan data olarak döner.
export const adminAction = (action, payload = {}) => httpsCallable(functions, 'adminAction')({ action, payload }).then((r) => r.data);

// --- Ev (3D ev tasarımı, v65) — tek callable: functions/houses.js ---
// op: 'enter' | 'save' | 'invite' | 'uninvite' | 'chat'
// v130: ev / işletme listesini değiştiren işlemlerden sonra liste önbelleği temizlenir (lib/cachedQuery)
const HOUSE_LIST_OPS = new Set(['buy', 'save', 'checkout', 'settings', 'invite', 'kick', 'bizOpen', 'bizClose', 'buyItems', 'venueEnsure']);
export const houseAction = (payload) =>
  httpsCallable(functions, 'houseAction')(payload).then((r) => {
    if (HOUSE_LIST_OPS.has(payload?.op)) invalidateCachedQueries('houses:');
    return r;
  });
// v147 — Gezilebilir şehir (functions/cityPhoto.js): op 'photoShot' → imzalı fotoğraf karesi
export const cityAction = (payload) => httpsCallable(functions, 'cityAction')(payload).then((r) => r.data);
// v176 — Neon Borsa: { op: 'al' | 'sat', co } · { op: 'topla' }
export const borsaAction = (payload) => httpsCallable(functions, 'borsaAction')(payload).then((r) => r.data);
export const recordVenueVisit = (venue) => httpsCallable(functions, 'recordVenueVisit')({ venue });

// v66 — Zümrüt Mağazası: zümrüt karşılığı altın paketi
export const buyEmeraldOffer = (offerId) => httpsCallable(functions, 'buyEmeraldOffer')({ offerId });

// v67 — Fikirler: beğen / geri al
export const toggleFeedbackLike = (id) => httpsCallable(functions, 'toggleFeedbackLike')({ id });

// v67 — Kredi puanı & banka kredisi
export const getCreditInfo = () => httpsCallable(functions, 'getCreditInfo')({});
export const takeCredit = (amount) => httpsCallable(functions, 'takeCredit')({ amount });
export const repayCredit = (amount) => httpsCallable(functions, 'repayCredit')({ amount });

// v67 — Başarılar: duruma bağlı başarıları (imam, Mafya Babası, İstihbarat Başkanı) kontrol et
export const syncAchievements = () => httpsCallable(functions, 'syncAchievements')({});

// v77 — İşletmeler Faz 2: Atölye (tamir/geliştirme) + vitrin + dükkân stoğu/fiyatları
// op: 'workshop' | 'prices' | v130: 'stockAdd' | 'stockPrices' | 'stockBuy' (eski vitrin işlemleri kapalı)
export const shopAction = (payload) => httpsCallable(functions, 'shopAction')(payload).then((r) => r.data);

// v77 Faz 4 — takım antrenmanı: bir spor salonuna mevki kutusu ödemesi
export const payFutbolTrainingSlot = (teamId, position, gymId, expect) =>
  httpsCallable(functions, 'payFutbolTrainingSlot')({ teamId, position, gymId, expect }).then((r) => r.data);

// v77 Faz 5 — gerçek futbolcular: ilan, teklif, imza, zam, fesih
export const futbolProAction = (payload) => httpsCallable(functions, 'futbolProAction')(payload).then((r) => r.data);

// v78 — Evcil hayvan & aksesuar mağazası (functions/cosmetics.js)
//   { op:'buy'|'equip', kind:'pet'|'acc', id } · { op:'unequip', kind, slot? } · { op:'leash', on?, color? }
export const cosmeticsAction = (data) => httpsCallable(functions, 'cosmeticsAction')(data);
// v219: şehirdeki görünüm dükkânları (berber / butik / aksesuarcı) — { shop, avatar, expect }
export const avatarShopAction = (data) => httpsCallable(functions, 'avatarShopAction')(data).then((r) => r.data);

// v80 — Yayıncılık (functions/stream.js)
export const streamAction = (payload) => httpsCallable(functions, 'streamAction')(payload).then((r) => r.data);

// v91 — Google Play Faturalandırma: Android uygulamasında alınan zümrüt
// paketini sunucuda doğrulatıp yükler (bkz. functions/playBilling.js).
export const verifyPlayPurchase = (productId, purchaseToken) =>
  httpsCallable(functions, 'verifyPlayPurchase')({ productId, purchaseToken });

// v127 — Belediye (functions/belediye.js): { op, ... }
//   panel · claimMayor · invite · cancelInvite · respondInvite · fire · resign ·
//   setPerms · setRate · fireImam · donate · payDebt · payOther · chat
export const belediyeAction = (data) => httpsCallable(functions, 'belediyeAction')(data);
// v136 — seçim (functions/politics.js): { op: 'apply' | 'sign' | 'vote' | 'setText', ... }
export const politicsAction = (data) => httpsCallable(functions, 'politicsAction')(data);
