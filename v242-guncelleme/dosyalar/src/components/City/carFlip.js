// =============================================================================
// v242 — ARABA TAKLASI / TERS KALMA (three.js yok, test edilebilir saf fizik)
// Arabanın gövdesi ileri ekseni etrafında (yuvarlanma, c.fr) ve yan ekseni etrafında (öne / arkaya takla, c.fp)
// dönebilir. Takla şu durumlarda başlar:
//   • yana kayarken (drift / savrulma) bordüre, basamağa, duvara ya da arazide tümseğe takılınca
//   • rampadan / tepeden yana yatarak ya da burnu düşerek uçunca (havada dönüş sürer)
//   • sert yan çarpmada
// Yerde gövde dört yüzünden birine (tekerlekler, sağ yan, sol yan, tavan) yerleşir — kutu gibi: her yüze
// çarptığında enerji kaybeder, yeterince hızlıysa bir sonraki köşeden devrilmeye devam eder.
// Ters / yan kalan arabada gaz tutmaz; direksiyon (sol / sağ) basılı tutulursa gövde sallanıp döndürülür
// (sola / sağa yuvarlanır, tekerleklerine gelince yeniden sürülür).
// Sürücü inince araba gazı bırakılmış gibi yoluna devam eder (cityEngine › exitCar / stepLooseCar).
// =============================================================================

const TAU = Math.PI * 2;
export const wrapA = (a) => a - TAU * Math.floor((a + Math.PI) / TAU);

// eşikler (m/sn, rad/sn)
export const FLIP = {
  tripLat: 9.5, // bu yan kayma hızından sonra bordür / basamak / çarpma gövdeyi devirir
  tripOff: 12.5, // arazide (çim, toprak, kum) tümsek olmadan da devrilir
  sideHit: 13, // yandan bu kapanma hızıyla çarpınca devrilir
  upright: 0.45, // tekerlekler yerde sayılan en büyük yatış
};

// gövdenin kesiti: a = yarı genişlik, h2 = yarı yükseklik → ağırlık merkezinin zeminden yüksekliği
// (yüzünün / köşesinin üstünde dururken). Dört yüz (0, ±π/2, π) yerel en alçak noktalar.
export function comH(r, a, h2) {
  return Math.abs(Math.cos(r)) * h2 + Math.abs(Math.sin(r)) * a;
}
export function nearestFace(r) {
  return Math.round(r / (Math.PI / 2)) * (Math.PI / 2);
}

// v: araç (halfW, len, flipH). Dönen: { a, h2, K } — K: yer çekimi torkunun açısal ivmeye dönüşümü
export function flipDims(v) {
  const a = Math.max(0.5, (v.halfW || 0.9) * 0.95);
  const H = v.flipH || Math.max(1.2, (v.halfW || 0.9) * 1.6);
  const h2 = H * 0.42; // ağırlık merkezi gövdenin ortasından biraz aşağıda (motor, şasi)
  return { a, h2, K: 9.8 / (a * a + h2 * h2) };
}

// devrilmeyi başlat: rv (yuvarlanma hızı, rad/sn), pv (öne takla hızı), pop (yukarı sıçrama, m/sn)
export function startTip(c, rv, pv = 0, pop = 0) {
  c.fr = c.fr || 0;
  c.fp = c.fp || 0;
  c.frv = (c.frv || 0) + rv;
  c.fpv = (c.fpv || 0) + pv;
  c.tum = true;
  c.flipRest = null;
  if (pop > 0) {
    c.vy = Math.max(c.vy || 0, pop);
    c.air = true;
    c.airT = 0;
  }
}

export const isUpright = (c) => !c.tum && Math.abs(c.fr || 0) < FLIP.upright && Math.abs(c.fp || 0) < FLIP.upright;
// ters / yan duruyor (sürülemez)
export const isOver = (c) => Boolean(c.tum) || Math.abs(wrapA(c.fr || 0)) > FLIP.upright;

// havada: dönüş sürer (çok az söner)
export function stepFlipAir(c, dt) {
  if (!c.tum && !c.frv && !c.fpv) return;
  c.fr = (c.fr || 0) + (c.frv || 0) * dt;
  c.fp = (c.fp || 0) + (c.fpv || 0) * dt;
  const k = Math.exp(-dt * 0.15);
  c.frv = (c.frv || 0) * k;
  c.fpv = (c.fpv || 0) * k;
  if (Math.abs(c.fr) > 0.25 || Math.abs(c.fp) > 0.25) c.tum = true;
}

