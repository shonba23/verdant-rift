import * as THREE from 'three';

/**
 * The Rift Gauntlet (Right Hand), built to shon's 15 Dec concept sheets:
 *  - articulated verdigris-bronze finger plates over a dark leather glove (leather palm),
 *  - a bronze back-of-hand plate with four glowing diamond knuckle runes,
 *  - a central rift-weaving crystal core held by a four-pronged bronze star,
 *  - a carved sanctuary-stone vambrace with rune columns, bronze frame and leather straps,
 *  - a dark sleeve that carries the forearm out of frame.
 *
 * Built in the RiftHand rig frame: fingers toward -Z, back of the hand toward +Y, thumb on -X
 * (a right hand seen from behind), wrist centre at WRIST. ~4k triangles, 2 canvas textures,
 * 5 materials (bronze, stone, leather, sleeve, rift glow).
 */

export const WRIST = [0.0, -0.006, 0.068];
/** Palm centre (rig space): where the cast orb, palm circle and sparks sit. */
export const PALM = [0.0, -0.024, 0.012];

const WZ = WRIST[2];
const KNUCKLE_Z = -0.036;

function makeCanvas(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvasTexture(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Aged bronze under a heavy verdigris crust, worn back to bronze along a raised border. */
function paintVerdigris(size = 256) {
  const c = makeCanvas(size, size);
  const ctx = c?.getContext?.('2d');
  if (!ctx) return null;
  const r = rng(11);
  const S = size;
  ctx.fillStyle = '#4f7d68';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 90; i++) {
    const x = r() * S, y = r() * S, rad = 6 + r() * 34;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const bronze = r() < 0.38;
    g.addColorStop(0, bronze ? `rgba(150, 106, 58, ${0.55 + r() * 0.35})` : `rgba(${88 + r() * 30 | 0}, ${140 + r() * 30 | 0}, ${118 + r() * 20 | 0}, 0.55)`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = r() < 0.5 ? 'rgba(30, 48, 40, 0.35)' : 'rgba(170, 205, 185, 0.18)';
    ctx.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 2);
  }
  // Worn bronze rim (plates rub bright at the edges)
  ctx.strokeStyle = 'rgba(176, 128, 70, 0.9)';
  ctx.lineWidth = S * 0.06;
  ctx.strokeRect(S * 0.03, S * 0.03, S * 0.94, S * 0.94);
  ctx.strokeStyle = 'rgba(60, 40, 22, 0.6)';
  ctx.lineWidth = S * 0.015;
  ctx.strokeRect(S * 0.08, S * 0.08, S * 0.84, S * 0.84);
  return canvasTexture(c);
}

/** Dark carved sanctuary stone: cracks, a centre column of large runes, smaller rune columns. */
function paintStone(w = 512, h = 256) {
  const c = makeCanvas(w, h);
  const ctx = c?.getContext?.('2d');
  if (!ctx) return null;
  const r = rng(23);
  ctx.fillStyle = '#3b3d38';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 1600; i++) {
    const v = 40 + r() * 40 | 0;
    ctx.fillStyle = `rgba(${v}, ${v + 2}, ${v - 2}, 0.35)`;
    ctx.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3);
  }
  for (let i = 0; i < 10; i++) {
    const x = r() * w, y = r() * h;
    const g = ctx.createRadialGradient(x, y, 0, x, y, 30 + r() * 40);
    g.addColorStop(0, 'rgba(70, 110, 90, 0.25)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  // Cracks
  ctx.strokeStyle = 'rgba(14, 14, 12, 0.75)';
  ctx.lineWidth = 1.3;
  for (let i = 0; i < 9; i++) {
    let x = r() * w, y = r() * h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 5; k++) {
      x += (r() - 0.5) * 40;
      y += (r() - 0.3) * 30;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Runes: carved (dark groove + light lower lip), stroke lists in a unit box
  const glyphs = [
    [[0.15, 0, 0.85, 1], [0.85, 0, 0.15, 1]],
    [[0.5, 0, 0.1, 0.5], [0.1, 0.5, 0.5, 1], [0.5, 1, 0.9, 0.5], [0.9, 0.5, 0.5, 0]],
    [[0.15, 0, 0.15, 1], [0.85, 0, 0.85, 1], [0.15, 0, 0.85, 1], [0.85, 0, 0.15, 1]],
    [[0.1, 0, 0.9, 0], [0.5, 0, 0.5, 1]],
    [[0.3, 0, 0.3, 1], [0.3, 0, 0.75, 0.25], [0.75, 0.25, 0.3, 0.5], [0.3, 0.5, 0.75, 1]],
    [[0.5, 0, 0.5, 1], [0.15, 0, 0.5, 0.4], [0.85, 0, 0.5, 0.4]],
    [[0.3, 0, 0.3, 1], [0.3, 0.15, 0.8, 0.4], [0.3, 0.45, 0.8, 0.7]],
  ];
  const rune = (g, cx, cy, s, lw) => {
    for (const [col, dx, dy] of [['rgba(150,160,140,0.35)', 1, 1.5], ['rgba(10,12,10,0.9)', 0, 0]]) {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      for (const [x0, y0, x1, y1] of g) {
        ctx.moveTo(cx + (x0 - 0.5) * s + dx, cy + (y0 - 0.5) * s + dy);
        ctx.lineTo(cx + (x1 - 0.5) * s + dx, cy + (y1 - 0.5) * s + dy);
      }
      ctx.stroke();
    }
  };
  // u = around the arm (0.25 = back of the forearm), v = along it. Big centre column on the back,
  // two small columns either side, more small columns round the sides.
  const cols = [
    [0.25, 0.09, 5], [0.17, 0.045, 3], [0.33, 0.045, 3],
    [0.06, 0.04, 2.5], [0.44, 0.04, 2.5], [0.56, 0.04, 2.5], [0.94, 0.04, 2.5],
  ];
  cols.forEach(([u, s, lw], ci) => {
    const size = s * w * 0.55;
    const n = Math.floor((h * 0.82) / (size * 1.35));
    for (let i = 0; i < n; i++) {
      rune(glyphs[(i * 3 + ci) % glyphs.length], u * w, h * 0.1 + size * 0.7 + i * size * 1.35, size, lw);
    }
  });
  return canvasTexture(c);
}

/** Rounded armour plate along -Z, centred: tapers in width/height, domed on top. */
function plateGeo(wBack, wFront, h, len, dome = 0.45) {
  const geo = new THREE.BoxGeometry(1, 1, 1, 4, 1, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const t = 0.5 - z; // 0 back .. 1 front
    const w = wBack + (wFront - wBack) * t;
    const top = y > 0 ? h * dome * (1 - 4 * x * x) : 0;
    const tipRound = t > 0.99 ? 0.75 : 1;
    pos.setXYZ(i, x * w * tipRound, y * h + top, z * len);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the gauntlet. `track` registers geometries/materials/textures for disposal.
 * Returns the group plus the finger/thumb pivots (same shape RiftHand animates) and the glow material.
 */
export function buildRiftGauntlet(track = {}) {
  const tg = track.geo || ((g) => g);
  const tm = track.mat || ((m) => m);
  const tt = track.tex || ((t) => t);

  const verdTex = paintVerdigris(256);
  const stoneTex = paintStone(512, 256);
  if (verdTex) tt(verdTex);
  if (stoneTex) tt(stoneTex);

  const bronze = tm(new THREE.MeshStandardMaterial({
    color: verdTex ? 0xffffff : 0x55806c, map: verdTex, bumpMap: verdTex, bumpScale: 0.6,
    metalness: 0.55, roughness: 0.55,
  }));
  const trim = tm(new THREE.MeshStandardMaterial({ color: 0x7d6a46, metalness: 0.75, roughness: 0.45 }));
  const leather = tm(new THREE.MeshStandardMaterial({ color: 0x3a2b21, metalness: 0.0, roughness: 0.78 }));
  const strap = tm(new THREE.MeshStandardMaterial({ color: 0x4a3224, metalness: 0.0, roughness: 0.7 }));
  const stone = tm(new THREE.MeshStandardMaterial({
    color: stoneTex ? 0xb4b4ac : 0x3b3d38, map: stoneTex, bumpMap: stoneTex, bumpScale: 1.4,
    metalness: 0.0, roughness: 0.9,
  }));
  const sleeve = tm(new THREE.MeshStandardMaterial({ color: 0x1c1916, metalness: 0.0, roughness: 0.92 }));
  const glow = tm(new THREE.MeshStandardMaterial({
    color: 0x0c1a14, metalness: 0.2, roughness: 0.15,
    emissive: new THREE.Color(0x5dffb4), emissiveIntensity: 0.9,
  }));
  const crystal = tm(new THREE.MeshPhysicalMaterial({
    color: 0xe9fff4, metalness: 0.0, roughness: 0.08,
    emissive: new THREE.Color(0x9dffd0), emissiveIntensity: 0.5,
    clearcoat: 1.0, clearcoatRoughness: 0.05,
  }));

  const group = new THREE.Group();
  group.name = 'RiftGauntlet';
  const mesh = (geo, mat, parent = group, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(tg(geo), mat);
    m.position.set(x, y, z);
    m.frustumCulled = false;
    parent.add(m);
    return m;
  };

  // ---------------- Hand body: leather glove core + palm ----------------
  const palmLen = WZ - KNUCKLE_Z + 0.006;
  const palmMid = (WZ + KNUCKLE_Z) * 0.5;
  mesh(plateGeo(0.078, 0.094, 0.036, palmLen, 0.2), leather, group, 0, -0.026, palmMid);
  // Palm pad stitched band under the knuckles (sheet palm view)
  mesh(plateGeo(0.08, 0.084, 0.008, 0.024, 0.1), leather, group, 0, -0.03, KNUCKLE_Z + 0.016).rotation.x = Math.PI;

  // ---------------- Back-of-hand bronze plate ----------------
  const dorsal = mesh(plateGeo(0.082, 0.1, 0.012, palmLen - 0.008, 0.9), bronze, group, 0, -0.002, palmMid - 0.002);
  dorsal.rotation.x = 0.03;
  // Bronze wrist band where the plate meets the vambrace
  const cuffBand = tg(new THREE.CylinderGeometry(0.047, 0.047, 0.014, 20, 1, true));
  cuffBand.rotateX(Math.PI * 0.5);
  mesh(cuffBand, trim, group, WRIST[0], WRIST[1], WZ - 0.004);

  // Central crystal core in a four-pronged bronze star
  const coreZ = palmMid - 0.004;
  const coreY = 0.017;
  const core = mesh(new THREE.OctahedronGeometry(0.014, 0), crystal, group, 0, coreY + 0.004, coreZ);
  core.scale.set(1.0, 0.55, 1.3);
  const setting = tg(new THREE.TorusGeometry(0.017, 0.0035, 6, 6));
  setting.rotateX(Math.PI * 0.5);
  mesh(setting, trim, group, 0, coreY, coreZ).rotation.y = Math.PI / 6;
  const prong = tg(new THREE.ConeGeometry(0.0055, 0.016, 4));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const p = mesh(prong, trim, group, Math.sin(a) * 0.024, coreY - 0.001, coreZ + Math.cos(a) * 0.027);
    p.rotation.set(Math.PI * 0.5, 0, 0);
    p.rotation.order = 'YXZ';
    p.rotation.y = a;
  }

  // ---------------- Fingers (bronze plates over leather), knuckle runes ----------------
  const specs = [
    { x: -0.0325, l: [0.036, 0.026, 0.021], w: 0.02, spread: 0.06, curl: 0.22 }, // index
    { x: -0.011, l: [0.04, 0.029, 0.022], w: 0.021, spread: 0.0, curl: 0.27 },  // middle
    { x: 0.011, l: [0.037, 0.027, 0.021], w: 0.02, spread: -0.04, curl: 0.32 }, // ring
    { x: 0.0315, l: [0.03, 0.022, 0.018], w: 0.0175, spread: -0.1, curl: 0.38 },     // pinky
  ];
  const fingerPivots = [];
  const diamond = tg(new THREE.OctahedronGeometry(0.0105, 0));
  const diamondFrame = tg(new THREE.OctahedronGeometry(0.0135, 0));
  const jointGeo = tg(new THREE.SphereGeometry(0.0085, 8, 6));
  for (const f of specs) {
    // Knuckle rune: bronze diamond frame with a glowing diamond inset
    const fr = mesh(diamondFrame, trim, group, f.x, 0.012, KNUCKLE_Z + 0.006);
    fr.scale.set(0.95, 0.4, 1.25);
    const gem = mesh(diamond, glow, group, f.x, 0.0145, KNUCKLE_Z + 0.006);
    gem.scale.set(0.75, 0.42, 1.0);

    const base = new THREE.Group();
    base.position.set(f.x, -0.006, KNUCKLE_Z - 0.004);
    base.rotation.set(-f.curl, f.spread, 0);
    group.add(base);
    let parent = base;
    const pivots = [base];
    for (let s = 0; s < 3; s++) {
      const len = f.l[s];
      const w = f.w * (1 - s * 0.1);
      const seg = s === 0 ? parent : new THREE.Group();
      if (s > 0) {
        seg.position.set(0, 0, -f.l[s - 1]);
        parent.add(seg);
        pivots.push(seg);
        mesh(jointGeo, leather, seg).scale.setScalar(w / 0.019);
      }
      // leather finger
      mesh(plateGeo(w * 0.86, w * 0.8, w * 0.8, len, 0.3), leather, seg, 0, -0.002, -len * 0.5);
      // bronze plate on top, a touch longer so the plates overlap like the sheet
      mesh(plateGeo(w * 1.02, w * 0.94, w * 0.3, len * 1.04, 0.9), bronze, seg, 0, w * 0.42, -len * 0.48);
      if (s === 2) {
        const cap = tg(new THREE.SphereGeometry(w * 0.48, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.5));
        cap.rotateX(-Math.PI * 0.5);
        mesh(cap, bronze, seg, 0, w * 0.05, -len).scale.set(1, 0.9, 1.1);
      }
      parent = seg;
    }
    fingerPivots.push({ base: pivots[0], mid: pivots[1], tip: pivots[2], restCurl: f.curl, spread: f.spread });
  }

  // Thumb: inner left side of the right hand, two bronze-plated segments
  const thumb = new THREE.Group();
  thumb.position.set(-0.042, -0.014, 0.022);
  thumb.rotation.set(-0.12, 0.55, 0.34);
  group.add(thumb);
  mesh(plateGeo(0.024, 0.02, 0.02, 0.04, 0.3), leather, thumb, 0, 0, -0.02);
  mesh(plateGeo(0.025, 0.022, 0.008, 0.038, 0.9), bronze, thumb, 0, 0.012, -0.02);
  const tMid = new THREE.Group();
  tMid.position.set(0, 0, -0.04);
  tMid.rotation.set(-0.22, -0.12, 0);
  thumb.add(tMid);
  mesh(plateGeo(0.019, 0.016, 0.016, 0.032, 0.3), leather, tMid, 0, 0, -0.016);
  mesh(plateGeo(0.02, 0.017, 0.007, 0.032, 0.9), bronze, tMid, 0, 0.0095, -0.016);
  const tCap = tg(new THREE.SphereGeometry(0.0095, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.5));
  tCap.rotateX(-Math.PI * 0.5);
  mesh(tCap, bronze, tMid, 0, 0.002, -0.032);

  // ---------------- Carved stone vambrace ----------------
  const vTop = WZ + 0.004;
  const vBot = WZ + 0.2;
  const vLen = vBot - vTop;
  const vMid = (vTop + vBot) * 0.5;
  // Octagonal stone shell (sheet's bottom view), flaring toward the elbow, narrow end at the wrist.
  // After the rotations u = 1/16 is the flat face on the back of the forearm (+Y); the texture
  // offset puts the big rune column (u = 0.25 in the canvas) there.
  const shell = tg(new THREE.CylinderGeometry(0.05, 0.062, vLen, 8, 1, true));
  shell.rotateX(-Math.PI * 0.5);
  if (stoneTex) stoneTex.offset.x = 0.25 - 1 / 16;
  mesh(shell, stone, group, WRIST[0], WRIST[1], vMid).rotation.z = Math.PI / 8;
  // Bronze rims at the wrist and the elbow end
  const rimTop = tg(new THREE.TorusGeometry(0.052, 0.005, 6, 8));
  mesh(rimTop, trim, group, WRIST[0], WRIST[1], vTop + 0.004).rotation.z = Math.PI / 8;
  const rimBot = tg(new THREE.TorusGeometry(0.064, 0.006, 6, 8));
  mesh(rimBot, trim, group, WRIST[0], WRIST[1], vBot - 0.004).rotation.z = Math.PI / 8;
  // Bronze frame strips on the octagon's corners, flanking the rune panel and down the sides
  for (const th of [0, Math.PI * 0.25, Math.PI * 0.75, -Math.PI * 0.5]) {
    const sg = tg(new THREE.CylinderGeometry(0.0515, 0.0635, vLen - 0.012, 1, 1, true, th - 0.07, 0.14));
    sg.rotateX(-Math.PI * 0.5);
    mesh(sg, trim, group, WRIST[0], WRIST[1], vMid).rotation.z = Math.PI / 8;
  }
  // Leather straps with bronze buckles round the palm side
  for (const zz of [vTop + 0.05, vTop + 0.13]) {
    const rr = 0.054 + (zz - vTop) / vLen * 0.012;
    const band = tg(new THREE.CylinderGeometry(rr, rr, 0.016, 16, 1, true, -Math.PI * 0.4, Math.PI * 0.8));
    band.rotateX(Math.PI * 0.5);
    mesh(band, strap, group, WRIST[0], WRIST[1], zz);
    const buckle = tg(new THREE.TorusGeometry(0.008, 0.0022, 4, 4));
    const b = mesh(buckle, trim, group, WRIST[0] + rr * 0.55, WRIST[1] - rr * 0.84, zz);
    b.rotation.set(Math.PI * 0.5, 0.0, 0.55);
  }
  // Sleeve carrying the forearm on out of frame
  const sl = tg(new THREE.CylinderGeometry(0.058, 0.07, 0.4, 14, 1, true));
  sl.rotateX(-Math.PI * 0.5);
  mesh(sl, sleeve, group, WRIST[0], WRIST[1], vBot + 0.19);

  return { group, fingerPivots, thumbPivot: thumb, glowMat: glow, crystalMat: crystal };
}
