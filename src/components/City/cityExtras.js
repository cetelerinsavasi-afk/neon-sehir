// =============================================================================
// v219 — ŞEHİR EKLERİ (yeni haritayla gelenler): çatıda yürüme / düşme, festival sahnesi ve spor salonu
// 2. katı (yürünebilir bölgeler), HELİKOPTER (pist ortasında; 4 kişilik, aynı anda tek pilot, 10 dk
// kullanılmazsa piste döner), aktivite parkındaki TOPLAR (futbol + basket, birlikte oynanır, sahadan
// çıkmaz), KAYKAY (satın al / kirala, rampalar). Prototipten (harita_duzeni5) aktarıldı; çok oyunculu
// eşitleme (helikopter kilidi + konumu, topların durumu) burada eklendi — RTDB:
//   city/heli        { by: pilot uid | '', x, y, z, yw, t, s1, s2, s3 }  (pilot koltuğu kilidi, park yeri, yolcular)
//   city/ball/{f|b}  { x, y, z, vx, vy, vz, by, t, h?, fl? }            (sadece parkın yakınındakiler dinler)
// Uçan helikopterin anlık konumu pilotun konum kaydında gider (city/p/... › hl), yeni dinleme açılmaz.
// Motor (cityEngine.js) bu modüle kancalarla bağlanır: g (zemin), w (yürünür mü), ys (yükseklik), mv (adım),
// cam, post, after, busy, noVenue, reset, presence, remoteFig, dispose.
// =============================================================================
import * as THREE from 'three';
import { ballTex, HOOP_X } from './world/aktivite.js';
import { pistClinic_ } from './world/pist.js';
import { PIST_SPOTS } from './world/pistPlan.js';
import { HS_FL, HS_UP_BLOCKS } from './world/venues.js'; // v228: hastanenin 2. katı

export const SKATE = { price: 5000, rentPerMin: 100, slotMs: 60_000 }; // functions/stable.js › SKATE ile aynı

// v223: kaykay modeli (oyunda ve fotoğraf karesinde aynı)
export function makeSkateBoard() {
  const g = new THREE.Group(),
    dm = new THREE.MeshStandardMaterial({ color: `#1b1d22`, roughness: 0.6 }),
    gm = new THREE.MeshStandardMaterial({ color: `#7a2ad0`, roughness: 0.5 }),
    wm = new THREE.MeshStandardMaterial({ color: `#f4f4f2`, roughness: 0.4 }),
    tm = new THREE.MeshStandardMaterial({ color: `#c0c4cc`, metalness: 0.8, roughness: 0.3 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.86), dm);
  deck.position.y = 0.1;
  g.add(deck);
  const art = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.032, 0.6), gm);
  art.position.y = 0.095;
  g.add(art);
  for (const z of [-0.3, 0.3]) {
    const tr = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.05), tm);
    tr.position.set(0, 0.07, z);
    g.add(tr);
    for (const x of [-0.11, 0.11]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 12), wm);
      w.rotation.z = Math.PI / 2;
      w.position.set(x, 0.035, z);
      g.add(w);
    }
  }
  g.traverse((o) => {
    o.castShadow = !0;
  });
  return g;
}

// v223: kaykay duruşu (çömelik, kollar açık) — fotoğraf karesi için (oyunda skPost aynısını yapar)
export function poseSkater(M3) {
  if (!M3) return;
  try {
    M3.legs.forEach((l, i) => {
      l.hip.rotation.x = -0.35;
      l.knee.rotation.x = 0.7;
      l.hip.rotation.z = (i ? 1 : -1) * 0.28;
    });
    M3.arms.forEach((a) => {
      a.sh.rotation.z = a.sx * 1.05;
      a.sh.rotation.x = 0;
      a.el.rotation.x = -0.2;
    });
    M3.root.position.y -= 0.12;
  } catch {
    /* yoksay */
  }
}


// =============================================================================
// v225 — ADMİN ARAÇLARI: jetpack + uçan kaykay modelleri (oyunda, başka oyuncularda ve fotoğraf karesinde aynı).
// Geometri / malzemeler modül başına bir kez kurulur ve paylaşılır (userData.shared) — her oyuncu / fotoğraf için
// yeniden yaratılıp bellek doldurmasın. Paylaşılmayan tek şey uçan kaykayın yer ışığının malzemesi (saydamlığı oynar).
// =============================================================================
let GXR = null;
const gxRes = () => {
  if (GXR) return GXR;
  const T = THREE,
    M = (c, r, m) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m }),
    G = (c, o) => new T.MeshBasicMaterial({ color: c, transparent: !0, opacity: o, blending: T.AdditiveBlending, depthWrite: !1 });
  GXR = {
    m: { body: M(`#262a33`, 0.5, 0.5), tank: M(`#cfd4dc`, 0.22, 0.9), noz: M(`#3a3d44`, 0.35, 0.85), cyan: new T.MeshBasicMaterial({ color: `#19e8ff` }), fo: G(`#ff8a1e`, 0.8), fi: G(`#fff1a8`, 0.95), deck: M(`#121419`, 0.3, 0.7), grip: M(`#5b1fb8`, 0.7, 0.1), pad: G(`#19e8ff`, 0.9) },
    g: {
      plate: new T.BoxGeometry(0.34, 0.42, 0.1),
      tank: new T.CylinderGeometry(0.075, 0.075, 0.44, 16),
      cap: new T.SphereGeometry(0.075, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      noz: new T.CylinderGeometry(0.05, 0.07, 0.09, 14),
      strip: new T.BoxGeometry(0.35, 0.03, 0.105),
      fo: new T.ConeGeometry(0.065, 0.55, 12, 1, !0),
      fi: new T.ConeGeometry(0.032, 0.3, 10, 1, !0),
      deck: new T.CylinderGeometry(0.5, 0.5, 0.06, 36),
      grip: new T.CylinderGeometry(0.47, 0.47, 0.012, 36),
      rim: new T.TorusGeometry(0.5, 0.018, 8, 56),
      pad: new T.CircleGeometry(0.13, 20),
      glow: new T.CircleGeometry(0.75, 28),
    },
  };
  return GXR;
};
const gxMesh = (geo, mat, parent) => {
  const o = new THREE.Mesh(geo, mat);
  o.userData.shared = !0;
  parent.add(o);
  return o;
};
export function makeJetpack() {
  const R = gxRes(),
    g = new THREE.Group();
  gxMesh(R.g.plate, R.m.body, g).castShadow = !0;
  const flames = [];
  for (const x of [-0.11, 0.11]) {
    const t = gxMesh(R.g.tank, R.m.tank, g);
    t.position.set(x, 0.02, -0.1);
    t.castShadow = !0;
    gxMesh(R.g.cap, R.m.tank, g).position.set(x, 0.24, -0.1);
    gxMesh(R.g.noz, R.m.noz, g).position.set(x, -0.245, -0.1);
    const f = new THREE.Group();
    f.position.set(x, -0.29, -0.1);
    const o = gxMesh(R.g.fo, R.m.fo, f);
    o.rotation.x = Math.PI;
    o.position.y = -0.275;
    const i = gxMesh(R.g.fi, R.m.fi, f);
    i.rotation.x = Math.PI;
    i.position.y = -0.15;
    f.visible = !1;
    g.add(f);
    flames.push(f);
  }
  gxMesh(R.g.strip, R.m.cyan, g).position.y = 0.12;
  g.rotation.order = `YXZ`;
  g.userData.flames = flames;
  g.visible = !1;
  return g;
}
export function makeHoverboard() {
  const R = gxRes(),
    g = new THREE.Group();
  const deck = gxMesh(R.g.deck, R.m.deck, g);
  deck.scale.set(0.46, 1, 1.08);
  deck.castShadow = !0;
  const grip = gxMesh(R.g.grip, R.m.grip, g);
  grip.scale.set(0.46, 1, 1.08);
  grip.position.y = 0.036;
  const rim = gxMesh(R.g.rim, R.m.cyan, g);
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(0.46, 1.08, 1);
  for (const z of [-0.33, 0.33]) {
    const pad = gxMesh(R.g.pad, R.m.pad, g);
    pad.rotation.x = Math.PI / 2;
    pad.position.set(0, -0.032, z);
  }
  // yerdeki ışık halkası (zemine konur) — kendi malzemesi (saydamlık oynar), geometrisi paylaşılır
  const gl = new THREE.Mesh(R.g.glow, new THREE.MeshBasicMaterial({ color: `#19e8ff`, transparent: !0, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: !1 }));
  gl.userData.sharedGeo = !0;
  gl.rotation.x = -Math.PI / 2;
  gl.scale.set(0.7, 1.25, 1);
  g.userData.glow = gl;
  g.visible = !1;
  gl.visible = !1;
  return g;
}
// paylaşılan parçalara dokunmadan kaldır (sadece yer ışığının kendi malzemesi atılır)
export function disposeGadget(g) {
  if (!g) return;
  g.removeFromParent();
  const gl = g.userData.glow;
  if (gl) {
    gl.removeFromParent();
    gl.material.dispose();
  }
}
const jetFlames = (g, thrust, t) =>
  g.userData.flames.forEach((f, i) => {
    f.visible = thrust > 0.02;
    if (!f.visible) return;
    const fl = 0.85 + Math.sin(t * 47 + i * 2.1) * 0.1 + Math.sin(t * 23 + i) * 0.08;
    f.scale.set(fl, (0.35 + thrust * 1.1) * fl, fl);
  });
// jetpack avatarın üst gövdesine takılır — eğilince / sallanınca sırttan ayrılmaz.
// Yer: üst gövde parçasının sınır kutusunun arkası, boyunun %42'si (sırtın ortasının biraz altı).
const JV = new THREE.Vector3(),
  JQ = new THREE.Quaternion(),
  JS = new THREE.Vector3();
function jetAttachTo(g, m3, scene) {
  const up = m3 && m3.root && m3.root.visible ? m3.upper : null;
  if (!up) {
    if (g.parent !== scene) scene.add(g);
    return !1;
  }
  if (g.parent !== up || g.userData.m3 !== m3) {
    const body = up.children.find((o) => o.isMesh && o.userData.avatar3d);
    let y = 0.5,
      zb = -0.2;
    if (body?.geometry) {
      const gb = body.geometry;
      gb.boundingBox || gb.computeBoundingBox();
      const b = gb.boundingBox;
      y = b.min.y + (b.max.y - b.min.y) * 0.42;
      zb = b.min.z;
    }
    up.add(g);
    g.userData.m3 = m3;
    up.updateWorldMatrix(!0, !1);
    up.matrixWorld.decompose(JV, JQ, JS);
    const k = 1 / (Math.abs(JS.x) || 1); // jetpack dünyadaki boyunu korusun
    g.scale.setScalar(k);
    g.position.set(0, y, zb - 0.05 * k); // plaka sırta değsin (plakanın önü yerelde +0,05)
    g.rotation.set(0, 0, 0);
  }
  return !0;
}
// avatar 3D değilse (uzak / düz çizim): sahnede ayakların üstüne
function jetPlaceIn(g, m3, scene, x, y, z, yaw, lean, thrust, t) {
  jetFlames(g, thrust, t);
  if (jetAttachTo(g, m3, scene)) return;
  // yerel (0, 1, -0,17): önce eğilme (x), sonra yön (y) — avatarın kökü gibi ayaklardan döner
  const yl = Math.cos(lean) + 0.17 * Math.sin(lean),
    zl = Math.sin(lean) - 0.17 * Math.cos(lean);
  g.scale.setScalar(1);
  g.position.set(x + Math.sin(yaw) * zl, y + yl, z + Math.cos(yaw) * zl);
  g.rotation.set(lean, yaw, 0);
}
function hvPlace(g, x, y, z, yaw, roll, floor, t, pitch = 0, spin = 0) {
  g.position.set(x, y, z);
  g.rotation.set(0, yaw + spin, 0);
  if (pitch) g.rotateX(-pitch); // v229: burun kalkışta yukarı, inişte aşağı
  g.rotateZ(roll);
  const gl = g.userData.glow,
    h = Math.max(0, y - floor);
  gl.visible = g.visible && h < 4;
  gl.position.set(x, floor + 0.03, z);
  gl.rotation.set(-Math.PI / 2, 0, -yaw);
  gl.material.opacity = Math.min(0.38, Math.max(0, 0.38 - h * 0.08)) * (0.85 + Math.sin(t * 6) * 0.15);
}
// fotoğraf karesi: kişinin jetpack'i (gx 2) / uçan kaykayı (gx 3). Eklenen nesneler döner (kare bitince disposeGadget).
export function shotGadget(scene, f, p, floorY) {
  const out = [];
  if (p.gx === 2) {
    const g = makeJetpack();
    g.visible = !0;
    const air = f.y - floorY > 0.35;
    const yaw = Number.isFinite(p.sb) ? p.sb : Number.isFinite(p.yw) ? p.yw : 0;
    jetPlaceIn(g, f.m3, scene, f.x, f.y, f.z, yaw, 0, air ? 0.75 : 0, 1.3);
    if (air && f.m3?.root?.visible) {
      try {
        f.m3.legs.forEach((l, i) => {
          l.hip.rotation.x = 0.12 + i * 0.08;
          l.knee.rotation.x = 0.32;
        });
        f.m3.arms.forEach((a) => {
          a.sh.rotation.z = a.sx * 0.38;
          a.el.rotation.x = -0.25;
        });
      } catch {}
    }
    out.push(g);
  } else if (p.gx === 3) {
    const g = makeHoverboard();
    g.visible = !0;
    const yaw = Number.isFinite(p.sb) ? p.sb : 0;
    scene.add(g);
    scene.add(g.userData.glow);
    hvPlace(g, f.x, f.y - 0.05, f.z, yaw, 0, floorY, 0.8);
    if (f.m3?.root?.visible) poseSkater(f.m3);
    out.push(g);
  }
  return out;
}

