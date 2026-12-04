// Statik ağları malzemeye göre birleştir (çizim çağrısı binlerden yüzlere iner).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function collectSolids(kits) {
  const out = [];
  const v = new THREE.Vector3();
  kits.forEach((k) => {
    k.solids.forEach((s) => {
      // v4: sahibi sahneden çıkarılmış katı (kaldırılan eşya) toplanmaz — yoksa yerel konumunda görünmez engel olur
      let top = s.o;
      while (top.parent) top = top.parent;
      if (!top.isScene) return;
      s.o.updateWorldMatrix(true, false);
      const p = s.o.localToWorld(v.set(s.x, 0, s.z));
      const m = s.o.matrixWorld.elements;
      const yaw = Math.atan2(m[8], m[10]);
      out.push({ x: p.x, z: p.z, hw: s.hw, hd: s.hd, yaw, ell: Boolean(s.ell), car: Boolean(s.car), key: s.key || null, item: s.item || null });
    });
  });
  return out;
}

export function mergeStatic(root, { keep = () => false } = {}) {
  root.updateMatrixWorld(true);
  const groups = new Map();
  const victims = [];
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
    if (keep(o)) return;
    let vis = true;
    for (let p = o; p; p = p.parent) if (!p.visible) vis = false;
    if (!vis || (o.material && o.material.visible === false)) {
      victims.push(o);
      return;
    }
    if (Array.isArray(o.material)) return;
    if (o.matrixWorld.determinant() < 0) return;
    const g = o.geometry;
    if (!g?.attributes?.position) return;
    const sig = Object.keys(g.attributes).filter((a) => ['position', 'normal', 'uv', 'color'].includes(a)).sort().join(',') + (g.index ? '|i' : '|n');
    const key = o.material.uuid + '|' + sig + '|' + (o.renderOrder || 0);
    let e = groups.get(key);
    if (!e) groups.set(key, (e = { mat: o.material, list: [], cast: false, recv: false, ro: o.renderOrder || 0 }));
    e.list.push(o);
    e.cast ||= o.castShadow;
    e.recv ||= o.receiveShadow;
  });
  const out = new THREE.Group();
  out.name = 'birlesik';
  let n = 0;
  for (const e of groups.values()) {
    if (e.list.length < 2) continue;
    const geos = e.list.map((o) => {
      const g = o.geometry.clone();
      for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(a)) g.deleteAttribute(a);
      g.morphAttributes = {};
      g.clearGroups();
      g.applyMatrix4(o.matrixWorld);
      return g;
    });
    // parçalara böl (çok büyük tek ağ olmasın: 400k köşe)
    let chunk = [], cnt = 0;
    const flush = () => {
      if (!chunk.length) return;
      const mg = mergeGeometries(chunk, false);
      if (mg) {
        const m = new THREE.Mesh(mg, e.mat);
        m.castShadow = e.cast;
        m.receiveShadow = e.recv;
        m.renderOrder = e.ro;
        m.matrixAutoUpdate = false;
        out.add(m);
        n++;
      }
      chunk = [];
      cnt = 0;
    };
    geos.forEach((g) => {
      chunk.push(g);
      cnt += g.attributes.position.count;
      if (cnt > 400000) flush();
    });
    flush();
    e.list.forEach((o) => victims.push(o));
  }
  victims.forEach((o) => o.parent && o.parent.remove(o));
  root.add(out);
  return n;
}
