// =============================================================================
// v242 — YERDEN KALKMA (fırlama / düşme sonrası). Eskiden gövde 1,1 sn'de yattığı açıdan dimdik duruşa
// dönüyordu (yerden "kalkıp havada dikilme"). Artık yattığı yöne göre gerçekçi bir sıra:
//   yüzüstü  : eller omuzların altına → şınav gibi itip dizlerin üstüne → tek dize kalkış (bir ayak önde) → ayağa
//   sırtüstü : doğrulup oturma (eller arkada destek) → dizleri çekip çömelme (kollar önde denge) → ayağa
// Saf sayılar (three.js yok): cityEngine › fallStep gövdenin açısını (yön + öne eğim), kalça yüksekliğini ve
// kol / bacak açılarını buradan alır. Açılar ragPlace ile aynı: kol x (−: öne / yukarı), z (yana açılma),
// ex (dirsek, −: bükük); bacak x (−: uyluk öne), k (diz, +: bükük). pitch: gövdenin öne eğimi (π/2 yüzüstü).
// =============================================================================

const HP = Math.PI / 2;
const LIMP_A = [-0.35, 1.25, -0.25];
const REST_A = [0, 0.08, -0.12];

// h: kalçanın zeminden yüksekliği (m); 'H' = ayakta (avatarın kalça yüksekliği)
const PRONE = [
  { t: 0, pitch: HP, h: 0.17, a: LIMP_A, l: [[-0.12, 0.18], [-0.24, 0.43]] },
  { t: 0.4, pitch: HP, h: 0.2, a: [-1.5, 0.32, -1.55], l: [[-0.05, 0.3], [-0.05, 0.3]] }, // eller omuzların altında
  { t: 0.9, pitch: 1.38, h: 0.5, a: [-1.45, 0.22, -0.05], l: [[-1.45, 1.55], [-1.45, 1.55]] }, // dizlerin üstünde
  { t: 1.4, pitch: 0.22, h: 0.52, a: [-0.55, 0.25, -0.55], l: [[-1.45, 1.5], [-0.05, 1.55]] }, // tek diz
  { t: 1.75, pitch: 0.12, h: 'H-0.12', a: [-0.2, 0.18, -0.3], l: [[-0.45, 0.6], [-0.1, 0.35]] }, // doğrulurken
  { t: 2.05, pitch: 0, h: 'H', a: REST_A, l: [[0, 0], [0, 0]] },
];
const SUPINE = [
  { t: 0, pitch: -HP, h: 0.17, a: LIMP_A, l: [[-0.12, 0.18], [-0.24, 0.43]] },
  { t: 0.55, pitch: -0.32, h: 0.16, a: [0.7, 0.38, -0.05], l: [[-1.45, 0.25], [-1.4, 0.35]] }, // oturdu, eller arkada
  { t: 1.05, pitch: 0.62, h: 0.36, a: [-0.95, 0.3, -0.35], l: [[-2.0, 2.3], [-1.95, 2.25]] }, // çömeldi
  { t: 1.45, pitch: 0.2, h: 'H-0.15', a: [-0.4, 0.2, -0.3], l: [[-0.7, 0.9], [-0.7, 0.9]] }, // doğruluyor
  { t: 1.75, pitch: 0, h: 'H', a: REST_A, l: [[0, 0], [0, 0]] },
];

// head: başın yönü (gövdenin yerel +y'si dünyada), front: göğsün yönü (yerel +z) — [x, y, z]
export function getUpPlan(head, front) {
  const prone = front[1] < 0;
  let hx = head[0];
  let hz = head[2];
  // baş dik yukarı / aşağı bakıyorsa (yatmamış) göğsün yönünden
  if (Math.hypot(hx, hz) < 0.2) {
    hx = front[0] * (prone ? -1 : 1);
    hz = front[2] * (prone ? -1 : 1);
  }
  const headYaw = Math.atan2(hx, hz);
  // yüzüstü: baş öne (yüzü yere dönük, öne eğik gövde) · sırtüstü: ayaklara doğru oturup kalkar
  const yaw = prone ? headYaw : headYaw + Math.PI;
  const keys = prone ? PRONE : SUPINE;
  return { prone, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)), keys, dur: keys.at(-1).t };
}

const sm = (x) => x * x * (3 - 2 * x);
const lerp = (a, b, k) => a + (b - a) * k;
const hOf = (h, hip) => (typeof h === 'number' ? h : h === 'H' ? hip : hip + Number(h.slice(1)));

// t (sn) anındaki duruş. Dönen: { pitch, h, arms: [{x,z,ex}×2], legs: [{x,k}×2], k (kol/bacak ağırlığı) }
export function getUpPose(plan, t, hip = 0.63) {
  const K = plan.keys;
  let i = 0;
  while (i < K.length - 2 && t > K[i + 1].t) i++;
  const A = K[i];
  const B = K[i + 1];
  const u = sm(Math.max(0, Math.min(1, (t - A.t) / (B.t - A.t || 1))));
  const arm = { x: lerp(A.a[0], B.a[0], u), z: lerp(A.a[1], B.a[1], u), ex: lerp(A.a[2], B.a[2], u) };
  const legs = [0, 1].map((j) => ({ x: lerp(A.l[j][0], B.l[j][0], u), k: lerp(A.l[j][1], B.l[j][1], u) }));
  // son 0,25 sn'de kol / bacak açıları avatarın kendi duruşuna bırakılır (geçişte sıçrama olmasın)
  const k = 1 - sm(Math.max(0, Math.min(1, (t - (plan.dur - 0.25)) / 0.25)));
  return { pitch: lerp(A.pitch, B.pitch, u), h: lerp(hOf(A.h, hip), hOf(B.h, hip), u), arms: [arm, { ...arm }], legs, k };
}
