import * as THREE from 'three';

/**
 * Shared procedural materials for the concept-sheet assets (Dec 2026):
 * floor buttons, sliding doors, arch ribs and the slow-motion fields.
 *
 * Everything is painted once on a canvas and cached at module level, so every
 * pressure plate, door and rib in the game shares the same few textures and
 * materials (cheap on the Performance preset). Entities build their meshes
 * before they know about the world, which is why this lives outside TextureFactory.
 */

const cache = new Map();

function once(key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h = w) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function texture(c, { srgb = true, repeat = true } = {}) {
  if (!c) return null;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Draws one angular, futhark-like rune centred on (x, y). */
export function drawRune(ctx, x, y, h, rand) {
  const w = h * 0.55;
  ctx.beginPath();
  // Stave
  ctx.moveTo(x, y - h * 0.5);
  ctx.lineTo(x, y + h * 0.5);
  const branches = 1 + Math.floor(rand() * 3);
  for (let i = 0; i < branches; i++) {
    const sy = y - h * 0.5 + rand() * h * 0.6;
    const dir = rand() < 0.5 ? -1 : 1;
    const ey = sy + (rand() < 0.5 ? h * 0.3 : -h * 0.15);
    ctx.moveTo(x, sy);
    ctx.lineTo(x + dir * w * (0.5 + rand() * 0.5), ey);
    if (rand() < 0.35) ctx.lineTo(x, ey + h * 0.25);
  }
  ctx.stroke();
}

function paintRuneRow(ctx, x0, x1, y, h, rand, gap = 0.9) {
  let x = x0 + h * 0.5;
  while (x < x1 - h * 0.4) {
    drawRune(ctx, x, y, h, rand);
    x += h * (gap + rand() * 0.25);
  }
}

// -----------------------------------------------------------------------------
// Weathered Sanctuary stone (cracked grey-beige blocks)
// -----------------------------------------------------------------------------
function paintStone(seed = 11, joints = true) {
  const size = 256;
  const c = canvas(size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const rand = seeded(seed);
  ctx.fillStyle = '#8a8478';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 140; i++) {
    const x = rand() * size, y = rand() * size, r = 6 + rand() * 26;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const dark = rand() < 0.5;
    g.addColorStop(0, dark ? 'rgba(60,58,50,0.22)' : 'rgba(178,170,152,0.20)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Moss tint in low spots
  for (let i = 0; i < 18; i++) {
    const x = rand() * size, y = rand() * size, r = 4 + rand() * 12;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(78,104,52,0.35)');
    g.addColorStop(1, 'rgba(78,104,52,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Hairline cracks
  ctx.strokeStyle = 'rgba(38,34,28,0.55)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 9; i++) {
    let x = rand() * size, y = rand() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 6; k++) {
      x += (rand() - 0.5) * 34;
      y += (rand() - 0.3) * 30;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  if (!joints) return c;
  // Block joints
  ctx.fillStyle = 'rgba(40,38,32,0.6)';
  ctx.fillRect(0, 0, size, 3);
  ctx.fillRect(0, 0, 3, size);
  ctx.fillRect(size * 0.5, size * 0.5, 3, size * 0.5);
  ctx.fillRect(0, size * 0.5, size, 3);
  return c;
}

export function getStoneMaterial() {
  return once('stone', () => new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texture(paintStone(11)),
    roughness: 0.88,
    metalness: 0.04,
  }));
}

// -----------------------------------------------------------------------------
// Aged verdigris bronze (teal patina over warm bronze)
// -----------------------------------------------------------------------------
function paintVerdigris() {
  const size = 256;
  const c = canvas(size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const rand = seeded(4242);
  ctx.fillStyle = '#7a5a34';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 60; i++) {
    const y = rand() * size;
    ctx.fillStyle = rand() < 0.5 ? 'rgba(170,120,66,0.18)' : 'rgba(60,40,22,0.16)';
    ctx.fillRect(0, y, size, 1 + rand() * 3);
  }
  for (let i = 0; i < 46; i++) {
    const x = rand() * size, y = rand() * size, r = 8 + rand() * 30;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        g.addColorStop(0, 'rgba(84,170,146,0.6)');
        g.addColorStop(0.6, 'rgba(70,146,124,0.30)');
        g.addColorStop(1, 'rgba(70,146,124,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
  }
  return c;
}

export function getVerdigrisMaterial() {
  return once('verdigris', () => new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texture(paintVerdigris()),
    roughness: 0.46,
    metalness: 0.62,
  }));
}

// -----------------------------------------------------------------------------
// Ancient petrified wood planks (door leaves)
// -----------------------------------------------------------------------------
function paintWood() {
  const w = 256, h = 512;
  const c = canvas(w, h);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const rand = seeded(777);
  ctx.fillStyle = '#5b3f27';
  ctx.fillRect(0, 0, w, h);
  const planks = 4;
  const pw = w / planks;
  for (let p = 0; p < planks; p++) {
    const x0 = p * pw;
    ctx.fillStyle = `rgba(${90 + rand() * 30},${60 + rand() * 20},${36 + rand() * 12},0.55)`;
    ctx.fillRect(x0, 0, pw, h);
    // Grain
    for (let i = 0; i < 26; i++) {
      const gx = x0 + rand() * pw;
      ctx.strokeStyle = rand() < 0.5 ? 'rgba(40,26,14,0.35)' : 'rgba(140,104,66,0.22)';
      ctx.lineWidth = 0.6 + rand() * 1.4;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      for (let y = 0; y <= h; y += 32) ctx.lineTo(gx + Math.sin(y * 0.02 + i) * 2.4, y);
      ctx.stroke();
    }
    // Knot
    if (rand() < 0.7) {
      const kx = x0 + pw * (0.3 + rand() * 0.4), ky = rand() * h;
      ctx.strokeStyle = 'rgba(36,22,12,0.55)';
      ctx.lineWidth = 1.4;
      for (let r = 2; r < 10; r += 3) {
        ctx.beginPath();
        ctx.ellipse(kx, ky, r * 0.6, r * 1.4, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Plank gap
    ctx.fillStyle = 'rgba(20,12,6,0.85)';
    ctx.fillRect(x0, 0, 2.5, h);
  }
  return c;
}

export function getWoodMaterial() {
  return once('wood', () => new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texture(paintWood()),
    roughness: 0.82,
    metalness: 0.02,
  }));
}

// -----------------------------------------------------------------------------
// Glowing rune strip (white glyphs on black; used as an additive/alpha map)
// -----------------------------------------------------------------------------
function paintRuneStrip() {
  const w = 512, h = 64;
  const c = canvas(w, h);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const rand = seeded(1312);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  paintRuneRow(ctx, 6, w - 6, h * 0.5, h * 0.62, rand, 0.95);
  return c;
}

export function getRuneStripTexture() {
  return once('runeStrip', () => texture(paintRuneStrip()));
}

/** Additive cyan rune glyphs (arch rib undersides, door rune bands). */
export function getRuneGlowMaterial(color = 0x6ff3ff) {
  return once(`runeGlow:${color}`, () => new THREE.MeshBasicMaterial({
    color,
    map: getRuneStripTexture(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  }));
}

// -----------------------------------------------------------------------------
// Pressure plate top: carved concentric rune rings + 8-point sigil
// Returns { map, emissiveMap } painted on two canvases with the same layout.
// -----------------------------------------------------------------------------
function paintPlateTop() {
  const size = 512;
  const col = canvas(size);
  const glow = canvas(size);
  if (!col || !glow) return { map: null, emissiveMap: null };
  const a = col.getContext('2d');
  const g = glow.getContext('2d');
  const stone = paintStone(29, false);
  if (stone) {
    a.drawImage(stone, 0, 0, size, size);
  } else {
    a.fillStyle = '#8a8478';
    a.fillRect(0, 0, size, size);
  }
  g.fillStyle = '#000';
  g.fillRect(0, 0, size, size);
  const cx = size / 2, cy = size / 2;

  // Carved rings
  a.strokeStyle = 'rgba(40,36,30,0.85)';
  for (const [r, lw] of [[250, 6], [214, 4], [160, 4], [120, 3]]) {
    a.lineWidth = lw;
    a.beginPath();
    a.arc(cx, cy, r, 0, Math.PI * 2);
    a.stroke();
  }

  // Rune ring between r = 160 and 214
  const count = 22;
  a.lineCap = g.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2;
    for (const [ctx, style, lw] of [[a, 'rgba(36,32,26,0.9)', 5], [g, '#ffffff', 4]]) {
      ctx.save();
      ctx.translate(cx + Math.cos(ang) * 187, cy + Math.sin(ang) * 187);
      ctx.rotate(ang + Math.PI * 0.5);
      ctx.strokeStyle = style;
      ctx.lineWidth = lw;
      const r2 = seeded(9000 + i);
      drawRune(ctx, 0, 0, 34, r2);
      ctx.restore();
    }
  }

  // 8-point star sigil
  const star = (ctx, style, lw) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'miter';
    ctx.beginPath();
    for (let i = 0; i <= 16; i++) {
      const ang = (i / 16) * Math.PI * 2 - Math.PI * 0.5;
      const r = i % 2 === 0 ? 112 : 46;
      const x = cx + Math.cos(ang) * r, y = cy + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.stroke();
  };
  star(a, 'rgba(36,32,26,0.9)', 8);
  star(g, '#ffffff', 6);

  // Glow dots at the star tips
  g.fillStyle = '#ffffff';
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 - Math.PI * 0.5 + Math.PI / 8;
    g.beginPath();
    g.arc(cx + Math.cos(ang) * 140, cy + Math.sin(ang) * 140, 6, 0, Math.PI * 2);
    g.fill();
  }
  // Hot core
  const core = g.createRadialGradient(cx, cy, 0, cx, cy, 34);
  core.addColorStop(0, '#ffffff');
  core.addColorStop(1, 'rgba(255,255,255,0.25)');
  g.fillStyle = core;
  g.beginPath();
  g.arc(cx, cy, 32, 0, Math.PI * 2);
  g.fill();

  return {
    map: texture(col, { repeat: false }),
    emissiveMap: texture(glow, { repeat: false }),
  };
}

export function getPlateTopTextures() {
  return once('plateTop', paintPlateTop);
}

// -----------------------------------------------------------------------------
// Monolith face rune column (Slow-Motion Arena anchor monoliths)
// -----------------------------------------------------------------------------
function paintMonolithRunes() {
  const w = 64, h = 256;
  const c = canvas(w, h);
  if (!c) return null;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  const rand = seeded(3031);
  for (let y = 26; y < h - 20; y += 34) drawRune(ctx, w / 2, y, 24, rand);
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 6, w - 20, h - 12);
  return c;
}

export function getMonolithRuneTexture() {
  return once('monolithRunes', () => texture(paintMonolithRunes(), { repeat: false }));
}

/** Tiny round soft sprite for chronal particles. */
export function getSoftDotTexture() {
  return once('softDot', () => {
    const c = canvas(64);
    if (!c) return null;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const dot = texture(c, { repeat: false });
    dot.userData.shared = true;
    return dot;
  });
}

/**
 * Replaces a (non-indexed or indexed) geometry's UVs with world-scaled box projection,
 * so long stone lintels and jambs keep square, unstretched texture.
 */
export function applyBoxProjectionUVs(geo, metresPerTile = 1.4) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  const k = 1 / metresPerTile;
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    let u, v;
    if (nx >= ny && nx >= nz) { u = z; v = y; } else if (ny >= nz) { u = x; v = z; } else { u = x; v = y; }
    uv[i * 2] = u * k;
    uv[i * 2 + 1] = v * k;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}
