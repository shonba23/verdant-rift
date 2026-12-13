/**
 * Verdant Rift — Sanctuary architecture surfaces.
 *
 * Procedural canvas painters for the "Sanctuary Floor Tile" (4 m x 4 m weathered flagstones
 * with an inlaid bronze octagonal lattice) and the "Sanctuary Wall Panel" (4 m wide pilastered
 * stone panel with bronze bands, knotwork relief, a rune frieze, ivy and a carved plinth).
 *
 * Every painter returns three canvases:
 *  - color  : sRGB albedo
 *  - normal : tangent-space normal map baked from a painted height field (OpenGL / Y-up)
 *  - mask   : G = roughness, B = metalness (glTF ORM layout, used as roughnessMap + metalnessMap)
 *
 * All patterns wrap seamlessly on both axes so they tile on the 4 m ZoneBuilder grid.
 */

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Periodic value noise; px/py are the lattice periods along u/v (keep their ratio = aspect). */
function periodicNoise(px, py, seed) {
  const rand = rng(seed);
  const grid = new Float32Array(px * py);
  for (let i = 0; i < grid.length; i++) grid[i] = rand();
  return (u, v) => {
    const fx = u * px;
    const fy = v * py;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const xa = ((x0 % px) + px) % px;
    const xb = (xa + 1) % px;
    const ya = ((y0 % py) + py) % py;
    const yb = (ya + 1) % py;
    const a = grid[ya * px + xa];
    const b = grid[ya * px + xb];
    const c = grid[yb * px + xa];
    const d = grid[yb * px + xb];
    return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
  };
}

