// jsdom has no canvas 2D; procedural textures only need calls to not throw in unit tests.
const noop = () => {};
const gradient = { addColorStop: noop };
const ctx2d = new Proxy({}, {
  get(target, prop) {
    if (prop in target) return target[prop];
    if (prop === 'createLinearGradient' || prop === 'createRadialGradient' || prop === 'createConicGradient') return () => gradient;
    if (prop === 'getImageData' || prop === 'createImageData') return (x, y, w = 1, h = 1) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
    if (prop === 'measureText') return () => ({ width: 0 });
    if (prop === 'canvas') return undefined;
    return noop;
  },
  set(target, prop, value) { target[prop] = value; return true; },
});
if (typeof HTMLCanvasElement !== 'undefined') {
  HTMLCanvasElement.prototype.getContext = function getContext(kind) { return kind === '2d' ? ctx2d : null; };
}
