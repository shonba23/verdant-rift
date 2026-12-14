import * as THREE from 'three';

/**
 * The gauntlet's forearm, built to shon's "Rift Hand" concept sheet (14 Dec): an aged verdigris
 * bronze vambrace with runic inlay, a shield-shaped dorsal plate that ends in a point, a hinge
 * strap at the wrist, rivets, a raised boss, leather straps round the underside, and a dark
 * leather sleeve that carries on out of frame so the arm never ends in mid-air.
 *
 * Built in the GLB's own model space (fingers +Y, back of the hand +Z, wrist at y = 0, the hand
 * mesh's forearm cut at ARM_CUT_Y), so it rides inside the same scaled/posed group as the hand.
 * One canvas texture, one bronze + one leather material, ~3k triangles.
 */

/** Model-space Y below which the GLB's own (short, dark) vambrace is clipped away. */
export const ARM_CUT_Y = -0.105;

// Forearm axis centre in model space (measured from the GLB's cuff; X already mirrored).
const CX = -0.035;
const CZ = 0.04;
const TOP_Y = -0.09;
const PLATE_BOTTOM_Y = -1.42;
const SHELL_BOTTOM_Y = -1.55;
const SLEEVE_BOTTOM_Y = -3.4;
const R_TOP = 0.232;
const R_BOTTOM = 0.3;

const radiusAt = (y) => {
  const t = THREE.MathUtils.clamp((TOP_Y - y) / (TOP_Y - SHELL_BOTTOM_Y), 0, 1);
  return R_TOP + (R_BOTTOM - R_TOP) * t;
};

