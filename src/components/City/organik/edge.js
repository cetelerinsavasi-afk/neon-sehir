// v239 — organik şehrin zemin yüksekliği, şehrin dışındaki arazinin kenara oturması için (world/route.js).
// İçe aktarılınca ızgaralar hazırlanır (hazır veriden ~50 ms). three.js yok.
import { ensureGrids, groundAt } from './gridCore.js';
import { BAKED } from './gridData.js';
import { district } from './fill.js';

ensureGrids(BAKED, district);
export const cityEdgeH = (x, z) => groundAt(x, z);
export { cityLipH } from './gridCore.js'; // v242

// v239 — aktivite parkının ESKİ çerçevesindeki (merkez −80, 80; dönüşsüz) bir nokta → dünya (organik parselde)
import { prepareLots } from './gridCore.js';
export function aktiviteWorld(x, z) {
  const l = prepareLots().lots.find((q) => q.type === 'aktivite');
  if (!l) return { x, z };
  const ry = (l.face * Math.PI) / 180;
  const lx = x + 80;
  const lz = z - 80;
  return { x: l.x + lx * Math.cos(ry) + lz * Math.sin(ry), z: l.z - lx * Math.sin(ry) + lz * Math.cos(ry) };
}
