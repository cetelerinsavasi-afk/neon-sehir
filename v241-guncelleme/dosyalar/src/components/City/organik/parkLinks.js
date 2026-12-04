// =============================================================================
// v241 — ŞEHİR ↔ NEON KENT ORMANI bağlantıları: şehrin kuzeyindeki binaların arasındaki yeşil boşluklardan parka
// giden yürüyüş yolları (parktaki stabilize toprak yollarla aynı görünüm). three'siz veri + yol mesafesi;
// çizim cityOrganic.js'te. Güzergâhlar parsellerden ≥ 1,6 m uzak (scripts/ ile bulunup elle sadeleştirildi).
//   prom  : banka caddesinin ucundan doğuya, şehrin kuzey kenarı boyunca park kenarı yolu (ana kapı x 20'den geçer)
//   bati  : bulvardan (x 45) kuzeye, binaların arasından park kenarı yoluna
//   dogu  : bulvardan (x 133) kuzeye, şantiye ile benzinlik arasından park kapısına
//   petrol: bulvarın doğu ucundan (x 198) benzinliğin yanından park kapısına
// Parktaki yollar aynı kapılardan başlar (world/northPark.js › PARK_GATES).
// =============================================================================
import { BOUNDS } from './plan.js';

const Z_EDGE = BOUNDS.z0 + 0.2; // parkın başladığı yer (yol parkın toprak yoluna değer)
export const PARK_LINKS = [
  { id: 'prom', pts: [[-44, -180.6], [-30, -180.6], [-10, -180.4], [10, -180.5], [20, -180.6], [33, -180.5]] },
  { id: 'prom_kapi', pts: [[20, -180.6], [20, Z_EDGE]] },
  { id: 'bati', pts: [[39.5, -152.6], [35.2, -153.4], [33.6, -156.2], [33.4, -163], [33.1, -172], [33, -180.5]] },
  { id: 'dogu', pts: [[133, -152.6], [133, -160], [133, -170], [133, -178], [133, Z_EDGE]] },
  { id: 'petrol', pts: [[198.4, -148.4], [198.5, -156], [198.5, -166], [198.3, -176], [198, Z_EDGE]] },
];
export const PARK_LINK_HALF = 1.4;

// en yakın bağlantı yoluna uzaklık (ağaç / süs yerleşimi için)
export function parkLinkDist(x, z) {
  let best = 1e9;
  for (const L of PARK_LINKS) {
    const P = L.pts;
    for (let i = 0; i + 1 < P.length; i++) {
      const [ax, az] = P[i];
      const dx = P[i + 1][0] - ax;
      const dz = P[i + 1][1] - az;
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
    }
  }
  return best;
}