export function installExtras(ctx) {
  const { container, scene, camera, self, me, W, keys, sound, camRay, ring, blockers, camPos, groundY, standY, blockedAt, canStand, freeNear, obstTop, surfProbe, surfReady } = ctx;
  // v239 — AKTİVİTE PARKI (halı saha, basket, kaykay rampaları, kiosk) organik şehirde döndürülmüş ve yokuştaki
  // parselinde. Bu parkın hesapları parkın ESKİ yerinde (merkez −80, 80; dönüşsüz, zemin 0) yapılır ("eski çerçeve");
  // dünya ↔ eski çerçeve burada çevrilir. Topların ağ kaydı da eski çerçevede (herkes aynı).
  const AKL = W?.city?.lots?.find((l) => l.type === 'aktivite');
  const AK = { x: AKL ? AKL.mx : -80, z: AKL ? AKL.mz : 80, ry: AKL ? AKL.ry || 0 : 0, y: AKL ? AKL.y || 0 : 0 };
  const AKc = Math.cos(AK.ry),
    AKs = Math.sin(AK.ry);
  const toOld = (x, z) => {
    const dx = x - AK.x,
      dz = z - AK.z;
    return { x: dx * AKc - dz * AKs - 80, z: dx * AKs + dz * AKc + 80 };
  };
  const toNew = (x, z) => {
    const lx = x + 80,
      lz = z - 80;
    return { x: AK.x + lx * AKc + lz * AKs, z: AK.z - lx * AKs + lz * AKc };
  };
  const yawOld = (a) => a - AK.ry;
  // eski çerçevedeki kutunun dünyadaki kapsamı (uzak oyuncuların ayağı sayılırken)
  const boxNew = (x0, x1, z0, z1) => {
    const ps = [toNew(x0, z0), toNew(x1, z0), toNew(x0, z1), toNew(x1, z1)];
    return [Math.min(...ps.map((p) => p.x)), Math.max(...ps.map((p) => p.x)), Math.min(...ps.map((p) => p.z)), Math.max(...ps.map((p) => p.z))];
  };
  // toplar parkın kendi grubunda (eski çerçeve: yerel = eski − (−80, 80)) — yuvarlanma yönü de doğru kalır
  const AKG = new THREE.Group();
  AKG.position.set(AK.x, 0, AK.z);
  AKG.rotation.y = AK.ry;
  scene.add(AKG);
  const KEYH = [];
  const T = THREE,
    CT = container,
    V = T.Vector3,
    CL = (v, a, b) => (v < a ? a : v > b ? b : v),
    WR = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
    SM = (a, b, t) => {
      t = CL((t - a) / (b - a), 0, 1);
      return t * t * (3 - 2 * t);
    },
    NOW = () => performance.now();
  /* ---------- roofs (building tops from blocker boxes) ---------- */
  let RO = null,
    ROt = 0;
  const roofs = () => {
    const now = NOW();
    if (RO && RO.length && now - ROt < 120000) return RO;
    ROt = now;
    const L = [];
    const p = new V(),
      q = new T.Quaternion(),
      s = new V(),
      eu = new T.Euler();
    scene.traverse((o) => {
      if (!o.userData || !o.userData.blocker || !o.geometry || !o.geometry.parameters) return;
      const g = o.geometry.parameters;
      if (g.width == null) return;
      o.updateWorldMatrix(!0, !1);
      o.matrixWorld.decompose(p, q, s);
      eu.setFromQuaternion(q, `YXZ`);
      if (Math.abs(eu.x) > 0.05 || Math.abs(eu.z) > 0.05) return;
      const hw = (g.width * s.x) / 2,
        hd = (g.depth * s.z) / 2,
        hh = (g.height * s.y) / 2;
      // v225: büyük binalar da (eskiden 2200 m² üstü sayılmıyordu → bazı çatılarda durulmuyordu)
      if (hw < 1.2 || hd < 1.2 || hh < 0.9 || hw * hd * 4 > 40000) return;
      const y0 = p.y - hh;
      let gy = 0;
      try {
        gy = groundY(p.x, p.z);
      } catch {}
      // v228: zemin katında dükkân oyuğu olan binalarda oyuğun üstündeki kütle 3–3,4 m'den başlar
      // (eskiden sayılmıyordu → çatının ön şeridinde durulmuyor, kenardan dükkânın içine düşülüyordu)
      // v228: roofOk → binanın üst kütlesi / helikopter pisti gibi havada başlayan ama üstünde durulan kutu
      if (y0 > gy + 4.2 && !o.userData.roofOk) return;
      // v228: roofAdd → kutu üstünden gerçek yüzeye fark (varsayılan +0,5: kule korkuluğu); pist gibi düz yüzeyde 0
      const ra = Number.isFinite(o.userData.roofAdd) ? o.userData.roofAdd : 0.5;
      L.push({ cx: p.x, cz: p.z, c: Math.cos(eu.y), s: Math.sin(eu.y), hw, hd, y0, top: p.y + hh + ra, bt: p.y + hh, R: hw + hd, g: o.parent || null });
    });
    RO = L;
    return RO;
  };
  const inR = (r, x, z, m) => {
    const dx = x - r.cx,
      dz = z - r.cz,
      lx = dx * r.c - dz * r.s,
      lz = dx * r.s + dz * r.c;
    return Math.abs(lx) <= r.hw - m && Math.abs(lz) <= r.hd - m;
  };
  // v225: çatının gerçek yüzeyi — görünmez engel kutusunun üstü + 0,5 m tahmini yerine binanın görünen
  // parçalarına yukarıdan ışın atılır (ayaklar çatıya batmasın / havada durmasın). 25 cm'lik ızgarada önbellek.
  const RRC = new T.Raycaster(),
    RDN = new V(0, -1, 0),
    RO0 = new V();
  const roofMeshes = (r) => {
    if (r.ms) return r.ms;
    const L = [];
    r.g?.traverse((o) => {
      if (!o.isMesh) return;
      const ud = o.userData || {};
      if (ud.blocker || ud.pickOnly || ud.doorVoid || ud.ctl || ud.dyn || ud.avatar3d) return;
      const m = o.material,
        see = (q) => q && q.visible !== !1 && !(q.transparent && q.opacity < 0.25);
      if (Array.isArray(m) ? !m.some(see) : !see(m)) return;
      L.push(o);
    });
    return (r.ms = L);
  };
  const roofY = (r, x, z) => {
    const key = Math.round(x * 4) * 100003 + Math.round(z * 4);
    r.hc || (r.hc = new Map());
    const c = r.hc.get(key);
    if (c !== undefined) return c;
    let y = r.top;
    // v229: binalar birleştirildiği için kitte parça kalmıyordu (y hep kutu üstü + 0,5 → belediyede batma, pistte gömülme):
    // görünen yüzey motorun yükseklik haritasından (anten / tabela gibi kutunun 4,5 m üstündekiler sayılmaz)
    let probed = !1,
      later = !1;
    if (surfProbe) {
      try {
        // helikopter dışında bölge haritası hemen kurulur (bir kez) — tahmini yüzeyle çatıya gömülme olmasın
        const py = surfProbe(x, z, r.bt + 4.5, r.bt - 3.5, !0, !HX.on); // kutunun 4,5 m üstü: kule / anten → duvar
        if (py === undefined) later = !0; // bölge haritası henüz yok → bu kare eski tahmin, önbelleğe yazılmaz
        else if (py != null) {
          y = py;
          probed = !0;
        }
      } catch {}
    }
    const ms = probed ? [] : roofMeshes(r);
    if (ms.length) {
      RRC.set(RO0.set(x, r.bt + 6, z), RDN);
      RRC.far = 9.5; // kutu üstünün 3,5 m altına kadar (çatı katı / korkuluk içi)
      try {
        for (const h of RRC.intersectObjects(ms, !1)) {
          if (h.point.y > r.bt + 4.5) continue; // anten, direk, tabela…
          y = h.point.y;
          break;
        }
      } catch {}
    }
    if (later) return y;
    if (r.hc.size > 600) r.hc.clear();
    r.hc.set(key, y);
    return y;
  };
  const roofAt = (x, z, ym, m) => {
    let b = null,
      by = -1e9;
    for (const r of roofs()) {
      if (r.y0 > ym || Math.abs(x - r.cx) > r.R + 1 || Math.abs(z - r.cz) > r.R + 1 || !inR(r, x, z, m)) continue;
      const y = surfAt(r, x, z); // v229: kutunun dışındaki kenar payında yüzey kutunun içinden ölçülür
      if (y > ym || y <= by) continue;
      b = r;
      by = y;
    }
    return b ? { ...b, top: by } : null;
  };
  // v228: çatının (x, z)'deki gerçek yüzeyi — nokta kutunun biraz dışındaysa kutunun içine çekilip ölçülür
  const surfAt = (r, x, z) => {
    const dx = x - r.cx,
      dz = z - r.cz;
    let lx = dx * r.c - dz * r.s,
      lz = dx * r.s + dz * r.c;
    const mx = Math.max(0, r.hw - 0.05),
      mz = Math.max(0, r.hd - 0.05);
    if (Math.abs(lx) > mx || Math.abs(lz) > mz) {
      lx = CL(lx, -mx, mx);
      lz = CL(lz, -mz, mz);
      x = r.cx + lx * r.c + lz * r.s;
      z = r.cz - lx * r.s + lz * r.c;
    }
    return roofY(r, x, z);
  };
  // v228: (x, z)'de y'deki ayağın önünde DUVAR var mı — kutunun üstü değil, görünen yüzey (görünmez duvar olmasın:
  // engel kutusu görünen binadan yüksek olan mekânlar — ör. taksi durağı — ve çatı katı / korkuluk içleri)
  const wallHit = (x, z, m, y, step = 0.9) => {
    for (const r of roofs()) {
      if (Math.abs(x - r.cx) > r.R + m || Math.abs(z - r.cz) > r.R + m || !inR(r, x, z, -m)) continue;
      if (r.y0 >= y + 1.5) continue;
      if (surfAt(r, x, z) > y + step) return !0;
    }
    return !1;
  };
  const roofHit = (x, z, m) => {
    let b = null;
    for (const r of roofs()) {
      if (Math.abs(x - r.cx) > r.R + m || Math.abs(z - r.cz) > r.R + m || !inR(r, x, z, -m)) continue;
      if (!b || r.top > b.top) b = r;
    }
    return b;
  };
  /* ---------- walk zones: festival stage + gym 2nd floor ---------- */
  let STY = null;
  const stTop = () => {
    if (STY == null) {
      try {
        STY = groundY(622, -228) + 1.4;
      } catch {
        STY = 6.45;
      }
    }
    return STY;
  };
  const STR = [
      [609.7, 612.3],
      [631.7, 634.3],
    ],
    inSt = (x, z) => z >= -233.05 && z <= -230 && STR.some((a) => x >= a[0] + 0.08 && x <= a[1] - 0.08),
    stRamp = (z) => stTop() - 1.4 + 1.4 * CL((-230 - z) / 3, 0, 1),
    inStage = (x, z) => x >= 605.25 && x <= 638.75 && z >= -246.75 && z <= -232.95,
    stBlk = (x, z) =>
      z < -245.55 ||
      [
        [605.6, -246.6],
        [638.4, -246.6],
        [605.6, -233.4],
        [638.4, -233.4],
        [607, -235],
        [637, -235],
      ].some((p) => Math.hypot(x - p[0], z - p[1]) < 0.75);
  const stG = (x, z, y) => {
    if (x < 600 || x > 645 || z < -250 || z > -228) return null;
    if (inSt(x, z)) {
      const h = stRamp(z);
      return Math.abs(h - y) < 1.1 ? h : null;
    }
    if (inStage(x, z) && y > stTop() - 0.95 && y < stTop() + 2) return stTop();
    return null;
  };
  const stW = (x, z, y) => {
    if (x < 600 || x > 645 || z < -250 || z > -228) return null;
    if (inSt(x, z)) return Math.abs(stRamp(z) - y) < 0.8;
    if (inStage(x, z)) return y > stTop() - 0.8 && !stBlk(x, z);
    return null;
  };
  let SV = null;
  const spL = (x, z) => {
    if (SV === null) {
      SV = W.venues.find((v) => v.type === `spor` && v.lot) || !1;
      if (SV) {
        SV.root.updateMatrixWorld(!0);
        const p = SV.root.getWorldPosition(new V());
        SV.__k = { x: p.x, z: p.z, c: Math.cos(SV.root.rotation.y), s: Math.sin(SV.root.rotation.y) };
      }
    }
    if (!SV) return null;
    const k = SV.__k,
      dx = x - k.x,
      dz = z - k.z;
    if (dx * dx + dz * dz > 260) return null;
    return [dx * k.c - dz * k.s, dx * k.s + dz * k.c];
  };
  const SF = 4.4,
    sIn = (a, b) => a >= -9 && a <= 9 && b >= -12.2 && b <= 1.8,
    sSt = (a, b) => a >= 7.68 && a <= 8.92 && b >= -6.9 && b <= -1.2,
    sRamp = (b) => 0.16 + CL((b + 6.9) / 5.7, 0, 1) * (SF - 0.16),
    sBlk = (a, b) =>
      !(a >= -8.7 && a <= 8.7 && b >= -11.9 && b <= 1.45) ||
      // v220: havuza girilir (engel değil); sauna ayrı oda — sadece kapısından (a 5,85–6,75) girilir
      (a >= 5.2 && b <= -9.05 && !((a > 5.5 && a < 8.75 && b > -10.7 && b < -9.25) || (a > 5.85 && a < 6.75 && b >= -9.3))) ||
      (a < -8.25 && b < -4.5) ||
      (a < -8.2 && b > -4.2 && b < -1.6) ||
      (a > -7.65 && a < -7.05 && ((b > -11.15 && b < -9.25) || (b > -7.55 && b < -5.65))) ||
      (a < -6.3 && b > 0.35) ||
      (b > -0.85 && b < 1.25 && [-1.4, 0.8, 3, 5.2].some((n) => Math.abs(a - n) < 0.42)) ||
      [
        [-0.3, 0.4],
        [1.9, 0.4],
        [4.1, 0.4],
        [-3.3, 1.2],
        [6.9, 1.2],
        [-3.3, -11.8],
        [4.9, -11.8],
      ].some((q) => Math.hypot(a - q[0], b - q[1]) < 0.38) ||
      (a > 7.45 && a < 7.7 && b > -6.95 && b < -1.25);
  const spG = (x, z, y) => {
    const L = spL(x, z);
    if (!L || !sIn(L[0], L[1])) return null;
    if (sSt(L[0], L[1])) {
      const h = sRamp(L[1]);
      return Math.abs(h - y) < 1.2 ? h : null;
    }
    return y > 2.6 && y < 7.5 ? SF : null;
  };
  const spW = (x, z, y) => {
    const L = spL(x, z);
    if (!L) return null;
    const a = L[0],
      b = L[1];
    if (sSt(a, b)) return Math.abs(sRamp(b) - y) < 0.8;
    if (y > 2.6 && y < 7.5 && sIn(a, b)) return !sBlk(a, b);
    return null;
  };
  // v228 — HASTANE 2. KATI (spor salonuyla aynı düzen: merdiven sağ duvarda, kat 4,4 m)
  let HV = null;
  const hsL = (x, z) => {
    if (HV === null) {
      HV = W.venues.find((v) => v.type === `hastane` && v.lot) || !1;
      if (HV) {
        HV.root.updateMatrixWorld(!0);
        const p = HV.root.getWorldPosition(new V());
        HV.__k = { x: p.x, z: p.z, c: Math.cos(HV.root.rotation.y), s: Math.sin(HV.root.rotation.y) };
      }
    }
    if (!HV) return null;
    const k = HV.__k,
      dx = x - k.x,
      dz = z - k.z;
    if (dx * dx + dz * dz > 260) return null;
    return [dx * k.c - dz * k.s, dx * k.s + dz * k.c];
  };
  const hRamp = (b) => 0.16 + CL((b + 6.9) / 5.7, 0, 1) * (HS_FL - 0.16),
    hBlk = (a, b) =>
      !(a >= -8.7 && a <= 8.7 && b >= -11.9 && b <= 1.45) ||
      (a > 7.45 && a < 7.7 && b > -6.95 && b < -1.25) ||
      HS_UP_BLOCKS.some((q) => a > q[0] - 0.25 && a < q[1] + 0.25 && b > q[2] - 0.25 && b < q[3] + 0.25);
  const hsG = (x, z, y) => {
    const L = hsL(x, z);
    if (!L || !sIn(L[0], L[1])) return null;
    if (sSt(L[0], L[1])) {
      const h = hRamp(L[1]);
      return Math.abs(h - y) < 1.2 ? h : null;
    }
    return y > 2.6 && y < 7.5 ? HS_FL : null;
  };
  const hsW = (x, z, y) => {
    const L = hsL(x, z);
    if (!L) return null;
    const a = L[0],
      b = L[1];
    if (sSt(a, b)) return Math.abs(hRamp(b) - y) < 0.8;
    if (y > 2.6 && y < 7.5 && sIn(a, b)) return !hBlk(a, b);
    return null;
  };
  const zG = (x, z, y) => {
      const v = stG(x, z, y);
      if (v != null) return v;
      const q = spG(x, z, y);
      return q != null ? q : hsG(x, z, y);
    },
    zW = (x, z, y) => {
      const v = stW(x, z, y);
      if (v != null) return v;
      const q = spW(x, z, y);
      return q != null ? q : hsW(x, z, y);
    };
  /* ---------- roof walking / falling ---------- */
  const EDGE = 0.3; // v229: çatıda kutunun bu kadar dışında da durulur (korkuluk, saçak)
  const RF = { roof: null, fall: null, down: null, px: self.x, pz: self.z, vx: 0, vz: 0 };
  let SHK = 0;
  const HX = { on: !1, orb: 0, lcy: 0, ot: 0, cp: null, near: !1 };
  const GX = { on: !1, kind: null, air: !1, vx: 0, vz: 0, vy: 0, sp: 0, y: 0, yaw: 0, roll: 0, lean: 0, thr: 0, fuel: 1 }; // v225: admin jetpack / uçan kaykay
  const NX_g = (x, z, y) => {
    const pk = pkG(x, z, y);
    if (pk != null) return pk;
    if (Math.abs(x - 688) < 9 && Math.abs(z + 60) < 9 && Math.hypot(x - HOME.x, z - HOME.z) < 8.3) {
      const py = padY();
      if (Math.abs(py - y) < 1.2) return py;
    }
    const v = zG(x, z, y);
    if (v != null) return v;
    if (RF.roof && !HX.on) {
      const r = roofAt(x, z, y + 0.9, -EDGE); // v229: görünen korkuluk / saçak kutunun biraz dışında — oraya da basılır
      if (r && Math.abs(r.top - y) < 1) return r.top;
    }
    return null;
  };
  const NX_w = (x, z, y) => {
    const v = zW(x, z, y);
    if (v != null) return v;
    if (RF.roof) return !wallHit(x, z, 0.22, y); // v228: görünen yüzeye göre (görünmez duvar yok)
    return null;
  };
  // v229: çatı kenarından düşerken binanın cephesinin içine "girilmesin" — kutunun dışına (kenar + 0,5 m) itilir
  const pushOut = (r) => {
    if (!r || r.pseudo || !Number.isFinite(r.hw)) return;
    const dx = self.x - r.cx,
      dz = self.z - r.cz;
    let lx = dx * r.c - dz * r.s,
      lz = dx * r.s + dz * r.c;
    const ox = Math.abs(lx) - r.hw,
      oz = Math.abs(lz) - r.hd,
      M = 0.5;
    if (ox > M || oz > M) return; // zaten dışarıda
    if (ox >= oz) lx = Math.sign(lx || 1) * (r.hw + M);
    else lz = Math.sign(lz || 1) * (r.hd + M);
    self.x = r.cx + lx * r.c + lz * r.s;
    self.z = r.cz - lx * r.s + lz * r.c;
    me.x = self.x;
    me.z = self.z;
  };
  const startFall = (vy = 0, crash = !1) => {
    if (RF.roof && !crash) pushOut(RF.roof);
    RF.fall = { vy, y0: me.y, ym: me.y, t: 0, vx: RF.vx, vz: RF.vz, crash };
    RF.roof = null;
    self.target = null;
    self.path = null;
    ring.visible = !1;
    me.sitting = !1;
    me.setForcePose(`handsup`);
  };
  const NX_ys = (dt, sw) => {
    if (dt > 0) {
      const vx = (self.x - RF.px) / dt,
        vz = (self.z - RF.pz) / dt,
        sp = Math.hypot(vx, vz),
        k = sp > 9 ? 9 / sp : 1;
      RF.vx = RF.vx * 0.5 + vx * k * 0.5;
      RF.vz = RF.vz * 0.5 + vz * k * 0.5;
    }
    RF.px = self.x;
    RF.pz = self.z;
    if (RF.roof) {
      const r = roofAt(self.x, self.z, me.y + 0.9, -EDGE); // v229: durma payı (kutu + EDGE) ⊃ iniş payı (0,05) → düş-in döngüsü yok
      if (r && Math.abs(r.top - me.y) < 1) {
        RF.roof = r;
        me.y += (r.top - me.y) * Math.min(1, dt * 14);
        return;
      }
      startFall();
      return;
    }
    const t = standY(self.x, self.z, ctx.walkHint(), me.y);
    if (!sw && !ctx.venue()?.ml && me.y - t > 1.25) {
      startFall();
      return;
    }
    me.y += (t - me.y) * Math.min(1, dt * (sw ? 4 : 12));
  };
  const land = (f, onR, water) => {
    RF.fall = null;
    RF.roof = onR;
    me.setForcePose(null);
    RF.px = self.x;
    RF.pz = self.z;
    RF.vx = RF.vz = 0;
    const h = f.ym - me.y;
    if (water) {
      toast(`💦 Suya düştün!`);
      splash(self.x, me.y + 1, self.z);
      return;
    }
    if (h > 3.2 || f.crash) {
      const dur = f.crash ? 2.4 : CL(0.9 + h * 0.07, 1.3, 3);
      RF.down = { t: 0, dur, side: Math.random() < 0.5 ? -1 : 1 };
      SHK = Math.max(SHK, CL(h / 14, 0.3, 1));
      me.shakeUntil = NOW() + 350;
      if (!f.crash) toast(h > 16 ? `💥 Çok sert düştün!` : `💥 Yere düştün!`);
      dust(self.x, me.y, self.z, CL(h / 9, 0.7, 2));
      thud(CL(h / 18, 0.35, 1));
    }
  };
  const fallStep = (dt) => {
    const f = RF.fall;
    f.t += dt;
    f.vy = Math.max(f.vy - 25 * dt, -50);
    const nx = self.x + f.vx * dt,
      nz = self.z + f.vz * dt,
      h = roofHit(nx, nz, 0.3);
    if (h && h.top > me.y + 0.05 && h.y0 < me.y + 1.6) {
      f.vx *= -0.2;
      f.vz *= -0.2;
    } else {
      self.x = nx;
      self.z = nz;
    }
    const dm = Math.exp(-dt * 0.5);
    f.vx *= dm;
    f.vz *= dm;
    let ny = me.y + f.vy * dt,
      fl = groundY(self.x, self.z),
      onR = null,
      water = !1;
    const zr = zG(self.x, self.z, me.y + 0.05);
    if (zr != null && zr <= me.y + 0.05 && zr > fl) fl = zr;
    const r = roofAt(self.x, self.z, me.y + 0.05, 0.05);
    if (r && r.top > fl) {
      fl = r.top;
      onR = r;
    }
    try {
      const wl = W.waterLevel(self.x, self.z, fl, W.modeAt(self.x, self.z));
      if (wl != null && wl > fl + 0.4) {
        fl = wl - 1;
        water = !0;
        onR = null;
      }
    } catch {}
    if (ny <= fl) {
      me.y = fl;
      land(f, onR, water);
    } else {
      me.y = ny;
      f.ym = Math.max(f.ym, ny);
    }
    me.x = self.x;
    me.z = self.z;
    me.moving = !1;
    ctx.setEye(1.55 + me.y);
    ctx.snap();
    return !0;
  };
  /* ---------- helicopter model ---------- */
  const HM = (() => {
    const root = new T.Group();
    root.name = `neon_heli`;
    const tilt = new T.Group();
    root.add(tilt);
    const M = (c, r = 0.45, m = 0.35, x = {}) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...x });
    const body = M(`#14396e`, 0.32, 0.5),
      white = M(`#eef2f6`, 0.38, 0.3),
      dark = M(`#1a1d22`, 0.6, 0.5),
      metal = M(`#a7b0ba`, 0.3, 0.85),
      acc = M(`#ffd23f`, 0.4, 0.2),
      seat = M(`#2a2d33`, 0.85, 0.05),
      glass = new T.MeshStandardMaterial({ color: `#9fd4ff`, roughness: 0.05, metalness: 0.2, transparent: !0, opacity: 0.32, depthWrite: !1, side: 2 }),
      red = new T.MeshBasicMaterial({ color: `#ff2030` }),
      grn = new T.MeshBasicMaterial({ color: `#20ff70` }),
      wht = new T.MeshBasicMaterial({ color: `#ffffff` });
    const mats = [body, white, dark, metal, acc, seat];
    mats.forEach((m) => (m.userData.c0 = m.color.clone()));
    const add = (g, m, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, par = tilt, cs = !0) => {
      const o = new T.Mesh(g, m);
      o.position.set(x, y, z);
      o.rotation.set(rx, ry, rz);
      o.scale.set(sx, sy, sz);
      o.castShadow = cs;
      o.receiveShadow = !0;
      par.add(o);
      return o;
    };
    const SG = (ps, pl, ts, tl) => new T.SphereGeometry(1, 40, 24, ps, pl, ts, tl),
      P2 = Math.PI / 2,
      CX = [1.3, 1.2, 2.6],
      CY = 1.78,
      CZ = 0.25;
    add(SG(0, Math.PI * 2, 0, 0.32), body, 0, CY, CZ, 0, 0, 0, ...CX);
    add(SG(P2 - 1.55, 3.1, 0.32, 1.83), glass, 0, CY, CZ, 0, 0, 0, ...CX, tilt, !1);
    add(SG(P2 + 1.55, Math.PI * 2 - 3.1, 0.32, 1.83), body, 0, CY, CZ, 0, 0, 0, ...CX);
    add(SG(0, Math.PI * 2, 2.15, 0.24), acc, 0, CY, CZ, 0, 0, 0, ...CX);
    add(SG(0, Math.PI * 2, 2.39, Math.PI - 2.39), white, 0, CY, CZ, 0, 0, 0, ...CX);
    add(new T.BoxGeometry(0.07, 0.85, 0.07), dark, 0, CY + 0.62, CZ + 2.2, -0.75);
    for (const sx of [-1, 1]) add(new T.BoxGeometry(0.05, 1.15, 0.06), dark, sx * 1.12, CY + 0.22, CZ + 0.95, 0, 0, sx * -0.18);
    add(new T.BoxGeometry(2.1, 0.08, 3.4), dark, 0, 0.92, 0.3);
    const seats = [
      [-0.55, 1.0, 0.95],
      [0.55, 1.0, 0.95],
      [-0.55, 1.0, -0.45],
      [0.55, 1.0, -0.45],
    ];
    seats.forEach(([x, y, z]) => {
      add(new T.BoxGeometry(0.6, 0.14, 0.58), seat, x, y - 0.07, z);
      add(new T.BoxGeometry(0.6, 0.75, 0.12), seat, x, y + 0.32, z - 0.32, -0.12);
    });
    add(new T.BoxGeometry(1.5, 0.5, 0.25), dark, 0, 1.3, 1.75, -0.5);
    add(new T.BoxGeometry(1.15, 0.62, 2.5), body, 0, 2.95, -0.55);
    add(new T.BoxGeometry(1.0, 0.08, 2.3), acc, 0, 3.27, -0.55);
    for (const sx of [-1, 1]) add(new T.CylinderGeometry(0.13, 0.16, 0.5, 12), dark, sx * 0.3, 2.9, -1.95, P2);
    const boom = add(new T.CylinderGeometry(0.42, 0.18, 6.2, 16), body, 0, 2.05, -4.75, P2);
    add(new T.CylinderGeometry(0.425, 0.425, 0.5, 16), acc, 0, 2.05, -2.45, P2);
    add(new T.BoxGeometry(0.1, 1.7, 1.1), body, 0, 2.75, -7.7, -0.38);
    add(new T.BoxGeometry(0.08, 0.7, 0.7), body, 0, 1.55, -7.55, 0.5);
    add(new T.BoxGeometry(2.3, 0.07, 0.6), body, 0, 2.05, -6.4);
    for (const sx of [-1, 1]) add(new T.BoxGeometry(0.06, 0.5, 0.55), acc, sx * 1.15, 2.05, -6.4);
    const tr = new T.Group();
    tr.position.set(0.2, 2.95, -7.85);
    tilt.add(tr);
    add(new T.CylinderGeometry(0.1, 0.1, 0.18, 10), metal, 0, 0, 0, 0, 0, P2, 1, 1, 1, tr);
    add(new T.BoxGeometry(0.04, 1.6, 0.16), dark, 0.06, 0, 0, 0, 0, 0, 1, 1, 1, tr);
    add(new T.BoxGeometry(0.04, 1.6, 0.16), dark, 0.06, 0, 0, P2, 0, 0, 1, 1, 1, tr);
    add(new T.CylinderGeometry(0.1, 0.12, 0.55, 12), metal, 0, 3.5, -0.1);
    add(new T.CylinderGeometry(0.3, 0.3, 0.18, 16), metal, 0, 3.75, -0.1);
    const rotor = new T.Group();
    rotor.position.set(0, 3.82, -0.1);
    tilt.add(rotor);
    for (let k = 0; k < 4; k++) {
      const g = new T.Group();
      g.rotation.y = k * P2;
      rotor.add(g);
      add(new T.BoxGeometry(5.4, 0.05, 0.32), dark, 2.85, 0, 0, 0, 0, 0, 1, 1, 1, g);
      add(new T.BoxGeometry(0.45, 0.055, 0.33), acc, 5.35, 0, 0, 0, 0, 0, 1, 1, 1, g);
    }
    const blur = new T.Mesh(
      new T.CircleGeometry(5.6, 48),
      new T.MeshBasicMaterial({ color: `#16181c`, transparent: !0, opacity: 0, depthWrite: !1, side: 2 }),
    );
    blur.rotation.x = -P2;
    blur.position.set(0, 3.82, -0.1);
    tilt.add(blur);
    for (const sx of [-1, 1]) {
      add(new T.CylinderGeometry(0.07, 0.07, 4.6, 10), metal, sx * 1.2, 0.08, 0.25, P2);
      add(new T.CylinderGeometry(0.07, 0.07, 0.46, 10), metal, sx * 1.2, 0.24, 2.7, 0.75);
      for (const sz of [-0.75, 1.25]) add(new T.CylinderGeometry(0.055, 0.055, 1.05, 8), metal, sx * 1.05, 0.55, sz, 0, 0, sx * 0.32);
    }
    const navs = [
      add(new T.SphereGeometry(0.09, 10, 8), red, 1.32, 1.75, 0.4, 0, 0, 0, 1, 1, 1, tilt, !1),
      add(new T.SphereGeometry(0.09, 10, 8), grn, -1.32, 1.75, 0.4, 0, 0, 0, 1, 1, 1, tilt, !1),
      add(new T.SphereGeometry(0.08, 10, 8), wht, 0, 2.0, -8.0, 0, 0, 0, 1, 1, 1, tilt, !1),
    ];
    const beacon = add(new T.SphereGeometry(0.13, 10, 8), red, 0, 3.32, -1.9, 0, 0, 0, 1, 1, 1, tilt, !1);
    const cv = document.createElement(`canvas`);
    cv.width = 256;
    cv.height = 64;
    const g2 = cv.getContext(`2d`);
    g2.fillStyle = `#ffffff`;
    g2.font = `900 44px Arial, sans-serif`;
    g2.textAlign = `center`;
    g2.textBaseline = `middle`;
    g2.fillText(`TC-NEON`, 128, 34);
    const tt = new T.CanvasTexture(cv);
    tt.colorSpace = T.SRGBColorSpace;
    const tm = new T.MeshBasicMaterial({ map: tt, transparent: !0, depthWrite: !1 });
    for (const sx of [-1, 1]) {
      const pl = add(new T.PlaneGeometry(2.0, 0.5), tm, sx * 0.36, 2.08, -4.4, 0, sx * P2, 0, 1, 1, 1, tilt, !1);
      pl.renderOrder = 4;
    }
    root.traverse((o) => {
      o.frustumCulled = !0;
    });
    return { root, tilt, rotor, tr, blur, beacon, mats, glass, seats, navs };
  })();
  scene.add(HM.root);
  /* ---------- helicopter state ---------- */
  const HOME = { x: 688, z: -60, yaw: -Math.PI / 2 };
  const H = {
    x: HOME.x,
    z: HOME.z,
    y: 0,
    yaw: HOME.yaw,
    vx: 0,
    vy: 0,
    vz: 0,
    yr: 0,
    rpm: 0,
    eng: !1,
    gnd: !0,
    pit: 0,
    rol: 0,
    wreck: null,
    auto: !1,
    init: !1,
    sc: 1,
  };
  const TC = {};
  // v223: helikopterin inemeyeceği yerler — stadyum (canlı maç) ve park sahaları (sahada yürüyen oyuncu varken)
  const COURTS = [
    { x0: -110, x1: -91, z0: 72.8, z1: 87.2 }, // halı saha
    { x0: -88.8, x1: -71.2, z0: 72.2, z1: 87.8 }, // basket
  ];
  const NLC = new Map();
  const courtBusy = (c, i) => {
    const t = NOW(),
      m = NLC.get(i);
    if (m && t - m.t < 600) return m.v;
    const inC = (x, z) => x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1;
    const so = toOld(self.x, self.z);
    const v = (!HX.on && !PAX.on && inC(so.x, so.z) && Math.abs(me.y - PKY) < 2) || (ctx.footIn?.(...boxNew(c.x0, c.x1, c.z0, c.z1)) || 0) > 0;
    NLC.set(i, { t, v });
    return v;
  };
  const noLandAt = (x, z) => {
    if (ctx.noLand?.(x, z) === `stad`) {
      const c = ctx.stadCenter?.() || { x, z };
      return { top: groundY(x, z) + 26, cx: c.x, cz: c.z, stad: !0 };
    }
    const o = toOld(x, z);
    for (let i = 0; i < COURTS.length; i++) {
      const c = COURTS[i];
      if (o.x > c.x0 - 3 && o.x < c.x1 + 3 && o.z > c.z0 - 3 && o.z < c.z1 + 3 && courtBusy(c, i)) {
        const cc = toNew((c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2);
        return { top: PKY + 9, cx: cc.x, cz: cc.z };
      }
    }
    return null;
  };
  // ---------- v219: çok oyunculu helikopter (kilit + park yeri + yolcular) ----------
  const NET = ctx.net;
  const HN = { node: null, mine: !1, saveT: 0, unsub: null, resetT: 0 };
  const PAX = { on: !1, seat: 0 };
  const paxCount = () => [1, 2, 3].filter((k) => HN.node?.[`s${k}`]).length;
  // v231 — ESKİMİŞ KİLİT: pilot inip hemen telefonu açınca / bir mekâna-eve girince / uygulamayı arka plana
  // atınca şehir motoru duruyor, rotor hiç durmadığı için kilit bırakılmıyordu → herkes için helikopter
  // "havada, başkası kullanıyor" sayılıyor, 🚁 Helikoptere bin hiç çıkmıyordu (pilot oyundan çıkana kadar).
  // Pilot kilitliyken konumunu 8 sn'de bir yazar; 2 dakikadır yazmayan kilit sahipsiz sayılır (kurallarla aynı).
  const HSTALE = 125000; // kural 120 sn (saat farkına 5 sn pay)
  const staleBy = (nd) => Boolean(nd?.by && nd.by !== ctx.uid && NET.now() - (Number(nd.t) || 0) > HSTALE);
  const otherPilot = (nd) => Boolean(nd?.by && nd.by !== ctx.uid && !staleBy(nd));
  const heliClaim = () =>
    NET.tx(`city/heli`, (cur) => {
      if (otherPilot(cur)) return undefined;
      // sahipsiz kalmış kilidi devralırken eski yolcu koltukları da boşalır
      return { ...(cur || {}), ...(staleBy(cur) ? { s1: ``, s2: ``, s3: `` } : {}), by: ctx.uid, t: NET.TS() };
    }).then((ok) => {
      if (ok) {
        HN.mine = !0;
        NET.onDisc(`city/heli`, { by: ``, x: H.x, y: H.y, z: H.z, yw: WR(H.yaw), t: NET.TS() });
      }
      return ok;
    });
  const heliRelease = (home = !1) => {
    if (!HN.mine) return;
    HN.mine = !1;
    NET.cancelDisc(`city/heli`);
    const p = home ? { x: HOME.x, y: padY(), z: HOME.z, yw: HOME.yaw } : { x: H.x, y: H.y, z: H.z, yw: WR(H.yaw) };
    NET.update(`city/heli`, { by: ``, ...p, t: NET.TS(), s1: ``, s2: ``, s3: `` });
  };
  // uçan helikopterin anlık durumu: pilotun konum kaydı (hl) — "x,y,z,yaw,pit,rol,rpm,gnd,w"
  const hlStr = () => [H.x, H.y, H.z, WR(H.yaw), H.pit, H.rol].map((v) => Math.round(v * 100) / 100).join(`,`) + `,${Math.round(H.rpm * 100) / 100},${H.gnd ? 1 : 0},${H.wreck ? (H.wreck.water ? 2 : 1) : 0}`;
  const parseHl = (str) => {
    const a = String(str || ``).split(`,`).map(Number);
    if (a.length < 9 || a.some((v) => !Number.isFinite(v))) return null;
    return { x: a[0], y: a[1], z: a[2], yaw: a[3], pit: a[4], rol: a[5], rpm: a[6], gnd: a[7] === 1, w: a[8] };
  };
  const remoteHeli = () => {
    const nd = HN.node;
    if (nd?.by && nd.by !== ctx.uid) {
      const st = parseHl(ctx.remoteRec(nd.by)?.hl);
      if (st && !staleBy(nd)) return st;
      // v231: sahipsiz kalmış kilit → helikopter son kaydedilen yerin altındaki zeminde park etmiş görünür
      if (staleBy(nd) && Number.isFinite(nd.x) && Number.isFinite(nd.z)) {
        let y = padY();
        try {
          y = floorAt(nd.x, nd.z, Number.isFinite(nd.y) ? nd.y : padY()).y;
        } catch {}
        return { x: nd.x, y, z: nd.z, yaw: Number.isFinite(nd.yw) ? nd.yw : HOME.yaw, pit: 0, rol: 0, rpm: 0, gnd: !0, w: 0 };
      }
    }
    if (nd && Number.isFinite(nd.x) && Number.isFinite(nd.z)) return { x: nd.x, y: Number.isFinite(nd.y) ? nd.y : padY(), z: nd.z, yaw: Number.isFinite(nd.yw) ? nd.yw : HOME.yaw, pit: 0, rol: 0, rpm: nd.by ? 1 : 0, gnd: !nd.by, w: 0 };
    return { x: HOME.x, y: padY(), z: HOME.z, yaw: HOME.yaw, pit: 0, rol: 0, rpm: 0, gnd: !0, w: 0 };
  };
  const heliNet = (dt) => {
    // pilot: park yerini seyrek kaydet (bağlantı koparsa helikopter son konumda kalır)
    if (HN.mine) {
      HN.saveT -= dt;
      if (HN.saveT <= 0) {
        HN.saveT = 8;
        NET.update(`city/heli`, { x: H.x, y: H.y, z: H.z, yw: WR(H.yaw), t: NET.TS() });
        NET.onDisc(`city/heli`, { by: ``, x: H.x, y: H.y, z: H.z, yw: WR(H.yaw), t: NET.TS() });
      }
      return;
    }
    // 10 dk kullanılmayan helikopter piste döner (gören herhangi bir oyuncu sıfırlar)
    HN.resetT -= dt;
    if (HN.resetT > 0) return;
    HN.resetT = 15;
    const nd = HN.node;
    ui(); // v231: kilidin eskiyip eskimediği zamanla değişir (düğme durumu tazelenir)
    if (!nd || otherPilot(nd) || nd.by === ctx.uid || !Number.isFinite(nd.x)) return;
    if (Math.hypot(nd.x - HOME.x, nd.z - HOME.z) < 3 && !nd.by) return;
    if (NET.now() - (Number(nd.t) || 0) < 600000) return;
    NET.tx(`city/heli`, (cur) => {
      if (!cur || otherPilot(cur) || cur.by === ctx.uid || NET.now() - (Number(cur.t) || 0) < 600000) return undefined;
      return { ...cur, by: ``, x: HOME.x, y: padY(), z: HOME.z, yw: HOME.yaw, t: NET.TS(), s1: ``, s2: ``, s3: `` };
    });
  };
  // yolcu koltukları (1-3): helikopter yerdeyken binilir; uçarken inilirse atlanır (pilottaki gibi)
  const paxBoard = async () => {
    if (PAX.on || HX.on || !H.gnd) return;
    let got = 0;
    const ok = await NET.tx(`city/heli`, (cur) => {
      if (!cur?.by || cur.by === ctx.uid) return undefined;
      got = [1, 2, 3].find((k) => !cur[`s${k}`] || cur[`s${k}`] === ctx.uid) || 0;
      if (!got) return undefined;
      return { ...cur, [`s${got}`]: ctx.uid };
    });
    if (!ok || !got) {
      toast(`🚁 Helikopter dolu`);
      return;
    }
    NET.onDisc(`city/heli/s${got}`, ``);
    PAX.on = !0;
    PAX.seat = got;
    PAX.by = HN.node?.by || ``;
    self.target = null;
    self.path = null;
    ring.visible = !1;
    RF.roof = null;
    pilotSync(got);
    ctx.snap();
    ui();
    toast(`🚁 Yolcu koltuğundasın`);
  };
  const paxExit = () => {
    if (!PAX.on) return;
    const k = PAX.seat;
    PAX.on = !1;
    PAX.seat = 0;
    NET.cancelDisc(`city/heli/s${k}`);
    NET.tx(`city/heli`, (cur) => (cur && cur[`s${k}`] === ctx.uid ? { ...cur, [`s${k}`]: `` } : undefined));
    me.inCar = !1;
    me.sitting = !1;
    me.seatY = null;
    const fl = floorAt(H.x, H.z, H.y);
    const sx = Math.cos(H.yaw);
    const sz = -Math.sin(H.yaw);
    const px = H.x - sx * 3.3;
    const pz = H.z - sz * 3.3;
    self.x = me.x = px;
    self.z = me.z = pz;
    if (!H.gnd && H.y - fl.y > 1.2) {
      me.y = H.y + 0.4;
      RF.vx = H.vx;
      RF.vz = H.vz;
      startFall(0);
      toast(`🪂 Helikopterden atladın!`);
    } else me.y = groundY(px, pz, -1, H.y);
    RF.px = self.x;
    RF.pz = self.z;
    camPos.copy(camera.position);
    ctx.snap();
    ui();
  };
  const paxTick = () => {
    if (!PAX.on) return !1;
    const nd = HN.node;
    // pilot gitti / koltuk elden gitti / helikopter düştü → in
    if (!nd || nd[`s${PAX.seat}`] !== ctx.uid || (H.remoteBoom && !H.gnd)) {
      paxExit();
      return !1;
    }
    pilotSync(PAX.seat);
    return !0;
  };
  const padY = () => {
    try {
      return groundY(HOME.x, HOME.z) + 0.22;
    } catch {
      return 5.27;
    }
  };
  const floorAt = (x, z, y) => {
    let g = groundY(x, z),
      water = !1;
    const r = roofAt(x, z, y + 0.5, 0.9);
    if (r && r.top > g) g = r.top;
    if (Math.hypot(x - HOME.x, z - HOME.z) < 8.4) g = Math.max(g, padY());
    try {
      const wl = W.waterLevel(x, z, g, W.modeAt(x, z));
      if (wl != null && wl > g + 0.2) {
        g = wl;
        water = !0;
      }
    } catch {}
    return { y: g, water };
  };
  const bodyHit = (x, z, y) => {
    for (const r of roofs()) {
      if (r.top <= y + 0.35 || r.y0 > y + 4.8 || Math.abs(x - r.cx) > r.R + 4.2 || Math.abs(z - r.cz) > r.R + 4.2) continue;
      if (inR(r, x, z, -3.6)) return r;
    }
    return null;
  };
  const char = (on) => {
    HM.mats.forEach((m) => {
      m.color.copy(on ? new T.Color(`#1c1918`) : m.userData.c0);
    });
    HM.glass.opacity = on ? 0.12 : 0.32;
    HM.navs.forEach((n) => (n.visible = !on));
  };
  const placeHeli = () => {
    HM.root.position.set(H.x, H.y, H.z);
    HM.root.rotation.y = H.yaw;
    HM.tilt.rotation.set(H.pit, 0, H.rol);
    HM.root.scale.setScalar(H.sc * 1.3);
  };
  const respawn = () => {
    H.wreck = null;
    char(!1);
    Object.assign(H, { x: HOME.x, z: HOME.z, yaw: HOME.yaw, vx: 0, vy: 0, vz: 0, yr: 0, rpm: 0, eng: !1, gnd: !0, pit: 0, rol: 0, auto: !1, sc: 0.01 });
    H.y = padY();
    HM.rotor.visible = !0;
    HM.blur.visible = !0;
    placeHeli();
  };
  const seatWorld = (k = 0) => {
    HM.root.updateMatrixWorld(!0);
    const s = new V(...HM.seats[k] || HM.seats[0]);
    HM.tilt.localToWorld(s);
    return s;
  };
  const pilotSync = (k = 0) => {
    HM.root.updateMatrixWorld(!0);
    const s = new V(...HM.seats[k] || HM.seats[0]);
    HM.tilt.localToWorld(s);
    me.x = s.x;
    me.z = s.z;
    me.y = H.y;
    me.seatY = s.y - 0.1;
    me.inCar = !0;
    me.sitting = !0;
    me.carYaw = H.yaw;
    me.group.visible = !0;
    me.moving = !1;
    self.x = H.x;
    self.z = H.z;
  };
  const rotSpin = (dt) => {
    const r = H.rpm;
    HM.rotor.rotation.y -= r * r * dt * 26 + r * dt * 4;
    HM.tr.rotation.x += r * dt * 48;
    HM.blur.material.opacity = r > 0.55 ? (r - 0.55) * 0.42 : 0;
  };
  const heliTick = (dt) => {
    dt = Math.min(dt, 0.05);
    rotSpin(dt);
    if (!H.init) {
      H.init = !0;
      H.y = padY();
      placeHeli();
    }
    // v219: helikopteri başkası uçuruyor / park yeri ağdan → yumuşak takip (simülasyon pilotta)
    if (!HN.mine && !H.wreck) {
      if (H.sc < 1) H.sc = Math.min(1, H.sc + dt * 1.6);
      const st = remoteHeli();
      if (st) {
        const k = Math.min(1, dt * 9);
        H.x += (st.x - H.x) * k;
        H.y += (st.y - H.y) * k;
        H.z += (st.z - H.z) * k;
        H.yaw += WR(st.yaw - H.yaw) * k;
        H.pit += (st.pit - H.pit) * k;
        H.rol += (st.rol - H.rol) * k;
        H.rpm += (st.rpm - H.rpm) * Math.min(1, dt * 3);
        H.gnd = st.gnd;
        H.vx = H.vz = H.vy = 0;
        if (st.w && !H.remoteBoom) {
          H.remoteBoom = !0;
          explode(H.x, H.y + 1.6, H.z, st.w === 2);
        } else if (!st.w) H.remoteBoom = !1;
      }
      placeHeli();
      return;
    }
    if (H.sc < 1) H.sc = Math.min(1, H.sc + dt * 1.6);
    if (H.wreck) {
      wreckTick(dt);
      return;
    }
    if (!HX.on && H.gnd && H.rpm <= 0 && !H.auto) {
      H.sc < 1 && placeHeli();
      if (HN.mine && !paxCount()) heliRelease(); // v219: pilot indi, motor durdu → kilit bırakılır, park yeri kaydedilir
      return;
    }
    const pil = HX.on;
    let fwd = 0,
      turn = 0,
      lift = 0,
      str = 0;
    if (pil) {
      const k = keys;
      fwd = CL((k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) + (TC.jy || 0), -1, 1); // v223: joystick
      turn = CL((k.KeyA || k.ArrowLeft ? 1 : 0) - (k.KeyD || k.ArrowRight ? 1 : 0) - (TC.jx || 0), -1, 1);
      lift = (k.Space || k.KeyR || TC.u ? 1 : 0) - (k.ShiftLeft || k.ShiftRight || k.KeyC || k.KeyV || TC.d ? 1 : 0);
      str = (k.KeyE ? 1 : 0) - (k.KeyQ ? 1 : 0);
    } else if (H.auto) lift = -1;
    H.rpm = CL(H.rpm + (H.eng ? 0.42 : -0.28) * dt, 0, 1);
    const fly = H.rpm > 0.9;
    if (H.gnd) {
      const f = floorAt(H.x, H.z, H.y + 0.3);
      H.y += (f.y - H.y) * Math.min(1, dt * 10);
      H.vx *= Math.exp(-dt * 6);
      H.vz *= Math.exp(-dt * 6);
      H.vy = 0;
      H.yr += ((fly ? turn * 0.8 : 0) - H.yr) * Math.min(1, dt * 3);
      H.yaw += H.yr * dt;
      H.pit += (0 - H.pit) * Math.min(1, dt * 4);
      H.rol += (0 - H.rol) * Math.min(1, dt * 4);
      if (fly && lift > 0) {
        H.gnd = !1;
        H.vy = 2.5;
      }
    } else {
      H.yr += (turn * 1.35 - H.yr) * Math.min(1, dt * 3.5);
      H.yaw += H.yr * dt;
      const sx = Math.sin(H.yaw),
        sz = Math.cos(H.yaw),
        rx = -Math.cos(H.yaw),
        rz = Math.sin(H.yaw),
        SP = 34;
      const tx = (sx * fwd + rx * str * 0.55) * SP * (fly ? 1 : 0),
        tz = (sz * fwd + rz * str * 0.55) * SP * (fly ? 1 : 0),
        ak = Math.min(1, dt * (fwd || str ? 0.85 : 0.6));
      H.vx += (tx - H.vx) * ak;
      H.vz += (tz - H.vz) * ak;
      if (fly) {
        const ty = lift > 0 ? 8.5 : lift < 0 ? (H.auto ? -3 : -7) : 0;
        H.vy += (ty - H.vy) * Math.min(1, dt * 2.2);
      } else H.vy = Math.max(H.vy - 9.8 * dt * (1 - H.rpm * 0.7), -40);
      if (H.y > 240 && H.vy > 0) H.vy *= 0.9;
      let nx = H.x + H.vx * dt,
        nz = H.z + H.vz * dt,
        ny = H.y + H.vy * dt;
      const hs = Math.hypot(H.vx, H.vz);
      if (bodyHit(nx, nz, ny)) {
        if (hs > 9.5 || Math.abs(H.vy) > 9) {
          crash();
          return;
        }
        if (!bodyHit(H.x, H.z, ny)) {
          nx = H.x;
          nz = H.z;
        } else {
          nx = H.x;
          nz = H.z;
          ny = H.y;
        }
        H.vx *= -0.25;
        H.vz *= -0.25;
        SHK = Math.max(SHK, 0.3);
        thud(0.4);
      }
      // v223: maç varken (stadyumda canlı maç / park sahalarında oyuncu varken) helikopter sahaya inemez
      {
        const nl = noLandAt(nx, nz);
        if (nl && ny < nl.top) {
          const cur = noLandAt(H.x, H.z);
          if (!cur || H.y >= nl.top - 0.05) {
            // dışarıdan alçaktan giremez / tavandan aşağı inemez
            if (!cur && H.y < nl.top) {
              nx = H.x;
              nz = H.z;
              H.vx *= 0.3;
              H.vz *= 0.3;
            } else ny = Math.max(ny, nl.top);
          } else {
            ny = Math.max(ny, H.y + 2 * dt); // içerideyken (maç başladı) yükselir
          }
          if (H.vy < 0) H.vy = 0;
          if (!HX.on) {
            // pilotsuz (kendi iniyor) → sahanın dışına kayar
            const a = Math.atan2(nz - nl.cz, nx - nl.cx);
            H.vx += (Math.cos(a) * 6 - H.vx) * Math.min(1, dt * 2);
            H.vz += (Math.sin(a) * 6 - H.vz) * Math.min(1, dt * 2);
          }
          if (HX.on && NOW() - (HX.nlT || 0) > 4000) {
            HX.nlT = NOW();
            toast(nl.stad ? `🚁 Stadyumda maç var — sahaya inilmez` : `🚁 Sahada oyun var — inilmez`);
          }
        }
      }
      const f = floorAt(nx, nz, Math.max(ny, H.y));
      if (ny <= f.y) {
        const imp = -H.vy;
        if (f.water) {
          crash(`water`);
          return;
        }
        if (imp > 8.5 || (hs > 15 && imp > 0.5)) {
          crash();
          return;
        }
        ny = f.y;
        H.vy = 0;
        if (lift <= 0 && hs < 7) {
          H.gnd = !0;
          H.auto = !1;
          if (imp > 3) SHK = Math.max(SHK, 0.25);
        } else {
          H.vx *= 0.7;
          H.vz *= 0.7;
        }
      }
      H.x = nx;
      H.z = nz;
      H.y = ny;
      const fs = H.vx * sx + H.vz * sz,
        ss = H.vx * rx + H.vz * rz;
      H.pit += (CL((fs / SP) * 0.3, -0.25, 0.32) - H.pit) * Math.min(1, dt * 3);
      H.rol += (CL(-H.yr * 0.22 + (ss / SP) * 0.3, -0.42, 0.42) - H.rol) * Math.min(1, dt * 3);
    }
    placeHeli();
  };
  const wreckTick = (dt) => {
    const W = H.wreck;
    W.t += dt;
    if (!W.done) {
      W.vy -= 22 * dt;
      H.x += W.vx * dt;
      H.z += W.vz * dt;
      H.y += W.vy * dt;
      H.yaw += W.spin * dt;
      W.spin *= Math.exp(-dt * 0.8);
      const f = floorAt(H.x, H.z, H.y + 2),
        ty = f.y - (W.water ? 2.4 : 0);
      if (H.y <= ty) {
        H.y = ty;
        W.done = !0;
        W.vx = W.vz = 0;
        if (!W.water) {
          SHK = Math.max(SHK, 0.35);
          dust(H.x, ty, H.z, 2);
        }
      }
    }
    H.rpm = Math.max(0, H.rpm - dt * 0.7);
    H.rol += (0.5 - H.rol) * Math.min(1, dt * 2);
    H.pit += (0.18 - H.pit) * Math.min(1, dt * 2);
    if (!W.water && W.t < 9) {
      W.fe = (W.fe || 0) - dt;
      if (W.fe <= 0) {
        W.fe = 0.07;
        fire(H.x + (Math.random() - 0.5) * 2.4, H.y + 1 + Math.random(), H.z + (Math.random() - 0.5) * 2.4, 1.6 + Math.random() * 1.6, 0.7);
      }
    }
    if (W.t < 11) {
      W.se = (W.se || 0) - dt;
      if (W.se <= 0) {
        W.se = W.water ? 0.25 : 0.11;
        smoke(H.x + (Math.random() - 0.5) * 2, H.y + (W.water ? 2.4 : 1.6), H.z + (Math.random() - 0.5) * 2, W.water ? `#dfe8ee` : null);
      }
    }
    if (W.t > 13) {
      respawn();
      toast(`🚁 Yeni helikopter piste indi`);
      if (HN.mine) heliRelease(!0);
    }
    placeHeli();
  };
  /* ---------- fx ---------- */
  const FX = [];
  const gt = (st) => {
    const c = document.createElement(`canvas`);
    c.width = c.height = 64;
    const g = c.getContext(`2d`),
      gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    st.forEach((s) => gr.addColorStop(s[0], s[1]));
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    return t;
  };
  const FT = gt([
      [0, `rgba(255,255,225,1)`],
      [0.22, `rgba(255,210,80,.95)`],
      [0.55, `rgba(255,96,20,.6)`],
      [1, `rgba(120,20,0,0)`],
    ]),
    ST = gt([
      [0, `rgba(255,255,255,.85)`],
      [0.55, `rgba(255,255,255,.4)`],
      [1, `rgba(255,255,255,0)`],
    ]);
  const spr = (tex, add, col) => {
    const m = new T.SpriteMaterial({
      map: tex,
      transparent: !0,
      depthWrite: !1,
      blending: add ? T.AdditiveBlending : T.NormalBlending,
      color: col || `#ffffff`,
    });
    const s = new T.Sprite(m);
    s.renderOrder = 6;
    scene.add(s);
    return s;
  };
  const fire = (x, y, z, s1, d) => {
    const s = spr(FT, !0);
    s.position.set(x, y, z);
    FX.push({ o: s, t: 0, d, s0: s1 * 0.4, s1, v: new V((Math.random() - 0.5) * 1.5, 2 + Math.random() * 2, (Math.random() - 0.5) * 1.5), fade: 1 });
  };
  const smoke = (x, y, z, col) => {
    const s = spr(ST, !1, col || `#3b3836`);
    s.position.set(x, y, z);
    FX.push({
      o: s,
      t: 0,
      d: 4 + Math.random() * 2,
      s0: 1.2,
      s1: 7 + Math.random() * 4,
      v: new V((Math.random() - 0.5) * 0.8, 2.4 + Math.random() * 1.4, (Math.random() - 0.5) * 0.8),
      fade: 0.7,
    });
  };
  const dust = (x, y, z, k) => {
    for (let i = 0; i < 10; i++) {
      const s = spr(ST, !1, `#c8b89a`);
      const a = (i / 10) * Math.PI * 2;
      s.position.set(x, y + 0.25, z);
      FX.push({
        o: s,
        t: 0,
        d: 1.1 + Math.random() * 0.5,
        s0: 0.4 * k,
        s1: 2.2 * k,
        v: new V(Math.cos(a) * 3 * k, 0.6 + Math.random(), Math.sin(a) * 3 * k),
        fade: 0.55,
        drag: 3,
      });
    }
  };
  const splash = (x, y, z) => {
    for (let i = 0; i < 16; i++) {
      const s = spr(ST, !1, `#e9f6ff`);
      const a = Math.random() * Math.PI * 2,
        r = Math.random() * 3;
      s.position.set(x, y, z);
      FX.push({
        o: s,
        t: 0,
        d: 1 + Math.random() * 0.6,
        s0: 0.6,
        s1: 2.6,
        v: new V(Math.cos(a) * r, 5 + Math.random() * 5, Math.sin(a) * r),
        fade: 0.8,
        g: 14,
      });
    }
  };
  const debM = new T.MeshStandardMaterial({ color: `#1f1c1b`, roughness: 0.9, metalness: 0.3 });
  // v229: patlama sadece yakındakiler için (uzaktaysak ses, sarsıntı, bildirim yok — enkaz yine düşer)
  const BOOM_R = 160;
  const nearBoom = (x, z) => HX.on || PAX.on || Math.hypot(x - self.x, z - self.z) < BOOM_R;
  const explode = (x, y, z, water) => {
    const dd = HX.on || PAX.on ? 0 : Math.hypot(x - self.x, z - self.z);
    if (dd >= BOOM_R) return;
    if (water) {
      splash(x, y, z);
      for (let i = 0; i < 8; i++) smoke(x + (Math.random() - 0.5) * 3, y, z + (Math.random() - 0.5) * 3, `#dfe8ee`);
    } else {
      for (let i = 0; i < 22; i++) {
        const s = spr(FT, !0),
          th = Math.random() * Math.PI * 2,
          ph = Math.random() * 1.3,
          sp = 4 + Math.random() * 9;
        s.position.set(x, y, z);
        FX.push({
          o: s,
          t: 0,
          d: 0.8 + Math.random() * 0.7,
          s0: 1.5,
          s1: 5 + Math.random() * 5,
          v: new V(Math.cos(th) * Math.sin(ph) * sp, Math.cos(ph) * sp * 0.8 + 1, Math.sin(th) * Math.sin(ph) * sp),
          fade: 1,
          drag: 2.2,
        });
      }
      for (let i = 0; i < 12; i++) smoke(x + (Math.random() - 0.5) * 3, y + Math.random() * 2, z + (Math.random() - 0.5) * 3);
      for (let i = 0; i < 14; i++) {
        const b = new T.Mesh(new T.BoxGeometry(0.2 + Math.random() * 0.5, 0.08 + Math.random() * 0.2, 0.2 + Math.random() * 0.6), debM);
        b.position.set(x, y, z);
        b.castShadow = !0;
        scene.add(b);
        const th = Math.random() * Math.PI * 2,
          sp = 5 + Math.random() * 9;
        FX.push({
          o: b,
          t: 0,
          d: 6,
          deb: !0,
          v: new V(Math.cos(th) * sp, 5 + Math.random() * 9, Math.sin(th) * sp),
          w: new V(Math.random() * 8, Math.random() * 8, Math.random() * 8),
        });
      }
    }
    SHK = Math.max(SHK, Math.max(0, 1 - dd / 90));
    boom(water, Math.max(0.15, 1 - dd / BOOM_R));
  };
  const fxTick = (dt) => {
    for (let i = FX.length - 1; i >= 0; i--) {
      const f = FX[i];
      f.t += dt;
      const k = f.t / f.d;
      if (k >= 1) {
        scene.remove(f.o);
        f.o.geometry && !f.o.isSprite && f.o.geometry.dispose();
        f.o.material && f.o.material !== debM && f.o.material.dispose?.();
        FX.splice(i, 1);
        continue;
      }
      if (f.light) {
        f.o.intensity = k < 0.08 ? (k / 0.08) * 90 : 90 * (1 - SM(0.08, 1, k));
        continue;
      }
      if (f.deb) {
        f.v.y -= 22 * dt;
        f.o.position.addScaledVector(f.v, dt);
        f.o.rotation.x += f.w.x * dt;
        f.o.rotation.y += f.w.y * dt;
        const gy = groundY(f.o.position.x, f.o.position.z);
        if (f.o.position.y < gy + 0.05) {
          f.o.position.y = gy + 0.05;
          f.v.multiplyScalar(0.35);
          f.v.y = Math.abs(f.v.y) * 0.4;
          f.w.multiplyScalar(0.5);
        }
        continue;
      }
      if (f.drag) f.v.multiplyScalar(Math.exp(-dt * f.drag));
      if (f.g) f.v.y -= f.g * dt;
      f.o.position.addScaledVector(f.v, dt);
      const sc = f.s0 + (f.s1 - f.s0) * Math.sqrt(k);
      f.o.scale.set(sc, sc, 1);
      f.o.material.opacity = f.fade * (1 - k) * (k < 0.1 ? k / 0.1 : 1);
    }
  };
  /* ---------- audio ---------- */
  let AC = null,
    AU = null;
  const actx = () => {
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      AC.resume?.();
    } catch {
      AC = null;
    }
    return AC;
  };
  const noiseBuf = (s) => {
    const b = AC.createBuffer(1, AC.sampleRate * s, AC.sampleRate),
      d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  };
  const aStart = () => {
    if (AU || !actx()) return;
    try {
      const src = AC.createBufferSource();
      src.buffer = noiseBuf(2);
      src.loop = !0;
      const lp = AC.createBiquadFilter();
      lp.type = `lowpass`;
      lp.frequency.value = 360;
      const ch = AC.createGain();
      ch.gain.value = 0.5;
      const lfo = AC.createOscillator();
      lfo.frequency.value = 1;
      const lg = AC.createGain();
      lg.gain.value = 0.5;
      lfo.connect(lg).connect(ch.gain);
      const tu = AC.createOscillator();
      tu.type = `sawtooth`;
      tu.frequency.value = 200;
      const tl = AC.createBiquadFilter();
      tl.type = `lowpass`;
      tl.frequency.value = 1500;
      const tg = AC.createGain();
      tg.gain.value = 0.02;
      const mg = AC.createGain();
      mg.gain.value = 0;
      src.connect(lp).connect(ch).connect(mg);
      tu.connect(tl).connect(tg).connect(mg);
      mg.connect(AC.destination);
      src.start();
      lfo.start();
      tu.start();
      AU = { mg, lfo, tu };
    } catch {
      AU = null;
    }
  };
  const aTick = () => {
    if (!AU) return;
    const d = HX.on ? 0 : Math.hypot(H.x - camera.position.x, H.y - camera.position.y, H.z - camera.position.z),
      v = ((sound.muted ? 0 : 1) * H.rpm * 0.3) / (1 + d / 20),
      t = AC.currentTime;
    AU.mg.gain.setTargetAtTime(v, t, 0.08);
    AU.lfo.frequency.setTargetAtTime(2 + H.rpm * 15, t, 0.1);
    AU.tu.frequency.setTargetAtTime(160 + H.rpm * 720, t, 0.25);
  };
  const boom = (w, vol = 1) => {
    if (!AC || sound.muted) return;
    try {
      const s = AC.createBufferSource();
      s.buffer = noiseBuf(2.2);
      const lp = AC.createBiquadFilter();
      lp.type = `lowpass`;
      lp.frequency.setValueAtTime(w ? 1800 : 900, AC.currentTime);
      lp.frequency.exponentialRampToValueAtTime(80, AC.currentTime + 2);
      const g = AC.createGain();
      g.gain.setValueAtTime(1.1 * vol, AC.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + 2.1);
      s.connect(lp).connect(g).connect(AC.destination);
      s.start();
    } catch {}
  };
  const thud = (k) => {
    if (!AC || sound.muted) return;
    try {
      const o = AC.createOscillator(),
        g = AC.createGain(),
        t = AC.currentTime;
      o.frequency.setValueAtTime(110, t);
      o.frequency.exponentialRampToValueAtTime(38, t + 0.25);
      g.gain.setValueAtTime(0.55 * k, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      o.connect(g).connect(AC.destination);
      o.start();
      o.stop(t + 0.32);
    } catch {}
  };
  /* ---------- UI ---------- */
  try {
    CT.querySelectorAll(`.nx-b,.nx-hud,.nx-pad,.nx-toast`).forEach((n) => n.remove());
    document.getElementById(`nx-css`)?.remove();
  } catch {}
  const css = document.createElement(`style`);
  css.id = `nx-css`;
  css.textContent = `.nx-b{position:absolute;z-index:80;pointer-events:auto;user-select:none;-webkit-user-select:none;touch-action:none;font:700 14px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#ffe9a8;background:rgba(8,10,18,.84);border:1.5px solid rgba(255,210,63,.65);border-radius:999px;padding:10px 18px;cursor:pointer;box-shadow:0 4px 18px rgba(0,0,0,.45)}
.nx-b:active{transform:scale(.96)}.nx-board{left:50%;bottom:150px;translate:-50% 0;font-size:15px;padding:12px 22px}.nx-hide{display:none!important}
.nx-hud{position:absolute;z-index:80;top:104px;left:50%;translate:-50% 0;pointer-events:none;text-align:center;font:600 12.5px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#dff9ff;background:rgba(8,10,18,.72);border:1px solid rgba(25,232,255,.35);border-radius:12px;padding:7px 14px;white-space:nowrap;max-width:calc(100% - 20px);overflow:hidden;text-overflow:ellipsis}
@media (pointer:coarse){.nx-hud{white-space:normal;font-size:11.5px;width:max-content}}
.nx-hud b{color:#ffe9a8}.nx-hud small{display:block;opacity:.75;font-weight:500;margin-top:3px}
.nx-pad{position:absolute;z-index:80;bottom:112px;display:grid;gap:6px;pointer-events:none}.nx-pad .nx-b{position:static;width:54px;height:54px;padding:0;font-size:20px;display:flex;align-items:center;justify-content:center;border-radius:14px}
.nx-pl{left:84px;grid-template-columns:repeat(3,54px)}.nx-pr{right:84px;grid-template-columns:72px}.nx-pr .nx-b{width:72px;font-size:12px;flex-direction:column;line-height:1.1}
.nx-joy{position:absolute;z-index:80;left:22px;bottom:104px;width:136px;height:136px;border-radius:50%;pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none;background:radial-gradient(circle,rgba(8,10,18,.38) 0,rgba(8,10,18,.72) 70%);border:2px solid rgba(255,210,63,.55);box-shadow:0 4px 18px rgba(0,0,0,.45)}
.nx-joy i{position:absolute;left:50%;top:50%;width:60px;height:60px;margin:-30px 0 0 -30px;border-radius:50%;pointer-events:none;background:radial-gradient(circle at 35% 30%,#fff3c4,#ffd23f 55%,#c99a12);box-shadow:0 3px 10px rgba(0,0,0,.5)}
.nx-joy.on i{transition:none}.nx-joy:not(.on) i{transition:transform .12s ease-out}
.nx-exit{right:14px;top:200px}.nx-toast{position:absolute;z-index:85;top:150px;left:50%;translate:-50% 0;pointer-events:none;font:800 18px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#fff;text-shadow:0 2px 8px rgba(0,0,0,.7);background:rgba(200,20,30,.0);opacity:0;transition:opacity .35s}.nx-toast.on{opacity:1}`;
  document.head.appendChild(css);
  const el = (t, c, x) => {
    const d = document.createElement(t);
    c && (d.className = c);
    x != null && (d.textContent = x);
    return d;
  };
  // v220: düğmeler .hs-stage içinde — telefonda orada touchstart iptal edildiği için `click` hiç gelmez.
  // Dokunuş pointerdown → pointerup ile (aynı düğmenin üstünde kalkarsa) çalışır; masaüstünde de aynı yol.
  const onTap = (b, fn) => {
    let pid = null;
    b.addEventListener(`pointerdown`, (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      pid = ev.pointerId;
      try {
        b.setPointerCapture(ev.pointerId);
      } catch {}
    });
    b.addEventListener(`pointerup`, (ev) => {
      ev.stopPropagation();
      if (pid !== ev.pointerId) return;
      pid = null;
      const r = b.getBoundingClientRect();
      if (ev.clientX < r.left - 12 || ev.clientX > r.right + 12 || ev.clientY < r.top - 12 || ev.clientY > r.bottom + 12) return;
      fn();
    });
    b.addEventListener(`pointercancel`, () => (pid = null));
    b.addEventListener(`click`, (ev) => ev.stopPropagation());
    b.addEventListener(`contextmenu`, (ev) => ev.preventDefault());
  };
  const bBtn = el(`button`, `nx-b nx-board nx-hide`, `🚁 Helikoptere bin`);
  onTap(bBtn, () => HX.board());
  CT.appendChild(bBtn);
  const hud = el(`div`, `nx-hud nx-hide`);
  CT.appendChild(hud);
  const xBtn = el(`button`, `nx-b nx-exit nx-hide`, `🚪 İn`);
  onTap(xBtn, () => (PAX.on ? paxExit() : HX.exit()));
  CT.appendChild(xBtn);
  const mk = (par, k, txt) => {
    const b = el(`button`, `nx-b`);
    b.innerHTML = txt;
    const on = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        TC[k] = 1;
        try {
          b.setPointerCapture(ev.pointerId);
        } catch {}
      },
      off = (ev) => {
        ev.stopPropagation();
        TC[k] = 0;
      };
    b.addEventListener(`pointerdown`, on);
    [`pointerup`, `pointercancel`, `lostpointercapture`].forEach((n) => b.addEventListener(n, off));
    b.addEventListener(`contextmenu`, (ev) => ev.preventDefault());
    par.appendChild(b);
    return b;
  };
  const pr = el(`div`, `nx-pad nx-pr nx-hide`);
  mk(pr, `u`, `⤒<br>YÜKSEL`);
  mk(pr, `d`, `⤓<br>ALÇAL`);
  CT.appendChild(pr);
  const skR = el(`div`, `nx-pad nx-pr nx-sk nx-hide`);
  mk(skR, `u`, `🛹<br>ZIPLA`);
  mk(skR, `d`, `🌀<br>FLIP`);
  CT.appendChild(skR);
  // v223: kaykay + helikopter — yön tuşları yerine sol altta JOYSTICK (TC.jx: sağ +, TC.jy: ileri +, −1…1)
  const joy = el(`div`, `nx-joy nx-hide`);
  const knob = el(`i`);
  joy.appendChild(knob);
  CT.appendChild(joy);
  const JR = 50;
  let jid = null;
  const jset = (x, y) => {
    TC.jx = x;
    TC.jy = y;
    knob.style.transform = `translate(${(x * JR).toFixed(1)}px,${(-y * JR).toFixed(1)}px)`;
  };
  const jmove = (ev) => {
    const r = joy.getBoundingClientRect();
    let dx = ev.clientX - (r.left + r.width / 2),
      dy = ev.clientY - (r.top + r.height / 2);
    const L = Math.hypot(dx, dy);
    if (L > JR) {
      dx *= JR / L;
      dy *= JR / L;
    }
    let x = dx / JR,
      y = -dy / JR;
    if (Math.hypot(x, y) < 0.14) x = y = 0;
    jset(x, y);
  };
  joy.addEventListener(`pointerdown`, (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    jid = ev.pointerId;
    joy.classList.add(`on`);
    try {
      joy.setPointerCapture(ev.pointerId);
    } catch {}
    jmove(ev);
  });
  joy.addEventListener(`pointermove`, (ev) => {
    if (ev.pointerId !== jid) return;
    ev.preventDefault();
    ev.stopPropagation();
    jmove(ev);
  });
  const jend = (ev) => {
    if (ev && ev.pointerId !== jid) return;
    jid = null;
    joy.classList.remove(`on`);
    jset(0, 0);
  };
  [`pointerup`, `pointercancel`, `lostpointercapture`].forEach((n) => joy.addEventListener(n, jend));
  joy.addEventListener(`click`, (ev) => ev.stopPropagation());
  joy.addEventListener(`contextmenu`, (ev) => ev.preventDefault());
  jset(0, 0);
  const toastEl = el(`div`, `nx-toast`);
  CT.appendChild(toastEl);
  let tT = 0;
  const toast = (m) => {
    toastEl.textContent = m;
    toastEl.classList.add(`on`);
    clearTimeout(tT);
    tT = setTimeout(() => toastEl.classList.remove(`on`), 2600);
  };
  const show = (n, v) => n.classList.toggle(`nx-hide`, !v);
  const joyShow = (v) => {
    if (!v && (jid != null || TC.jx || TC.jy)) jend();
    show(joy, v);
  };
  const ui = () => {
    show(hud, !1); // v221: helikopterdeki üst bilgi yazısı kaldırıldı
    show(xBtn, HX.on || PAX.on);
    joyShow(HX.on || SK.on || GX.on);
    show(pr, HX.on || (GX.on && GX.kind === `jet`)); // v225: jetpack de YÜKSEL / ALÇAL
    const other = otherPilot(HN.node); // v231: eskimiş kilit "başkası" sayılmaz
    bBtn.textContent = other ? (H.gnd ? `🚁 Yolcu ol` : `🚁 Helikopter havada`) : `🚁 Helikoptere bin`;
    show(bBtn, !HX.on && !PAX.on && HX.near && (!other || H.gnd));
  };
  let hudT = 0;
  const hudTick = (dt) => {
    if (!HX.on || !hud.isConnected || hud.classList.contains(`nx-hide`)) return; // v221: yazı gösterilmiyor
    hudT -= dt;
    if (hudT > 0) return;
    hudT = 0.12;
    const f = floorAt(H.x, H.z, H.y),
      alt = Math.max(0, H.y - f.y),
      kmh = Math.round(Math.hypot(H.vx, H.vz) * 3.6),
      coarse = matchMedia(`(pointer: coarse)`).matches,
      st = H.rpm < 0.9 ? `Rotor ısınıyor %${Math.round((H.rpm / 0.9) * 100)}` : H.gnd ? (coarse ? `Kalkışa hazır · YÜKSEL` : `Kalkışa hazır · Space`) : `Uçuşta`;
    hud.innerHTML = `🚁 <b>TC-NEON</b> · İrtifa <b>${alt.toFixed(0)} m</b> · Hız <b>${kmh} km/s</b> · ${st} · 👥 ${1 + paxCount()}/4<small>${coarse ? `Sol pad: ileri/geri/dön · Sağ: yüksel/alçal` : `W/S ileri-geri · A/D dön · Space yüksel · Shift/C alçal · Q/E yanlama`}</small>`;
  };
  /* ---------- board / exit / crash ---------- */
  HX.board = async () => {
    if (HX.on || HX.busy || PAX.on || H.wreck || GX.on || ctx.driving() || self.ride || self.seat || RF.fall || RF.down) return;
    if (ctx.guest) {
      toast(`🚁 Helikopter için giriş yapmalısın`);
      return;
    }
    const nd = HN.node;
    if (otherPilot(nd)) {
      // pilot var → yolcu ol
      paxBoard();
      return;
    }
    HX.busy = !0;
    const ok = await heliClaim();
    HX.busy = !1;
    if (!ok) {
      toast(`🚁 Helikopteri şu an başkası kullanıyor`);
      return;
    }
    if (HX.on || H.wreck || ctx.driving() || self.ride || self.seat || RF.fall || RF.down) {
      heliRelease();
      return;
    }
    HX.on = !0;
    H.eng = !0;
    H.auto = !1;
    RF.roof = null;
    self.target = null;
    self.path = null;
    ring.visible = !1;
    me.setForcePose(null);
    HX.orb = 0;
    HX.lcy = self.camYaw;
    HX.cp = null;
    self.camPitch = Math.max(self.camPitch, 0.3);
    try {
      document.activeElement?.blur?.();
    } catch {}
    aStart();
    pilotSync();
    ctx.snap();
    ui();
    toast(`🚁 Motor çalışıyor…`);
  };
  HX.exit = () => {
    if (!HX.on) return;
    const fl = floorAt(H.x, H.z, H.y),
      air = !H.gnd && H.y - fl.y > 1.2,
      sx = Math.cos(H.yaw),
      sz = -Math.sin(H.yaw);
    HX.on = !1;
    me.inCar = !1;
    me.sitting = !1;
    me.seatY = null;
    let px = H.x + sx * 3.3,
      pz = H.z + sz * 3.3;
    if (air) {
      self.x = px;
      self.z = pz;
      me.x = px;
      me.z = pz;
      me.y = H.y + 0.4;
      RF.vx = H.vx;
      RF.vz = H.vz;
      startFall(Math.min(H.vy, 2));
      H.auto = !0;
      toast(`🪂 Helikopterden atladın!`);
    } else {
      H.eng = !1;
      H.auto = !1;
      const hr = roofAt(H.x, H.z, H.y + 0.8, 0.3);
      if (hr && Math.abs(hr.top - H.y) < 1) {
        const ok = (x, z) => inR(hr, x, z, 0.35);
        if (!ok(px, pz)) {
          px = H.x - sx * 3.3;
          pz = H.z - sz * 3.3;
        }
        if (!ok(px, pz)) {
          px = H.x + Math.sin(H.yaw) * 4;
          pz = H.z + Math.cos(H.yaw) * 4;
        }
        if (!ok(px, pz)) {
          px = H.x - Math.sin(H.yaw) * 4.5;
          pz = H.z - Math.cos(H.yaw) * 4.5;
        }
        RF.roof = hr;
        me.y = hr.top;
      } else {
        let ok = !blockedAt(px, pz);
        if (!ok) {
          px = H.x - sx * 3.3;
          pz = H.z - sz * 3.3;
          ok = !blockedAt(px, pz);
        }
        if (!ok) {
          const k = freeNear(px, pz);
          k && ((px = k.x), (pz = k.z));
        }
        me.y = groundY(px, pz, -1, H.y);
      }
      self.x = px;
      self.z = pz;
      me.x = px;
      me.z = pz;
    }
    self.camYaw = H.yaw + Math.PI * 0.85;
    self.target = null;
    self.path = null;
    RF.px = self.x;
    RF.pz = self.z;
    camPos.copy(camera.position);
    ctx.snap();
    ui();
  };
  const crash = (why) => {
    const w = why === `water`,
      px = H.x,
      py = H.y,
      pz = H.z;
    explode(px, py + 1.6, pz, w);
    if (HX.on) {
      HX.on = !1;
      me.inCar = !1;
      me.sitting = !1;
      me.seatY = null;
      self.x = px;
      self.z = pz;
      me.x = px;
      me.z = pz;
      me.y = py + 1.2;
      RF.vx = H.vx * 0.45 + (Math.random() - 0.5) * 6;
      RF.vz = H.vz * 0.45 + (Math.random() - 0.5) * 6;
      startFall(w ? 1 : 7.5, !w);
      self.camYaw = H.yaw + Math.PI * 0.85;
      camPos.copy(camera.position);
      ctx.snap();
    }
    H.eng = !1;
    H.auto = !1;
    H.gnd = !1;
    H.wreck = { t: 0, vy: Math.min(H.vy, 0) + (w ? 0 : 4), vx: H.vx * 0.3, vz: H.vz * 0.3, water: w, spin: (Math.random() - 0.5) * 2.5 };
    char(!w);
    if (nearBoom(px, pz)) toast(w ? `💥 Helikopter suya çakıldı!` : `💥 Helikopter çarptı ve patladı!`);
    ui();
  };
  HX.cam = (dt) => {
    if (!HX.on) return !1;
    const dy = WR(self.camYaw - HX.lcy);
    HX.lcy = self.camYaw;
    if (Math.abs(dy) > 1e-4) {
      HX.orb += dy;
      HX.ot = NOW();
    } else if (NOW() - HX.ot > 2200) HX.orb *= Math.exp(-dt * 1.3);
    const yw = H.yaw + Math.PI + HX.orb,
      pt = CL(0.12 + self.camPitch * 0.55, 0.04, 1.15),
      dist = 15 + CL((self.camDist - 1.8) / 14.2, 0, 1) * 30,
      tx = H.x,
      ty = H.y + 2.8,
      tz = H.z;
    let cx = tx + Math.sin(yw) * Math.cos(pt) * dist,
      cy = ty + Math.sin(pt) * dist,
      cz = tz + Math.cos(yw) * Math.cos(pt) * dist;
    const o = new V(tx, ty, tz),
      d = new V(cx - tx, cy - ty, cz - tz),
      L = d.length();
    d.normalize();
    camRay.set(o, d);
    camRay.far = L;
    const hit = camRay.intersectObjects(blockers, !1);
    if (hit.length) {
      const q = Math.max(5, hit[0].distance - 0.8);
      cx = tx + d.x * q;
      cy = ty + d.y * q;
      cz = tz + d.z * q;
    }
    const gy = groundY(cx, cz) + 1.2;
    if (cy < gy) cy = gy;
    const tgt = new V(cx, cy, cz);
    if (ctx.isFirst() || !HX.cp) HX.cp = tgt;
    else HX.cp.lerp(tgt, 1 - Math.exp(-dt * 6));
    camera.position.copy(HX.cp);
    camera.lookAt(tx + Math.sin(H.yaw) * 3, ty + 0.3, tz + Math.cos(H.yaw) * 3);
    const fv = 62 + CL(Math.hypot(H.vx, H.vz) / 34, 0, 1) * 10;
    if (Math.abs(camera.fov - fv) > 0.05) {
      camera.fov += (fv - camera.fov) * Math.min(1, dt * 3);
      camera.updateProjectionMatrix();
    }
    camPos.copy(camera.position);
    return !0;
  };
  /* ---------- hooks ---------- */
  const NX_mv = (dt) => {
    try {
      heliTick(dt);
      fxTick(dt);
      aTick();
      hudTick(dt);
      gxHud(dt); // v225
      try {
        ballsTick(dt);
        try {
          const C = pistClinic_();
          if (C) {
            const ins = Math.abs(self.x - C.x) < C.W / 2 - 0.1 && Math.abs(self.z - C.z) < C.D / 2 - 0.1;
            if (ins !== C.ins) {
              C.ins = ins;
              C.roof.forEach((m) => (m.visible = !ins));
              C.mat.transparent = ins;
              C.mat.opacity = ins ? 0.18 : 1;
              C.mat.depthWrite = !ins;
              C.mat.needsUpdate = !0;
            }
          }
        } catch {}
        actTick();
        skRentTick();
      } catch (err) {
        console.warn(`[park]`, err);
      }
      heliNet(dt);
      const nr2 =
        !HX.on &&
        !PAX.on &&
        !GX.on &&
        !H.wreck &&
        H.sc >= 1 &&
        !ctx.driving() &&
        !self.ride &&
        !self.seat &&
        !RF.fall &&
        !RF.down &&
        !ctx.venue() &&
        Math.hypot(self.x - H.x, self.z - H.z) < 7.5 &&
        Math.abs(me.y - H.y) < 2.5;
      if (nr2 !== HX.near) {
        HX.near = nr2;
        ui();
      }
    } catch (err) {
      console.warn(`[heli]`, err);
    }
    if (HX.on) {
      pilotSync();
      return !0;
    }
    if (paxTick()) return !0;
    if (GX.on) return gxStep(dt); // v225: jetpack / uçan kaykay
    if (SK.on) {
      const r = skStep(dt);
      return r ?? !0;
    }
    if (RF.fall) return fallStep(dt);
    if (RF.down) {
      RF.down.t += dt;
      if (RF.down.t >= RF.down.dur) RF.down = null;
      me.moving = !1;
      return !0;
    }
    return !1;
  };
  const NX_cam = (dt) => HX.cam(dt);
  const NX_post = (dt) => {
    const pv = me.pivot;
    if (!pv) return;
    skPost();
    gxPost(); // v225
    // v223: basket sıçrayışı (şut / smaç / blok) — tek zıplama, kollar havada
    if (JP.t >= 0) {
      JP.t += dt;
      if (JP.t >= JP.T || SK.on || GX.on || HX.on || RF.fall || ctx.driving()) JP.t = -1;
      else {
        const lift = hopLift(),
          k = JP.t / JP.T;
        const M3h = me.m3 && me.m3.root.visible ? me.m3 : null;
        if (M3h) {
          M3h.root.position.y += lift;
          const up = JP.dunk ? -2.9 : k < 0.55 ? -2.5 : -2.5 + (k - 0.55) * 3;
          M3h.arms.forEach((q) => {
            q.sh.rotation.x = up;
            q.sh.rotation.z = q.sx * 0.15;
            q.el.rotation.x = JP.dunk && k > 0.45 ? -0.1 : -0.35;
          });
          M3h.legs.forEach((q) => {
            q.hip.rotation.x = -0.25 * Math.sin(Math.PI * k);
            q.knee.rotation.x = 0.5 * Math.sin(Math.PI * k);
          });
        }
        pv.position.y += lift;
      }
    }
    const M3 = me.m3 && me.m3.root.visible ? me.m3 : null;
    if (M3) {
      const r = M3.root;
      if (RF.fall) {
        r.rotation.z = Math.sin(RF.fall.t * 9) * 0.3;
        M3.arms.forEach((q) => {
          q.sh.rotation.x = -2.7 + Math.sin(RF.fall.t * 14 + q.sx) * 0.35;
          q.el.rotation.x = -0.2;
        });
        M3.legs.forEach((q, i) => {
          q.hip.rotation.x = Math.sin(RF.fall.t * 11 + i * 3) * 0.5;
        });
      } else if (RF.down) {
        const d = RF.down,
          t = d.t,
          k = t < 0.22 ? SM(0, 0.22, t) : t > d.dur - 0.45 ? 1 - SM(d.dur - 0.45, d.dur, t) : 1;
        r.rotation.order = `YXZ`;
        r.rotation.x = -1.5 * k;
        r.position.y += 0.18 * k;
      }
    }
    if (HX.on && me.plane) {
      me.plane.scale.x *= 1.3;
      me.plane.scale.y *= 1.3;
      me.plane.position.y += 0.18;
    }
    if (RF.fall) pv.rotation.z = Math.sin(RF.fall.t * 9) * 0.35;
    else if (RF.down) {
      const d = RF.down,
        t = d.t,
        k = t < 0.22 ? SM(0, 0.22, t) : t > d.dur - 0.45 ? 1 - SM(d.dur - 0.45, d.dur, t) : 1;
      pv.rotation.z = d.side * 1.45 * k;
      pv.position.y += 0.42 * k;
    }
  };
  const NX_after = (dt) => {
    if (SHK > 0.002) {
      camera.position.x += (Math.random() - 0.5) * SHK * 0.6;
      camera.position.y += (Math.random() - 0.5) * SHK * 0.6;
      camera.position.z += (Math.random() - 0.5) * SHK * 0.6;
      SHK *= Math.exp(-dt * 4.5);
    }
  };
  const NX_busy = () => SK.on || GX.on || HX.on || !!RF.fall || !!RF.down;
  const NX_noVenue = () => HX.on || GX.on || !!RF.roof || !!RF.fall;
  const NX_reset = () => {
    SK.on = !1;
    board.visible = !1;
    if (GX.on) {
      // v225
      GX.on = !1;
      GX.kind = null;
      jetM.visible = !1;
      hovM.visible = !1;
      hovM.userData.glow.visible = !1;
      try {
        // v229: burun açısı (z) ve yatış (x) sıfırlanır — inince avatar yamuk kalıyordu
      if (me.m3?.root) {
        me.m3.root.rotation.x = 0;
        me.m3.root.rotation.z = 0;
      }
      GX.trick = null;
      GX.land = 0;
      GX.pitch = 0;
      } catch {}
    }
    BB.held = !1;
    if (HX.on) {
      HX.on = !1;
      me.inCar = !1;
      me.sitting = !1;
      me.seatY = null;
      H.eng = !1;
      H.auto = !H.gnd;
    }
    RF.fall = null;
    RF.down = null;
    RF.roof = null;
    me.setForcePose(null);
    ui();
  };
  const onKey = (ev) => {
    const t = ev.target;
    if (t && (t.tagName === `INPUT` || t.tagName === `TEXTAREA` || t.isContentEditable)) return;
    if (ev.code === `KeyF` && !ev.repeat) {
      if (HX.on) HX.exit();
      else if (PAX.on) paxExit();
      else if (HX.near) HX.board();
    }
    if (HX.on && (ev.code === `Space` || ev.code.startsWith(`Arrow`))) ev.preventDefault();
  };
  window.addEventListener(`keydown`, onKey);
  KEYH.push([`keydown`, onKey]);
  /* ---------- PARK: ramps ---------- */
  const pkH = (x, z) => {
    const o = toOld(x, z),
      lx = o.x + 80,
      lz = o.z - 80;
    if (lx < 10.6 || lx > 30 || lz < -10.45 || lz > 10.45) return null;
    let h = 0;
    const R = 3.2;
    if (lx >= 11 && lx <= 29) {
      if (lz <= -7 && lz >= -9.8) {
        const d = -7 - lz;
        h = R - Math.sqrt(R * R - d * d);
      } else if (lz < -9.8) h = 1.65;
      if (lz >= 7 && lz <= 9.8) {
        const d = lz - 7;
        h = R - Math.sqrt(R * R - d * d);
      } else if (lz > 9.8) h = 1.65;
    }
    if (lz >= -2.5 && lz <= 2.5) {
      if (lx >= 16 && lx <= 18) h = Math.max(h, (lx - 16) * 0.3);
      else if (lx > 18 && lx < 22) h = Math.max(h, 0.6);
      else if (lx >= 22 && lx <= 24) h = Math.max(h, (24 - lx) * 0.3);
    }
    if (lz >= -5 && lz <= -2 && lx >= 25.5 && lx <= 27.5) h = Math.max(h, (lx - 25.5) * 0.375);
    return h;
  };
  const PKY = AK.y + 0.13,
    pkG = (x, z, y) => {
      const h = pkH(x, z);
      if (h == null || h < 0.002) return null;
      const g = PKY + h;
      return Math.abs(g - y) < 1.4 ? g : null;
    };
  const gH = (x, z) => {
    const h = pkH(x, z);
    return h != null ? PKY + h : groundY(x, z);
  };
  /* ---------- balls ---------- */
  const mkBall = (tex, r) => {
    const m = new T.Mesh(new T.SphereGeometry(r, 24, 16), new T.MeshStandardMaterial({ map: tex, roughness: 0.55 }));
    m.castShadow = !0;
    AKG.add(m);
    return m;
  };
  const FB = { x: -100.5, z: 80, y: PKY + 0.2, vx: 0, vy: 0, vz: 0, r: 0.2, m: mkBall(ballTex(`f`), 0.2), home: [-100.5, 80], cd: 0, goalT: 0 },
    FBB = { x0: -109.75, x1: -91.25, z0: 72.95, z1: 87.05 };
  const BB = { x: -80, z: 80, y: PKY + 0.19, vx: 0, vy: 0, vz: 0, r: 0.19, m: mkBall(ballTex(`b`), 0.19), held: !1, fly: null, home: [-80, 80], cd: 0 },
    BBB = { x0: -88.55, x1: -71.45, z0: 72.45, z1: 87.55 };
  // v228: toplar ilk anda sahalarında dursun — eskiden oyuncu parka yaklaşana kadar dünyanın merkezinde
  // (Cumhuriyet Bulvarı, spor salonunun yanı, yolun ortası) duruyordu
  FB.m.position.set(FB.x + 80, FB.y, FB.z - 80);
  BB.m.position.set(BB.x + 80, BB.y, BB.z - 80);
  const ballPhys = (b, B, dt, goal) => {
    b.vy -= 9.8 * dt;
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    b.y += b.vy * dt;
    const gy = PKY + b.r;
    if (b.y < gy) {
      b.y = gy;
      if (b.vy < -1.2) {
        b.vy = -b.vy * 0.55;
      } else b.vy = 0;
      const f = Math.exp(-dt * (b === FB ? 0.9 : 1.4));
      b.vx *= f;
      b.vz *= f;
    }
    if (goal && goal(b)) return;
    if (b.x < B.x0 + b.r) {
      b.x = B.x0 + b.r;
      b.vx = Math.abs(b.vx) * 0.55;
    }
    if (b.x > B.x1 - b.r) {
      b.x = B.x1 - b.r;
      b.vx = -Math.abs(b.vx) * 0.55;
    }
    if (b.z < B.z0 + b.r) {
      b.z = B.z0 + b.r;
      b.vz = Math.abs(b.vz) * 0.55;
    }
    if (b.z > B.z1 - b.r) {
      b.z = B.z1 - b.r;
      b.vz = -Math.abs(b.vz) * 0.55;
    }
    const sp = Math.hypot(b.vx, b.vz);
    if (sp > 0.01) {
      b.m.rotation.x += (b.vz / b.r) * dt;
      b.m.rotation.z -= (b.vx / b.r) * dt;
    }
    b.m.position.set(b.x + 80, b.y, b.z - 80);
  };
  const fbGoal = (b) => {
    if (FB.goalT > 0) return !1;
    const inMouth = b.z > 78.45 && b.z < 81.55 && b.y < 2.05;
    if (inMouth && (b.x < -109.5 || b.x > -91.5)) {
      FB.goalT = 2.2;
      b.vx *= 0.15;
      b.vz *= 0.15;
      toast(`⚽ GOOOL!`);
      thud(0.5);
      return !1;
    }
    return !1;
  };
  let PVX = 0,
    PVZ = 0,
    PPX = toOld(self.x, self.z).x,
    PPZ = toOld(self.x, self.z).z;
  // ---------- v219: topların eşitlenmesi (sadece parkın yakınındakiler dinler) ----------
  const BN = { unsub: null, sendT: { f: 0, b: 0 }, moving: { f: !1, b: !1 } };
  const ballOf = (k) => (k === `f` ? FB : BB);
  const r2 = (v) => Math.round(v * 100) / 100;
  const ballSend = (k, extra = {}) => {
    if (ctx.guest) return;
    const b = ballOf(k);
    BN.sendT[k] = NOW();
    BN.moving[k] = !0;
    NET.set(`city/ball/${k}`, { x: r2(b.x), y: r2(b.y), z: r2(b.z), vx: r2(b.vx), vy: r2(b.vy), vz: r2(b.vz), by: ctx.uid, t: NET.TS(), ...extra });
  };
  const ballRecv = (k, v) => {
    if (!v || v.by === ctx.uid || !Number.isFinite(v.x)) return;
    const b = ballOf(k);
    const lag = CL((NET.now() - (Number(v.t) || NET.now())) / 1000, 0, 1.5);
    if (k === `b`) {
      BB.remoteHold = v.h && v.h !== ctx.uid ? v.h : null;
      if (BB.remoteHold && BB.held) toast(`🏀 Top elinden alındı!`); // v221
      if (BB.remoteHold) BB.held = !1;
      if (v.fl) {
        const f = String(v.fl).split(`,`).map(Number);
        if (f.length >= 11 && f.every(Number.isFinite)) {
          BB.held = !1;
          BB.remoteHold = null;
          BB.flyBy = v.by || null; // v221: şutu atan (Zıpla / blok için)
          BB.fly = { t: lag, T: f[0], x0: f[1], y0: f[2], z0: f[3], x1: f[4], z1: f[5], y1: f[6], apex: f[7], make: f[8] === 1, pts: f[9], ra: f[10] };
          return;
        }
      }
      BB.fly = null;
    }
    Object.assign(b, { x: v.x, y: v.y, z: v.z, vx: v.vx || 0, vy: v.vy || 0, vz: v.vz || 0 });
    // gecikme kadar ileri sar (top herkeste aynı yerde dursun)
    const B = k === `f` ? FBB : BBB;
    for (let tt = lag; tt > 0.0001; tt -= 0.05) ballPhys(b, B, Math.min(0.05, tt), k === `f` ? fbGoal : null);
    b.m.position.set(b.x + 80, b.y, b.z - 80);
  };
  const ballNet = () => {
    const SP = toOld(self.x, self.z); // v239: eski çerçeve
    const far = Math.hypot(SP.x + 80, SP.z - 80);
    if (!BN.unsub && far < 90) {
      BN.unsub = [NET.sub(`city/ball/f`, (v) => ballRecv(`f`, v)), NET.sub(`city/ball/b`, (v) => ballRecv(`b`, v))];
    } else if (BN.unsub && far > 130) {
      BN.unsub.forEach((u) => u && u());
      BN.unsub = null;
    }
    // vurduğum top durunca son konumu bir kez yaz
    for (const k of [`f`, `b`]) {
      const b = ballOf(k);
      if (BN.moving[k] && Math.hypot(b.vx, b.vz) < 0.05 && Math.abs(b.vy) < 0.05 && !(k === `b` && (BB.fly || BB.held)) && NOW() - BN.sendT[k] > 400) {
        BN.moving[k] = !1;
        ballSend(k);
        BN.moving[k] = !1;
      }
    }
  };
  const ballsTick = (dt) => {
    const SP = toOld(self.x, self.z); // v239: eski çerçeve
    const pvx = (SP.x - PPX) / Math.max(dt, 1e-3),
      pvz = (SP.z - PPZ) / Math.max(dt, 1e-3);
    PPX = SP.x;
    PPZ = SP.z;
    if (Math.hypot(pvx, pvz) < 20) {
      PVX = PVX * 0.6 + pvx * 0.4;
      PVZ = PVZ * 0.6 + pvz * 0.4;
    }
    ballNet();
    const near = Math.abs(SP.x + 80) < 40 && Math.abs(SP.z - 80) < 20;
    if (!near && !BB.held) return;
    FB.cd -= dt;
    if (FB.goalT > 0) {
      FB.goalT -= dt;
      if (FB.goalT <= 0) {
        Object.assign(FB, { x: FB.home[0], z: FB.home[1], y: PKY + 0.47, vx: 0, vy: 0, vz: 0 });
      }
    }
    const d = Math.hypot(SP.x - FB.x, SP.z - FB.z),
      ps = Math.hypot(PVX, PVZ);
    if (d < 0.85 && ps > 0.5 && FB.cd <= 0 && Math.abs(me.y - FB.y) < 1.2) {
      const k = ps > 4.5 ? 1.95 : 1.45,
        dx = PVX / ps,
        dz = PVZ / ps;
      FB.vx = dx * ps * k + PVX * 0.2;
      FB.vz = dz * ps * k + PVZ * 0.2;
      FB.vy = ps > 4.5 ? 3.2 : 1.2;
      FB.cd = 0.35;
      FB.x = SP.x + dx * 0.8;
      FB.z = SP.z + dz * 0.8;
      thud(0.15);
      ballSend(`f`);
    }
    ballPhys(FB, FBB, dt, fbGoal);
    BB.cd -= dt;
    if (BB.held) {
      const M3 = me.m3 && me.m3.root.visible ? me.m3 : null;
      let hx, hy, hz;
      if (M3) {
        M3.root.updateMatrixWorld(!0);
        const p = M3.hand.getWorldPosition(new V());
        const q = toOld(p.x, p.z);
        hx = q.x;
        hy = p.y;
        hz = q.z;
      } else {
        hx = SP.x;
        hy = me.y + 1.1;
        hz = SP.z;
      }
      const t = NOW() / 1e3,
        mv = ps > 0.4;
      BB.x = hx + (mv ? Math.sin(yawOld(self.camYaw)) * -0.1 : 0);
      BB.z = hz;
      BB.y = mv ? PKY + BB.r + Math.abs(Math.sin(t * 7)) * (hy - PKY - 0.1) : hy;
      BB.m.position.set(BB.x + 80, BB.y, BB.z - 80);
      BB.m.rotation.x += dt * 4;
      if (Math.abs(SP.x + 80) > 9.2 || Math.abs(SP.z - 80) > 8.2) {
        BB.held = !1;
        toast(`🏀 Top sahada kaldı`);
        BB.x = CL(SP.x, BBB.x0 + 0.3, BBB.x1 - 0.3);
        BB.z = CL(SP.z, BBB.z0 + 0.3, BBB.z1 - 0.3);
        BB.vx = BB.vz = 0;
        ballSend(`b`, { h: `` });
      }
    } else if (BB.remoteHold) {
      // v219: topu başka oyuncu sürüyor — onun elinde göster
      const f = ctx.figOf(BB.remoteHold);
      const fo = f ? toOld(f.x, f.z) : null;
      if (!f || Math.abs(fo.x + 80) > 10 || Math.abs(fo.z - 80) > 9) BB.remoteHold = null;
      else {
        const t = NOW() / 1e3;
        BB.x = fo.x;
        BB.z = fo.z;
        BB.y = PKY + BB.r + Math.abs(Math.sin(t * 7)) * 0.9;
        BB.m.position.set(BB.x + 80, BB.y, BB.z - 80);
      }
    } else if (BB.fly) {
      const F = BB.fly;
      F.t += dt;
      const k = Math.min(1, F.t / F.T);
      BB.x = F.x0 + (F.x1 - F.x0) * k;
      BB.z = F.z0 + (F.z1 - F.z0) * k;
      BB.y = F.y0 + (F.y1 - F.y0) * k + F.apex * 4 * k * (1 - k);
      BB.m.position.set(BB.x + 80, BB.y, BB.z - 80);
      BB.m.rotation.z -= dt * 8;
      if (k >= 1) {
        BB.fly = null;
        if (F.make) {
          BB.vx = 0;
          BB.vz = 0;
          BB.vy = -2;
          toast(F.pts === 4 ? `🏀 SMAÇ! +2` : F.pts === 3 ? `🏀 ÜÇLÜK! +3` : `🏀 Basket! +2`);
          if (F.pts === 4) BB.vy = -4.5; // smaç: top çemberden hızla aşağı
          thud(0.2);
        } else {
          const a = F.ra ?? Math.random() * Math.PI * 2; // v219: dönüş yönü şutu atanla aynı
          BB.vx = Math.cos(a) * 2.5;
          BB.vz = Math.sin(a) * 2.5;
          BB.vy = 2.4;
          if (F.pts === 0) {
            // v223: ıska — top ileri gitmeye devam eder
            BB.vx = Math.cos(a) * 3.2;
            BB.vz = Math.sin(a) * 3.2;
            BB.vy = 0.5;
            toast(`🏀 Iska!`);
          } else toast(`🏀 Çemberden döndü!`);
        }
      }
    } else ballPhys(BB, BBB, dt);
  };
  // v223: ŞUT BAKTIĞIN YÖNE — pota tam karşındaysa girer (mesafeye göre küçük şans payı), biraz kaçıksa çemberden
  // döner, pota hiç karşında değilse top baktığın yöne gider (ıska). Potanın dibinde (1,7 m) SMAÇ.
  // Zıplama artık tek sıçrayış (eskiden 3,2 sn süren "zıpla" emote'u 3-4 kez zıplatıyordu).
  const HOOPS = [
    [-80 - HOOP_X, 80],
    [-80 + HOOP_X, 80],
  ];
  const JP = { t: -1, T: 0.6, H: 0.4, dunk: !1 };
  const hop = (H, T, dunk = !1) => {
    JP.t = 0;
    JP.T = T;
    JP.H = H;
    JP.dunk = dunk;
  };
  const hopLift = () => (JP.t >= 0 ? 4 * JP.H * (JP.t / JP.T) * (1 - JP.t / JP.T) : 0);
  const bbFly = (F) => {
    BB.held = !1;
    BB.fly = F;
    BB.cd = 0.6;
    BB.flyBy = ctx.uid;
    ballSend(`b`, { h: ``, fl: [F.T, F.x0, F.y0, F.z0, F.x1, F.z1, F.y1, F.apex, F.make ? 1 : 0, F.pts, F.ra].map((v) => Math.round(v * 1000) / 1000).join(`,`) });
  };
  const bbShoot = () => {
    const SP = toOld(self.x, self.z); // v239: eski çerçeve
    if (!BB.held || JP.t >= 0) return;
    const ay = yawOld(self.camYaw) + Math.PI, // kameranın baktığı yön (eski çerçevede)
      fx = Math.sin(ay),
      fz = Math.cos(ay);
    try {
      me.faceYaw?.(ay + AK.ry); // avatar da şut yönüne döner (dünya yönü)
    } catch {}
    let best = null;
    for (const h of HOOPS) {
      const dx = h[0] - SP.x,
        dz = h[1] - SP.z,
        d = Math.hypot(dx, dz),
        err = Math.abs(WR(Math.atan2(dx, dz) - ay));
      if (!best || err < best.err) best = { h, d, err };
    }
    const hp = best.h,
      d = best.d,
      err = best.err,
      rimY = PKY + 3.05;
    // SMAÇ: potanın dibinde ve yüzün potaya dönükse
    if (d < 1.7 && err < 1.1) {
      hop(1.0, 0.72, !0);
      bbFly({ t: 0, T: 0.42, x0: BB.x, y0: BB.y, z0: BB.z, x1: hp[0], z1: hp[1], y1: rimY + 0.02, apex: 0.5, make: !0, pts: 4, ra: 0 });
      thud(0.3);
      return;
    }
    hop(0.38, 0.55);
    const tolIn = 0.05 + 0.32 / Math.max(1, d), // tam isabet açısı (yakında daha geniş)
      pr = CL(1.04 - d * 0.05, 0.3, 0.96);
    let F;
    if (err <= tolIn * 2.2) {
      const make = err <= tolIn && Math.random() < pr,
        off = make ? 0 : 0.42 + Math.random() * 0.22,
        oa = Math.random() * Math.PI * 2;
      F = { x1: hp[0] + Math.cos(oa) * off, z1: hp[1] + Math.sin(oa) * off, y1: rimY + (make ? 0.02 : 0.12), make, pts: d > 6.6 ? 3 : 2, L: d, ra: Math.random() * Math.PI * 2 };
    } else {
      // ıska: top baktığım yöne gider, sahada kalır
      const L = CL(d, 3, 8);
      F = {
        x1: CL(SP.x + fx * L, BBB.x0 + 0.4, BBB.x1 - 0.4),
        z1: CL(SP.z + fz * L, BBB.z0 + 0.4, BBB.z1 - 0.4),
        y1: PKY + 1.1,
        make: !1,
        pts: 0,
        L,
        ra: Math.atan2(fz, fx),
      };
    }
    bbFly({ t: 0, T: 0.55 + F.L * 0.07, x0: BB.x, y0: BB.y + 0.25, z0: BB.z, x1: F.x1, z1: F.z1, y1: F.y1, apex: 1.4 + F.L * 0.12, make: F.make, pts: F.pts, ra: F.ra });
  };
  // v221: basket maçı — topu tutanın elinden al, şut çekene zıpla (blok). Sadece topun RTDB kaydı
  // (city/ball/b) yazılır; Firestore'a hiçbir şey gitmez. Başarı bu cihazda zarla belirlenir.
  const BB_STEAL_R = 1.45;
  const bbHolderFig = () => (BB.remoteHold ? ctx.figOf(BB.remoteHold) : null);
  const bbSteal = () => {
    const SP = toOld(self.x, self.z); // v239: eski çerçeve
    const f = bbHolderFig();
    if (!f || BB.cd > 0) return;
    const fo = toOld(f.x, f.z);
    if (Math.hypot(fo.x - SP.x, fo.z - SP.z) > BB_STEAL_R + 0.3) return;
    BB.cd = 1.2;
    if (Math.random() < 0.45) {
      BB.remoteHold = null;
      BB.fly = null;
      BB.held = !0;
      BB.vx = BB.vz = BB.vy = 0;
      ballSend(`b`, { h: ctx.uid });
      toast(`🏀 Topu kaptın!`);
      thud(0.12);
    } else toast(`🏀 Kaçırdın!`);
  };
  const bbJump = () => {
    const SP = toOld(self.x, self.z); // v239: eski çerçeve
    if (BB.cd > 0) return;
    BB.cd = 0.9;
    if (JP.t < 0) hop(0.55, 0.6); // v223: tek sıçrayış
    const F = BB.fly;
    if (!F || BB.flyBy === ctx.uid) return;
    // top henüz yükselirken ve elimin yetişeceği yerdeyse blok
    const d = Math.hypot(BB.x - SP.x, BB.z - SP.z);
    const reach = me.y + 3.1;
    if (F.t < F.T * 0.55 && d < 1.6 && BB.y < reach) {
      const a = Math.atan2(BB.z - SP.z, BB.x - SP.x);
      BB.fly = null;
      BB.flyBy = null;
      BB.vx = Math.cos(a) * 3.2;
      BB.vz = Math.sin(a) * 3.2;
      BB.vy = 2.6;
      ballSend(`b`, { h: `` });
      toast(`🖐️ BLOK!`);
      thud(0.25);
    }
  };
  /* ---------- skateboard ---------- */
  const SK = {
    rent: !1,
    on: !1,
    sp: 0,
    yaw: 0,
    y: 0,
    air: !1,
    vy: 0,
    spin: 0,
    flip: 0,
    ayaw: 0,
    qp: !1,
    pvy: 0,
    pt: 0,
    lastJ: !1,
    lastE: !1,
    score: 0,
    camT: 0,
  };
  const board = (() => {
    const g = makeSkateBoard();
    g.visible = !1;
    scene.add(g);
    return g;
  })();
  // v221: KAYKAY MOTOR GİBİ — "her yerde bin" düğmesi yok. Arabalarım › Motor sekmesinden getirilir (yanına
  // konur), yanına gidince "🛹 Kaykaya bin". İnince / düşünce kaykay olduğu yerde durur, bizi bekler.
  const parked = board.clone();
  parked.visible = !1;
  scene.add(parked);
  const PK = { on: !1, x: 0, z: 0, y: 0, yaw: 0 };
  const skPark = (x, z, yaw) => {
    let p = { x, z };
    if (!canStand(x, z)) p = freeNear ? freeNear(x, z) || p : p;
    PK.on = !0;
    PK.x = p.x;
    PK.z = p.z;
    PK.y = gH(p.x, p.z);
    PK.yaw = yaw || 0;
    parked.position.set(PK.x, PK.y + 0.01, PK.z);
    parked.rotation.set(0, PK.yaw, 0);
    parked.visible = !0;
  };
  const skUnpark = () => {
    PK.on = !1;
    parked.visible = !1;
  };
  const skSummon = () => {
    if (!skHas()) return !1;
    if (SK.on) return !0;
    const a = self.camYaw + Math.PI;
    skPark(self.x + Math.sin(a) * 1.1, self.z + Math.cos(a) * 1.1, a);
    toast(`🛹 Kaykayın yanında — binmek için yanına git`);
    return !0;
  };
  const skLegs = () => {
    try {
      me.m3 &&
        me.m3.legs.forEach((l) => {
          l.hip.rotation.z = 0;
        });
    } catch {}
  };
  // v223: takla / dönüş sonrası kalan açılar sıfırlanır (yeniden binince kaykay yan / ters duruyordu)
  const skClean = () => {
    SK.air = !1;
    SK.qp = !1;
    SK.flip = 0;
    SK.spin = 0;
    SK.vy = 0;
    SK.pvy = 0;
    SK.pushing = !1;
    SK.lastJ = !0;
    SK.lastE = !0;
  };
  const skBail = (why) => {
    SK.on = !1;
    skLegs();
    // v223: kaykay havadaysa göründüğü yönde (dönüş dahil) yere konur
    const fy = WR(SK.air ? SK.ayaw + SK.spin : SK.yaw),
      my = SK.air ? SK.ayaw : SK.yaw;
    board.visible = !1;
    RF.vx = Math.sin(my) * SK.sp * 0.6;
    RF.vz = Math.cos(my) * SK.sp * 0.6;
    const dir = SK.sp < 0 ? -1 : 1;
    skPark(self.x + Math.sin(my) * 1.4 * dir, self.z + Math.cos(my) * 1.4 * dir, fy); // v221: kaykay düştüğün yerin biraz ilerisinde bekler
    skClean();
    SK.yaw = fy;
    SK.sp = 0;
    startFall(1.5, !0);
    toast(why || `🛹 Düştün! Kaykay ileride bekliyor`);
  };
  // v219: kaykay sahibi mi / kiralık süresi var mı (CityScreen kullanıcı belgesinden verir)
  const skHas = () => Boolean(ctx.skate?.()?.owned) || (ctx.skate?.()?.until || 0) > NET.now();
  const skRentTick = () => {
    if (!SK.on) return;
    const st = ctx.skate?.() || {};
    if (st.owned || SK.busy) return;
    // binili kiralıkta süre bitmek üzere → bir dakika daha (bisiklet gibi)
    if ((st.until || 0) - NET.now() < 8000) {
      SK.busy = !0;
      ctx
        .cityAction({ op: `skateRent` })
        .then((r) => r?.until && ctx.setSkateRent(r.until, r.now))
        .catch(() => {
          skDismount();
          toast(`🛹 Kiralık süre bitti`);
        })
        .finally(() => (SK.busy = !1));
    }
  };
  const skMount = () => {
    if (!skHas() || SK.on || HX.on || GX.on || ctx.driving() || self.ride || self.seat || RF.fall || RF.down) return;
    SK.on = !0;
    SK.sp = 0;
    skClean();
    SK.y = gH(self.x, self.z);
    SK.yaw = Math.atan2(PVX || Math.sin(self.camYaw + Math.PI), PVZ || Math.cos(self.camYaw + Math.PI));
    if (PK.on) {
      // v221: bekleyen kaykayın üstüne çık, onun yönünde
      self.x = PK.x;
      self.z = PK.z;
      SK.yaw = WR(PK.yaw);
      SK.y = gH(self.x, self.z);
    }
    SK.ayaw = SK.yaw;
    board.rotation.set(0, SK.yaw, 0);
    skUnpark();
    self.target = null;
    self.path = null;
    board.visible = !0;
    // v221: binince çıkan nasıl sürülür yazısı kaldırıldı
  };
  const skDismount = () => {
    if (!SK.on || SK.air) return;
    SK.on = !1;
    skLegs();
    skClean();
    board.visible = !1;
    me.y = gH(self.x, self.z);
    const a = SK.yaw + Math.PI / 2;
    skPark(self.x + Math.sin(a) * 0.55, self.z + Math.cos(a) * 0.55, SK.yaw); // v221: kaykay yanımda kalır
  };
  const skStep = (dt) => {
    const k = keys,
      jy = TC.jy || 0,
      // v223: joystick (itiş gücü joystick'e göre) + klavye
      fwd = Math.max(k.KeyW || k.ArrowUp ? 1 : 0, CL(jy, 0, 1)),
      brk = Math.max(k.KeyS || k.ArrowDown ? 1 : 0, CL(-jy, 0, 1)),
      turn = CL((k.KeyA || k.ArrowLeft ? 1 : 0) - (k.KeyD || k.ArrowRight ? 1 : 0) - (TC.jx || 0), -1, 1),
      jump = !!(k.Space || TC.u),
      flipK = !!(k.KeyE || TC.d);
    SK.pushing = !1;
    if (!SK.air) {
      SK.yaw += turn * 2.4 * dt * (0.55 + Math.min(1, Math.abs(SK.sp) / 7) * 0.45);
      if (fwd > 0.05) {
        if (SK.sp < 0) SK.sp = Math.min(0, SK.sp + 9 * fwd * dt);
        else {
          SK.sp += (SK.sp < 4 ? 7 : SK.sp < 9 ? 4 : 1.6) * fwd * dt;
          SK.pushing = SK.sp < 10.5;
          SK.pt += dt;
        }
      }
      if (brk > 0.05) {
        // v223: ileri giderken fren; durunca yavaşça GERİ gider (en çok ~2,6 m/s)
        if (SK.sp > 0.05) SK.sp = Math.max(0, SK.sp - 9 * brk * dt);
        else if (SK.sp > -2.6 * brk) {
          SK.sp = Math.max(-2.6 * brk, SK.sp - 2.4 * brk * dt);
          SK.pushing = !0;
          SK.pt += dt * 0.7;
        }
      }
      // sürtünme (iki yönde de sıfıra doğru)
      if (!(fwd > 0.05) && !(brk > 0.05)) SK.sp = SK.sp > 0 ? Math.max(0, SK.sp - 0.55 * dt) : Math.min(0, SK.sp + 0.55 * dt);
      const dx = Math.sin(SK.yaw),
        dz = Math.cos(SK.yaw),
        h0 = gH(self.x, self.z),
        hf = gH(self.x + dx * 0.35, self.z + dz * 0.35),
        sl = (hf - h0) / 0.35;
      SK.sp -= 9.8 * CL(sl, -2, 2) * dt * 0.9;
      SK.sp = CL(SK.sp, -6, 13); // v223: geri (fakie) gidiş — yokuşta biraz daha hızlı olabilir
      const nx = self.x + dx * SK.sp * dt,
        nz = self.z + dz * SK.sp * dt,
        edge = pkH(self.x, self.z) != null && h0 > PKY + 0.3 && pkH(nx, nz) == null;
      if (!edge && canStand(nx, nz)) {
        self.x = nx;
        self.z = nz;
      } else if (edge) {
        SK.sp = 0;
      } else {
        if (Math.abs(SK.sp) > 10.5) {
          // v223: sadece çok hızlıyken düşülür (eskiden 7,5 m/s)
          skBail(`🛹 Duvara çarptın!`);
          return;
        }
        SK.sp *= 0.25;
        thud(0.2);
      }
      const h = gH(self.x, self.z),
        vg = (h - SK.y) / Math.max(dt, 1e-3);
      // v239: rampa yönü parkın eski çerçevesinde (park döndürülmüş olabilir)
      const so = toOld(self.x, self.z),
        lz = so.z - 80,
        lx = so.x + 80,
        dzo = Math.cos(yawOld(SK.yaw)),
        up = lx >= 11 && lx <= 29 ? (lz <= -7 && lz >= -9.9 ? -1 : lz >= 7 && lz <= 9.9 ? 1 : 0) : 0;
      if (up && h > PKY + 1.42 && dzo * up > 0.55 && SK.sp > 2.2) {
        SK.air = !0;
        SK.qp = !0;
        SK.vy = Math.min(SK.sp * 1.1, 12.5);
        SK.ayaw = SK.yaw;
        SK.spin = 0;
        SK.flip = 0;
        SK.y = h;
        {
          const np = toNew(so.x, 80 + up * 9.55); // rampanın üst kenarı (eski çerçeve → dünya)
          self.x = np.x;
          self.z = np.z;
        }
      } else if (h < SK.y - 0.12 && SK.pvy > 1.2) {
        SK.air = !0;
        SK.qp = !1;
        SK.vy = SK.pvy * 0.9;
        SK.ayaw = SK.yaw;
        SK.spin = 0;
        SK.flip = 0;
      } else {
        SK.y = h;
        SK.pvy = SK.pvy * 0.5 + vg * 0.5;
      }
      if (jump && !SK.lastJ && !SK.air) {
        SK.air = !0;
        SK.qp = !1;
        SK.vy = 5.2;
        SK.ayaw = SK.yaw;
        SK.spin = 0;
        SK.flip = 0;
        thud(0.1);
      }
    } else {
      SK.vy -= 19 * dt;
      SK.y += SK.vy * dt;
      SK.spin += turn * 7.5 * dt;
      if (flipK && !SK.lastE && SK.flip === 0) SK.flip = 1e-3;
      if (SK.flip > 0) SK.flip = Math.min(Math.PI * 2, SK.flip + dt * 15);
      if (!SK.qp) {
        const dx = Math.sin(SK.ayaw),
          dz = Math.cos(SK.ayaw),
          nx = self.x + dx * SK.sp * dt,
          nz = self.z + dz * SK.sp * dt;
        if (canStand(nx, nz) || pkH(nx, nz) != null) {
          self.x = nx;
          self.z = nz;
        } else SK.sp *= 0.3;
      }
      const h = gH(self.x, self.z);
      if (SK.y <= h && SK.vy < 0) {
        const spin = SK.spin,
          r = Math.round(spin / Math.PI) * Math.PI,
          dev = Math.abs(spin - r),
          // v223: düşme riski azaldı — 60°'ye kadar yamuk iniş düzeltilir, yarıdan fazla dönen flip sayılır,
          // yüksekten düşme sınırı daha geniş (eskiden 37° / %85 / 13 m/s)
          badFlip = SK.flip > 0 && SK.flip < Math.PI * 1.1;
        if (dev > 1.05 || badFlip || SK.vy < -16) {
          SK.y = h;
          skBail(SK.vy < -16 ? `🛹 Çok yüksekten indin!` : `🛹 Yamuk indin, düştün!`);
          return;
        }
        const deg = Math.round((Math.abs(r) * 180) / Math.PI),
          name =
            [SK.flip > 0 ? `Kickflip` : ``, deg ? `${deg}` : ``, SK.qp && !deg && !SK.flip ? `Air` : ``].filter(Boolean).join(` `) ||
            (SK.y - h < 0.01 && !SK.qp ? `Ollie` : `Ollie`),
          pts = 10 + deg / 2 + (SK.flip ? 40 : 0) + (SK.qp ? 20 : 0);
        SK.score += pts;
        if (deg || SK.flip || SK.qp) toast(`🛹 ${name}! +${Math.round(pts)} · Skor ${Math.round(SK.score)}`);
        SK.yaw = SK.ayaw + r + (SK.qp ? Math.PI : 0);
        if (SK.qp) SK.sp = Math.min(Math.abs(SK.vy) * 0.85, 12);
        SK.air = !1;
        SK.qp = !1;
        SK.y = h;
        SK.flip = 0;
        SK.spin = 0;
        SK.pvy = 0;
        thud(0.12);
      }
    }
    SK.lastJ = jump;
    SK.lastE = flipK;
    me.x = self.x;
    me.z = self.z;
    me.y = SK.y + 0.1;
    me.moving = !1;
    me.sitting = !1;
    const vyaw = SK.air ? SK.ayaw + SK.spin + (SK.qp ? 0 : 0) : SK.yaw;
    board.position.set(self.x, SK.y + 0.01, self.z);
    board.rotation.set(0, vyaw, 0);
    board.rotateZ(SK.flip);
    if (Math.abs(WR(self.camYaw - (SK.lcy ?? self.camYaw))) > 1e-4) SK.ot = NOW();
    if (!SK.air && SK.sp > 1 && NOW() - (SK.ot || 0) > 1800) {
      const want = SK.yaw + Math.PI,
        dd = WR(want - self.camYaw);
      self.camYaw += dd * Math.min(1, dt * 2.2);
    }
    SK.lcy = self.camYaw;
    ctx.setEye(1.55 + me.y);
    return !0;
  };
  const skPost = () => {
    if (!SK.on) return;
    const M3 = me.m3 && me.m3.root.visible ? me.m3 : null;
    if (!M3) return;
    const r = M3.root,
      vyaw = SK.air ? SK.ayaw + SK.spin : SK.yaw,
      t = NOW() / 1e3;
    if (SK.pushing && !SK.air) {
      r.rotation.set(0, vyaw, 0);
      const ph = SK.pt * 7;
      M3.legs.forEach((l, i) => {
        if (i === 1) {
          l.hip.rotation.x = Math.sin(ph) * 0.75 - 0.1;
          l.knee.rotation.x = Math.max(0, Math.cos(ph)) * 0.6;
        } else {
          l.hip.rotation.x = -0.15;
          l.knee.rotation.x = 0.25;
        }
      });
      M3.arms.forEach((a) => {
        a.sh.rotation.x = Math.sin(ph + (a.sx > 0 ? 0 : Math.PI)) * 0.35;
      });
    } else {
      r.rotation.set(0, vyaw - Math.PI / 2, 0);
      M3.legs.forEach((l, i) => {
        l.hip.rotation.x = -0.35;
        l.knee.rotation.x = 0.7;
        l.hip.rotation.z = (i ? 1 : -1) * 0.28;
      });
      M3.arms.forEach((a) => {
        a.sh.rotation.z = a.sx * 1.05 + Math.sin(t * 2 + a.sx) * 0.08;
        a.sh.rotation.x = 0;
        a.el.rotation.x = -0.2;
      });
      r.position.y -= 0.12;
      if (SK.air) r.position.y += 0.1;
    }
  };
  /* ---------- v225: ADMİN ARAÇLARI — JETPACK + UÇAN KAYKAY ---------- */
  // Şimdilik sadece adminde: Arabalarım › Motor sekmesinde görünür (CityScreen, isAdminUid). Mağazaya
  // eklenince sahiplik kontrolü sunucuda yapılacak; burada sadece ctx.admin() bakılıyor.
  //   jetpack : sırtta, YÜKSEL ile kalkış, ALÇAL ile iniş, joystick ile ileri / geri / dön (helikopter gibi).
  //             Yakıt %100 → havada ~35 sn tam itiş (süzülürken yarısı), yerde ~6 sn'de dolar. Bitince düşülür.
  //   uçan kaykay: yerden 45 cm yukarıda süzülür, suyun üstünden geçer. Joystick (kaykay gibi), ZIPLA, TURBO.
  //   Telefon öncelikli: ekranda sadece joystick + düğmeler (ekranda hiçbir yerde klavye tuşu adı yazmaz);
  //   bilgisayarda aynı işler klavyeyle de yapılır.
  // Konum kaydında k: 2 (jetpack) / 3 (uçan kaykay) + y — başkaları da görür.
  const jetPlace = (g, m3, x, y, z, yaw, lean, thrust, t) => jetPlaceIn(g, m3, scene, x, y, z, yaw, lean, thrust, t);
  const HOV_H = 1.1; // v225: uçan kaykay yerden bu kadar yukarıda süzülür
  const jetM = makeJetpack();
  scene.add(jetM);
  const hovM = makeHoverboard();
  scene.add(hovM);
  scene.add(hovM.userData.glow);
  // zemin: park rampaları / sahne / spor salonu 2. kat / çatılar / su yüzeyi
  // tol: yerdeyken çatıdaki küçük basamaklar (0,6 m) da zemin sayılır
  const gxFloor = (x, z, y, tol = 0.05) => {
    let f = gH(x, z),
      roof = null,
      water = !1,
      unk = !1;
    const zr = zG(x, z, y + tol);
    if (zr != null && zr <= y + tol && zr > f) f = zr;
    const r = roofAt(x, z, y + tol, 0.05);
    if (r && r.top > f) {
      f = r.top;
      roof = r;
    }
    // v228: alçak engellerin (araba, bank, çit…) üstü de zemin — üstünden geçerken içine gömülmesin, üstüne konulsun
    if (!roof && obstTop) {
      try {
        const ot = obstTop(x, z, 0.2);
        if (ot < Infinity && ot > f && ot <= y + tol) f = ot;
        else if (ot === Infinity) {
          // v229: boyu bilinmeyen yapı (durak, büfe, iskele…): görünen üstü
          const ut = unkTop(x, z, f);
          if (ut != null) {
            if (ut > f && ut <= y + tol) f = ut;
            if (ut <= y + tol) unk = !0;
          }
        }
      } catch {}
    }
    // çatı listesinde olmayan bina / yapı: engel kutusunun üstü (jetpack'le üstüne konulur)
    if (!roof && !unk && blockedAt(x, z)) {
      try {
        RRC.set(RO0.set(x, y + tol + 0.01, z), RDN);
        RRC.far = 60;
        const h = RRC.intersectObjects(blockers, !1)[0];
        if (h && h.point.y > f + 0.3) {
          f = h.point.y;
          roof = { top: f, pseudo: !0 };
        }
      } catch {}
    }
    try {
      const wl = W.waterLevel(x, z, f, W.modeAt(x, z));
      if (wl != null && wl > f + 0.05) {
        f = wl;
        water = !0;
        roof = null;
      }
    } catch {}
    return { f, roof, water };
  };
  const gxOff = (why) => {
    if (!GX.on) return !1;
    if (GX.kind === `jet` && GX.roof?.pseudo && why !== ` `) {
      toast(`⚠️ Burada çıkarılamaz — çatıya ya da yere in`);
      return !1;
    }
    const was = GX.kind;
    GX.on = !1;
    GX.air = !1;
    GX.kind = null;
    jetM.visible = !1;
    hovM.visible = !1;
    hovM.userData.glow.visible = !1;
    skLegs();
    try {
      me.m3?.root && (me.m3.root.rotation.x = 0);
    } catch {}
    const F = gxFloor(self.x, self.z, me.y, 0.6);
    me.y = F.f;
    RF.roof = F.roof && !F.roof.pseudo ? F.roof : null; // çatıdaysak çatıda yürümeye devam
    if (!F.roof && !canStand(self.x, self.z)) {
      const p = freeNear?.(self.x, self.z);
      if (p) {
        self.x = p.x;
        self.z = p.z;
      }
    }
    me.x = self.x;
    me.z = self.z;
    ctx.setEye(1.55 + me.y);
    ctx.snap();
    toast(why || (was === `jet` ? `🎒 Jetpack çıkarıldı` : `🛸 Uçan kaykaydan indin`));
    ui();
    return !0;
  };
  const gxOn = (kind) => {
    if (!(ctx.gadgetOwned ? ctx.gadgetOwned(kind) : ctx.admin?.())) {
      toast(`🚀 Teknoloji Üssü'nden alınır`); // v228: isimsiz dağın tepesindeki kule
      return !1;
    }
    if (GX.on && GX.kind === kind) return gxOff(), !0; // tekrar seçince çıkar
    if (GX.on) gxOff(` `);
    if (SK.on) skDismount();
    if (HX.on || PAX.on || ctx.driving() || self.ride || self.seat || RF.fall || RF.down || ctx.venue()) {
      toast(`⚠️ Şu an olmaz — önce in / dışarı çık`);
      return !1;
    }
    GX.on = !0;
    GX.kind = kind;
    GX.air = !1;
    GX.vx = GX.vz = GX.vy = 0;
    GX.sp = 0;
    GX.roll = 0;
    GX.lean = 0;
    GX.thr = 0;
    GX.fuel = 1;
    GX.empty = !1;
    GX.lastJ = !0;
    GX.trick = null; // v229
    GX.land = 0;
    GX.pitch = 0;
    GX.jroll = 0;
    GX.jland = 0;
    GX.boost = 0;
    GX.yaw = WR(self.camYaw + Math.PI);
    RF.roof = null;
    self.target = null;
    self.path = null;
    ring.visible = !1;
    const fl = gxFloor(self.x, self.z, me.y);
    GX.roof = fl.roof;
    GX.y = kind === `hover` ? fl.f + HOV_H : fl.f;
    jetM.visible = kind === `jet`;
    hovM.visible = kind === `hover`;
    toast(kind === `jet` ? `🎒 Jetpack takıldı — ⤒ YÜKSEL düğmesiyle kalk` : `🛸 Uçan kaykay hazır — iyi sürüşler`);
    ui();
    return !0;
  };
  const camFollow = (dt, yaw, moving) => {
    if (Math.abs(WR(self.camYaw - (GX.lcy ?? self.camYaw))) > 1e-4) GX.ot = NOW();
    if (moving && NOW() - (GX.ot || 0) > 1800) self.camYaw += WR(yaw + Math.PI - self.camYaw) * Math.min(1, dt * 2.2);
    GX.lcy = self.camYaw;
  };
  // v229: boyu bilinmeyen engel hücresinin üst yüzeyi (0,5 m'lik ızgarada önbellek) — null: yüzey yok, undefined: yoklanamadı
  const UNK = new Map();
  let unkBudget = 0,
    unkFrame = -1;
  const unkTop = (x, z, gy) => {
    const key = Math.round(x * 2) * 100003 + Math.round(z * 2);
    if (UNK.has(key)) return UNK.get(key);
    if (!surfProbe) return undefined;
    // bölge haritası hazırsa yoklama O(1) (bütçe yok); hazır değilse karede en çok 1 bölge kurulur (≈20 ms)
    if (!(surfReady && surfReady(x, z))) {
      const f = Math.floor(NOW() / 16);
      if (f !== unkFrame) {
        unkFrame = f;
        unkBudget = 1;
      }
      if (unkBudget <= 0 && !GX.nb) return undefined;
      unkBudget--;
    }
    let y = null;
    try {
      y = surfProbe(Math.round(x * 2) / 2, Math.round(z * 2) / 2, gy + 40, gy + 0.05, !1, !!GX.nb);
    } catch {
      return undefined;
    }
    if (y === undefined) return undefined;
    if (UNK.size > 6000) UNK.clear();
    UNK.set(key, y);
    return y;
  };
  // v229: uçarken çevredeki (3×3 × 32 m) bölgelerin yükseklik haritası önceden kurulur — karede en çok bir bölge
  // (bölge sınırında "görünmez duvar" anı olmasın)
  let warmF = -1e9;
  const gxWarm = () => {
    if (!surfProbe || !surfReady) return;
    const f = NOW();
    if (f - warmF < 150) return; // en çok ~7 bölge / sn (telefonda kare düşmesin)
    warmF = f;
    for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const x = self.x + dx * 32,
        z = self.z + dz * 32;
      if (surfReady(x, z)) continue;
      try {
        surfProbe(x, z, 1e4, -1e4, !1, !0);
      } catch {}
      return;
    }
  };
  // v228 — jetpack / uçan kaykay çarpışması: yükseklik bilen. feet: ayağın (kaykayın altının) yüksekliği.
  // Engel ancak üstü ayağın step kadar üstündeyse durdurur (arabanın, bankın, çitin üstünden atlanır;
  // binanın / mekânın görünen çatısında gezilir). Boyu bilinmeyen engel yerden 10 m'ye kadar duvar.
  const gxFree = (x, z, feet, step = 0.35) => {
    const zw = zW(x, z, feet);
    if (zw != null) return zw;
    let over = !1;
    for (const r of roofs()) {
      if (Math.abs(x - r.cx) > r.R + 0.3 || Math.abs(z - r.cz) > r.R + 0.3 || !inR(r, x, z, -0.25)) continue;
      if (r.y0 > feet + step) continue; // altından geçilen kütle (dükkân oyuğunun üstü)
      if (surfAt(r, x, z) > feet + step) return !1;
      over = !0;
    }
    if (over) return !0; // binanın üstündeyiz: ızgaradaki bina hücresi engel değil
    if (!obstTop) return canStand(x, z);
    let t = 0;
    try {
      t = obstTop(x, z, 0.3);
    } catch {
      return canStand(x, z);
    }
    if (t === Infinity) {
      let gy = 0;
      try {
        gy = groundY(x, z);
      } catch {}
      // v229: boyu bilinmeyen engel (otobüs durağı, inşaat iskelesi, park etmiş araba, korkuluk, büfe, pota…):
      // görünen üst yüzeyi yoklanır — üstünden uçulur / atlanır. Yoklanamazsa eskisi gibi 10 m'ye kadar duvar.
      const top = unkTop(x, z, gy);
      if (top !== undefined) return top == null ? !0 : top <= feet + step;
      return feet - gy >= 10;
    }
    return t <= feet + step;
  };
  const jetStep = (dt) => {
    gxWarm();
    dt = Math.min(dt, 0.05);
    // helikopterdeki gibi: joystick yukarı / aşağı = ileri / geri, sağ / sol = dön (kamera arkadan takip eder).
    // Sağdaki YÜKSEL / ALÇAL düğmeleri (helikopterinkiler). Bilgisayarda aynı işler klavyeyle de yapılır.
    const k = keys,
      fwd = CL((k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) + (TC.jy || 0), -1, 1),
      turn = CL((k.KeyA || k.ArrowLeft ? 1 : 0) - (k.KeyD || k.ArrowRight ? 1 : 0) - (TC.jx || 0), -1, 1),
      up = !!(k.Space || k.KeyR || TC.u),
      dn = !!(k.ShiftLeft || k.ShiftRight || k.KeyC || k.KeyV || TC.d);
    GX.yaw = WR(GX.yaw + turn * (GX.air ? 1.9 : 2.6) * dt);
    const spd = GX.air ? 12 : 4.2,
      acc = GX.air ? 2.6 : 10,
      bk = fwd < 0 ? 0.45 : 1; // geri daha yavaş
    GX.vx += (Math.sin(GX.yaw) * fwd * bk * spd - GX.vx) * Math.min(1, dt * acc);
    GX.vz += (Math.cos(GX.yaw) * fwd * bk * spd - GX.vz) * Math.min(1, dt * acc);
    // dikey
    if (!GX.air && up && GX.fuel > 0.04) {
      GX.air = !0;
      GX.vy = 3.5;
      GX.roof = null;
      dust(self.x, me.y, self.z, 1.1);
      GX.boost = 0.6; // v229: kalkış patlaması (alev büyür, hafif sarsıntı)
      SHK = Math.max(SHK, 0.18);
      thud(0.25);
    }
    let thr = 0;
    if (GX.air) {
      if (GX.fuel > 0) {
        const tv = up ? 8.5 : dn ? -9 : -1.1;
        GX.vy += (tv - GX.vy) * Math.min(1, dt * 2.6);
        GX.fuel = Math.max(0, GX.fuel - dt * (up ? 1 / 35 : 1 / 70));
        thr = up ? 1 : dn ? 0.18 : 0.5;
      } else {
        GX.vy = Math.max(GX.vy - 19 * dt, -40);
        if (!GX.empty) {
          GX.empty = !0;
          toast(`🎒 Yakıt bitti!`);
        }
      }
    } else {
      GX.vy = 0;
      GX.fuel = Math.min(1, GX.fuel + dt / 6);
      GX.empty = !1;
    }
    GX.boost = Math.max(0, (GX.boost || 0) - dt);
    if (GX.boost > 0) thr = Math.max(thr, 1 + GX.boost);
    GX.thr += (thr - GX.thr) * Math.min(1, dt * 10);
    // yatay hareket + çarpışma
    const nx = self.x + GX.vx * dt,
      nz = self.z + GX.vz * dt;
    let ok;
    // v228: yükseklik bilen çarpışma (alçak engellerin üstünden uçulur / çatıda yürünür — görünmez duvar yok)
    if (!GX.air) ok = GX.roof?.pseudo ? !0 : gxFree(nx, nz, me.y, 0.6);
    else ok = gxFree(nx, nz, me.y, 0.05);
    if (!ok && !gxFree(self.x, self.z, me.y, GX.air ? 0.05 : 0.6)) ok = !0; // v229: içinde kaldıysak çıkılabilsin
    if (ok) {
      self.x = nx;
      self.z = nz;
    } else {
      if (GX.air && Math.hypot(GX.vx, GX.vz) > 7) {
        thud(0.3);
        SHK = Math.max(SHK, 0.25);
      }
      GX.vx *= -0.15;
      GX.vz *= -0.15;
    }
    // zemin / iniş / tavan
    const F = gxFloor(self.x, self.z, me.y, GX.air ? 0.05 : 0.6);
    if (GX.air) {
      let ny = me.y + GX.vy * dt;
      const top = Math.min(F.f + 150, 290); // fotoğraf kaydı y ≤ 300
      if (ny > top) {
        ny = top;
        GX.vy = Math.min(GX.vy, 0);
      }
      if (ny <= F.f && GX.vy <= 0) {
        const hard = GX.vy < -14;
        GX.jland = Math.min(1, -GX.vy / 10); // v229: iniş yaylanması
        me.y = F.f;
        GX.air = !1;
        GX.roof = F.roof;
        if (F.water) splash(self.x, me.y + 0.6, self.z);
        else if (hard) {
          SHK = Math.max(SHK, 0.7);
          me.shakeUntil = NOW() + 350;
          dust(self.x, me.y, self.z, 1.6);
          thud(0.9);
          toast(`💥 Sert indin!`);
        } else dust(self.x, me.y, self.z, 0.5);
        GX.vy = 0;
        // yürünmeyen yere indiysek (bina içi vb.) en yakın boş yer
        if (!F.roof && !F.water && !canStand(self.x, self.z)) {
          const p = freeNear?.(self.x, self.z);
          if (p) {
            self.x = p.x;
            self.z = p.z;
            me.y = gxFloor(p.x, p.z, me.y).f;
          }
        }
      } else me.y = ny;
    } else {
      // yerde yürürken: çatıdan / sahneden kenara çıkınca süzülerek düşülür
      if (F.f < me.y - 0.6) {
        GX.air = !0;
        GX.vy = 0;
        GX.roof = null;
      } else {
        me.y += (F.f - me.y) * Math.min(1, dt * 12);
        GX.roof = F.roof;
      }
    }
    // yön, eğilme
    const sp = Math.hypot(GX.vx, GX.vz);
    const fsp = GX.vx * Math.sin(GX.yaw) + GX.vz * Math.cos(GX.yaw); // ileri hız (geri giderken arkaya eğilir)
    GX.lean += ((GX.air ? CL(fsp / 12, -0.5, 1) * 0.45 : 0) - GX.lean) * Math.min(1, dt * 5);
    // v229 — UÇUŞ HİSSİ: dönüşte yana yatma, hızlıyken süpermen duruşu, yere yaklaşınca dizler hazırlanır
    GX.jroll = (GX.jroll || 0) + ((GX.air ? -turn * (0.18 + CL(sp / 12, 0, 1) * 0.3) : 0) - (GX.jroll || 0)) * Math.min(1, dt * 4);
    GX.jfsp = fsp;
    GX.jh = GX.air ? me.y - F.f : 0;
    GX.jland = Math.max(0, (GX.jland || 0) - dt * 3);
    if (GX.air && GX.thr > 0.6 && Math.random() < dt * 14) smoke(self.x - Math.sin(GX.yaw) * 0.3, me.y + 0.5, self.z - Math.cos(GX.yaw) * 0.3, `#8a8580`);
    me.x = self.x;
    me.z = self.z;
    me.moving = !GX.air && sp > 0.4;
    me.sitting = !1;
    me.yaw = me.yawT = WR(GX.yaw); // fotoğraf / ağ da gerçek yönü görsün
    camFollow(dt, GX.yaw, sp > 1 || Math.abs(turn) > 0.1);
    ctx.setEye(1.55 + me.y);
    return !0;
  };
  const hovStep = (dt) => {
    gxWarm();
    dt = Math.min(dt, 0.05);
    GX.t = (GX.t || 0) + dt;
    const k = keys,
      jy = TC.jy || 0,
      fwd = Math.max(k.KeyW || k.ArrowUp ? 1 : 0, CL(jy, 0, 1)),
      brk = Math.max(k.KeyS || k.ArrowDown ? 1 : 0, CL(-jy, 0, 1)),
      turn = CL((k.KeyA || k.ArrowLeft ? 1 : 0) - (k.KeyD || k.ArrowRight ? 1 : 0) - (TC.jx || 0), -1, 1),
      jump = !!(k.Space || TC.u),
      boost = !!(k.ShiftLeft || k.ShiftRight || TC.d),
      vmax = boost ? 20 : 13;
    GX.yaw += turn * 2.6 * dt * (0.6 + Math.min(1, Math.abs(GX.sp) / 8) * 0.4);
    if (fwd > 0.05) GX.sp = GX.sp < 0 ? GX.sp + 12 * fwd * dt : Math.min(Math.max(vmax, GX.sp), GX.sp + (boost ? 14 : 8) * fwd * dt);
    if (brk > 0.05) GX.sp = GX.sp > 0.05 ? Math.max(0, GX.sp - 12 * brk * dt) : Math.max(-4 * brk, GX.sp - 5 * brk * dt);
    if (!(fwd > 0.05) && !(brk > 0.05)) GX.sp *= Math.exp(-dt * 0.4);
    if (GX.sp > vmax) GX.sp = Math.max(vmax, GX.sp - 6 * dt);
    const dx = Math.sin(GX.yaw),
      dz = Math.cos(GX.yaw),
      nx = self.x + dx * GX.sp * dt,
      nz = self.z + dz * GX.sp * dt;
    // v228: kaykayın altı (GX.y − 0,1) engelin üstündeyse geçer — arabanın / bankın üstünden atlanır
    // v229: bir şekilde engelin içinde kaldıysak (çatıya gömülme) serbest çıkılır, sıkışılmaz
    const stuckIn = !gxFree(self.x, self.z, GX.y - 0.1, 0.05);
    if (stuckIn || gxFree(nx, nz, GX.y - 0.1, 0.05)) {
      self.x = nx;
      self.z = nz;
    } else {
      if (Math.abs(GX.sp) > 6) {
        thud(0.35);
        SHK = Math.max(SHK, 0.25);
        toast(`🛸 Çarptın!`);
      }
      GX.sp *= -0.25;
    }
    // v229: tolerans 0,45 — salınımla kaykay çatı yüzeyinin birkaç cm altına inince çatı "yok" sayılıyor, kaykay
    // binanın içine gömülüyordu
    const F = gxFloor(self.x, self.z, GX.y - HOV_H, GX.air ? 0.05 : 0.45),
      want = F.f + HOV_H + Math.sin(GX.t * 2.4) * 0.07;
    if (!GX.air) {
      if (want < GX.y - 0.9) {
        GX.air = !0;
        GX.vy = 0;
      } else GX.y += (want - GX.y) * Math.min(1, dt * 6);
      if (jump && !GX.lastJ) {
        GX.air = !0;
        GX.vy = 8.5;
        thud(0.1);
        if (Math.abs(GX.sp) > 5) GX.trick = 0; // v229: hızlıyken zıplayınca 360° dönüş (shove-it)
      }
    }
    if (GX.air) {
      // havada daha uzun kalır; ZIPLA basılı tutulursa inerken süzülür
      GX.vy -= (jump && GX.vy < 0 ? 4 : 9) * dt;
      GX.vy = Math.max(GX.vy, jump ? -3.5 : -30);
      GX.y += GX.vy * dt;
      if (GX.y <= want && GX.vy < 0) {
        GX.land = Math.min(1, Math.max(GX.land || 0, -GX.vy / 12)); // v229: iniş yaylanması
        if (GX.vy < -11) {
          SHK = Math.max(SHK, 0.35);
          dust(self.x, F.f, self.z, 0.9);
          thud(0.4);
        }
        if (F.water) splash(self.x, F.f + 0.3, self.z);
        GX.y = want;
        GX.air = !1;
        GX.vy = 0;
      }
    }
    GX.lastJ = jump;
    GX.roll += (-turn * (0.18 + CL(Math.abs(GX.sp) / 10, 0, 1) * 0.32) - GX.roll) * Math.min(1, dt * 5); // dönerken içe yatar
    // v229 — SÜZÜLME HİSSİ: burun yükselirken kalkar / inerken eğilir, hızlanırken hafif kalkar; süzülürken
    // (ZIPLA basılı, iniyor) kollar açık, gövde rüzgâra yatık; zıplama dönüşü; inişte dizler yaylanır
    const acc = (GX.sp - (GX.psp ?? GX.sp)) / Math.max(dt, 1e-3);
    GX.psp = GX.sp;
    const pT = GX.air ? CL(GX.vy * 0.04, -0.38, 0.32) : CL(acc * 0.012, -0.08, 0.12) + Math.sin(GX.t * 1.7) * 0.025;
    GX.pitch = (GX.pitch || 0) + (pT - (GX.pitch || 0)) * Math.min(1, dt * 6);
    GX.glide = GX.air && jump && GX.vy < 0;
    if (GX.trick != null) {
      GX.trick += dt / 0.75;
      if (GX.trick >= 1 || !GX.air) GX.trick = null;
    }
    GX.land = Math.max(0, (GX.land || 0) - dt * 3.2);
    GX.floor = F.f;
    me.x = self.x;
    me.z = self.z;
    me.y = GX.y + 0.05;
    me.moving = !1;
    me.sitting = !1;
    me.yaw = me.yawT = WR(GX.yaw - Math.PI / 2); // yan duruş
    camFollow(dt, GX.yaw, !GX.air && Math.abs(GX.sp) > 1);
    ctx.setEye(1.55 + me.y);
    return !0;
  };
  const gxStep = (dt) => (GX.kind === `jet` ? jetStep(dt) : hovStep(dt));
  // görsel (motor avatarı çizdikten sonra): model yerleşimi + duruş
  const gxPost = () => {
    const t = NOW() / 1e3;
    if (GX.on && GX.kind === `jet`) jetPlace(jetM, me.m3, me.x, me.y, me.z, GX.yaw, GX.lean, GX.air ? GX.thr : 0, t);
    const tr = GX.trick != null ? GX.trick : null;
    const spin = tr == null ? 0 : (tr < 0.5 ? 2 * tr * tr : 1 - (-2 * tr + 2) ** 2 / 2) * Math.PI * 2; // yumuşak 360°
    if (GX.on && GX.kind === `hover`) hvPlace(hovM, me.x, GX.y, me.z, GX.yaw, GX.roll, GX.floor ?? GX.y - HOV_H, t, GX.pitch || 0, spin);
    if (!GX.on) return;
    const M3 = me.m3 && me.m3.root.visible ? me.m3 : null;
    if (!M3) return;
    const r = M3.root;
    r.rotation.order = `YXZ`;
    if (GX.kind === `jet`) {
      r.rotation.set(GX.lean, GX.yaw, GX.jroll || 0);
      const land = GX.jland || 0;
      if (GX.air) {
        // v229: hız (0–1), süpermen (hızlı ileri), yükseliş, iniş hazırlığı (yere yakın ve iniyor)
        const fw = CL((GX.jfsp || 0) / 12, 0, 1),
          sup = CL(((GX.jfsp || 0) - 8) / 4, 0, 1),
          climb = CL(GX.vy / 8, 0, 1),
          brace = GX.vy < -1 && (GX.jh || 99) < 3 ? CL(1 - (GX.jh || 0) / 3, 0, 1) : 0;
        r.position.y += Math.sin(t * 2.3) * 0.05 * (1 - fw); // havada asılı kalırken hafif salınım
        M3.legs.forEach((l, i) => {
          const sw = Math.sin(t * 2.2 + i * 1.7) * (0.08 + fw * 0.05);
          l.hip.rotation.x = 0.12 + sw + fw * 0.35 - brace * 0.55 - climb * 0.08;
          l.knee.rotation.x = 0.3 + fw * 0.25 + brace * 0.75 + Math.sin(t * 2.2 + i) * 0.06;
          l.hip.rotation.z = (i ? 1 : -1) * (0.04 + brace * 0.08);
        });
        M3.arms.forEach((a, i) => {
          // süpermen: bir kol ileri-yukarı, diğeri geriye; değilse kollar açık denge
          const lead = i === 0;
          a.sh.rotation.z = a.sx * (0.38 + climb * 0.25 + brace * 0.3) * (1 - sup * (lead ? 0.9 : 0.4));
          a.sh.rotation.x = -0.15 - (lead ? sup * 2.6 : -sup * 0.5) - fw * 0.2;
          a.el.rotation.x = -0.25 * (1 - sup * (lead ? 0.9 : 0)) + Math.sin(t * 3 + i) * 0.04;
        });
      } else if (land > 0) {
        M3.legs.forEach((l) => {
          l.hip.rotation.x = -land * 0.6;
          l.knee.rotation.x = land * 1.1;
        });
        r.position.y -= land * 0.22;
      }
    } else {
      // v229: gövde kaykayla birlikte burun açısına + rüzgâra yatar, zıplama dönüşünde döner
      const spd = CL(Math.abs(GX.sp) / 20, 0, 1),
        land = GX.land || 0,
        gl = GX.glide ? 1 : 0,
        tuck = tr != null ? Math.sin(tr * Math.PI) : 0,
        rise = GX.air && GX.vy > 0 ? Math.min(1, GX.vy / 8) : 0;
      r.rotation.set(GX.roll * 0.9 - spd * 0.12 - gl * 0.15, GX.yaw - Math.PI / 2 + spin, (GX.pitch || 0) * 0.85);
      const crouch = 0.6 + spd * 0.35 + land * 0.7 + tuck * 0.6 + rise * 0.25 - gl * 0.25;
      M3.legs.forEach((l, i) => {
        l.hip.rotation.x = -crouch * 0.5;
        l.knee.rotation.x = crouch;
        l.hip.rotation.z = (i ? 1 : -1) * (0.28 + gl * 0.06);
      });
      M3.arms.forEach((a) => {
        const sway = Math.sin(t * (GX.air ? 3.2 : 2) + a.sx) * (0.08 + gl * 0.1);
        a.sh.rotation.z = a.sx * (1.05 + gl * 0.4 + rise * 0.25 - tuck * 0.35) + sway;
        a.sh.rotation.x = -tuck * 0.5 + gl * 0.15;
        a.el.rotation.x = -0.2 - tuck * 0.6;
      });
      r.position.y -= 0.1 + land * 0.18 + tuck * 0.12;
    }
  };
  // başka oyuncu jetpack / uçan kaykayla (k: 2 / 3)
  const RGX = new Map();
  const remoteGadget = (id, fig, rec, show) => {
    let e = RGX.get(id);
    const kk = show ? rec?.k : 0;
    if (kk !== 2 && kk !== 3) {
      if (e) {
        e.o.visible = !1;
        if (e.o.userData.glow) e.o.userData.glow.visible = !1;
        e.sy = null;
      }
      return !1;
    }
    if (!e || e.k !== kk) {
      if (e) disposeGadget(e.o);
      const o = kk === 2 ? makeJetpack() : makeHoverboard();
      scene.add(o);
      o.userData.glow && scene.add(o.userData.glow);
      e = { k: kk, o, sy: null, py: null, vy: 0 };
      RGX.set(id, e);
    }
    const ty = Number.isFinite(rec.y) ? rec.y : fig.y || 0;
    e.sy = e.sy == null ? ty : e.sy + (ty - e.sy) * 0.18;
    fig.y = e.sy;
    fig.sitting = !1;
    const yaw = Number.isFinite(fig.yaw) ? fig.yaw : 0,
      t = NOW() / 1e3;
    e.o.visible = !0;
    let gy = 0;
    try {
      gy = groundY(fig.x, fig.z);
    } catch {}
    if (kk === 2) {
      const airK = fig.y - gy > 0.35;
      if (airK) fig.moving = !1;
      jetPlace(e.o, fig.m3, fig.x, fig.y, fig.z, yaw, 0, airK ? 0.7 : 0, t);
    } else {
      fig.moving = !1;
      hvPlace(e.o, fig.x, fig.y - 0.05, fig.z, yaw, 0, gy, t);
    }
    return !0;
  };
  const remoteGadgetGone = (id) => {
    const e = RGX.get(id);
    if (e) disposeGadget(e.o);
    RGX.delete(id);
  };
  // sağdaki düğmeler: jetpack → YÜKSEL / ALÇAL (helikopterinkiler, pr) · uçan kaykay → ZIPLA / TURBO
  const hvR = el(`div`, `nx-pad nx-pr nx-hv nx-hide`);
  mk(hvR, `u`, `🛸<br>ZIPLA`);
  mk(hvR, `d`, `⚡<br>TURBO`);
  CT.appendChild(hvR);
  const gHud = el(`div`, `nx-hud nx-ghud nx-hide`);
  gHud.style.top = `118px`;
  CT.appendChild(gHud);
  let gHudT = 0;
  const gxHud = (dt) => {
    const on = GX.on && GX.kind === `jet`;
    show(gHud, on);
    if (!on) return;
    gHudT -= dt;
    if (gHudT > 0) return;
    gHudT = 0.15;
    let gy = 0;
    try {
      gy = groundY(self.x, self.z);
    } catch {}
    const f = Math.round(GX.fuel * 100),
      col = f > 40 ? `#7dff9c` : f > 15 ? `#ffd23f` : `#ff5a5a`;
    gHud.innerHTML = `🎒 Yakıt <b style="color:${col}">%${f}</b> · İrtifa <b>${Math.max(0, me.y - gy).toFixed(0)} m</b>`;
  };
  /* ---------- action button (balls/skate) ---------- */
  const aBtn = el(`button`, `nx-b nx-board nx-act nx-hide`, ``);
  aBtn.style.bottom = `200px`;
  CT.appendChild(aBtn);
  let aAct = null;
  onTap(aBtn, () => aAct && aAct());
  const KIOSK = [-70.4, 88.6];
  const actTick = () => {
    let lbl = ``,
      fn = null;
    if (!HX.on && !RF.fall && !RF.down && !ctx.driving()) {
      const SP = toOld(self.x, self.z); // v239: aktivite parkının eski çerçevesi
      const dk = Math.hypot(SP.x - KIOSK[0], SP.z - KIOSK[1]);
      if (SK.on || GX.on) {
        // v223: 🚪 İn düğmesi sol üstte, altın miktarının altında (CityScreen, arabalardaki gibi)
      } else if (BB.held) {
        // v221: top elimdeyken / sahada top yakınımdayken basket düğmeleri kaykaydan önce gelir
        lbl = `🏀 Şut at`;
        fn = bbShoot;
      } else if (bbHolderFig() && Math.hypot(toOld(bbHolderFig().x, bbHolderFig().z).x - SP.x, toOld(bbHolderFig().x, bbHolderFig().z).z - SP.z) < BB_STEAL_R && !ctx.guest) {
        lbl = `🏀 Elinden al`;
        fn = bbSteal;
      } else if (BB.fly && BB.flyBy && BB.flyBy !== ctx.uid && BB.fly.t < BB.fly.T * 0.55 && Math.hypot(SP.x - BB.x, SP.z - BB.z) < 3 && !ctx.guest) {
        lbl = `🖐️ Zıpla`;
        fn = bbJump;
      } else if (!BB.fly && !BB.remoteHold && Math.hypot(SP.x - BB.x, SP.z - BB.z) < 1.8 && Math.abs(me.y - BB.y) < 2.5 && BB.cd <= 0) {
        lbl = `🏀 Topu al`;
        fn = () => {
          BB.held = !0;
          BB.vx = BB.vz = BB.vy = 0;
          ballSend(`b`, { h: ctx.uid });
        };
      } else if (PK.on && skHas() && !ctx.venue() && !self.ride && !self.seat && Math.hypot(self.x - PK.x, self.z - PK.z) < 1.7) {
        // v221: sadece bekleyen kaykayın yanında binilir (motor gibi)
        lbl = `🛹 Kaykaya bin`;
        fn = skMount;
      } else if (dk < 3.6 && !ctx.guest && !(PK.on && skHas())) {
        // kaykay büfesi: kirala (dakikası 100) — satın almak için yanındaki düğme (CityScreen)
        lbl = `🛹 Kaykay kirala · ${SKATE.rentPerMin} altın/dk`;
        fn = async () => {
          if (SK.busy) return;
          SK.busy = !0;
          try {
            const r = await ctx.cityAction({ op: `skateRent` });
            if (r?.until) ctx.setSkateRent(r.until, r.now);
            toast(`🛹 Kaykay kiralandı! İyi sürüşler`);
            skMount();
          } catch (err) {
            toast(`⚠️ ${err?.message || `Kiralanamadı`}`);
          }
          SK.busy = !1;
        };
      }
    }
    if (PK.on && !SK.on && !skHas()) skUnpark(); // v221: kiralık süre bitti / ömrü doldu → kaykay kalkar
    aAct = fn;
    if (aBtn.textContent !== lbl) aBtn.textContent = lbl;
    show(aBtn, !!fn);
    aBtn.classList.toggle(`nx-skx`, !!SK.on);
    joyShow(HX.on || SK.on || GX.on);
    show(skR, !!SK.on);
    show(pr, HX.on || (GX.on && GX.kind === `jet`)); // v225
    show(hvR, GX.on && GX.kind === `hover`);
  };
  const onKeyG = (ev) => {
    const t = ev.target;
    if (t && (t.tagName === `INPUT` || t.tagName === `TEXTAREA` || t.isContentEditable)) return;
    if (ev.repeat) return;
    if (ev.code === `KeyG` && aAct && /🏀|🖐️/.test(aBtn.textContent)) aAct();
    if ((SK.on || GX.on) && ev.code === `Space`) ev.preventDefault();
  };
  window.addEventListener(`keydown`, onKeyG);
  KEYH.push([`keydown`, onKeyG]);

  // helikopter düğümü (küçük, seyrek değişir): kilit, park yeri, yolcular
  HN.unsub = NET.sub(`city/heli`, (v) => {
    HN.node = v || null;
    if (HN.mine && v?.by && v.by !== ctx.uid) {
      // kilit elimden gitti (ör. bağlantı koptu, başkası aldı) → in
      HN.mine = !1;
      if (HX.on) HX.exit();
    }
    ui();
  });
  // v219: kendi konum kaydıma eklenecek alanlar (motor her tick'te çağırır)
  const presence = () => {
    if (GX.on) return { k: GX.kind === `jet` ? 2 : 3, y: Math.round(me.y * 100) / 100 }; // v225: jetpack (2) / uçan kaykay (3)
    if (SK.on) return { k: 1, y: Math.round((SK.y + 0.1) * 100) / 100 }; // v221: kaykayda (başkaları da kaykayı görsün)
    if (HX.on) return { p: `h`, rk: 1, hl: hlStr() };
    if (PAX.on) return { p: `h`, rk: PAX.seat + 1, ro: HN.node?.by || `` };
    if (HN.mine && (H.rpm > 0.02 || !H.gnd || H.wreck)) return { hl: hlStr() }; // atladım, helikopter kendi iniyor
    return null;
  };
  // başka oyuncu helikopterde → figürü koltuğa
  const remoteFig = (fig, rec) => {
    if (rec?.p !== `h`) return !1;
    const s = seatWorld(Math.max(0, Math.min(3, (Number(rec.rk) || 1) - 1)));
    fig.x = s.x;
    fig.z = s.z;
    fig.y = H.y;
    fig.seatY = s.y - 0.1;
    fig.inCar = !0;
    fig.sitting = !0;
    fig.carYaw = H.yaw;
    fig.moving = !1;
    return !0;
  };
  // v221: başka oyuncu kaykayda → altında kaykay, kayarak gider (yürüme adımı yok)
  const RSK = new Map();
  const remoteSkate = (fig, rec, show) => {
    const id = fig.id || fig;
    let b = RSK.get(id);
    if (remoteGadget(id, fig, rec, show)) {
      // v225: jetpack / uçan kaykay
      if (b) b.visible = !1;
      return !0;
    }
    if (!(show && rec?.k === 1)) {
      if (b) b.visible = !1;
      return !1;
    }
    if (!b) {
      b = board.clone();
      scene.add(b);
      RSK.set(id, b);
    }
    if (Number.isFinite(rec.y)) fig.y = rec.y;
    fig.moving = !1;
    fig.sitting = !1;
    b.visible = !0;
    b.position.set(fig.x, (fig.y || 0) - 0.09, fig.z);
    b.rotation.set(0, Number.isFinite(fig.yaw) ? fig.yaw : 0, 0);
    return !0;
  };
  const remoteSkateGone = (id) => {
    remoteGadgetGone(id); // v225
    const b = RSK.get(id);
    if (b) scene.remove(b);
    RSK.delete(id);
  };
  const dispose = () => {
    try {
      RSK.forEach((b) => scene.remove(b));
      [...RGX.keys()].forEach(remoteGadgetGone); // v225
      [jetM, hovM].forEach(disposeGadget);
      scene.remove(parked);
      RSK.clear();
      if (HN.mine) heliRelease();
      if (PAX.on) paxExit();
      HN.unsub && HN.unsub();
      BN.unsub && BN.unsub.forEach((u) => u && u());
      KEYH.forEach(([n, f]) => window.removeEventListener(n, f));
      container.querySelectorAll(`.nx-b,.nx-hud,.nx-pad,.nx-toast`).forEach((n) => n.remove());
      document.getElementById(`nx-css`)?.remove();
      [HM.root, board, FB.m, BB.m].forEach((o) => o && scene.remove(o));
      FX.forEach((f) => scene.remove(f.o));
      FX.length = 0;
      if (AC) AC.close?.();
    } catch (err) {
      console.warn(`[ekler]`, err);
    }
  };

  return {
    roofsDirty: () => {
      RO = null; // v234: yeni kurulan bölgenin çatıları bir sonraki sorguda taranır
    },
    presence,
    remoteFig,
    remoteSkate,
    remoteSkateGone,
    skateSummon: skSummon, // v221: Arabalarım › Motor › Kaykay
    dispose,
    heliBusy: () => HX.on || PAX.on,
    skate: () => ({ on: SK.on || GX.on, air: SK.on ? SK.air : GX.air }), // v225: jetpack / uçan kaykayda da 🚪 İn
    skateOff: () => (GX.on ? !GX.air && gxOff() : SK.on && !SK.air ? (skDismount(), !0) : !1), // v223: sol üstteki 🚪 İn
    gadget: (kind) => gxOn(kind), // v225: admin — 'jet' | 'hover' (Arabalarım › Motor)
    gadgetState: () => (GX.on ? { kind: GX.kind, air: GX.air, fuel: GX.fuel } : null),
    // v223: fotoğraf — kaykaydaysam kaykayın yönü (sb), avatarın gövde yönü (yw) ve duruş (sk: 2 çömelik, 1 itiyor)
    skShot: () => {
      // v225: jetpack (gx 2) / uçan kaykay (gx 3) — yön (sb) ve avatarın gerçek gövde yönü (yw); eskiden fotoğrafta
      // jetpack görünmüyor, avatar eski yönüyle (çoğu zaman ters) çıkıyordu
      if (GX.on) {
        const sb = Math.round(WR(GX.yaw) * 1000) / 1000;
        return { gx: GX.kind === `jet` ? 2 : 3, sb, yw: GX.kind === `jet` ? sb : Math.round(WR(GX.yaw - Math.PI / 2) * 1000) / 1000 };
      }
      if (!SK.on) return null;
      const sb = WR(SK.air ? SK.ayaw + SK.spin : SK.yaw),
        push = SK.pushing && !SK.air;
      return { sk: push ? 1 : 2, sb: Math.round(sb * 1000) / 1000, yw: Math.round(WR(push ? sb : sb - Math.PI / 2) * 1000) / 1000 };
    },
    // v223: fotoğraf karesinde canlı kaykaylar gizlenir (karedeki kaykaylar çekim anından çizilir)
    shotHide: () => [board, parked, ...RSK.values(), jetM, hovM, hovM.userData.glow, ...[...RGX.values()].flatMap((e) => [e.o, e.o.userData.glow].filter(Boolean))],
    // DEV (önizleme testleri): çatı / engel sorguları
    ...(import.meta.env?.DEV ? { __dbg: { roofs, roofAt, roofHit, surfAt, wallHit, gxFree, gxFloor, RF, GX, gxOn, roofMeshes } } : {}),
    g: NX_g,
    w: NX_w,
    ys: NX_ys,
    mv: NX_mv,
    cam: NX_cam,
    post: NX_post,
    after: NX_after,
    busy: NX_busy,
    noVenue: NX_noVenue,
    reset: NX_reset,
    // v231: şehir durunca (telefon, mekân / ev / karargah, arka plan) indiğim helikopterin kilidini hemen bırak
    pause: () => {
      try {
        if (HN.mine && !HX.on && !paxCount() && H.gnd && !H.auto && !H.wreck) heliRelease();
      } catch {}
    },
  };

}