function fbm(octaves) {
  let total = 0;
  for (const o of octaves) total += o.w;
  return (u, v) => {
    let s = 0;
    for (let i = 0; i < octaves.length; i++) s += octaves[i].n(u, v) * octaves[i].w;
    return s / total;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Separable wrap-around box blur of a Float32 field. */
function blurField(src, W, H, r) {
  const tmp = new Float32Array(W * H);
  const out = new Float32Array(W * H);
  const n = r * 2 + 1;
  for (let y = 0; y < H; y++) {
    const row = y * W;
    let acc = 0;
    for (let k = -r; k <= r; k++) acc += src[row + ((k % W) + W) % W];
    for (let x = 0; x < W; x++) {
      tmp[row + x] = acc / n;
      acc += src[row + (x + r + 1) % W] - src[row + ((x - r) % W + W) % W];
    }
  }
  for (let x = 0; x < W; x++) {
    let acc = 0;
    for (let k = -r; k <= r; k++) acc += tmp[(((k % H) + H) % H) * W + x];
    for (let y = 0; y < H; y++) {
      out[y * W + x] = acc / n;
      acc += tmp[((y + r + 1) % H) * W + x] - tmp[(((y - r) % H + H) % H) * W + x];
    }
  }
  return out;
}

/** Bakes an OpenGL-convention normal map (green = +V) from a wrap-around height field. */
function normalCanvasFromHeight(h, W, H, strength, alpha = null) {
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const img = ctx.createImageData(W, H);
  const d = img.data;
  for (let y = 0; y < H; y++) {
    const yu = ((y - 1 + H) % H) * W;
    const yd = ((y + 1) % H) * W;
    const row = y * W;
    for (let x = 0; x < W; x++) {
      const xl = (x - 1 + W) % W;
      const xr = (x + 1) % W;
      const dx = (h[row + xr] - h[row + xl]) * strength;
      // Canvas rows run downward while texture V runs upward (flipY), so +row = -V.
      const dy = (h[yd + x] - h[yu + x]) * strength;
      let nx = -dx;
      let ny = dy;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len; ny /= len; nz /= len;
      const i = (row + x) * 4;
      d[i] = (nx * 0.5 + 0.5) * 255;
      d[i + 1] = (ny * 0.5 + 0.5) * 255;
      d[i + 2] = (nz * 0.5 + 0.5) * 255;
      d[i + 3] = alpha ? alpha[row + x] : 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function readField(ctx, W, H) {
  const src = ctx.getImageData(0, 0, W, H).data;
  const f = new Float32Array(W * H);
  for (let i = 0; i < f.length; i++) f[i] = src[i * 4] / 255;
  return f;
}

/** A set of contexts painted together: color, height (grey), mask (G rough, B metal). */
class Layers {
  constructor(W, H, scale) {
    this.W = W;
    this.H = H;
    this.s = scale; // pixels per metre
    this.color = makeCanvas(W, H);
    this.height = makeCanvas(W, H);
    this.mask = makeCanvas(W, H);
    const opts = { willReadFrequently: true };
    this.c = this.color.getContext('2d', opts);
    this.h = this.height.getContext('2d', opts);
    this.m = this.mask.getContext('2d', opts);
    this.all = [this.c, this.h, this.m];
  }

  fill(color, height, rough, metal) {
    this.c.fillStyle = color;
    this.c.fillRect(0, 0, this.W, this.H);
    this.h.fillStyle = grey(height);
    this.h.fillRect(0, 0, this.W, this.H);
    this.m.fillStyle = rm(rough, metal);
    this.m.fillRect(0, 0, this.W, this.H);
  }

  /** Runs draw(ctx, which) for each layer with the same transform. */
  each(fn) {
    fn(this.c, 'c');
    fn(this.h, 'h');
    fn(this.m, 'm');
  }
}

const grey = (v) => {
  const g = Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${g},${g},${g})`;
};
const rm = (rough, metal) => `rgb(0,${Math.round(clamp01(rough) * 255)},${Math.round(clamp01(metal) * 255)})`;
const rgb = (r, g, b, a = 1) => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;

/** Path of a quad with jittered corners and soft rounded edges (hand-cut stone). */
function stonePath(ctx, pts, inset, round) {
  // pts: polygon corners in pixels. Inset each toward the centroid.
  const n = pts.length;
  let cx = 0;
  let cy = 0;
  for (const p of pts) { cx += p[0] / n; cy += p[1] / n; }
  const q = pts.map(([x, y]) => {
    const dx = cx - x;
    const dy = cy - y;
    const L = Math.hypot(dx, dy) || 1;
    return [x + (dx / L) * inset * 1.41, y + (dy / L) * inset * 1.41];
  });
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = q[i];
    const b = q[(i + 1) % n];
    const pa = q[(i + n - 1) % n];
    const lb = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const lp = Math.hypot(pa[0] - a[0], pa[1] - a[1]) || 1;
    const r = Math.min(round, lb * 0.3, lp * 0.3);
    const p0 = [a[0] + ((pa[0] - a[0]) / lp) * r, a[1] + ((pa[1] - a[1]) / lp) * r];
    const p1 = [a[0] + ((b[0] - a[0]) / lb) * r, a[1] + ((b[1] - a[1]) / lb) * r];
    if (i === 0) ctx.moveTo(p0[0], p0[1]);
    else ctx.lineTo(p0[0], p0[1]);
    ctx.quadraticCurveTo(a[0], a[1], p1[0], p1[1]);
  }
  ctx.closePath();
}

/**
 * Paints one weathered stone into the layers.
 * rect in pixels {x, y, w, h}; opts: gap (px), jitter (px), tone, lift (height bias), rand.
 */
function paintStone(L, rect, opts) {
  const { rand, gap = 4, jitter = 3, tone = 122, lift = 0, warm = 5, crackChance = 0.45, poly = null } = opts;
  const j = () => (rand() - 0.5) * 2 * jitter;
  const x0 = rect.x + gap * 0.5;
  const y0 = rect.y + gap * 0.5;
  const x1 = rect.x + rect.w - gap * 0.5;
  const y1 = rect.y + rect.h - gap * 0.5;
  const pts = poly || [[x0 + j(), y0 + j()], [x1 + j(), y0 + j()], [x1 + j(), y1 + j()], [x0 + j(), y1 + j()]];

  const t = tone + (rand() - 0.5) * 34;
  const r = t + 5 + warm;
  const g = t + 2;
  const b = t - 5 - warm * 0.6;

  // Color: dark chipped rim, then lit face with a soft diagonal gradient
  stonePath(L.c, pts, 0, 6);
  L.c.fillStyle = rgb(r * 0.62, g * 0.62, b * 0.6);
  L.c.fill();
  stonePath(L.c, pts, 2.5, 7);
  const minX = Math.min(...pts.map((p) => p[0]));
  const minY = Math.min(...pts.map((p) => p[1]));
  const maxX = Math.max(...pts.map((p) => p[0]));
  const maxY = Math.max(...pts.map((p) => p[1]));
  const gr = L.c.createLinearGradient(minX, minY, maxX, maxY);
  const k1 = 1.06 + rand() * 0.06;
  const k2 = 0.9 + rand() * 0.06;
  gr.addColorStop(0, rgb(r * k1, g * k1, b * k1));
  gr.addColorStop(0.5 + (rand() - 0.5) * 0.3, rgb(r, g, b));
  gr.addColorStop(1, rgb(r * k2, g * k2, b * k2));
  L.c.fillStyle = gr;
  L.c.fill();

  // Weathering blotches (lighter sun-bleached / darker damp patches), clipped to the face
  L.c.save();
  stonePath(L.c, pts, 2.5, 7);
  L.c.clip();
  const blot = 2 + Math.floor(rand() * 3);
  for (let i = 0; i < blot; i++) {
    const bx = minX + (maxX - minX) * rand();
    const by = minY + (maxY - minY) * rand();
    const br = Math.max(maxX - minX, maxY - minY) * (0.25 + rand() * 0.45);
    const light = rand() < 0.5;
    const bg = L.c.createRadialGradient(bx, by, 0, bx, by, br);
    bg.addColorStop(0, light ? 'rgba(232,226,208,0.16)' : 'rgba(40,38,30,0.2)');
    bg.addColorStop(1, light ? 'rgba(232,226,208,0)' : 'rgba(40,38,30,0)');
    L.c.fillStyle = bg;
    L.c.fillRect(minX, minY, maxX - minX, maxY - minY);
  }
  // darker weathered edge band
  stonePath(L.c, pts, 3.5, 7);
  L.c.strokeStyle = rgb(r * 0.8, g * 0.8, b * 0.78, 0.5);
  L.c.lineWidth = 3;
  L.c.stroke();
  L.c.restore();

  // Height: rounded bevel into a slightly uneven plateau
  const top = 200 + lift + (rand() - 0.5) * 22;
  stonePath(L.h, pts, 0, 6);
  L.h.fillStyle = grey(top - 70);
  L.h.fill();
  stonePath(L.h, pts, 2, 7);
  L.h.fillStyle = grey(top - 34);
  L.h.fill();
  stonePath(L.h, pts, 4.5, 8);
  L.h.fillStyle = grey(top - 12);
  L.h.fill();
  stonePath(L.h, pts, 7.5, 9);
  L.h.fillStyle = grey(top);
  L.h.fill();

  // Roughness: weathered face, never metal
  stonePath(L.m, pts, 1, 6);
  L.m.fillStyle = rm(0.82 + rand() * 0.12, 0);
  L.m.fill();

  // Hairline cracks wandering in from an edge
  if (rand() < crackChance) {
    const w = maxX - minX;
    const h = maxY - minY;
    let px = minX + w * (0.15 + rand() * 0.7);
    let py = rand() < 0.5 ? minY + 6 : maxY - 6;
    const dir = py < (minY + maxY) * 0.5 ? 1 : -1;
    const pts2 = [[px, py]];
    const steps = 3 + Math.floor(rand() * 4);
    for (let s = 0; s < steps; s++) {
      px += (rand() - 0.5) * w * 0.22;
      py += dir * h * (0.08 + rand() * 0.14);
      px = Math.max(minX + 6, Math.min(maxX - 6, px));
      pts2.push([px, py]);
    }
    for (const [ctx, style, width] of [[L.c, 'rgba(28,27,24,0.75)', 1.3], [L.h, grey(top - 80), 2.2], [L.m, rm(1, 0), 2.2]]) {
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts2[0][0], pts2[0][1]);
      for (let s = 1; s < pts2.length; s++) ctx.lineTo(pts2[s][0], pts2[s][1]);
      ctx.stroke();
      // Occasional branch
      if (pts2.length > 3) {
        const m = pts2[2];
        ctx.beginPath();
        ctx.moveTo(m[0], m[1]);
        ctx.lineTo(m[0] + (rand() - 0.5) * w * 0.3, m[1] + dir * h * 0.12);
        ctx.stroke();
      }
    }
  }

  // Chipped corner (kept inside this stone)
  if (rand() < 0.3) {
    const c = pts[Math.floor(rand() * pts.length)];
    const rr = 4 + rand() * 7;
    for (const [ctx, style] of [[L.h, grey(top - 50)], [L.c, rgb(r * 0.72, g * 0.72, b * 0.7, 0.55)]]) {
      ctx.save();
      stonePath(ctx, pts, 0, 6);
      ctx.clip();
      ctx.fillStyle = style;
      ctx.beginPath();
      ctx.arc(c[0], c[1], rr, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  return pts;
}

// ---------------------------------------------------------------------------
// Bronze inlay helpers
// ---------------------------------------------------------------------------
const BRONZE = [136, 104, 64];
const BRONZE_DARK = [88, 66, 40];
const BRONZE_LIGHT = [184, 150, 100];

/** Runs fn with ctx transformed so the band runs along +X from (x0,y0) to (x1,y1). */
function alongSegment(ctx, x0, y0, x1, y1, fn) {
  ctx.save();
  ctx.translate(x0, y0);
  ctx.rotate(Math.atan2(y1 - y0, x1 - x0));
  fn(Math.hypot(x1 - x0, y1 - y0));
  ctx.restore();
}

/** Base bronze strip: rim plate (pass 1). */
function bandBase(L, x0, y0, x1, y1, w, ext, heightTop) {
  L.each((ctx, k) => alongSegment(ctx, x0, y0, x1, y1, (len) => {
    if (k === 'c') {
      ctx.fillStyle = rgb(...BRONZE_DARK);
      ctx.fillRect(-ext, -w * 0.5 - 1.5, len + ext * 2, w + 3);
      ctx.fillStyle = rgb(...BRONZE);
      ctx.fillRect(-ext, -w * 0.5, len + ext * 2, w);
      ctx.fillStyle = rgb(...BRONZE_LIGHT, 0.55);
      ctx.fillRect(-ext, -w * 0.5 + 1, len + ext * 2, Math.max(1, w * 0.08));
    } else if (k === 'h') {
      ctx.fillStyle = grey(heightTop - 40);
      ctx.fillRect(-ext, -w * 0.5 - 1.5, len + ext * 2, w + 3);
      ctx.fillStyle = grey(heightTop);
      ctx.fillRect(-ext, -w * 0.5 + 1, len + ext * 2, w - 2);
    } else {
      ctx.fillStyle = rm(0.42, 0.92);
      ctx.fillRect(-ext, -w * 0.5 - 1, len + ext * 2, w + 2);
    }
  }));
}

/** Recessed channel inside a band (pass 2). */
function bandChannel(L, x0, y0, x1, y1, w, ext, heightTop) {
  const cw = w * 0.56;
  L.each((ctx, k) => alongSegment(ctx, x0, y0, x1, y1, (len) => {
    if (k === 'c') {
      ctx.fillStyle = rgb(...BRONZE_DARK);
      ctx.fillRect(-ext, -cw * 0.5, len + ext * 2, cw);
      ctx.fillStyle = rgb(120, 90, 50);
      ctx.fillRect(-ext, -cw * 0.5 + 1.5, len + ext * 2, cw - 3);
    } else if (k === 'h') {
      ctx.fillStyle = grey(heightTop - 30);
      ctx.fillRect(-ext, -cw * 0.5, len + ext * 2, cw);
    }
  }));
}

/** Invented runic glyph: a stem plus a few branches, drawn in a unit box centred at 0. */
function glyphStrokes(rand) {
  const strokes = [[[0, -0.5], [0, 0.5]]];
  const opts = [
    [[0, -0.5], [0.35, -0.2]], [[0, -0.5], [-0.35, -0.2]], [[0, 0.5], [0.35, 0.2]], [[0, 0.5], [-0.35, 0.2]],
    [[0, -0.1], [0.35, -0.4]], [[0, 0.1], [-0.35, 0.4]], [[0, 0], [0.32, 0.25]], [[0.32, -0.15], [0, 0.15]],
    [[0, -0.25], [0.3, -0.05]], [[0, 0.25], [0.3, 0.45]],
  ];
  const n = 1 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) strokes.push(opts[Math.floor(rand() * opts.length)]);
  if (rand() < 0.2) strokes.push([[0.32, -0.5], [0.32, 0.5]]);
  return strokes;
}

/** Engraves a row of runes along a band's channel (pass 3). */
function bandRunes(L, x0, y0, x1, y1, w, heightTop, rand, margin = 0.18, raised = false) {
  const gh = w * 0.4;
  const pitch = gh * 0.95;
  L.each((ctx, k) => alongSegment(ctx, x0, y0, x1, y1, (len) => {
    const start = len * margin;
    const end = len * (1 - margin);
    const local = rng(Math.floor(len * 1000 + x0 * 7 + y0 * 13));
    for (let gx = start; gx < end - pitch * 0.6; gx += pitch) {
      const st = glyphStrokes(local);
      ctx.beginPath();
      for (const [[ax, ay], [bx, by]] of st) {
        ctx.moveTo(gx + ax * gh, ay * gh);
        ctx.lineTo(gx + bx * gh, by * gh);
      }
      if (k === 'c') {
        ctx.strokeStyle = raised ? rgb(...BRONZE_LIGHT) : 'rgba(40,30,16,0.95)';
        ctx.lineWidth = Math.max(1.2, gh * 0.16);
      } else if (k === 'h') {
        ctx.strokeStyle = grey(raised ? heightTop + 10 : heightTop - 60);
        ctx.lineWidth = Math.max(1.4, gh * 0.18);
      } else {
        ctx.strokeStyle = rm(raised ? 0.35 : 0.7, raised ? 0.95 : 0.6);
        ctx.lineWidth = Math.max(1.4, gh * 0.18);
      }
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }));
  void rand;
}

function rivet(L, x, y, r, heightTop) {
  L.c.fillStyle = rgb(...BRONZE_DARK);
  L.c.beginPath(); L.c.arc(x, y, r + 1, 0, Math.PI * 2); L.c.fill();
  const g = L.c.createRadialGradient(x - r * 0.3, y - r * 0.3, 0.5, x, y, r);
  g.addColorStop(0, rgb(...BRONZE_LIGHT));
  g.addColorStop(1, rgb(...BRONZE));
  L.c.fillStyle = g;
  L.c.beginPath(); L.c.arc(x, y, r, 0, Math.PI * 2); L.c.fill();
  const hg = L.h.createRadialGradient(x, y, 0, x, y, r + 1);
  hg.addColorStop(0, grey(heightTop + 30));
  hg.addColorStop(1, grey(heightTop));
  L.h.fillStyle = hg;
  L.h.beginPath(); L.h.arc(x, y, r + 1, 0, Math.PI * 2); L.h.fill();
  L.m.fillStyle = rm(0.36, 0.95);
  L.m.beginPath(); L.m.arc(x, y, r + 1, 0, Math.PI * 2); L.m.fill();
}

/** Fills a path in all layers as raised bronze. */
function bronzeShape(L, pathFn, heightTop) {
  pathFn(L.c);
  L.c.fillStyle = rgb(...BRONZE);
  L.c.fill();
  L.c.strokeStyle = rgb(...BRONZE_DARK);
  L.c.lineWidth = 2;
  L.c.stroke();
  pathFn(L.h);
  L.h.fillStyle = grey(heightTop);
  L.h.fill();
  L.h.strokeStyle = grey(heightTop - 30);
  L.h.lineWidth = 2;
  L.h.stroke();
  pathFn(L.m);
  L.m.fillStyle = rm(0.4, 0.92);
  L.m.fill();
}

// ---------------------------------------------------------------------------
// Final per-pixel pass: grain, verdigris, cavity AO, moss, normal bake
// ---------------------------------------------------------------------------
function finishSurface(L, opts) {
  const { W, H } = L;
  const {
    seed = 1,
    periodX = 32,
    periodY = 32,
    mossAmount = 0.5,
    verdigris = 0.55,
    normalStrength = 3.0,
    grainAmp = 0.3,
    heightGrain = 0.05,
    ledgeMoss = 0,
    alpha = null,
  } = opts;

  const grain = fbm([
    { n: periodicNoise(periodX, periodY, seed + 1), w: 0.5 },
    { n: periodicNoise(periodX * 4, periodY * 4, seed + 2), w: 0.3 },
    { n: periodicNoise(periodX * 16, periodY * 16, seed + 3), w: 0.2 },
  ]);
  const tint = periodicNoise(Math.max(2, periodX >> 3), Math.max(2, periodY >> 3), seed + 4);
  const mossN = fbm([
    { n: periodicNoise(Math.max(3, periodX >> 2), Math.max(3, periodY >> 2), seed + 5), w: 0.6 },
    { n: periodicNoise(periodX * 2, periodY * 2, seed + 6), w: 0.4 },
  ]);
  const verN = fbm([
    { n: periodicNoise(Math.max(3, periodX >> 1), Math.max(3, periodY >> 1), seed + 7), w: 0.6 },
    { n: periodicNoise(periodX * 3, periodY * 3, seed + 8), w: 0.4 },
  ]);
  const speck = periodicNoise(periodX * 24, periodY * 24, seed + 9);

  const cImg = L.c.getImageData(0, 0, W, H);
  const mImg = L.m.getImageData(0, 0, W, H);
  const cd = cImg.data;
  const md = mImg.data;
  const h = readField(L.h, W, H);

  // Stone grain into height first (metal stays smooth); cached for the colour pass
  const grainCache = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const metal = md[i * 4 + 2] / 255;
      const g = grain(x / W, v) - 0.5;
      grainCache[i] = g;
      h[i] += g * heightGrain * (1 - metal * 0.85);
    }
  }

  const blurred = blurField(h, W, H, Math.max(3, Math.round(W / 160)));
  const blurredUp = ledgeMoss > 0 ? blurField(h, W, H, Math.max(2, Math.round(W / 256))) : null;

  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const i = y * W + x;
      const p = i * 4;
      let r = cd[p];
      let g = cd[p + 1];
      let b = cd[p + 2];
      let rough = md[p + 1] / 255;
      let metal = md[p + 2] / 255;
      const hh = h[i];
      const cav = blurred[i] - hh;

      // Painterly grain + broad tint drift on stone
      const gn = grainCache[i];
      const tn = tint(u, v) - 0.5;
      const sp = speck(u, v);
      const stoneK = 1 - metal;
      const mul = 1 + gn * grainAmp * stoneK + (sp > 0.82 ? -0.12 : sp < 0.12 ? 0.08 : 0) * stoneK;
      r = r * mul + tn * 24 * stoneK;
      g = g * mul + tn * 18 * stoneK;
      b = b * mul + tn * 8 * stoneK;
      rough = clamp01(rough + gn * 0.1 * stoneK);

      // Verdigris: blooms in recesses and patches on bronze
      if (metal > 0.3) {
        const vn = verN(u, v);
        const vk = smooth(0.76 - verdigris * 0.3, 0.9 - verdigris * 0.3, vn + clamp01(cav * 6) * 0.3) * metal;
        if (vk > 0) {
          const tealVar = speck(u * 0.5, v * 0.5);
          const tr = 70 + tealVar * 26;
          const tg = 142 + tealVar * 30;
          const tb = 118 + tealVar * 22;
          r += (tr - r) * vk;
          g += (tg - g) * vk;
          b += (tb - b) * vk;
          rough += (0.78 - rough) * vk;
          metal *= 1 - vk * 0.8;
          h[i] += vk * 0.01;
        }
        // Brushed brightening on raised bronze edges
        const lift = clamp01(-cav * 5) * metal;
        r += lift * 30; g += lift * 24; b += lift * 12;
      }

      // Cavity ambient occlusion
      const ao = 1 - clamp01(cav * 3.2) * 0.55;
      r *= ao; g *= ao; b *= ao;

      // Moss in mortar joints, cracks and (for walls) on top of ledges
      let mossMask = 0;
      if (mossAmount > 0 && metal < 0.5) {
        const mn = mossN(u, v);
        const inSeam = smooth(0.5, 0.25, hh) + clamp01(cav * 9) * 0.8;
        mossMask = clamp01(inSeam) * smooth(0.62 - mossAmount * 0.3, 0.78 - mossAmount * 0.3, mn);
        if (blurredUp) {
          // Ledge: the pixel above is much higher than here = sheltered top of a moulding
          const above = blurredUp[((y + 3) % H) * W + x];
          const ledge = clamp01((hh - above) * 7) * smooth(0.45, 0.7, mn) * ledgeMoss;
          mossMask = Math.max(mossMask, ledge);
        }
        if (mossMask > 0.02) {
          const fleck = speck(u * 2.0, v * 2.0);
          const mr = 66 + fleck * 40;
          const mg = 98 + fleck * 44;
          const mb = 40 + fleck * 18;
          const k = mossMask * (0.75 + fleck * 0.25);
          r += (mr - r) * k;
          g += (mg - g) * k;
          b += (mb - b) * k;
          rough += (1 - rough) * k;
          h[i] += k * 0.035 * (0.5 + fleck);
        }
      }

      cd[p] = r;
      cd[p + 1] = g;
      cd[p + 2] = b;
      md[p] = 255;
      md[p + 1] = clamp01(rough) * 255;
      md[p + 2] = clamp01(metal * 0.62) * 255;
    }
  }

  L.c.putImageData(cImg, 0, 0);
  L.m.putImageData(mImg, 0, 0);
  const normal = normalCanvasFromHeight(h, W, H, normalStrength, alpha);
  return { color: L.color, normal, mask: L.mask };
}

// ---------------------------------------------------------------------------
// 1. SANCTUARY FLOOR TILE — 4 m x 4 m, octagonal bronze lattice
// ---------------------------------------------------------------------------
export const FLOOR_TILE_METRES = 4.0;

export function paintSanctuaryFloor(size = 1024) {
  const W = size;
  const s = W / FLOOR_TILE_METRES;
  const L = new Layers(W, W, s);
  const rand = rng(40417);
  const C = 2.0 * s; // tile centre
  const STONE_TOP = 200;
  const BRONZE_TOP = 186;

  L.fill('#2b2c27', 60, 1, 0);

  // --- Flagstones: 1 m cells, each kept whole or split into hand-cut slabs ---
  const rects = [];
  const split = (x, y, w, h, depth) => {
    const big = Math.max(w, h);
    if (depth > 2 || big < 0.62 || (depth > 0 && rand() < 0.35)) {
      rects.push({ x, y, w, h });
      return;
    }
    const t = 0.38 + rand() * 0.24;
    if (w > h || (w === h && rand() < 0.5)) {
      split(x, y, w * t, h, depth + 1);
      split(x + w * t, y, w * (1 - t), h, depth + 1);
    } else {
      split(x, y, w, h * t, depth + 1);
      split(x, y + h * t, w, h * (1 - t), depth + 1);
    }
  };
  // Pair some 1 m cells into long slabs for a less grid-like layout
  const used = new Set();
  for (let cy = 0; cy < 4; cy++) {
    for (let cx = 0; cx < 4; cx++) {
      if (used.has(cy * 4 + cx)) continue;
      if (cx < 3 && !used.has(cy * 4 + cx + 1) && rand() < 0.28) {
        used.add(cy * 4 + cx + 1);
        split(cx, cy, 2, 1, 1);
      } else if (cy < 3 && rand() < 0.2) {
        used.add((cy + 1) * 4 + cx);
        split(cx, cy, 1, 2, 1);
      } else {
        split(cx, cy, 1, 1, 0);
      }
    }
  }
  for (const r of rects) {
    paintStone(L, { x: r.x * s, y: r.y * s, w: r.w * s, h: r.h * s }, { rand, gap: 5, jitter: 2.6, tone: 124, crackChance: 0.5 });
  }

  // --- Central octagon: one great slab, cut by four seams from the medallion area ---
  const apothem = 1.0;
  const R = apothem / Math.cos(Math.PI / 8);
  const oct = [];
  for (let k = 0; k < 8; k++) {
    const a = Math.PI / 8 + (k * Math.PI) / 4;
    oct.push([C + Math.cos(a) * R * s, C + Math.sin(a) * R * s]);
  }
  const octPath = (ctx, scale = 1) => {
    ctx.beginPath();
    oct.forEach(([x, y], i) => {
      const px = C + (x - C) * scale;
      const py = C + (y - C) * scale;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath();
  };
  // Four large quadrant slabs inside the octagon (as in the reference: big pavers around the centre)
  L.c.fillStyle = '#2b2c27'; octPath(L.c, 1.02); L.c.fill();
  L.h.fillStyle = grey(60); octPath(L.h, 1.02); L.h.fill();
  for (let q = 0; q < 4; q++) {
    const sx = q & 1 ? 1 : -1;
    const sy = q & 2 ? 1 : -1;
    const inner = 0.02 * s;
    const outer = R * s * 0.98;
    // quadrant polygon clipped to the octagon: centre, axis point, two octagon vertices, axis point
    const vs = oct.filter(([x, y]) => Math.sign(x - C) === sx && Math.sign(y - C) === sy)
      .sort((p1, p2) => Math.abs(p2[0] - C) - Math.abs(p1[0] - C));
    const ax1 = [C + sx * apothem * s * 0.98, C + sy * inner];
    const ax2 = [C + sx * inner, C + sy * apothem * s * 0.98];
    const shrink = (p) => [C + (p[0] - C) * 0.98, C + (p[1] - C) * 0.98];
    let poly = [[C + sx * inner, C + sy * inner], ax1, shrink(vs[0]), shrink(vs[1]), ax2];
    if (sx * sy < 0) poly = poly.reverse();
    void outer;
    L.c.save(); L.h.save(); L.m.save();
    paintStone(L, { x: 0, y: 0, w: 0, h: 0 }, { rand, gap: 0, jitter: 0, tone: 128, lift: 4, crackChance: 0.9, poly });
    L.c.restore(); L.h.restore(); L.m.restore();
  }

  // --- Bronze lattice ---
  const bw = 0.15 * s; // band width
  const ext = bw * 0.5;
  const segs = [];
  for (let k = 0; k < 8; k++) segs.push([...oct[k], ...oct[(k + 1) % 8]]);
  const spokes = [];
  // Axis spokes to the tile edge midpoints (continue seamlessly into the neighbour tile)
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    spokes.push([C + dx * apothem * s, C + dy * apothem * s, C + dx * 2.08 * s, C + dy * 2.08 * s]);
  }
  // Diagonal spokes from the octagon's diagonal facets to the tile corners
  for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const m = apothem * Math.SQRT1_2;
    spokes.push([C + dx * m * s, C + dy * m * s, C + dx * 2.06 * s, C + dy * 2.06 * s]);
  }
  for (const sg of [...segs, ...spokes]) bandBase(L, sg[0], sg[1], sg[2], sg[3], bw, ext, BRONZE_TOP);

  // Square bronze nodes on the axis spokes (stone plug framed in bronze)
  const nodes = [];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) nodes.push([C + dx * 1.5 * s, C + dy * 1.5 * s]);
  const ns = 0.36 * s;
  for (const [nx, ny] of nodes) {
    bronzeShape(L, (ctx) => { ctx.beginPath(); ctx.rect(nx - ns / 2, ny - ns / 2, ns, ns); }, BRONZE_TOP);
  }

  for (const sg of [...segs, ...spokes]) bandChannel(L, sg[0], sg[1], sg[2], sg[3], bw, ext * 0.2, BRONZE_TOP);

  for (const [nx, ny] of nodes) {
    const inset = 0.06 * s;
    paintStone(L, { x: nx - ns / 2 + inset, y: ny - ns / 2 + inset, w: ns - inset * 2, h: ns - inset * 2 }, { rand, gap: 2, jitter: 1, tone: 120, lift: 2, crackChance: 0 });
  }

  // Runes engraved along the octagon facets and the diagonal spokes
  for (const sg of segs) bandRunes(L, sg[0], sg[1], sg[2], sg[3], bw, BRONZE_TOP, rand, 0.2);
  for (let i = 4; i < 8; i++) {
    const sg = spokes[i];
    bandRunes(L, sg[0], sg[1], sg[2], sg[3], bw, BRONZE_TOP, rand, 0.14);
  }
  for (let i = 0; i < 4; i++) {
    const sg = spokes[i];
    // between octagon and node only
    const mx = (sg[0] + nodes[i][0]) / 2;
    const my = (sg[1] + nodes[i][1]) / 2;
    bandRunes(L, sg[0], sg[1], mx + (mx - sg[0]), my + (my - sg[1]), bw, BRONZE_TOP, rand, 0.22);
  }

  // Rivets where lattice bands meet the octagon
  for (const [x, y] of oct) rivet(L, x, y, 0.035 * s, BRONZE_TOP + 6);

  // --- Bronze corner brackets (L-plates with a quarter arc) at the 4 corners ---
  for (const [cx, cy] of [[0, 0], [W, 0], [0, W], [W, W]]) {
    const sx = cx === 0 ? 1 : -1;
    const sy = cy === 0 ? 1 : -1;
    const leg = 0.46 * s;
    const t = 0.085 * s;
    const arcR = 0.3 * s;
    const path = (ctx) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + sx * leg, cy);
      ctx.lineTo(cx + sx * leg, cy + sy * t);
      ctx.lineTo(cx + sx * t, cy + sy * t);
      ctx.lineTo(cx + sx * t, cy + sy * leg);
      ctx.lineTo(cx, cy + sy * leg);
      ctx.closePath();
    };
    bronzeShape(L, path, BRONZE_TOP + 22);
    // quarter arc
    L.each((ctx, k) => {
      ctx.beginPath();
      const a0 = sx > 0 ? (sy > 0 ? 0 : -Math.PI / 2) : (sy > 0 ? Math.PI / 2 : Math.PI);
      ctx.arc(cx, cy, arcR, a0, a0 + Math.PI / 2);
      ctx.lineWidth = 0.05 * s;
      ctx.strokeStyle = k === 'c' ? rgb(...BRONZE) : k === 'h' ? grey(BRONZE_TOP + 16) : rm(0.4, 0.92);
      ctx.stroke();
    });
    rivet(L, cx + sx * 0.2 * s, cy + sy * 0.2 * s, 0.04 * s, BRONZE_TOP + 22);
    rivet(L, cx + sx * 0.38 * s, cy + sy * 0.04 * s, 0.025 * s, BRONZE_TOP + 22);
    rivet(L, cx + sx * 0.04 * s, cy + sy * 0.38 * s, 0.025 * s, BRONZE_TOP + 22);
  }

  // --- The 4 m slab joint itself: a slightly deeper seam at the tile border ---
  L.h.strokeStyle = grey(30);
  L.h.lineWidth = 5;
  L.h.strokeRect(0, 0, W, W);

  void STONE_TOP;
  return finishSurface(L, {
    seed: 811,
    periodX: 32,
    periodY: 32,
    mossAmount: 0.55,
    verdigris: 0.6,
    normalStrength: 2.6,
  });
}

/**
 * Decorative centre medallion (transparent decal laid over the octagon of the room's
 * centre tile). Covers 2.2 m x 2.2 m.
 */
export const MEDALLION_METRES = 2.2;

export function paintSanctuaryMedallion(size = 512) {
  const W = size;
  const s = W / MEDALLION_METRES;
  const L = new Layers(W, W, s);
  const rand = rng(9091);
  const C = W / 2;
  const TOP = 205;

  // transparent everywhere except the medallion
  L.c.clearRect(0, 0, W, W);
  L.h.fillStyle = grey(150);
  L.h.fillRect(0, 0, W, W);
  L.m.fillStyle = rm(0.9, 0);
  L.m.fillRect(0, 0, W, W);

  const ring = (r0, r1, top) => {
    const path = (ctx) => {
      ctx.beginPath();
      ctx.arc(C, C, r1 * s, 0, Math.PI * 2);
      ctx.arc(C, C, r0 * s, 0, Math.PI * 2, true);
      ctx.closePath();
    };
    bronzeShape(L, path, top);
  };

  // Outer rune ring
  ring(0.7, 0.88, TOP);
  // channel
  L.each((ctx, k) => {
    ctx.beginPath();
    ctx.arc(C, C, 0.79 * s, 0, Math.PI * 2);
    ctx.lineWidth = 0.11 * s;
    ctx.strokeStyle = k === 'c' ? rgb(112, 84, 46) : k === 'h' ? grey(TOP - 28) : rm(0.5, 0.85);
    ctx.stroke();
  });
  // circular runes
  const glyphs = 30;
  for (let i = 0; i < glyphs; i++) {
    const a = (i / glyphs) * Math.PI * 2;
    const st = glyphStrokes(rand);
    const gh = 0.07 * s;
    L.each((ctx, k) => {
      ctx.save();
      ctx.translate(C + Math.cos(a) * 0.79 * s, C + Math.sin(a) * 0.79 * s);
      ctx.rotate(a + Math.PI / 2);
      ctx.beginPath();
      for (const [[ax, ay], [bx, by]] of st) {
        ctx.moveTo(ax * gh, ay * gh);
        ctx.lineTo(bx * gh, by * gh);
      }
      ctx.lineCap = 'round';
      ctx.lineWidth = gh * 0.2;
      ctx.strokeStyle = k === 'c' ? rgb(...BRONZE_LIGHT) : k === 'h' ? grey(TOP + 8) : rm(0.32, 0.95);
      ctx.stroke();
      ctx.restore();
    });
  }
  // Inner ring + spokes + star boss
  ring(0.4, 0.47, TOP - 6);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const path = (ctx) => {
      ctx.save();
      ctx.translate(C, C);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0.47 * s, -0.035 * s);
      ctx.lineTo(0.7 * s, -0.02 * s);
      ctx.lineTo(0.7 * s, 0.02 * s);
      ctx.lineTo(0.47 * s, 0.035 * s);
      ctx.closePath();
      ctx.restore();
    };
    bronzeShape(L, path, TOP - 10);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const path = (ctx) => {
      ctx.save();
      ctx.translate(C + Math.cos(a) * 0.585 * s, C + Math.sin(a) * 0.585 * s);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(-0.08 * s, 0);
      ctx.lineTo(0, -0.06 * s);
      ctx.lineTo(0.08 * s, 0);
      ctx.lineTo(0, 0.06 * s);
      ctx.closePath();
      ctx.restore();
    };
    bronzeShape(L, path, TOP + 8);
  }
  const star = (ctx) => {
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = (i % 2 === 0 ? 0.3 : 0.17) * s;
      const x = C + Math.cos(a) * r;
      const y = C + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };
  bronzeShape(L, star, TOP + 6);
  ring(0.0, 0.1, TOP + 18);
  rivet(L, C, C, 0.05 * s, TOP + 22);

  // Alpha from the color layer
  const a = L.c.getImageData(0, 0, W, W).data;
  const alpha = new Uint8ClampedArray(W * W);
  for (let i = 0; i < alpha.length; i++) alpha[i] = a[i * 4 + 3];

  const out = finishSurface(L, {
    seed: 77,
    periodX: 16,
    periodY: 16,
    mossAmount: 0,
    verdigris: 0.7,
    normalStrength: 3.0,
    alpha,
  });
  // finishSurface rewrites colour alpha from getImageData; restore the cut-out
  const ctx = out.color.getContext('2d', { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, W, W);
  for (let i = 0; i < alpha.length; i++) img.data[i * 4 + 3] = alpha[i] > 128 ? 255 : 0;
  ctx.putImageData(img, 0, 0);
  return out;
}

// ---------------------------------------------------------------------------
// 2. SANCTUARY WALL PANEL — 4 m wide, painted for 12 m of height (two storeys)
// ---------------------------------------------------------------------------
export const WALL_PANEL_W = 4.0;
export const WALL_PANEL_H = 12.0;

/** Ashlar courses across [x0,x1] x [y0,y1] metres (y up from the wall foot). */
function paintAshlar(L, x0, x1, y0, y1, rand, opts = {}) {
  const { course = 0.42, minLen = 0.5, maxLen = 1.15, tone = 118, lift = 0, wrap = false, gap = 4 } = opts;
  const s = L.s;
  const H = L.H;
  let y = y0;
  let row = 0;
  while (y < y1 - 0.05) {
    const ch = Math.min(course * (0.85 + rand() * 0.3), y1 - y);
    let x = x0 - (row % 2 ? maxLen * 0.45 : 0) - (wrap ? rand() * 0.3 : 0);
    while (x < x1) {
      const len = minLen + rand() * (maxLen - minLen);
      let a = Math.max(x, x0);
      let b = Math.min(x + len, x1);
      if (wrap) { a = x; b = x + len; }
      if (b - a > 0.08) {
        const rect = { x: a * s, y: H - (y + ch) * s, w: (b - a) * s, h: ch * s };
        paintStone(L, rect, { rand, gap, jitter: 2, tone, lift, crackChance: 0.3 });
        if (wrap && (rect.x + rect.w > L.W || rect.x < 0)) {
          const shift = rect.x < 0 ? L.W : -L.W;
          const r2 = rng(Math.floor(a * 1000 + y * 77));
          paintStone(L, { ...rect, x: rect.x + shift }, { rand: r2, gap, jitter: 2, tone, lift, crackChance: 0.3 });
        }
      }
      x += len;
    }
    y += ch;
    row++;
  }
}

/** Horizontal bronze band across the full panel with rivets (wraps). */
function wallBand(L, yBottom, height, rand, { runes = false, top = 214 } = {}) {
  const s = L.s;
  const yc = L.H - (yBottom + height * 0.5) * s;
  const w = height * s;
  bandBase(L, -8, yc, L.W + 8, yc, w, 0, top);
  if (runes) {
    bandChannel(L, -8, yc, L.W + 8, yc, w, 0, top);
  } else {
    // two fine grooves instead of a channel
    for (const off of [-0.28, 0.28]) {
      L.c.fillStyle = rgb(...BRONZE_DARK, 0.9);
      L.c.fillRect(0, yc + off * w - 1, L.W, 2);
      L.h.fillStyle = grey(top - 24);
      L.h.fillRect(0, yc + off * w - 1, L.W, 2);
    }
  }
  const n = 8;
  for (let i = 0; i < n; i++) rivet(L, ((i + 0.5) / n) * L.W, yc, Math.min(0.022 * s, w * 0.18), top + 6);
  void rand;
}

/** Stone moulding course (cornice / plinth top): stacked ramps that read as a projecting ledge. */
function moulding(L, yBottom, height, rand, tone = 132) {
  const s = L.s;
  const yTop = L.H - (yBottom + height) * s;
  const hpx = height * s;
  // A few long blocks so joints stay believable
  const blocks = 3;
  for (let i = 0; i < blocks; i++) {
    const x = (i / blocks) * L.W + (rand() - 0.5) * 20;
    const w = L.W / blocks;
    const rect = { x, y: yTop, w, h: hpx };
    paintStone(L, rect, { rand, gap: 4, jitter: 1, tone, lift: 26, crackChance: 0.15 });
    if (x + w > L.W) paintStone(L, { ...rect, x: x - L.W }, { rand: rng(i + 5), gap: 4, jitter: 1, tone, lift: 26, crackChance: 0 });
  }
  // Profile: light top lip, dark undercut
  L.c.fillStyle = 'rgba(236,230,214,0.18)';
  L.c.fillRect(0, yTop + 2, L.W, Math.max(2, hpx * 0.14));
  L.c.fillStyle = 'rgba(16,14,10,0.42)';
  L.c.fillRect(0, yTop + hpx - Math.max(3, hpx * 0.2), L.W, Math.max(3, hpx * 0.2));
  const g = L.h.createLinearGradient(0, yTop, 0, yTop + hpx);
  g.addColorStop(0, grey(250));
  g.addColorStop(0.35, grey(238));
  g.addColorStop(0.7, grey(226));
  g.addColorStop(1, grey(150));
  L.h.fillStyle = g;
  L.h.fillRect(0, yTop + 3, L.W, hpx - 5);
}

/** Interlace relief: strokes painted as raised carved ribbons. */
function reliefStrokes(L, drawPath, widthM, top, tone = 140) {
  const s = L.s;
  const w = widthM * s;
  L.c.lineJoin = L.h.lineJoin = L.m.lineJoin = 'miter';
  L.c.lineCap = L.h.lineCap = L.m.lineCap = 'square';
  // shadow outline
  drawPath(L.c);
  L.c.strokeStyle = 'rgba(20,18,14,0.55)';
  L.c.lineWidth = w + 4;
  L.c.stroke();
  drawPath(L.c);
  L.c.strokeStyle = rgb(tone + 6, tone + 2, tone - 8);
  L.c.lineWidth = w;
  L.c.stroke();
  drawPath(L.c);
  L.c.strokeStyle = 'rgba(240,234,218,0.22)';
  L.c.lineWidth = w * 0.3;
  L.c.stroke();

  drawPath(L.h);
  L.h.strokeStyle = grey(top - 30);
  L.h.lineWidth = w + 3;
  L.h.stroke();
  drawPath(L.h);
  L.h.strokeStyle = grey(top);
  L.h.lineWidth = w * 0.72;
  L.h.stroke();

  drawPath(L.m);
  L.m.strokeStyle = rm(0.8, 0);
  L.m.lineWidth = w;
  L.m.stroke();
}

/** Chevron bracket plate on a pilaster face. */
function chevronBracket(L, xc, yc, pointUp, top) {
  const s = L.s;
  const w = 0.36 * s;
  const h = 0.34 * s;
  const dir = pointUp ? -1 : 1;
  const path = (ctx) => {
    ctx.beginPath();
    ctx.moveTo(xc - w / 2, yc - (dir * h) / 2);
    ctx.lineTo(xc + w / 2, yc - (dir * h) / 2);
    ctx.lineTo(xc + w / 2, yc + (dir * h) * 0.1);
    ctx.lineTo(xc, yc + (dir * h) / 2);
    ctx.lineTo(xc - w / 2, yc + (dir * h) * 0.1);
    ctx.closePath();
  };
  bronzeShape(L, path, top);
  // nested chevrons
  for (let k = 0; k < 2; k++) {
    const o = (k + 1) * 0.07 * s;
    L.each((ctx, kk) => {
      ctx.beginPath();
      ctx.moveTo(xc - w * 0.3, yc - (dir * h) * 0.3 + dir * o);
      ctx.lineTo(xc, yc + dir * o);
      ctx.lineTo(xc + w * 0.3, yc - (dir * h) * 0.3 + dir * o);
      ctx.lineWidth = 0.022 * s;
      ctx.strokeStyle = kk === 'c' ? rgb(70, 138, 116) : kk === 'h' ? grey(top - 26) : rm(0.75, 0.2);
      ctx.stroke();
    });
  }
}

function ivy(L, x0, y0, y1, rand, { hanging = false, spread = 0.35 } = {}) {
  const s = L.s;
  const H = L.H;
  let x = x0;
  let y = y0;
  const pts = [[x, y]];
  const step = 0.12;
  const n = Math.ceil(Math.abs(y1 - y0) / step);
  for (let i = 0; i < n; i++) {
    y += (hanging ? -1 : 1) * step;
    x += (rand() - 0.5) * 0.12;
    x = Math.max(x0 - spread, Math.min(x0 + spread, x));
    pts.push([x, y]);
  }
  // stem
  for (const [ctx, style, wd] of [[L.c, 'rgba(58,62,30,0.9)', 2.2], [L.h, grey(232), 3], [L.m, rm(0.9, 0), 3]]) {
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i ? ctx.lineTo(px * s, H - py * s) : ctx.moveTo(px * s, H - py * s)));
    ctx.strokeStyle = style;
    ctx.lineWidth = wd;
    ctx.stroke();
  }
  // leaves (three-lobed)
  for (let i = 1; i < pts.length; i++) {
    const count = 1 + Math.floor(rand() * 3);
    for (let k = 0; k < count; k++) {
      const [px, py] = pts[i];
      const lx = px * s + (rand() - 0.5) * 0.24 * s;
      const ly = H - py * s + (rand() - 0.5) * 0.14 * s;
      const r = (0.035 + rand() * 0.03) * s;
      const rot = rand() * Math.PI * 2;
      const shade = 0.75 + rand() * 0.45;
      L.each((ctx, kk) => {
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(rot);
        ctx.beginPath();
        for (let lobe = 0; lobe < 3; lobe++) {
          const a = -Math.PI / 2 + (lobe - 1) * 0.95;
          ctx.ellipse(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.62, r * 0.42, a, 0, Math.PI * 2);
        }
        if (kk === 'c') {
          ctx.fillStyle = rgb(52 * shade, 92 * shade, 38 * shade);
          ctx.fill();
          ctx.strokeStyle = 'rgba(20,34,14,0.6)';
          ctx.lineWidth = 1;
          ctx.stroke();
        } else if (kk === 'h') {
          ctx.fillStyle = grey(236 + rand() * 18);
          ctx.fill();
        } else {
          ctx.fillStyle = rm(0.62, 0);
          ctx.fill();
        }
        ctx.restore();
      });
    }
  }
}

export function paintSanctuaryWall(width = 640) {
  const W = width;
  const s = W / WALL_PANEL_W;
  const H = Math.round(WALL_PANEL_H * s);
  const L = new Layers(W, H, s);
  const rand = rng(60601);
  const Y = (m) => H - m * s; // metres-from-foot -> canvas row
  const BRONZE_TOP = 222;
  const PIL_W = 0.9; // pilaster straddles each panel seam
  const F0 = PIL_W * 0.5; // field start
  const F1 = WALL_PANEL_W - PIL_W * 0.5; // field end

  L.fill('#2a2a25', 55, 1, 0);

  // ---- Field masonry (between pilasters) ----
  paintAshlar(L, F0, F1, 0.78, 12.0, rand, { course: 0.42, tone: 116 });

  // ---- Lower storey carved frames ----
  const frame = (x0, x1, y0, y1) => {
    const path = (ctx) => {
      ctx.beginPath();
      ctx.rect(x0 * s, Y(y1), (x1 - x0) * s, (y1 - y0) * s);
      const i = 0.1 * s;
      ctx.rect(x0 * s + i, Y(y1) + i, (x1 - x0) * s - 2 * i, (y1 - y0) * s - 2 * i);
    };
    reliefStrokes(L, path, 0.045, 240, 134);
  };
  // Lower panel with a vertical diamond chain
  frame(F0 + 0.2, F1 - 0.2, 1.0, 2.95);
  const cx = (WALL_PANEL_W / 2) * s;
  reliefStrokes(L, (ctx) => {
    ctx.beginPath();
    // central stem with nested diamonds and "Y" forks like the reference
    const yA = Y(1.15);
    const yB = Y(2.8);
    ctx.moveTo(cx, yA);
    ctx.lineTo(cx, Y(1.35));
    for (const yc of [1.65, 2.35]) {
      const r = 0.3 * s;
      const yy = Y(yc);
      ctx.moveTo(cx, yy + r); ctx.lineTo(cx + r, yy); ctx.lineTo(cx, yy - r); ctx.lineTo(cx - r, yy); ctx.closePath();
      const r2 = r * 0.5;
      ctx.moveTo(cx, yy + r2); ctx.lineTo(cx + r2, yy); ctx.lineTo(cx, yy - r2); ctx.lineTo(cx - r2, yy); ctx.closePath();
    }
    ctx.moveTo(cx, Y(1.95)); ctx.lineTo(cx, Y(2.05));
    ctx.moveTo(cx, Y(2.65)); ctx.lineTo(cx, yB);
    // forks
    ctx.moveTo(cx, Y(2.72)); ctx.lineTo(cx - 0.42 * s, Y(2.86));
    ctx.moveTo(cx, Y(2.72)); ctx.lineTo(cx + 0.42 * s, Y(2.86));
    ctx.moveTo(cx, Y(1.28)); ctx.lineTo(cx - 0.42 * s, Y(1.12));
    ctx.moveTo(cx, Y(1.28)); ctx.lineTo(cx + 0.42 * s, Y(1.12));
  }, 0.055, 244, 138);
  // corner key-frets in the lower frame
  const fret = (x, y, sx, sy) => reliefStrokes(L, (ctx) => {
    ctx.beginPath();
    const u = 0.1 * s;
    ctx.moveTo(x, y);
    ctx.lineTo(x + sx * 2.4 * u, y);
    ctx.lineTo(x + sx * 2.4 * u, y + sy * 1.6 * u);
    ctx.lineTo(x + sx * 0.8 * u, y + sy * 1.6 * u);
    ctx.lineTo(x + sx * 0.8 * u, y + sy * 0.8 * u);
    ctx.lineTo(x + sx * 1.6 * u, y + sy * 0.8 * u);
  }, 0.035, 238, 134);
  fret((F0 + 0.38) * s, Y(2.77), 1, 1);
  fret((F1 - 0.38) * s, Y(2.77), -1, 1);
  fret((F0 + 0.38) * s, Y(1.18), 1, -1);
  fret((F1 - 0.38) * s, Y(1.18), -1, -1);

  // Rune frieze (bronze) 3.05–3.55 m
  const fy = Y(3.3);
  const fw = 0.5 * s;
  bandBase(L, F0 * s, fy, F1 * s, fy, fw, 0, BRONZE_TOP);
  // stone cartouche with raised bronze runes
  const cartX0 = (F0 + 0.55) * s;
  const cartX1 = (F1 - 0.55) * s;
  const cartH = fw * 0.62;
  const cart = (ctx) => {
    ctx.beginPath();
    ctx.moveTo(cartX0 + cartH * 0.5, fy - cartH / 2);
    ctx.lineTo(cartX1 - cartH * 0.5, fy - cartH / 2);
    ctx.arc(cartX1 - cartH * 0.5, fy, cartH / 2, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(cartX0 + cartH * 0.5, fy + cartH / 2);
    ctx.arc(cartX0 + cartH * 0.5, fy, cartH / 2, Math.PI / 2, Math.PI * 1.5);
    ctx.closePath();
  };
  cart(L.c); L.c.fillStyle = rgb(92, 88, 80); L.c.fill();
  cart(L.h); L.h.fillStyle = grey(BRONZE_TOP - 34); L.h.fill();
  cart(L.m); L.m.fillStyle = rm(0.85, 0); L.m.fill();
  bandRunes(L, cartX0 + cartH * 0.4, fy, cartX1 - cartH * 0.4, fy, fw * 0.95, BRONZE_TOP - 20, rand, 0.03, true);
  // knot "X" ends
  for (const ex of [F0 + 0.27, F1 - 0.27]) {
    L.each((ctx, k) => {
      ctx.beginPath();
      const r = 0.15 * s;
      ctx.moveTo(ex * s - r, fy - r); ctx.lineTo(ex * s + r, fy + r);
      ctx.moveTo(ex * s - r, fy + r); ctx.lineTo(ex * s + r, fy - r);
      ctx.lineWidth = 0.04 * s;
      ctx.lineCap = 'round';
      ctx.strokeStyle = k === 'c' ? rgb(...BRONZE_DARK) : k === 'h' ? grey(BRONZE_TOP - 36) : rm(0.5, 0.85);
      ctx.stroke();
    });
  }
  // thin bronze rails above and below the frieze
  for (const yy of [3.0, 3.6]) bandBase(L, F0 * s, Y(yy), F1 * s, Y(yy), 0.06 * s, 0, BRONZE_TOP - 6);

  // Upper knotwork panel 3.75–5.4 m: interlaced diamond lattice with key-fret hooks
  frame(F0 + 0.2, F1 - 0.2, 3.75, 5.4);
  reliefStrokes(L, (ctx) => {
    ctx.beginPath();
    const yc = Y(4.575);
    const hh = 0.55 * s;
    const hw = 0.9 * s;
    // big diamond + inner diamond
    ctx.moveTo(cx - hw, yc); ctx.lineTo(cx, yc - hh); ctx.lineTo(cx + hw, yc); ctx.lineTo(cx, yc + hh); ctx.closePath();
    ctx.moveTo(cx - hw * 0.45, yc); ctx.lineTo(cx, yc - hh * 0.45); ctx.lineTo(cx + hw * 0.45, yc); ctx.lineTo(cx, yc + hh * 0.45); ctx.closePath();
    // crossing ribbons forming the interlace
    ctx.moveTo(cx - hw * 1.25, yc - hh * 0.75); ctx.lineTo(cx + hw * 0.4, yc + hh * 0.55);
    ctx.moveTo(cx + hw * 1.25, yc - hh * 0.75); ctx.lineTo(cx - hw * 0.4, yc + hh * 0.55);
    ctx.moveTo(cx - hw * 1.25, yc + hh * 0.75); ctx.lineTo(cx + hw * 0.4, yc - hh * 0.55);
    ctx.moveTo(cx + hw * 1.25, yc + hh * 0.75); ctx.lineTo(cx - hw * 0.4, yc - hh * 0.55);
    // side loops
    for (const sx of [-1, 1]) {
      const lx = cx + sx * hw * 1.25;
      ctx.moveTo(lx, yc - hh * 0.75); ctx.lineTo(lx, yc + hh * 0.75);
      ctx.moveTo(lx, yc - hh * 0.3); ctx.lineTo(lx - sx * 0.22 * s, yc - hh * 0.3); ctx.lineTo(lx - sx * 0.22 * s, yc + hh * 0.3); ctx.lineTo(lx, yc + hh * 0.3);
    }
  }, 0.06, 246, 140);
  // Over/under breaks: small cuts where ribbons cross read as woven
  for (const [dx, dy] of [[-0.42, -0.08], [0.42, 0.08], [-0.42, 0.08], [0.42, -0.08]]) {
    const x = cx + dx * s;
    const y = Y(4.575) + dy * s * 3;
    L.h.fillStyle = grey(200);
    L.h.fillRect(x - 3, y - 3, 6, 6);
  }
  fret((F0 + 0.38) * s, Y(5.22), 1, 1);
  fret((F1 - 0.38) * s, Y(5.22), -1, 1);
  fret((F0 + 0.38) * s, Y(3.93), 1, -1);
  fret((F1 - 0.38) * s, Y(3.93), -1, -1);

  // Upper storey: recessed frame and a bronze roundel
  frame(F0 + 0.25, F1 - 0.25, 6.4, 11.1);
  const ry = Y(8.75);
  const ringPath = (r0, r1) => (ctx) => {
    ctx.beginPath();
    ctx.arc(cx, ry, r1 * s, 0, Math.PI * 2);
    ctx.arc(cx, ry, r0 * s, 0, Math.PI * 2, true);
  };
  bronzeShape(L, ringPath(0.36, 0.5), BRONZE_TOP);
  bronzeShape(L, ringPath(0.12, 0.22), BRONZE_TOP + 6);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    L.each((ctx, k) => {
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 0.22 * s, ry + Math.sin(a) * 0.22 * s);
      ctx.lineTo(cx + Math.cos(a) * 0.36 * s, ry + Math.sin(a) * 0.36 * s);
      ctx.lineWidth = 0.05 * s;
      ctx.strokeStyle = k === 'c' ? rgb(...BRONZE) : k === 'h' ? grey(BRONZE_TOP) : rm(0.4, 0.9);
      ctx.stroke();
    });
  }

  // ---- Plinth 0–0.62 m: carved base blocks with a running wave ----
  for (let i = 0; i < 3; i++) {
    paintStone(L, { x: (i / 3) * W, y: Y(0.62), w: W / 3, h: 0.62 * s }, { rand, gap: 5, jitter: 1.5, tone: 124, lift: 30, crackChance: 0.35 });
  }
  reliefStrokes(L, (ctx) => {
    ctx.beginPath();
    const yc = Y(0.3);
    const amp = 0.09 * s;
    for (let x = 0; x <= W; x += 2) {
      const y = yc + Math.sin((x / W) * Math.PI * 2 * 6) * amp;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.moveTo(0, yc);
    for (let x = 0; x <= W; x += 2) {
      const y = yc - Math.sin((x / W) * Math.PI * 2 * 6) * amp;
      ctx.lineTo(x, y);
    }
  }, 0.03, 250, 140);
  L.c.fillStyle = 'rgba(16,14,10,0.35)';
  L.c.fillRect(0, Y(0.62), W, 4);

  // ---- Bronze bands ----
  wallBand(L, 0.62, 0.16, rand);
  wallBand(L, 5.4, 0.16, rand);
  wallBand(L, 11.4, 0.14, rand);

  // ---- Cornices ----
  moulding(L, 5.56, 0.44, rand, 134);
  moulding(L, 11.54, 0.46, rand, 134);

  // ---- Pilasters straddling the seam (drawn at x = 0 and x = W so they wrap) ----
  for (const px of [0, WALL_PANEL_W]) {
    let y = 0.78;
    let k = 0;
    while (y < 11.4 - 0.05) {
      if (y > 5.38 && y < 6.0) { y = 6.0; continue; }
      const limit = y < 5.4 ? 5.4 : 11.4;
      const ch = Math.min(0.5 + (k % 2) * 0.08, limit - y);
      if (ch < 0.12) { y = limit; continue; }
      const widthM = k % 2 ? PIL_W : PIL_W * 0.94;
      paintStone(L, { x: (px - widthM / 2) * s, y: Y(y + ch), w: widthM * s, h: ch * s }, { rand, gap: 5, jitter: 1.5, tone: 128, lift: 34, crackChance: 0.35 });
      y += ch;
      k++;
    }
    // side shadows: pilaster stands proud of the field
    for (const side of [-1, 1]) {
      const ex = (px + side * PIL_W / 2) * s;
      const g = L.c.createLinearGradient(ex, 0, ex + side * 0.12 * s, 0);
      g.addColorStop(0, 'rgba(8,8,6,0.55)');
      g.addColorStop(1, 'rgba(8,8,6,0)');
      L.c.fillStyle = g;
      L.c.fillRect(Math.min(ex, ex + side * 0.12 * s), Y(11.4), 0.12 * s, (11.4 - 0.78) * s);
      L.h.fillStyle = grey(120);
      L.h.fillRect(ex - 2, Y(11.4), 4, (11.4 - 0.78) * s);
    }
    chevronBracket(L, px * s, Y(1.12), true, BRONZE_TOP + 8);
    chevronBracket(L, px * s, Y(5.05), false, BRONZE_TOP + 8);
    chevronBracket(L, px * s, Y(6.4), true, BRONZE_TOP + 8);
    chevronBracket(L, px * s, Y(11.05), false, BRONZE_TOP + 8);
  }
  // Re-assert bands over the pilasters (bands run through, as in the reference)
  wallBand(L, 0.62, 0.16, rand);
  wallBand(L, 5.4, 0.16, rand);

  // ---- Ivy: one climbing vine and one hanging from the upper cornice ----
  ivy(L, F0 + 0.35, 0.7, 4.6, rand, { spread: 0.3 });
  ivy(L, F1 - 0.5, 5.55, 3.9, rand, { hanging: true, spread: 0.25 });
  ivy(L, F0 + 1.1, 11.5, 9.6, rand, { hanging: true, spread: 0.3 });

  return finishSurface(L, {
    seed: 3301,
    periodX: 24,
    periodY: 72,
    mossAmount: 0.3,
    verdigris: 0.62,
    normalStrength: 2.4,
    ledgeMoss: 0.6,
  });
}

/** Generic weathered ashlar for loose blocks, stairs and puzzle masonry ('dark'). */
export function paintAshlarBlocks(size = 512, metres = 2.8, cavern = false) {
  const W = size;
  const s = W / metres;
  const L = new Layers(W, W, s);
  const rand = rng(cavern ? 9127 : 5113);
  L.fill(cavern ? '#1f2226' : '#292924', 55, 1, 0);
  // exact course count so the pattern wraps vertically
  const courses = 7;
  const course = metres / courses;
  let y = 0;
  for (let r = 0; r < courses; r++) {
    let x = -(r % 2) * 0.35 - rand() * 0.2;
    while (x < metres) {
      const len = 0.55 + rand() * 0.6;
      const rect = { x: x * s, y: W - (y + course) * s, w: len * s, h: course * s };
      const tone = cavern ? 98 : 112;
      const warm = cavern ? -8 : 0;
      paintStone(L, rect, { rand, gap: 4, jitter: 1.8, tone, warm, crackChance: 0.35 });
      if (rect.x + rect.w > W) paintStone(L, { ...rect, x: rect.x - W }, { rand: rng(r * 31 + 7), gap: 4, jitter: 1.8, tone, warm, crackChance: 0 });
      if (rect.x < 0) paintStone(L, { ...rect, x: rect.x + W }, { rand: rng(r * 37 + 3), gap: 4, jitter: 1.8, tone, warm, crackChance: 0 });
      x += len;
    }
    y += course;
  }
  return finishSurface(L, {
    seed: cavern ? 222 : 111,
    periodX: 24,
    periodY: 24,
    mossAmount: cavern ? 0.1 : 0.4,
    verdigris: 0.5,
    normalStrength: 2.4,
  });
}

// ---------------------------------------------------------------------------
// 3. SANCTUARY DEEP WATER HAZARD — one whirlpool per 4 m tile
// ---------------------------------------------------------------------------
/**
 * Dark churning hazard water. The centre of each tile holds a spiral whirlpool that the
 * material spins rigidly in its shader; the outer ring (r > 0.42 tile) is kept rotationally
 * even so the spin never shows a seam, and the corners are seamless periodic chop.
 * Returns color, normal, mask (G roughness) and emissive (arcane hazard glow) canvases.
 */
export function paintHazardWater(size = 512) {
  const W = size;
  const color = makeCanvas(W, W);
  const emissive = makeCanvas(W, W);
  const mask = makeCanvas(W, W);
  const cctx = color.getContext('2d', { willReadFrequently: true });
  const ectx = emissive.getContext('2d', { willReadFrequently: true });
  const mctx = mask.getContext('2d', { willReadFrequently: true });
  const cImg = cctx.createImageData(W, W);
  const eImg = ectx.createImageData(W, W);
  const mImg = mctx.createImageData(W, W);
  const h = new Float32Array(W * W);

  const chop = fbm([
    { n: periodicNoise(6, 6, 501), w: 0.5 },
    { n: periodicNoise(14, 14, 502), w: 0.3 },
    { n: periodicNoise(34, 34, 503), w: 0.2 },
  ]);
  const streak = periodicNoise(48, 48, 504);
  const arms = 3;
  const tight = 5.5;

  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const v = y / W;
      const dx = u - 0.5;
      const dy = v - 0.5;
      const r = Math.hypot(dx, dy);
      const th = Math.atan2(dy, dx);
      // Calm, rotationally even band where the shader's spin fades out (r 0.36-0.46), so the
      // spinning vortex never shears or shows a seam against the still outer water.
      const band = smooth(0.33, 0.37, r) * smooth(0.48, 0.45, r);
      const n = chop(u, v) * (1 - band) + 0.42 * band;

      // Spiral foam arms, strongest mid-radius, gone by r = 0.42 (rotationally even beyond)
      const phase = th * arms + Math.log(r + 0.015) * tight + (n - 0.5) * 2.2;
      const arm = Math.pow(Math.max(0, Math.sin(phase)), 6);
      const spiralK = smooth(0.36, 0.26, r) * smooth(0.02, 0.09, r);
      const fineStreak = Math.pow(Math.max(0, Math.sin(phase * 3.0 + streak(u, v) * 3)), 10) * 0.5;
      const foamSpiral = clamp01((arm + fineStreak) * spiralK);
      // Outer chop foam (periodic, seamless), faded inside the vortex
      const outerK = smooth(0.3, 0.46, r);
      const foamChop = clamp01((n - 0.66) * 3) * outerK;
      const foam = Math.max(foamSpiral, foamChop * 0.8) * (1 - band);

      // Funnel: the eye sinks and darkens
      const eye = Math.exp(-(r * r) / 0.006);
      const depthTone = 1 - eye * 0.85;

      const br = 14 + n * 18;
      const bg = 46 + n * 34;
      const bb = 52 + n * 30;
      const i = (y * W + x) * 4;
      cImg.data[i] = (br + foam * 140) * depthTone;
      cImg.data[i + 1] = (bg + foam * 150) * depthTone;
      cImg.data[i + 2] = (bb + foam * 140) * depthTone;
      cImg.data[i + 3] = 255;

      // Arcane hazard glow: faint along the spiral arms, a ring around the eye
      const ring = Math.exp(-Math.pow((r - 0.07) / 0.025, 2));
      const glow = clamp01(foamSpiral * 0.3 + ring * 0.8 + n * 0.05 * (1 - band));
      eImg.data[i] = glow * 40;
      eImg.data[i + 1] = glow * 230;
      eImg.data[i + 2] = glow * 190;
      eImg.data[i + 3] = 255;

      mImg.data[i] = 255;
      mImg.data[i + 1] = (0.1 + foam * 0.45) * 255;
      mImg.data[i + 2] = 0;
      mImg.data[i + 3] = 255;

      h[y * W + x] = n * 0.35 + foam * 0.25 - eye * 0.6 * smooth(0.0, 0.2, 0.2 - r);
    }
  }
  cctx.putImageData(cImg, 0, 0);
  ectx.putImageData(eImg, 0, 0);
  mctx.putImageData(mImg, 0, 0);
  const normal = normalCanvasFromHeight(h, W, W, 6.0);
  return { color, normal, mask, emissive };
}

/** Soft drifting mist (white, alpha from periodic noise) for layers above hazard water. */
export function paintMist(size = 256) {
  const W = size;
  const c = makeCanvas(W, W);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const img = ctx.createImageData(W, W);
  const n = fbm([
    { n: periodicNoise(4, 4, 801), w: 0.6 },
    { n: periodicNoise(10, 10, 802), w: 0.4 },
  ]);
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const a = smooth(0.42, 0.78, n(x / W, y / W));
      const i = (y * W + x) * 4;
      img.data[i] = 215;
      img.data[i + 1] = 240;
      img.data[i + 2] = 235;
      img.data[i + 3] = a * 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// ---------------------------------------------------------------------------
// 4. SANCTUARY GRASS BLOCK — meadow turf ground for a 4 m bed
// ---------------------------------------------------------------------------
export function paintMeadowTurf(size = 512) {
  const W = size;
  const s = W / 4;
  const L = new Layers(W, W, s);
  const rand = rng(31337);
  L.fill('#2f3a1e', 120, 1, 0);

  const wrapDraw = (x, y, r, fn) => {
    for (const ox of [-W, 0, W]) {
      for (const oy of [-W, 0, W]) {
        const px = x + ox;
        const py = y + oy;
        if (px < -r || px > W + r || py < -r || py > W + r) continue;
        fn(px, py);
      }
    }
  };

  // Soil / moss mottling
  for (let i = 0; i < 220; i++) {
    const x = rand() * W;
    const y = rand() * W;
    const r = 6 + rand() * 26;
    const mossy = rand() < 0.6;
    wrapDraw(x, y, r, (px, py) => {
      const g = L.c.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, mossy ? 'rgba(74,104,40,0.55)' : 'rgba(70,56,36,0.45)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      L.c.fillStyle = g;
      L.c.fillRect(px - r, py - r, r * 2, r * 2);
    });
  }

  // Dense blades: short strokes leaning in a gentle common direction
  for (let i = 0; i < 9000; i++) {
    const x = rand() * W;
    const y = rand() * W;
    const len = 4 + rand() * 11;
    const ang = -Math.PI / 2 + (rand() - 0.5) * 1.3;
    const shade = 0.7 + rand() * 0.6;
    const dry = rand() < 0.08;
    const cr = dry ? 128 * shade : 56 * shade;
    const cg = dry ? 120 * shade : (96 + rand() * 40) * shade;
    const cb = dry ? 62 * shade : 32 * shade;
    wrapDraw(x, y, len, (px, py) => {
      L.c.strokeStyle = rgb(cr, cg, cb, 0.9);
      L.c.lineWidth = 1 + rand() * 0.8;
      L.c.beginPath();
      L.c.moveTo(px, py);
      L.c.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len);
      L.c.stroke();
      L.h.strokeStyle = grey(150 + rand() * 90);
      L.h.lineWidth = 1.4;
      L.h.beginPath();
      L.h.moveTo(px, py);
      L.h.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len);
      L.h.stroke();
    });
  }

  // Clover patches (three round leaflets)
  for (let p = 0; p < 18; p++) {
    const cx = rand() * W;
    const cy = rand() * W;
    const count = 6 + Math.floor(rand() * 10);
    for (let k = 0; k < count; k++) {
      const x = cx + (rand() - 0.5) * 34;
      const y = cy + (rand() - 0.5) * 34;
      const r = 2.4 + rand() * 1.8;
      const rot = rand() * Math.PI * 2;
      wrapDraw(x, y, r * 3, (px, py) => {
        for (let l = 0; l < 3; l++) {
          const a = rot + (l * Math.PI * 2) / 3;
          L.c.fillStyle = rgb(70 + rand() * 20, 132 + rand() * 30, 52);
          L.c.beginPath();
          L.c.arc(px + Math.cos(a) * r, py + Math.sin(a) * r, r, 0, Math.PI * 2);
          L.c.fill();
          L.h.fillStyle = grey(230);
          L.h.beginPath();
          L.h.arc(px + Math.cos(a) * r, py + Math.sin(a) * r, r, 0, Math.PI * 2);
          L.h.fill();
        }
      });
    }
  }

  // Small yellow and white wildflowers
  for (let i = 0; i < 70; i++) {
    const x = rand() * W;
    const y = rand() * W;
    const yellow = rand() < 0.7;
    const r = 1.8 + rand() * 1.6;
    wrapDraw(x, y, r * 2, (px, py) => {
      L.c.fillStyle = yellow ? 'rgb(236,196,52)' : 'rgb(236,232,214)';
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        L.c.beginPath();
        L.c.arc(px + Math.cos(a) * r, py + Math.sin(a) * r, r * 0.7, 0, Math.PI * 2);
        L.c.fill();
      }
      L.c.fillStyle = yellow ? 'rgb(170,110,30)' : 'rgb(230,190,60)';
      L.c.beginPath();
      L.c.arc(px, py, r * 0.55, 0, Math.PI * 2);
      L.c.fill();
      L.h.fillStyle = grey(250);
      L.h.beginPath();
      L.h.arc(px, py, r * 1.6, 0, Math.PI * 2);
      L.h.fill();
    });
  }

  return finishSurface(L, {
    seed: 4242,
    periodX: 32,
    periodY: 32,
    mossAmount: 0,
    verdigris: 0,
    normalStrength: 1.8,
    grainAmp: 0.12,
    heightGrain: 0.04,
  });
}
