import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Concept sheet "Sanctuary Arch Ribs": carved stone rib with verdigris bronze bands,
 * aged bronze wall brackets at both feet and a glowing rune channel on the underside.
 *
 * The rib follows a half ellipse in the local XY plane: feet at (±halfSpan, 0), apex at
 * (0, rise). Depth runs along Z. Geometry is cached per size so instanced rows of ribs
 * share one buffer per material (stone, bronze, runes = 3 draw calls per row).
 */

const cache = new Map();

function ellipsePoint(R, rise, t, out) {
  return out.set(R * Math.cos(t), rise * Math.sin(t));
}

function ellipseNormal(R, rise, t, out) {
  return out.set(rise * Math.cos(t), R * Math.sin(t)).normalize();
}

/**
 * Sweeps a rectangular section (radial thickness `thick`, depth `depth`) along the
 * ellipse from t0 to t1. Returns a non-indexed BufferGeometry with flat-ish normals.
 */
function sweep(R, rise, t0, t1, segs, thick, depth, withCaps = true) {
  const pos = [];
  const nor = [];
  const uv = [];
  const p = new THREE.Vector2();
  const n = new THREE.Vector2();
  const ring = [];
  let len = 0;
  const prev = new THREE.Vector2();
  for (let i = 0; i <= segs; i++) {
    const t = t0 + ((t1 - t0) * i) / segs;
    ellipsePoint(R, rise, t, p);
    ellipseNormal(R, rise, t, n);
    if (i > 0) len += p.distanceTo(prev);
    prev.copy(p);
    const h = thick * 0.5;
    const d = depth * 0.5;
    ring.push({
      oF: [p.x + n.x * h, p.y + n.y * h, d],
      oB: [p.x + n.x * h, p.y + n.y * h, -d],
      iF: [p.x - n.x * h, p.y - n.y * h, d],
      iB: [p.x - n.x * h, p.y - n.y * h, -d],
      n: [n.x, n.y],
      u: len,
    });
  }
  const quad = (a, b, c, d, na, nb, ua, ub) => {
    // a,b on this ring; c,d on next ring. Triangles a-c-b, b-c-d
    pos.push(...a, ...c, ...b, ...b, ...c, ...d);
    nor.push(...na, ...nb, ...na, ...na, ...nb, ...nb);
    uv.push(ua, 0, ub, 0, ua, 1, ua, 1, ub, 0, ub, 1);
  };
  for (let i = 0; i < segs; i++) {
    const A = ring[i];
    const B = ring[i + 1];
    const uA = A.u / 1.6;
    const uB = B.u / 1.6;
    // Outer (top) face
    quad(A.oB, A.oF, B.oB, B.oF, [A.n[0], A.n[1], 0], [B.n[0], B.n[1], 0], uA, uB);
    // Inner (underside) face
    quad(A.iF, A.iB, B.iF, B.iB, [-A.n[0], -A.n[1], 0], [-B.n[0], -B.n[1], 0], uA, uB);
    // Front face (+z)
    quad(A.oF, A.iF, B.oF, B.iF, [0, 0, 1], [0, 0, 1], uA, uB);
    // Back face (-z)
    quad(A.iB, A.oB, B.iB, B.oB, [0, 0, -1], [0, 0, -1], uA, uB);
  }
  if (withCaps) {
    for (const [R0, sign] of [[ring[0], -1], [ring[segs], 1]]) {
      // Tangent direction approximated by rotated normal
      const tn = [-R0.n[1] * sign, R0.n[0] * sign, 0];
      const a = R0.oF, b = R0.iF, c = R0.oB, d = R0.iB;
      if (sign < 0) {
        pos.push(...a, ...b, ...c, ...c, ...b, ...d);
      } else {
        pos.push(...a, ...c, ...b, ...b, ...c, ...d);
      }
      for (let k = 0; k < 6; k++) nor.push(...tn);
      uv.push(0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** Glowing rune ribbon just under the rib's inner face. */
function runeRibbon(R, rise, t0, t1, segs, thick, width) {
  const pos = [];
  const uv = [];
  const p = new THREE.Vector2();
  const n = new THREE.Vector2();
  const prev = new THREE.Vector2();
  let len = 0;
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const t = t0 + ((t1 - t0) * i) / segs;
    ellipsePoint(R, rise, t, p);
    ellipseNormal(R, rise, t, n);
    if (i > 0) len += p.distanceTo(prev);
    prev.copy(p);
    const x = p.x - n.x * (thick * 0.5 + 0.012);
    const y = p.y - n.y * (thick * 0.5 + 0.012);
    pts.push({ x, y, u: len / (width * 8) });
  }
  const w = width * 0.5;
  for (let i = 0; i < segs; i++) {
    const A = pts[i], B = pts[i + 1];
    pos.push(A.x, A.y, w, B.x, B.y, w, A.x, A.y, -w, A.x, A.y, -w, B.x, B.y, w, B.x, B.y, -w);
    uv.push(A.u, 1, B.u, 1, A.u, 0, A.u, 0, B.u, 1, B.u, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/**
 * @param {number} halfSpan Half of the span between the feet (m)
 * @param {number} rise Height of the apex above the feet (m)
 * @param {number} thick Radial thickness of the stone rib (m)
 * @param {number} depth Depth of the rib along Z (m)
 * @returns {{stone: THREE.BufferGeometry, bronze: THREE.BufferGeometry, rune: THREE.BufferGeometry}}
 */
export function getArchRibGeometry(halfSpan, rise, thick = 0.42, depth = 0.35) {
  const key = `${halfSpan.toFixed(2)}|${rise.toFixed(2)}|${thick.toFixed(2)}|${depth.toFixed(2)}`;
  if (cache.has(key)) return cache.get(key);

  const segs = Math.max(14, Math.min(26, Math.round((halfSpan + rise) * 1.6)));
  const stone = sweep(halfSpan, rise, 0, Math.PI, segs, thick, depth, true);

  const bronzeParts = [];
  // Bronze bands, evenly spaced along the arc
  const bandCount = halfSpan > 6 ? 7 : 5;
  for (let i = 0; i < bandCount; i++) {
    const t = Math.PI * (0.08 + (0.84 * i) / (bandCount - 1));
    bronzeParts.push(sweep(halfSpan, rise, t - 0.028, t + 0.028, 2, thick + 0.08, depth + 0.07, true));
  }
  // Wall mounting brackets at both feet: anchor plate + pivot boss
  for (const side of [-1, 1]) {
    const plate = new THREE.BoxGeometry(0.1, Math.max(0.8, thick * 2.0), depth + 0.3);
    plate.translate(side * (halfSpan + thick * 0.5 + 0.05), -thick * 0.45, 0);
    bronzeParts.push(plate.toNonIndexed());
    const shoe = new THREE.BoxGeometry(thick + 0.12, 0.2, depth + 0.12);
    shoe.translate(side * halfSpan, 0.05, 0);
    bronzeParts.push(shoe.toNonIndexed());
    for (const fz of [-1, 1]) {
      const boss = new THREE.CylinderGeometry(0.11, 0.11, 0.06, 10);
      boss.rotateX(Math.PI * 0.5);
      boss.translate(side * (halfSpan + thick * 0.2), -thick * 0.35, fz * (depth * 0.5 + 0.1));
      bronzeParts.push(boss.toNonIndexed());
    }
  }
  const bronze = mergeGeometries(bronzeParts, false);
  const rune = runeRibbon(halfSpan, rise, 0.1, Math.PI - 0.1, segs * 2, thick, Math.min(0.22, depth * 0.6));

  const out = { stone, bronze, rune };
  cache.set(key, out);
  return out;
}