// yere değdiği an: öne / arkaya taklanın açısı yuvarlanmaya çevrilir (tavanın üstüne düşen = π yuvarlanma +
// yön π). Dönen: { yawFlip, slam } — yawFlip: aracın yönü π döndü mü, slam: yüzüne çarpma sertliği (0…1)
export function landFlip(c, vyHit = 0) {
  let yawFlip = false;
  let fp = wrapA(c.fp || 0);
  if (Math.abs(fp) > Math.PI / 2) {
    // tavanına düştü: pitch π ≡ roll π + yön π
    fp = wrapA(fp - Math.PI);
    c.fr = wrapA((c.fr || 0) + Math.PI);
    yawFlip = true;
  }
  // kalan öne / arkaya yatış yere vurunca sıfırlanır; dönüş hızının bir kısmı yuvarlanmaya geçer
  const slam = Math.min(1, Math.abs(fp) / 1.2 + Math.abs(c.fpv || 0) / 12 + vyHit / 30);
  c.frv = (c.frv || 0) * 0.75 + Math.sign(c.frv || 1) * Math.abs(c.fpv || 0) * 0.15;
  c.fp = 0;
  c.fpv = 0;
  c.fr = wrapA(c.fr || 0);
  if (Math.abs(c.fr) < FLIP.upright * 0.8 && Math.abs(c.frv) < 2.2) {
    // tekerleklerine indi
    c.fr = 0;
    c.frv = 0;
    c.tum = false;
  } else c.tum = true;
  return { yawFlip, slam };
}

// yerde yuvarlanma: yer çekimi gövdeyi en yakın yüzüne çeker, her yüze çarpışta enerji kaybı.
// steer: sürücünün direksiyonu (−1…1) — ters / yan kalınca gövdeyi sallar. Dönen: dinlenme yüzü
// (0 tekerlek, ±π/2 yan, π tavan) ya da null (hâlâ dönüyor)
export function stepFlipGround(c, v, dt, steer = 0) {
  const { a, h2, K } = flipDims(v);
  let r = c.fr || 0;
  let w = c.frv || 0;
  const n = Math.max(1, Math.ceil(dt / (1 / 120)));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    const e = 1e-3;
    const d = (comH(r + e, a, h2) - comH(r - e, a, h2)) / (2 * e);
    w += -K * d * h;
    if (steer) w += steer * 11 * h; // sallama / döndürme (ters ya da yan kalınca)
    w *= Math.exp(-h * (Math.abs(w) < 1.2 ? 2 : 0.6));
    const r1 = r + w * h;
    // bir yüzün açısı geçildi → o yüze çarptı: hız kaybı (aynı yönde devam edebilir)
    const f0 = Math.floor(r / (Math.PI / 2));
    const f1 = Math.floor(r1 / (Math.PI / 2));
    if (f0 !== f1) w *= Math.abs(w) > 3 ? 0.62 : 0.35;
    r = r1;
  }
  r = wrapA(r);
  const f = nearestFace(r);
  if (Math.abs(w) < 0.12 && Math.abs(r - f) < 0.03) {
    c.fr = wrapA(f);
    c.frv = 0;
    if (Math.abs(c.fr) < 1e-3) {
      c.fr = 0;
      c.tum = false;
      c.flipRest = null;
      return 0;
    }
    c.tum = false; // dinleniyor (ama ters / yan): isOver true kalır
    c.flipRest = c.fr;
    return c.fr;
  }
  c.fr = r;
  c.frv = w;
  c.tum = true;
  c.flipRest = null;
  return null;
}

// yerden yükselme: gövde dönükken en alçak köşesi zemine değsin (gövde tabanın ortasından döner)
// rx, rz: öne takla / yuvarlanma açıları (three.js Euler 'XYZ' — tilt.rotation.set(x, 0, z))
export function flipLift(v, rx, rz) {
  if (!rx && !rz) return 0;
  const a = (v.halfW || 0.9) * 0.95;
  const b = (v.len || 4.4) / 2;
  const H = v.flipH || 1.4;
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  let minY = 0;
  for (const X of [-a, a])
    for (const Y of [0, H])
      for (const Z of [-b, b]) {
        // R = Rx · Rz (Euler XYZ: önce z, sonra x — three.js iç sırası)
        const y1 = X * sz + Y * cz; // Rz
        const z1 = Z;
        const y2 = y1 * cx - z1 * sx; // Rx
        if (y2 < minY) minY = y2;
      }
  return -minY;
}

// yerde kayan (yan / tavan) gövdenin sürtünmesi (m/sn²)
export const flipFriction = (c) => (Math.abs(wrapA(c.fr || 0)) > 2.4 ? 8.5 : 7.2);
