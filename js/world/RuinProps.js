import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Verdant Rift — Sanctuary ruins and the Heartwood Tree, built in code from shon's sheets:
 *  - "Sanctuary Wall Panel, Crumbled Variant": 4 m x 6 m x 0.4 m, intact pilaster side, broken
 *    jagged top, fallen blocks and rubble at the base.
 *  - "Ruin Arch": freestanding 4 m x 6 m x 0.6 m archway, 2.4 m x 3.8 m opening, bronze rune band,
 *    keystone, torches, missing blocks at the top.
 *  - "Heartwood Tree": 26 m sacred landmark tree, 20 m canopy, twisted trunk with a glowing amber
 *    and cyan heartwood split, buttress roots, rune stones, stone steps and bronze bands.
 *
 * Everything here is scenery: it is merged into a few decorative meshes per zone, never joins
 * the physics, raycast or laser lists, and is placed outside the playable halls.
 */

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Collects geometry per material key, then merges each set into one mesh. */
export class PropKit {
  constructor() {
    this.sets = new Map();
    this.matrix = new THREE.Matrix4();
  }

  /** Sets the transform applied to geometry added from now on (prop placement). */
  place(x, y, z, rotY = 0, scale = 1) {
    this.matrix.compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY),
      new THREE.Vector3(scale, scale, scale)
    );
  }

  add(key, geo) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv' && name !== 'color') g.deleteAttribute(name);
    }
    g.applyMatrix4(this.matrix);
    if (!this.sets.has(key)) this.sets.set(key, []);
    this.sets.get(key).push(g);
  }

  /** Box with UVs in metres / texScale (matches TextureFactory.applyBoxUVs density). */
  box(key, sx, sy, sz, x, y, z, rot = null, texScale = 2.8) {
    const g = new THREE.BoxGeometry(sx, sy, sz);
    const uv = g.attributes.uv;
    const n = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      const ax = Math.abs(n.getX(i));
      const ay = Math.abs(n.getY(i));
      const w = ax > 0.5 ? sz : sx;
      const h = ay > 0.5 ? sz : sy;
      uv.setXY(i, (uv.getX(i) * w + x * 0.37) / texScale, (uv.getY(i) * h + y * 0.29) / texScale);
    }
    if (rot) g.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]);
    g.translate(x, y, z);
    this.add(key, g);
    return g;
  }

  build(zone, world, { castShadow = true } = {}) {
    const meshes = [];
    for (const [key, list] of this.sets) {
      if (list.length === 0) continue;
      const mat = world.textures.get(key);
      if (!mat) continue;
      const hasColor = list.some((g) => g.attributes.color);
      for (const g of list) {
        if (hasColor && !g.attributes.color) {
          const c = new Float32Array(g.attributes.position.count * 3).fill(1);
          g.setAttribute('color', new THREE.BufferAttribute(c, 3));
        }
        if (!hasColor && g.attributes.color) g.deleteAttribute('color');
        if (!g.attributes.normal) g.computeVertexNormals();
      }
      const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
      if (list.length > 1) list.forEach((g) => g.dispose());
      if (!merged) continue;
      const m = new THREE.Mesh(merged, mat);
      m.castShadow = castShadow && key !== 'torchFlame' && key !== 'heartwoodGlow';
      m.receiveShadow = true;
      m.userData.decorative = true;
      m.userData.zoneId = zone.zoneId;
      zone.group.add(m);
      meshes.push(m);
    }
    this.sets.clear();
    return meshes;
  }
}

// ---------------------------------------------------------------------------
// Shared bits
// ---------------------------------------------------------------------------

/** Wall-panel UVs: u across the 4 m panel, v up the 12 m painted panel (plinth at v = 0). */
function panelUVs(g, x0) {
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const nz = Math.abs(n.getZ(i));
    const nx = Math.abs(n.getX(i));
    const u = nz > 0.5 ? (p.getX(i) - x0) / 4 : nx > 0.5 ? (p.getZ(i) + 0.2) / 4 : (p.getX(i) - x0) / 4;
    const v = n.getY(i) > 0.5 || n.getY(i) < -0.5 ? (p.getZ(i) + 0.2) / 12 + p.getY(i) / 12 : p.getY(i) / 12;
    uv.setXY(i, u, v);
  }
}

