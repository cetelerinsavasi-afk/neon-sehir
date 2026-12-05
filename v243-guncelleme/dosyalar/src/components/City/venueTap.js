// =============================================================================
// v243 — MEKÂNIN İÇİNDEYKEN DOKUNUŞ KURALI (saf fonksiyonlar; cityEngine › handleTap kullanır, testler de)
// İçerideyken:
//   • odanın içine dokunuş → oraya yürünür; hedef duvarlardan 0,45 m içeri sıkıştırılır, yol odada kalır (stay)
//   • dışarıya dokunuş → SADECE kapının tam önündeki şerit (kapı ekseninden ±2 m, duvardan dışarı 5 m) sayılır
//   • başka her yer (duvarın arkası, cephenin yanı, köşe, karşıdaki bina) → yok sayılır (null)
// Kapı her mekânda oda yerelinde +z duvarında, x = doorX (hqTarget ile aynı kabul; testte 32 mekân doğrulandı).
// =============================================================================
import { toRoom, fromRoom, VROOM } from './world/outerWorld.js';

export const ROOM_MARGIN = 0.45; // içeri dokunuşta duvardan uzaklık
export const DOOR_HALF_W = 2; // kapı şeridinin yarı genişliği
export const DOOR_REACH = 5; // kapıdan dışarı ne kadar uzağa dokunulabilir
const EV_HW = 9.2; // ev (katlı) — eski kural
const EV_HD = 7.2;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const roomHW = (v) => v?.room?.hw ?? VROOM.W / 2;
export const roomHD = (v) => v?.room?.hd ?? VROOM.D / 2;

/** Oda yerelindeki nokta kapının tam önünde mi (içeride kapı eşiği dahil)? */
export function inDoorStrip(v, lx, lz) {
  const hd = v.ml ? EV_HD : roomHD(v);
  const dx = v.doorX ?? 0;
  return Math.abs(lx - dx) < DOOR_HALF_W && lz > hd - 0.3 && lz < hd + DOOR_REACH;
}

/**
 * Mekânın (v) içindeyken dünyadaki (x, z) dokunuşunun hedefi.
 * @returns {null | { x: number, z: number, stay: object | null }} null → dokunuş yok sayılır;
 *   stay → yol bu mekânın odasında kalmalı (walkTo)
 */
export function venueTapTarget(v, x, z) {
  if (!v) return { x, z, stay: null };
  const lp = toRoom(v, x, z);
  if (v.ml) {
    if (Math.abs(lp.x) <= EV_HW && Math.abs(lp.z) <= EV_HD) return { x, z, stay: null };
    return inDoorStrip(v, lp.x, lp.z) ? { x, z, stay: null } : null;
  }
  const hw = roomHW(v);
  const hd = roomHD(v);
  if (Math.abs(lp.x) < hw && Math.abs(lp.z) < hd) {
    const q = fromRoom(v, clamp(lp.x, -hw + ROOM_MARGIN, hw - ROOM_MARGIN), clamp(lp.z, -hd + ROOM_MARGIN, hd - ROOM_MARGIN));
    return { x: q.x, z: q.z, stay: v };
  }
  return inDoorStrip(v, lp.x, lp.z) ? { x, z, stay: null } : null;
}
