// =============================================================================
// v228 — STÜDYO DÜKKÂNLARI: camiinin çaprazında, pazar ile plajın arasındaki blok (cityLayout CELL_LOTS 0,2).
// Bloğun caddeye bakan zemin katında yan yana iki geniş dükkân: RESİM ATÖLYESİ · MÜZİK STÜDYOSU.
// Atölye ve stüdyoda ikişer istasyon (tuval / mikser) → aynı anda 2 kişi; dakikası 200 (functions/v196Shared.js
// GAME_STUDIOS, istasyon kimlikleri aynı).
// İçeri girince istasyona yaklaşan oyuncuya "🎨 Resim çiz" / "🎛️ Müzik yap" düğmesi çıkar (CityScreen › GameStudios).
// =============================================================================
import * as THREE from 'three';
import { M, glowMat, canvasTex } from '../kit.js';

export const STUDIO_SHOPS = {
  resim: { t: 'RESİM ATÖLYESİ', c: '#ff7a3d', c2: '#f4efe6', ic: '🎨' },
  muzik: { t: 'MÜZİK STÜDYOSU', c: '#b44cff', c2: '#14101f', ic: '🎧' },
};
export const STUDIO_SHOP_DEPTH = 8.4;
export const isStudioShop = (k) => Object.prototype.hasOwnProperty.call(STUDIO_SHOPS, k);

const H = 3.4;
const FY = 0.16;
const SP = 2.4; // iki istasyonun merkezden uzaklığı (geniş dükkân)

function foamTex() {
  return canvasTex('studio_foam', 128, 128, (g, W) => {
    g.fillStyle = '#231a36';
    g.fillRect(0, 0, W, W);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        const x = i * 32;
        const y = j * 32;
        const gr = g.createLinearGradient(x, y, x + 32, y + 32);
        const flip = (i + j) % 2;
        gr.addColorStop(0, flip ? '#3a2a5a' : '#1a1228');
        gr.addColorStop(1, flip ? '#1a1228' : '#3a2a5a');
        g.fillStyle = gr;
        g.fillRect(x + 1, y + 1, 30, 30);
      }
  });
}