function torch(kit, x, y, z, face) {
  // bronze bracket + cup on a wall face at z, facing +z (face = 1) or -z (face = -1)
  kit.box('archBronze', 0.1, 0.5, 0.1, x, y - 0.1, z + face * 0.06);
  kit.box('archBronze', 0.08, 0.08, 0.3, x, y - 0.25, z + face * 0.18);
  const cup = new THREE.CylinderGeometry(0.15, 0.08, 0.16, 8);
  cup.translate(x, y + 0.05, z + face * 0.3);
  kit.add('archBronze', cup);
  const flame = new THREE.ConeGeometry(0.09, 0.32, 6);
  flame.translate(x, y + 0.3, z + face * 0.3);
  const p = flame.attributes.position;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, (p.getY(i) - (y + 0.14)) / 0.32));
    col[i * 3] = 1.0;
    col[i * 3 + 1] = 0.32 + t * 0.5;
    col[i * 3 + 2] = 0.06 + t * 0.25;
  }
  flame.setAttribute('color', new THREE.BufferAttribute(col, 3));
  kit.add('torchFlame', flame);
}

function rubble(kit, rand, cx, cz, spreadX, spreadZ, count, y = 0) {
  for (let i = 0; i < count; i++) {
    const big = i < count * 0.4;
    const sx = big ? 0.55 + rand() * 0.35 : 0.18 + rand() * 0.2;
    const sy = big ? 0.32 + rand() * 0.18 : 0.12 + rand() * 0.1;
    const sz = big ? 0.3 + rand() * 0.15 : 0.15 + rand() * 0.15;
    const x = cx + (rand() - 0.5) * spreadX;
    const z = cz + (rand() - 0.5) * spreadZ;
    const tilt = big ? (rand() - 0.5) * 0.7 : (rand() - 0.5) * 1.2;
    kit.box('archStone', sx, sy, sz, x, y + sy * 0.45, z, [tilt * 0.4, rand() * Math.PI, tilt]);
  }
}

// ---------------------------------------------------------------------------
// Crumbled wall panel (local: x -2..2, y 0..6, z -0.2..0.2; intact side at -x)
// ---------------------------------------------------------------------------
export function buildCrumbledWall(kit, seed = 1) {
  const rand = rng(seed * 7717 + 13);
  const course = 0.5;
  // Right edge of each course: intact up to 1.5 m, then a ragged break rising to the pilaster
  let edge = 2.0;
  for (let i = 0; i < 12; i++) {
    const y0 = i * course;
    if (i >= 3) {
      const target = 2.0 - ((i - 2) / 9) * 2.9;
      edge = Math.min(edge, target + (rand() - 0.3) * 0.7);
      edge = Math.max(edge, -1.05);
    }
    const stagger = i % 2 === 0 ? 0 : 0.4;
    for (let x = -1.4 - stagger; x < edge; x += 0.8) {
      const a = Math.max(-1.4, x);
      const b = Math.min(edge, x + 0.8);
      if (b - a < 0.22) continue;
      const g = new THREE.BoxGeometry(b - a - 0.025, course - 0.025, 0.4 + (rand() - 0.5) * 0.03);
      g.translate((a + b) * 0.5, y0 + course * 0.5, (rand() - 0.5) * 0.02);
      panelUVs(g, -2);
      kit.add('sanctuaryWall', g);
    }
  }
  // Intact pilaster on the left, full 6 m with a cornice cap
  const pil = new THREE.BoxGeometry(0.6, 6.0, 0.5);
  pil.translate(-1.7, 3.0, 0);
  panelUVs(pil, -2);
  kit.add('sanctuaryWall', pil);
  kit.box('archStone', 0.8, 0.22, 0.62, -1.62, 6.1, 0);
  kit.box('archStone', 1.5, 0.16, 0.5, -1.0, 5.9, 0);
  // Carved plinth along the whole base and bronze plinth band
  kit.box('archStone', 4.1, 0.32, 0.62, 0, 0.16, 0);
  kit.box('archBronze', 0.66, 0.1, 0.56, -1.7, 0.62, 0);
  kit.box('archBronze', 0.66, 0.1, 0.56, -1.7, 5.4, 0);
  // A half-broken column of blocks where the wall gave way, and the blocks that fell
  for (let i = 0; i < 5; i++) {
    kit.box('archStone', 0.5 + rand() * 0.12, 0.42, 0.42, 1.55 + (rand() - 0.5) * 0.1, 0.55 + i * 0.44, -0.05, [0, (rand() - 0.5) * 0.2, (rand() - 0.5) * 0.08]);
  }
  rubble(kit, rand, 1.4, 0.8, 2.0, 1.4, 14);
  torch(kit, -1.7, 2.6, 0.25, 1);
}

