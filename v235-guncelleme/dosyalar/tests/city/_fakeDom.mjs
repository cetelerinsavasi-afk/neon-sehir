// Test yardımcısı: tarayıcı olmadan (Node'da) şehir kurucularını çalıştırmak için sahte tuval / belge.
// Çizim komutları yok sayılır; sadece yapı (konumlar, parseller, bölgeler) test edilir.
function fakeCtx(canvas) {
  const grad = { addColorStop() {} };
  const base = {
    canvas,
    measureText: (t) => ({ width: String(t ?? '').length * 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 }),
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    createConicGradient: () => grad,
    createPattern: () => ({}),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h }),
    getLineDash: () => [],
    isPointInPath: () => false,
  };
  return new Proxy(base, {
    get(t, k) {
      if (k in t) return t[k];
      return () => undefined;
    },
    set(t, k, v) {
      t[k] = v;
      return true;
    },
  });
}
export function installFakeDom() {
  if (globalThis.document?.__fake) return;
  const mk = (tag) => {
    const el = { tagName: String(tag).toUpperCase(), width: 300, height: 150, style: {}, children: [], appendChild() {}, remove() {}, addEventListener() {}, setAttribute() {} };
    el.getContext = () => (el.__ctx ||= fakeCtx(el));
    el.toDataURL = () => 'data:,';
    return el;
  };
  globalThis.document = { __fake: true, createElement: mk, createElementNS: (_, t) => mk(t), body: mk('body'), fonts: { load: async () => [], check: () => true } };
  if (!globalThis.navigator) globalThis.navigator = { userAgent: 'node' };
  if (!globalThis.window) globalThis.window = globalThis;
  if (!globalThis.Image) globalThis.Image = class { constructor() { this.width = 1; this.height = 1; } };
}