// c: buildFiller satır hücresi { x, td, front: { x, w }, avShop: anahtar }
export function studioFront(e, c) {
  const K = c.avShop;
  const D = STUDIO_SHOPS[K];
  const w = c.front.w;
  const x = c.front.x;
  const dep = STUDIO_SHOP_DEPTH;
  const zf = c.td / 2;
  const z0 = zf - dep;
  const cz = (zf + z0) / 2;
  const hw = w / 2;
  const dk = M('#1b1d22', 0.6, 0.3);
  // zemin + duvarlar + tavan
  e.box(w, FY, dep, M('#e9e4da', 0.35), x, 0, cz, { cast: false });
  const floorC = K === 'resim' ? '#b98a52' : K === 'muzik' ? '#1c1626' : '#e8e2d2';
  e.box(w - 0.3, 0.02, dep - 0.3, M(floorC, K === 'muzik' ? 0.35 : 0.55), x, FY, cz, { cast: false });
  const wallC = K === 'resim' ? '#f6f1e7' : K === 'muzik' ? '#1a1424' : '#f4efe6';
  e.box(w - 0.1, H - 0.2, 0.06, M(K === 'muzik' ? '#120e1a' : wallC, 0.7), x, FY, z0 + 0.06);
  for (const s of [-1, 1]) e.box(0.06, H - 0.2, dep, M(wallC, 0.75), x + s * (hw - 0.06), FY, cz);
  e.box(w, 0.08, dep, M(K === 'muzik' ? '#0e0b14' : '#f4efe6', 0.6), x, H - 0.1, cz);
  for (const s of [-0.3, 0.3]) e.box(0.08, 0.04, dep - 1, glowMat(K === 'muzik' ? '#d9b8ff' : '#fff4e6', 2.6), x + s * w, H - 0.16, cz, { cast: false });
  e.box(w - 0.4, 0.05, 0.05, glowMat(D.c, 2.4), x, H - 0.3, z0 + 0.12, { cast: false });
  // cephe: köşe ayakları + kuşak + tabela (görünüm dükkânlarıyla aynı dil)
  for (const s of [-1, 1]) e.box(0.18, H, 0.22, dk, x + s * (hw - 0.09), 0, zf - 0.11);
  e.box(w, 0.5, 0.22, dk, x, H - 0.5, zf - 0.11);
  {
    const sg = e.sign(`studio_${K}`, `${D.ic} ${D.t}`, 0.44, x, H - 0.25, zf + 0.14, 0, { color: '#ffffff', bg: '#14161b', border: D.c, font: '900 110px Arial, sans-serif', light: false, opaque: true });
    const sw = sg.userData.signW || 1;
    if (sw > w - 0.6) sg.scale.set((w - 0.6) / sw, (w - 0.6) / sw, 1);
    e.box(Math.min(w - 0.3, sw * sg.scale.x + 0.2), 0.04, 0.05, glowMat(D.c, 2.2), x, H - 0.03, zf + 0.06, { cast: false });
  }
  const it = (k, px, pz, r = 0, ti = 0, o = {}) => e.item(k, x + px, pz, r, ti, { y: FY, ...o });
  if (K === 'resim') {
    // iki tuval (yan yana, kapıya dönük) + ressam tabureleri; arkada boya masası, yanlarda raflar, duvarlarda tablolar
    [-SP, SP].forEach((px, n) => {
      it('easel', px, z0 + 3.4, 0, n);
      it('artstool', px, z0 + 4.5, 0, 0);
      it('dropcloth', px, z0 + 3.6, 0, n, { solid: false });
    });
    it('painttable', 0, z0 + 0.9, 0, 0);
    it('artshelf', -hw + 0.45, z0 + 1.4, 2, 0);
    it('paintbuckets', hw - 0.55, z0 + 0.7, 0, 0);
    it('clay', hw - 0.6, z0 + 2.4, 6, 0);
    it('artlamp', -hw + 0.6, zf - 1.2, 0, 0);
    it('plantb', hw - 0.5, zf - 0.9, 0, 0);
    it('painting', -hw + 0.04, z0 + 4.4, 2, 0, { y: FY });
    it('painting2', hw - 0.04, z0 + 4.4, 6, 1, { y: FY });
    it('painting3', 0, z0 + 0.06, 0, 2, { y: FY + 0.3 });
    // tavandaki atölye spotları
    for (const px of [-SP, SP]) {
      e.cyl(0.1, 0.14, 0.25, dk, x + px, H - 0.4, z0 + 3.0, 10);
      e.cyl(0.1, 0.1, 0.02, glowMat('#fff4e0', 2.4), x + px, H - 0.42, z0 + 3.0, 10, { cast: false });
    }
    e.light(x, H - 0.6, z0 + 3.2, '#fff1d6', 6, 9);
  } else {
    // akustik köpük duvarlar (yanlar + arka), mor neon şerit
    const foam = new THREE.MeshStandardMaterial({ map: foamTex(), roughness: 0.95 });
    foam.map.repeat.set(2, 1);
    for (const s of [-1, 1]) e.mesh(new THREE.PlaneGeometry(dep - 2.2, 1.6), foam, x + s * (hw - 0.1), 1.6, cz - 0.4, s < 0 ? Math.PI / 2 : -Math.PI / 2, { cast: false });
    e.mesh(new THREE.PlaneGeometry(w - 1.2, 1.4), foam, x, 2.2, z0 + 0.1, 0, { cast: false });
    for (const s of [-1, 1]) e.box(0.04, 0.04, dep - 0.6, glowMat('#b44cff', 2.2), x + s * (hw - 0.14), 0.3, cz, { cast: false });
    // iki mikser masası (arka duvara yakın; oyuncu önünde durur) + hoparlörler
    [-SP, SP].forEach((px) => {
      it('mixer', px, z0 + 1.6, 0, 0);
      it('studiospk', px - 1.05, z0 + 0.75, 0, 0);
      it('studiospk', px + 1.05, z0 + 0.75, 0, 0);
    });
    it('onair', 0, z0 + 0.06, 0, 0, { y: FY + 0.4 });
    it('goldrecords', -hw + 0.04, z0 + 4.2, 2, 0, { y: FY });
    it('vocalmic', hw - 1.0, zf - 2.6, 6, 0);
    it('synth', -hw + 0.9, zf - 2.6, 2, 0);
    it('amp', hw - 0.7, z0 + 4.2, 6, 0);
    it('rugshag', 0, cz + 1.2, 0, 3, { solid: false });
    e.light(x, H - 0.6, cz, '#c9a2ff', 5, 9);
    e.light(x, 1.4, z0 + 1.5, '#ff4ad1', 2.5, 5);
  }
  // görevli (ayakta)
  const npc = {
    resim: { name: 'Ressam Melis', av: { gender: 'kadin', build: 'zayif', clothing: 'hoodie', clothColor: '#ff7a3d', hairStyle: 'bun', hairColor: '#5c3a21', pantsColor: '#2b3550' }, x: hw - 1.0, z: z0 + 1.6, lines: ['Fırçalar hazır, tuval boş!', 'Işık tam tuvalin üstünde.', 'Bitince Sixtagram\'da paylaş.'] },
    muzik: { name: 'Ses Teknisyeni Arda', av: { gender: 'erkek', build: 'standart', clothing: 'hoodie', clothColor: '#2a1a3e', hairStyle: 'short', hairColor: '#171310', faceAcc: 'glasses', pantsColor: '#1f2430' }, x: 0, z: zf - 1.4, lines: ['Kulaklıklar masada.', 'Bir beat yap, ben dinlerim.', 'Mikser senin, sahne senin!'] },
  }[K];
  e.npcs.push({ id: `npc_studio_${K}`, x: x + npc.x, z: npc.z, name: npc.name, av: npc.av, lines: npc.lines, stand: true });
  // bölgeler
  {
    const ids = K === 'resim' ? ['rs_e1', 'rs_e2'] : ['mz_m1', 'mz_m2'];
    const zz = K === 'resim' ? z0 + 3.9 : z0 + 2.3;
    [-1, 1].forEach((s, n) => e.zone({ x: x + s * SP, z: zz, r: 1.6, kind: 'studio', studio: K, itemId: ids[n], title: `${D.ic} ${K === 'resim' ? 'Neon Resim Atölyesi' : 'Neon Müzik Stüdyosu'}`, y: FY }));
  }
}