// ---------------------------------------------------------------------------
// Ruin Arch (local: x -2..2, y 0..6, z -0.3..0.3; opening 2.4 m x 3.8 m)
// ---------------------------------------------------------------------------
export function buildRuinArch(kit, seed = 1) {
  const rand = rng(seed * 4231 + 7);
  const T = 0.6;
  const ri = 1.2;
  const ro = 1.78;
  const spring = 2.6;
  // Stepped stone base
  kit.box('archStone', 4.6, 0.3, 1.5, 0, 0.15, 0);
  // Piers in courses
  for (const side of [-1, 1]) {
    const cx = side * 1.6;
    for (let i = 0; i < 5; i++) {
      const h = spring / 5;
      kit.box('archStone', 0.8 - 0.02 + (i % 2) * 0.03, h - 0.025, T + (i % 2) * 0.03, cx, 0.3 + i * h + h * 0.5 - 0.3 * (i / 5), 0);
    }
    kit.box('archBronze', 0.86, 0.12, T + 0.08, cx, 0.62, 0);
    kit.box('archStone', 0.98, 0.18, T + 0.16, cx, spring + 0.09, 0);
    kit.box('archBronze', 0.9, 0.08, T + 0.1, cx, spring - 0.04, 0);
    torch(kit, cx, 2.0, T * 0.5, 1);
    torch(kit, cx, 2.0, -T * 0.5, -1);
  }
  // Spandrel: wall block over the arch with a ragged, missing-block top on the right
  const shape = new THREE.Shape();
  shape.moveTo(-2, spring + 0.18);
  shape.lineTo(-2, 5.5);
  const top = [[-0.6, 5.5], [-0.6, 5.2], [0.2, 5.2], [0.2, 4.85], [0.85, 4.85], [0.85, 4.45], [1.4, 4.45], [1.4, 3.9], [2, 3.9]];
  for (const [x, y] of top) shape.lineTo(x + (rand() - 0.5) * 0.06, y);
  shape.lineTo(2, spring + 0.18);
  shape.lineTo(ro, spring + 0.18);
  shape.absarc(0, spring + 0.18, ro, 0, Math.PI, false);
  shape.lineTo(-2, spring + 0.18);
  const sp = new THREE.ExtrudeGeometry(shape, { depth: T - 0.04, bevelEnabled: false, curveSegments: 10 });
  sp.translate(0, 0, -(T - 0.04) * 0.5);
  const uv = sp.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2.8, uv.getY(i) / 2.8);
  kit.add('archStone', sp);
  // Cornice on the surviving left half
  kit.box('archStone', 1.7, 0.24, T + 0.2, -1.15, 5.62, 0);
  kit.box('archBronze', 2.6, 0.1, T + 0.06, -0.7, 4.9, 0);
  // Voussoir ring with a bronze rune band and keystone
  const vous = (r0, r1, a0, a1, depth) => {
    const s = new THREE.Shape();
    s.moveTo(Math.cos(a0) * r1, Math.sin(a0) * r1);
    s.absarc(0, 0, r1, a0, a1, false);
    s.lineTo(Math.cos(a1) * r0, Math.sin(a1) * r0);
    s.absarc(0, 0, r0, a1, a0, true);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 4 });
    g.translate(0, spring + 0.18, -depth * 0.5);
    const u = g.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / 2.8, u.getY(i) / 2.8);
    return g;
  };
  kit.add('archBronze', vous(ri, ri + 0.14, 0, Math.PI, T + 0.06));
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI + 0.012;
    const a1 = ((i + 1) / n) * Math.PI - 0.012;
    const key = i === 5;
    kit.add(key ? 'archBronze' : 'archStone', vous(ri + 0.14, ro + (key ? 0.22 : 0.04), a0, a1, T + (key ? 0.14 : 0.08)));
  }
  rubble(kit, rand, 1.9, 0.9, 1.6, 1.2, 8, 0.3);
  rubble(kit, rand, 0.6, -0.6, 1.4, 0.6, 4, 0.3);
}