function makeCanvas(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Seeded random so the patina is the same every run. */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Bronze plate texture: warm aged bronze, verdigris pooled in the recesses, a raised border,
 * a scroll-and-rune inlay down both sides, and the boss emblem. Also used as the bump map.
 */
function paintBronze(size = 512) {
  const c = makeCanvas(size, size);
  const ctx = c?.getContext?.('2d');
  if (!ctx) return null;
  const r = rng(7);
  const S = size;

  const base = ctx.createLinearGradient(0, 0, S, S);
  base.addColorStop(0, '#8e6c3c');
  base.addColorStop(0.5, '#765630');
  base.addColorStop(1, '#88663a');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);

  // Verdigris blooms
  for (let i = 0; i < 70; i++) {
    const x = r() * S, y = r() * S, rad = 10 + r() * 46;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, `rgba(84, 126, 104, ${0.25 + r() * 0.3})`);
    g.addColorStop(1, 'rgba(78, 128, 108, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // Fine scratches / wear
  ctx.lineWidth = 1;
  for (let i = 0; i < 160; i++) {
    const x = r() * S, y = r() * S, l = 6 + r() * 22, a = r() * Math.PI;
    ctx.strokeStyle = r() < 0.5 ? 'rgba(220,180,120,0.18)' : 'rgba(40,28,14,0.22)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }

  // Raised border (light edge + dark recess with verdigris)
  const inset = S * 0.06;
  ctx.lineWidth = S * 0.035;
  ctx.strokeStyle = 'rgba(60, 88, 70, 0.8)';
  ctx.strokeRect(inset, inset, S - inset * 2, S - inset * 2);
  ctx.lineWidth = S * 0.012;
  ctx.strokeStyle = '#d6ad6a';
  ctx.strokeRect(inset * 0.55, inset * 0.55, S - inset * 1.1, S - inset * 1.1);

  // Engraved runic inlay down both sides: a recessed channel with scrolls and glyphs
  // Runes as stroke lists (unit box, y down), so they don't depend on the player's fonts
  const glyphs = [
    [[0.3, 0, 0.3, 1], [0.3, 0, 0.75, 0.25], [0.75, 0.25, 0.3, 0.5], [0.3, 0.5, 0.75, 1]],
    [[0.5, 0, 0.15, 0.4], [0.5, 0, 0.85, 0.4], [0.15, 0.4, 0.85, 1], [0.85, 0.4, 0.15, 1]],
    [[0.5, 0, 0.5, 1], [0.15, 0, 0.5, 0.4], [0.85, 0, 0.5, 0.4]],
    [[0.3, 0, 0.3, 1], [0.3, 0.15, 0.8, 0.4], [0.3, 0.45, 0.8, 0.7]],
    [[0.15, 0, 0.15, 1], [0.85, 0, 0.85, 1], [0.15, 0, 0.85, 1], [0.85, 0, 0.15, 1]],
    [[0.15, 0, 0.85, 1], [0.85, 0, 0.15, 1]],
  ];
  const drawRune = (strokes, cx, cy, size) => {
    ctx.beginPath();
    for (const [x0, y0, x1, y1] of strokes) {
      ctx.moveTo(cx + (x0 - 0.5) * size, cy + (y0 - 0.5) * size);
      ctx.lineTo(cx + (x1 - 0.5) * size, cy + (y1 - 0.5) * size);
    }
    ctx.stroke();
  };
  for (const side of [0.2, 0.8]) {
    const x = S * side;
    ctx.fillStyle = 'rgba(58, 66, 46, 0.92)';
    ctx.fillRect(x - S * 0.07, S * 0.12, S * 0.14, S * 0.76);
    ctx.strokeStyle = '#c99a58';
    ctx.lineWidth = 3;
    ctx.strokeRect(x - S * 0.07, S * 0.12, S * 0.14, S * 0.76);
    for (let i = 0; i < 6; i++) {
      const y = S * (0.19 + i * 0.12);
      if (i % 2 === 0) {
        ctx.strokeStyle = '#d8b274';
        ctx.lineWidth = 3;
        drawRune(glyphs[(i + (side > 0.5 ? 3 : 0)) % glyphs.length], x, y, S * 0.065);
      } else {
        // scroll curl
        ctx.strokeStyle = '#d8b274';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, S * 0.03, Math.PI * 0.2, Math.PI * 1.7);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + S * 0.012, y + S * 0.006, S * 0.014, Math.PI * 1.1, Math.PI * 2.4);
        ctx.stroke();
      }
    }
  }

  // Centre emblem: concentric arcs round the boss (the boss itself is a mesh)
  ctx.strokeStyle = '#d2a764';
  ctx.lineWidth = 4;
  for (const rad of [0.09, 0.13]) {
    ctx.beginPath();
    ctx.arc(S * 0.5, S * 0.66, S * rad, Math.PI * 0.75, Math.PI * 2.25);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(S * 0.5, S * 0.18);
  ctx.lineTo(S * 0.5, S * 0.5);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

const PLATE_TOP_Y = TOP_Y - 0.1;
const PLATE_W = 0.25;
/** Half-width (arc length) of the shield plate at height y: straight sides, pointed bottom. */
function plateHalfWidth(y) {
  const kneeY = PLATE_BOTTOM_Y + 0.32;
  if (y >= kneeY) return PLATE_W * (0.86 + 0.14 * (PLATE_TOP_Y - y) / (PLATE_TOP_Y - kneeY));
  return PLATE_W * Math.max(0, (y - PLATE_BOTTOM_Y) / (kneeY - PLATE_BOTTOM_Y));
}

/**
 * The dorsal plate as a curved grid hugging the shell: a raised face plus a wall along its edge,
 * so it reads as a thick forged plate. UVs keep the canvas inlay upright and uncompressed.
 */
function buildPlateGeo(lift, depth, nu = 12, nv = 26) {
  const pos = [];
  const uvs = [];
  const idx = [];
  const place = (x, y, h) => {
    const rad = radiusAt(y) + h;
    const a = x / radiusAt(y);
    return [CX + Math.sin(a) * rad, y, CZ + Math.cos(a) * rad];
  };
  const uvOf = (x, y) => [(x + PLATE_W) / (2 * PLATE_W), (y - PLATE_BOTTOM_Y) / (PLATE_TOP_Y - PLATE_BOTTOM_Y)];
  // Face
  for (let j = 0; j <= nv; j++) {
    const y = PLATE_TOP_Y + (PLATE_BOTTOM_Y - PLATE_TOP_Y) * (j / nv);
    const w = plateHalfWidth(y);
    for (let i = 0; i <= nu; i++) {
      const x = -w + 2 * w * (i / nu);
      pos.push(...place(x, y, lift + depth));
      uvs.push(...uvOf(x, y));
    }
  }
  const row = nu + 1;
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * row + i, b = a + 1, c = a + row, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  // Edge wall: walk the outline (top edge, right side down, left side up) and drop it to the shell
  const outline = [];
  for (let i = 0; i <= nu; i++) outline.push([-plateHalfWidth(PLATE_TOP_Y) + 2 * plateHalfWidth(PLATE_TOP_Y) * (i / nu), PLATE_TOP_Y]);
  for (let j = 1; j <= nv; j++) {
    const y = PLATE_TOP_Y + (PLATE_BOTTOM_Y - PLATE_TOP_Y) * (j / nv);
    outline.push([plateHalfWidth(y), y]);
  }
  for (let j = nv - 1; j >= 0; j--) {
    const y = PLATE_TOP_Y + (PLATE_BOTTOM_Y - PLATE_TOP_Y) * (j / nv);
    outline.push([-plateHalfWidth(y), y]);
  }
  const base = pos.length / 3;
  for (const [x, y] of outline) {
    pos.push(...place(x, y, lift + depth), ...place(x, y, lift - 0.01));
    const [u, v] = uvOf(x, y);
    uvs.push(u, v, u, v);
  }
  for (let k = 0; k < outline.length - 1; k++) {
    const a = base + k * 2, b = a + 1, c = a + 2, d = a + 3;
    idx.push(a, b, c, c, b, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Open, gently flared tube along the forearm (shell, collar, straps, sleeve). */
function tube(yTop, yBottom, rTop, rBottom, segs = 28, thetaStart = 0, thetaLength = Math.PI * 2) {
  const h = yTop - yBottom;
  const geo = new THREE.CylinderGeometry(rTop, rBottom, h, segs, 1, true, thetaStart, thetaLength);
  geo.translate(CX, (yTop + yBottom) * 0.5, CZ);
  return geo;
}

/**
 * Builds the vambrace group. `track` registers geometries/materials/textures for disposal.
 * @param {{geo: Function, mat: Function, tex: Function}} track
 */
export function buildRiftVambrace(track = {}) {
  const tg = track.geo || ((g) => g);
  const tm = track.mat || ((m) => m);
  const tt = track.tex || ((t) => t);

  const group = new THREE.Group();
  group.name = 'RiftVambrace';

  const bronzeTex = paintBronze(512);
  if (bronzeTex) tt(bronzeTex);
  const bronze = tm(new THREE.MeshStandardMaterial({
    color: bronzeTex ? 0xffffff : 0x8a6634,
    map: bronzeTex,
    bumpMap: bronzeTex,
    bumpScale: 1.2,
    metalness: 0.82,
    roughness: 0.46,
    side: THREE.DoubleSide,
  }));
  // Plain bronze (no inlay) for trims, hinge, rivets and the shell, tinted toward verdigris
  const trim = tm(new THREE.MeshStandardMaterial({
    color: 0x8f6c3c, metalness: 0.88, roughness: 0.42,
  }));
  const patina = tm(new THREE.MeshStandardMaterial({
    color: 0x6f6a4c, metalness: 0.7, roughness: 0.55,
    map: bronzeTex,
  }));
  const leather = tm(new THREE.MeshStandardMaterial({
    color: 0x3b2a1d, metalness: 0.0, roughness: 0.82,
  }));
  const sleeveMat = tm(new THREE.MeshStandardMaterial({
    color: 0x1d1a18, metalness: 0.0, roughness: 0.9,
  }));

  const add = (geo, mat) => {
    const m = new THREE.Mesh(tg(geo), mat);
    m.frustumCulled = false;
    group.add(m);
    return m;
  };

  // Main shell: the round bronze cuff, flaring toward the elbow
  add(tube(TOP_Y - 0.06, SHELL_BOTTOM_Y, R_TOP + 0.004, R_BOTTOM, 32), patina);
  // Dark leather sleeve carrying the forearm on out of frame
  add(tube(SHELL_BOTTOM_Y + 0.05, SLEEVE_BOTTOM_Y, R_BOTTOM - 0.02, R_BOTTOM + 0.06, 20), sleeveMat);

  // Wrist collar: a thick rolled rim right under the hand (hides the cut in the hand mesh)
  const collar = tg(new THREE.TorusGeometry(R_TOP + 0.012, 0.03, 8, 32));
  collar.rotateX(Math.PI * 0.5);
  collar.translate(CX, TOP_Y - 0.01, CZ);
  add(collar, trim);
  add(tube(TOP_Y - 0.01, TOP_Y - 0.1, R_TOP + 0.02, R_TOP + 0.024, 32), trim);
  // Flared lip at the elbow end
  const lip = tg(new THREE.TorusGeometry(R_BOTTOM + 0.008, 0.026, 8, 32));
  lip.rotateX(Math.PI * 0.5);
  lip.translate(CX, SHELL_BOTTOM_Y + 0.02, CZ);
  add(lip, trim);

  // Dorsal shield plate with the runic inlay, ending in a point
  add(buildPlateGeo(0.012, 0.03), bronze);

  // Hinge at the wrist: knuckle, pin caps and the strap that loops up over the collar
  const knuckle = tg(new THREE.CylinderGeometry(0.03, 0.03, 0.15, 12));
  knuckle.rotateZ(Math.PI * 0.5);
  const kr = radiusAt(TOP_Y - 0.2) + 0.075;
  knuckle.translate(CX, TOP_Y - 0.2, CZ + kr);
  add(knuckle, trim);
  const strapGeo = tg(new THREE.BoxGeometry(0.09, 0.2, 0.022));
  strapGeo.translate(CX, TOP_Y - 0.1, CZ + kr - 0.005);
  add(strapGeo, trim);
  const loopGeo = tg(new THREE.TorusGeometry(0.04, 0.012, 6, 14, Math.PI));
  loopGeo.translate(CX, TOP_Y + 0.0, CZ + kr - 0.005);
  add(loopGeo, trim);

  // Raised boss on the lower plate, with a ring round it
  const bossY = PLATE_BOTTOM_Y + 0.46;
  const bossR = radiusAt(bossY) + 0.06;
  const boss = tg(new THREE.SphereGeometry(0.05, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5));
  boss.rotateX(Math.PI * 0.5);
  boss.translate(CX, bossY, CZ + bossR);
  add(boss, trim);
  const bossRing = tg(new THREE.TorusGeometry(0.075, 0.012, 6, 20));
  bossRing.translate(CX, bossY, CZ + bossR - 0.01);
  add(bossRing, trim);

  // Leather straps with bronze buckles round the underside (the plate covers the top)
  for (const y of [-0.55, -1.05]) {
    const r = radiusAt(y) + 0.014;
    add(tube(y + 0.05, y - 0.05, r, r + 0.004, 24, Math.PI * 0.32, Math.PI * 1.36), leather);
    for (const side of [-1, 1]) {
      const a = side * Math.PI * 0.42;
      const b = tg(new THREE.BoxGeometry(0.05, 0.12, 0.025));
      b.rotateY(a);
      b.translate(CX + Math.sin(a) * (r + 0.012), y, CZ + Math.cos(a) * (r + 0.012));
      add(b, trim);
    }
  }

  // Rivets: one instanced mesh round the collar and down the plate border
  const rivetSpots = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    rivetSpots.push([a, TOP_Y - 0.06, R_TOP + 0.03]);
  }
  for (let i = 0; i < 5; i++) {
    const y = TOP_Y - 0.22 - i * 0.2;
    for (const side of [-1, 1]) {
      rivetSpots.push([side * (0.17 / radiusAt(y)), y, radiusAt(y) + 0.05]);
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    rivetSpots.push([a, SHELL_BOTTOM_Y + 0.08, R_BOTTOM + 0.01]);
  }
  const rivetGeo = tg(new THREE.SphereGeometry(0.018, 6, 4));
  const rivets = new THREE.InstancedMesh(rivetGeo, trim, rivetSpots.length);
  const m4 = new THREE.Matrix4();
  rivetSpots.forEach(([a, y, rad], i) => {
    m4.makeTranslation(CX + Math.sin(a) * rad, y, CZ + Math.cos(a) * rad);
    rivets.setMatrixAt(i, m4);
  });
  rivets.frustumCulled = false;
  group.add(rivets);

  return group;
}
