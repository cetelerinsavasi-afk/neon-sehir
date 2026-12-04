// Yol eğrileri: centripetal Catmull-Rom örnekleme (1 m), kapalı halka, çember, süper-elips.
export function catmull(pts, { loop = false, step = 1 } = {}) {
  const P = pts.map((p) => ({ x: p[0], z: p[1] }));
  const n = P.length;
  const get = (i) => (loop ? P[(i + n) % n] : P[Math.max(0, Math.min(n - 1, i))]);
  const out = [];
  const segs = loop ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const d = (a, b) => Math.max(1e-4, Math.hypot(b.x - a.x, b.z - a.z) ** 0.5);
    const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
    const len = Math.hypot(p2.x - p1.x, p2.z - p1.z);
    const m = Math.max(2, Math.ceil(len / (step * 0.5)));
    for (let k = 0; k < m; k++) {
      const t = t1 + ((t2 - t1) * k) / m;
      const L = (a, b, ta, tb) => ({ x: ((tb - t) * a.x + (t - ta) * b.x) / (tb - ta), z: ((tb - t) * a.z + (t - ta) * b.z) / (tb - ta) });
      const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3);
      const B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3);
      out.push(L(B1, B2, t1, t2));
    }
  }
  if (!loop) out.push({ ...P[n - 1] });
  return resample(out, step, loop);
}
export function resample(pts, step = 1, loop = false) {
  const src = loop ? [...pts, pts[0]] : pts;
  const out = [{ ...src[0] }];
  let acc = 0;
  for (let i = 1; i < src.length; i++) {
    let a = src[i - 1];
    const b = src[i];
    let seg = Math.hypot(b.x - a.x, b.z - a.z);
    while (acc + seg >= step) {
      const t = (step - acc) / seg;
      a = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
      out.push(a);
      seg = Math.hypot(b.x - a.x, b.z - a.z);
      acc = 0;
    }
    acc += seg;
  }
  if (!loop) {
    const l = src.at(-1);
    if (Math.hypot(l.x - out.at(-1).x, l.z - out.at(-1).z) > step * 0.3) out.push({ ...l });
    else out[out.length - 1] = { ...l };
  } else if (Math.hypot(out.at(-1).x - out[0].x, out.at(-1).z - out[0].z) < step * 0.5) out.pop();
  return out;
}
export function circlePts(c, step = 1) {
  const n = Math.max(16, Math.round((2 * Math.PI * c.r) / step));
  return Array.from({ length: n }, (_, i) => ({ x: c.x + Math.cos((i / n) * 2 * Math.PI) * c.r, z: c.z + Math.sin((i / n) * 2 * Math.PI) * c.r }));
}
export function superPts(c, step = 1, e = 4) {
  const raw = [];
  for (let i = 0; i < 720; i++) {
    const a = (i / 720) * 2 * Math.PI;
    const ca = Math.cos(a), sa = Math.sin(a);
    raw.push({ x: c.x + Math.sign(ca) * Math.abs(ca) ** (2 / e) * c.hw, z: c.z + Math.sign(sa) * Math.abs(sa) ** (2 / e) * c.hd });
  }
  return resample(raw, step, true);
}
// her örneğe yön + sağ normal + yay uzunluğu
export function frames(pts, loop) {
  const n = pts.length;
  let s = 0;
  return pts.map((p, i) => {
    const a = loop ? pts[(i - 1 + n) % n] : pts[Math.max(0, i - 1)];
    const b = loop ? pts[(i + 1) % n] : pts[Math.min(n - 1, i + 1)];
    let dx = b.x - a.x, dz = b.z - a.z;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    if (i > 0) s += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
    return { x: p.x, z: p.z, dx, dz, rx: -dz, rz: dx, s };
  });
}
export function roadPoints(r, step = 1) {
  if (r.circle) return { pts: frames(circlePts(r.circle, step), true), loop: true };
  if (r.superE) return { pts: frames(superPts(r.superE, step), true), loop: true };
  return { pts: frames(catmull(r.pts, { loop: !!r.loop, step }), !!r.loop), loop: !!r.loop };
}
// dönmüş dikdörtgen köşeleri (face: önü bakan yön, derece; 0 = +z)
export function lotCorners(l, pad = 0) {
  const a = (l.face * Math.PI) / 180;
  const fx = Math.sin(a), fz = Math.cos(a); // ön yön
  const rx = fz, rz = -fx; // sağ
  const hw = l.w / 2 + pad, hd = l.d / 2 + pad;
  return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([u, v]) => [l.x + rx * u + fx * v, l.z + rz * u + fz * v]);
}