// ---------------------------------------------------------------------------
// Heartwood Tree (local origin at ground under the trunk; glowing split faces +z)
// ---------------------------------------------------------------------------
function tube(kit, key, pts, r0, r1, radial = 8, segs = 16) {
  const curve = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.TubeGeometry(curve, segs, 1, radial, false);
  // taper: scale each ring around its centre point
  const p = g.attributes.position;
  const per = radial + 1;
  for (let s = 0; s <= segs; s++) {
    const t = s / segs;
    const c = curve.getPointAt(t);
    const r = r0 + (r1 - r0) * t;
    for (let k = 0; k < per; k++) {
      const i = s * per + k;
      p.setXYZ(i, c.x + (p.getX(i) - c.x) * r, c.y + (p.getY(i) - c.y) * r, c.z + (p.getZ(i) - c.z) * r);
    }
  }
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6, uv.getY(i) * 2);
  g.computeVertexNormals();
  kit.add(key, g);
}

export function buildHeartwoodTree(kit, world, seed = 1) {
  const rand = rng(seed * 104729 + 3);
  // Rocky island base with turf on top
  const base = new THREE.CylinderGeometry(10.5, 11.2, 1.3, 18);
  base.translate(0, -0.4, 0);
  kit.add('cavernRock', base);
  const turf = new THREE.CircleGeometry(10.4, 18);
  turf.rotateX(-Math.PI / 2);
  turf.translate(0, 0.27, 0);
  const tuv = turf.attributes.uv;
  for (let i = 0; i < tuv.count; i++) tuv.setXY(i, tuv.getX(i) * 5.2, tuv.getY(i) * 5.2);
  kit.add('meadowTurf', turf);

  // Twisted, flared trunk; the heartwood split faces +z at its middle (y 5.2)
  const H = 14;
  const SPLIT_A = Math.PI / 2 - 5.2 * 0.11;
  const trunk = new THREE.CylinderGeometry(1.35, 2.3, H, 18, 28, true);
  trunk.translate(0, H * 0.5, 0);
  const p = trunk.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const ang = Math.atan2(z, x);
    const flare = 1 + Math.max(0, 1 - y / 3.2) ** 2 * 0.9;
    const ridges = 1 + Math.sin(ang * 5 + y * 0.42) * 0.09 + Math.sin(ang * 11 - y * 0.8) * 0.035;
    // the heartwood split: a deep lens-shaped groove on the +z face
    const splitT = Math.max(0, 1 - Math.abs(ang - SPLIT_A) / 0.4) * Math.max(0, 1 - Math.abs(y - 5.2) / 3.6);
    const r = flare * ridges * (1 - splitT * 0.34);
    const tw = y * 0.11;
    const rx = x * r;
    const rz = z * r;
    p.setXYZ(i, rx * Math.cos(tw) - rz * Math.sin(tw), y + 0.25, rx * Math.sin(tw) + rz * Math.cos(tw));
  }
  const uv = trunk.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 5);
  trunk.computeVertexNormals();
  kit.add('bark', trunk);

  // Glowing heartwood core in the split (faces +z, counter-twisted to follow the groove)
  const lens = new THREE.Shape();
  lens.moveTo(0, -3.3);
  lens.quadraticCurveTo(1.15, 0, 0, 3.3);
  lens.quadraticCurveTo(-1.15, 0, 0, -3.3);
  const glow = new THREE.ShapeGeometry(lens, 12);
  const gp = glow.attributes.position;
  const guv = glow.attributes.uv;
  for (let i = 0; i < gp.count; i++) {
    const lx = gp.getX(i);
    const y = gp.getY(i) + 5.2;
    const a = SPLIT_A + y * 0.11;
    const radius = (2.3 - 0.95 * (y / H)) * (1 + Math.max(0, 1 - y / 3.2) ** 2 * 0.9);
    const splitT = Math.max(0, 1 - Math.abs(gp.getY(i)) / 3.6);
    const R = radius * (1 - splitT * 0.34) + 0.03;
    guv.setXY(i, lx / 1.9 + 0.5, (gp.getY(i) + 3.3) / 6.6);
    gp.setXYZ(i, Math.cos(a) * R - Math.sin(a) * lx, y + 0.25, Math.sin(a) * R + Math.cos(a) * lx);
  }
  glow.computeVertexNormals();
  kit.add('heartwoodGlow', glow);

  // Buttress roots
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + rand() * 0.35 + 0.2;
    const len = 5.5 + rand() * 3.0;
    const pts = [];
    for (let k = 0; k <= 4; k++) {
      const t = k / 4;
      const rr = 1.2 + t * len;
      pts.push(new THREE.Vector3(Math.cos(a + t * 0.25) * rr, 2.4 * (1 - t) ** 1.6 + 0.15, Math.sin(a + t * 0.25) * rr));
    }
    tube(kit, 'bark', pts, 0.85, 0.12, 7, 10);
  }

  // Main limbs and sub-branches
  const tips = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rand() * 0.4;
    const y0 = 10.5 + rand() * 3.0;
    const reach = 5.5 + rand() * 3.0;
    const pts = [
      new THREE.Vector3(Math.cos(a) * 0.6, y0, Math.sin(a) * 0.6),
      new THREE.Vector3(Math.cos(a) * reach * 0.4, y0 + 2.2, Math.sin(a) * reach * 0.4),
      new THREE.Vector3(Math.cos(a + 0.2) * reach * 0.8, y0 + 4.6 + rand() * 1.5, Math.sin(a + 0.2) * reach * 0.8),
      new THREE.Vector3(Math.cos(a + 0.3) * reach, y0 + 6.5 + rand() * 2.0, Math.sin(a + 0.3) * reach),
    ];
    tube(kit, 'bark', pts, 0.75, 0.18, 7, 12);
    tips.push(pts[3], pts[2]);
    const sub = pts[2];
    for (let k = 0; k < 2; k++) {
      const b = a + (k ? 0.7 : -0.7);
      tube(kit, 'bark', [sub, new THREE.Vector3(sub.x + Math.cos(b) * 2.4, sub.y + 1.4, sub.z + Math.sin(b) * 2.4), new THREE.Vector3(sub.x + Math.cos(b) * 3.8, sub.y + 3.0, sub.z + Math.sin(b) * 3.8)], 0.3, 0.08, 5, 6);
      tips.push(new THREE.Vector3(sub.x + Math.cos(b) * 3.8, sub.y + 3.0, sub.z + Math.sin(b) * 3.8));
    }
  }
  tube(kit, 'bark', [new THREE.Vector3(0, 13.5, 0), new THREE.Vector3(0.6, 17, -0.4), new THREE.Vector3(0.2, 21.5, 0.3)], 0.9, 0.2, 7, 10);
  tips.push(new THREE.Vector3(0.2, 22, 0.3), new THREE.Vector3(0, 19, 0));

  // Canopy clumps (dense crown 20 m across, top near 26 m)
  const clumps = [];
  for (const t of tips) {
    for (let k = 0; k < 3; k++) {
      clumps.push(new THREE.Vector3(t.x + (rand() - 0.5) * 3.2, t.y + 0.6 + (rand() - 0.2) * 2.6, t.z + (rand() - 0.5) * 3.2));
    }
  }

  // Rune stones around the base, bronze bands on trunk and stones, steps up to the split
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 2 + (i - 2.5) * 0.62 + (rand() - 0.5) * 0.15;
    const r = 4.6 + rand() * 1.4;
    kit.box('archStone', 0.7, 1.3 + rand() * 0.5, 0.32, Math.cos(a) * r, 0.9, Math.sin(a) * r, [(rand() - 0.5) * 0.12, -a + Math.PI / 2, (rand() - 0.5) * 0.1]);
  }
  for (let s = 0; s < 4; s++) {
    kit.box('archStone', 2.4 - s * 0.2, 0.22, 0.75, 0, 0.38 + s * 0.22, 7.4 - s * 0.75);
  }
  const band = new THREE.TorusGeometry(2.55, 0.12, 6, 28);
  band.rotateX(Math.PI / 2);
  band.translate(0, 1.6, 0);
  kit.add('archBronze', band);
  const band2 = new THREE.TorusGeometry(1.62, 0.1, 6, 24);
  band2.rotateX(Math.PI / 2);
  band2.translate(0, 9.4, 0);
  kit.add('archBronze', band2);
  return clumps;
}

/**
 * Places the canopy clumps of a Heartwood Tree as one instanced mesh (world transform given).
 */
export function addCanopy(zone, world, clumps, geometry, matrix) {
  const mat = world.textures.get('canopy');
  const inst = new THREE.InstancedMesh(geometry, mat, clumps.length);
  const dummy = new THREE.Object3D();
  const rand = rng(clumps.length * 31 + 5);
  clumps.forEach((c, i) => {
    dummy.position.copy(c).applyMatrix4(matrix);
    dummy.rotation.set((rand() - 0.5) * 0.3, rand() * Math.PI * 2, (rand() - 0.5) * 0.3);
    dummy.scale.setScalar((0.85 + rand() * 0.5) * matrix.getMaxScaleOnAxis());
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  });
  inst.instanceMatrix.needsUpdate = true;
  inst.castShadow = true;
  inst.receiveShadow = true;
  inst.userData.decorative = true;
  inst.userData.zoneId = zone.zoneId;
  zone.group.add(inst);
  return inst;
}
