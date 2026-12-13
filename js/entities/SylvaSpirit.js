import * as THREE from 'three';

/**
 * SYLVA — the old ghost wizard who guides the Weaver (he/him).
 *
 * A fully procedural, translucent spectre in the gauntlet's obsidian-and-gold style:
 *  - flowing ghost robe that trails into wisps instead of legs, gold rune hem
 *  - obsidian pointed hat and high collar with glowing gold rune bands
 *  - long drifting beard, bushy brows, glowing emerald eyes
 *  - crooked obsidian staff with gold claw prongs, an emerald crystal and an
 *    orbiting gold rune ring (echoing the gauntlet's wrist band)
 *  - rising emerald and gold motes and a soft halo
 *
 * He lives in the viewmodel scene (drawn over the world, like the gauntlet), floats at
 * the left of the view and materialises from his wisps upward while he speaks, then
 * dissolves when he falls silent. His eyes, crystal and beard follow the voice amplitude.
 */

const EMERALD = new THREE.Color(0x46ffb4);
const GOLD = new THREE.Color(0xffcf58);
const SPIRIT_BASE = new THREE.Color(0x0d2a2a);
const SPIRIT_RIM = new THREE.Color(0xbaf7e6);
const BEARD_BASE = new THREE.Color(0xa7c8c0);
const BEARD_RIM = new THREE.Color(0xf4fff9);

const FIGURE_BOTTOM = -0.66;
const FIGURE_TOP = 0.74;
const MOTE_COUNT = 46;
// Figure-space anchors on the sculpted model (normalized to 1.4 m, feet at FIGURE_BOTTOM)
export const SYLVA_MODEL_HEIGHT = FIGURE_TOP - FIGURE_BOTTOM;
const SYLVA_LANTERN = [-0.272, 0.63, 0.02];
const SYLVA_EYES = [0.022, 0.585, 0.16];

const GHOST_VERT = /* glsl */ `
  varying vec3 vLocal;
  varying vec3 vViewN;
  varying vec3 vViewDir;
  varying vec2 vUv;
  uniform mat4 uFigureInverse;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vLocal = (uFigureInverse * world).xyz;
    vec4 mv = viewMatrix * world;
    vViewN = normalize(normalMatrix * normal);
    vViewDir = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const NOISE_GLSL = /* glsl */ `
  float hash13(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }
  float vnoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash13(i);
    float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash13(i + vec3(1.0, 1.0, 1.0));
    return mix(
      mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
      mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
      f.z
    );
  }
  float fbm(vec3 p) {
    float a = 0.5;
    float s = 0.0;
    for (int i = 0; i < 4; i++) {
      s += a * vnoise(p);
      p = p * 2.03 + vec3(1.7, 9.2, 3.1);
      a *= 0.5;
    }
    return s;
  }
`;

const GHOST_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uReveal;
  uniform float uAmp;
  uniform float uStrand;
  uniform float uDensity;
  uniform float uTailFade;
  uniform vec3 uBase;
  uniform vec3 uRim;
  uniform vec3 uGold;
  uniform vec3 uEmerald;
  uniform float uHemY;
  uniform float uHemH;
  uniform sampler2D uRunes;
  uniform float uUseRunes;
  uniform sampler2D uMap;
  uniform float uUseMap;
  varying vec3 vLocal;
  varying vec3 vViewN;
  varying vec3 vViewDir;
  varying vec2 vUv;
  ${NOISE_GLSL}
  void main() {
    vec3 n = normalize(vViewN);
    float facing = abs(dot(n, normalize(vViewDir)));
    float fres = pow(1.0 - facing, 2.1);

    // Ectoplasm drifting upward; strands stretch it vertically (beard, brows)
    vec3 q = vLocal * vec3(9.0, 9.0 / mix(1.0, 4.5, uStrand), 9.0);
    q.y -= uTime * 0.55;
    float flow = fbm(q + vec3(0.0, 0.0, uTime * 0.12));
    float streak = mix(0.55 + 0.9 * flow, 0.2 + 1.6 * flow * flow, uStrand);

    // Wisp tail: dissolve towards the bottom of the figure
    float tail = smoothstep(${FIGURE_BOTTOM.toFixed(2)} + 0.02, ${FIGURE_BOTTOM.toFixed(2)} + 0.40, vLocal.y + (flow - 0.5) * 0.22);
    tail = mix(1.0, tail, uTailFade);

    // Materialise from the wisps upward; a gold seam burns at the edge
    float edgeY = mix(${FIGURE_BOTTOM.toFixed(2)} - 0.1, ${FIGURE_TOP.toFixed(2)} + 0.1, uReveal);
    float d = edgeY - vLocal.y + (flow - 0.5) * 0.18;
    if (d < 0.0) discard;
    float seam = 1.0 - smoothstep(0.0, 0.07, d);

    vec3 col = mix(uBase, uRim, clamp(fres * 1.25, 0.0, 1.0)) * (0.75 + 0.5 * flow);
    col += uEmerald * fres * (0.35 + 0.6 * uAmp);

    float alpha = (uDensity + 0.78 * fres) * streak * tail;

    // Sculpted (Meshy) form: his painted robe, beard and lantern show through the ectoplasm,
    // washed spectral, and the glowing runes painted on him flare with his voice.
    if (uUseMap > 0.5) {
      vec3 tc = texture2D(uMap, vUv).rgb;
      float lum = dot(tc, vec3(0.299, 0.587, 0.114));
      vec3 spectral = mix(tc, vec3(lum) * vec3(0.78, 1.0, 0.96), 0.3);
      col = mix(col, spectral * (1.0 + 0.35 * flow) + uRim * fres * 0.5 + uEmerald * fres * (0.2 + 0.5 * uAmp), 0.8);
      float runeGlow = smoothstep(0.5, 0.85, tc.b) * smoothstep(0.04, 0.2, tc.b - tc.r);
      col += uEmerald * runeGlow * (0.5 + 1.8 * uAmp);
      alpha = (uDensity + 0.55 * fres) * mix(1.0, 0.7 + 0.6 * flow, 0.6) * tail;
      alpha = max(alpha, runeGlow * 0.8 * tail);
    }

    // Gold rune hem band
    if (uUseRunes > 0.5) {
      float bandT = (vLocal.y - uHemY) / uHemH;
      if (bandT > 0.0 && bandT < 1.0) {
        float ang = atan(vLocal.x, vLocal.z) / 6.28318 + 0.5;
        float rune = texture2D(uRunes, vec2(ang * 5.0, bandT)).r;
        float glow = rune * (1.0 - 0.35 * flow);
        col = mix(col, uGold * (2.6 + 1.6 * uAmp), glow);
        alpha = max(alpha, glow * 0.95 * tail);
      }
    }

    col += uGold * seam * 3.0;
    alpha = max(alpha, seam * 0.9);
    gl_FragColor = vec4(col, clamp(alpha * uOpacity, 0.0, 1.0));
  }
`;

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Gold rune strip (white on black; used as mask and as emissive map) */
function createRuneStrip(w = 512, h = 64) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  if (!ctx || typeof ctx.fillRect !== 'function') return new THREE.CanvasTexture(c);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#fff';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2, h * 0.06);
  // border rails
  ctx.beginPath();
  ctx.moveTo(0, h * 0.1); ctx.lineTo(w, h * 0.1);
  ctx.moveTo(0, h * 0.9); ctx.lineTo(w, h * 0.9);
  ctx.stroke();
  // glyphs (deterministic)
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const step = h * 0.62;
  for (let x = step * 0.6; x < w - step * 0.3; x += step) {
    const cx = x;
    const cy = h * 0.5;
    const r = h * 0.24;
    ctx.beginPath();
    const kind = Math.floor(rnd() * 5);
    if (kind === 0) {
      ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r);
      ctx.moveTo(cx - r * 0.7, cy - r * 0.4); ctx.lineTo(cx + r * 0.7, cy + r * 0.2);
    } else if (kind === 1) {
      ctx.moveTo(cx - r * 0.7, cy + r); ctx.lineTo(cx, cy - r); ctx.lineTo(cx + r * 0.7, cy + r);
      ctx.moveTo(cx - r * 0.4, cy + r * 0.2); ctx.lineTo(cx + r * 0.4, cy + r * 0.2);
    } else if (kind === 2) {
      ctx.arc(cx, cy, r * 0.75, Math.PI * 0.2, Math.PI * 1.8);
      ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r);
    } else if (kind === 3) {
      ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r * 0.75, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r * 0.75, cy);
      ctx.closePath();
    } else {
      ctx.moveTo(cx - r * 0.6, cy - r); ctx.lineTo(cx + r * 0.6, cy - r);
      ctx.moveTo(cx, cy - r); ctx.lineTo(cx - r * 0.5, cy + r);
      ctx.moveTo(cx + r * 0.1, cy); ctx.lineTo(cx + r * 0.6, cy + r);
    }
    ctx.stroke();
    // diamond separator
    ctx.beginPath();
    const sx = cx + step * 0.5;
    ctx.moveTo(sx, cy - 3); ctx.lineTo(sx + 3, cy); ctx.lineTo(sx, cy + 3); ctx.lineTo(sx - 3, cy);
    ctx.closePath();
    ctx.fillStyle = '#fff';
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftDot(size = 64) {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  if (ctx && typeof ctx.createRadialGradient === 'function') {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class SylvaSpirit {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'SYLVA';
    this.group.visible = false;
    this.figure = new THREE.Group();
    this.group.add(this.figure);

    this._geos = [];
    this._mats = [];
    this._texs = [];
    this._ghostMats = [];
    this._solidMats = [];

    this._time = 0;
    this._fade = 0;
    this._amp = 0;
    this._present = false;
    this._linger = 0;
    this._reducedMotion = false;
    this._aspect = 16 / 9;
    this._figureInverse = new THREE.Matrix4();

    this._runeTex = this._tex(createRuneStrip());
    this._dotTex = this._tex(createSoftDot());

    this._buildRobe();
    this._buildHead();
    this._buildHat();
    this._buildArms();
    this._buildStaff();
    this._buildMotes();
    this._buildHalo();

    this._applyFade(0);
  }

  // ---------------------------------------------------------------------------
  // Resource tracking
  // ---------------------------------------------------------------------------
  _geo(g) { this._geos.push(g); return g; }
  _mat(m) { this._mats.push(m); return m; }
  _tex(t) { this._texs.push(t); return t; }

  _ghostMaterial(opts = {}) {
    const m = this._mat(new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uReveal: { value: 0 },
        uAmp: { value: 0 },
        uStrand: { value: opts.strand ?? 0 },
        uDensity: { value: opts.density ?? 0.16 },
        uTailFade: { value: opts.tailFade ?? 1 },
        uBase: { value: (opts.base || SPIRIT_BASE).clone() },
        uRim: { value: (opts.rim || SPIRIT_RIM).clone() },
        uGold: { value: GOLD.clone() },
        uEmerald: { value: EMERALD.clone() },
        uHemY: { value: opts.hemY ?? -0.2 },
        uHemH: { value: opts.hemH ?? 0.055 },
        uRunes: { value: this._runeTex },
        uUseRunes: { value: opts.runes ? 1 : 0 },
        uMap: { value: opts.map || this._runeTex },
        uUseMap: { value: opts.map ? 1 : 0 },
        uFigureInverse: { value: this._figureInverse },
      },
      vertexShader: GHOST_VERT,
      fragmentShader: GHOST_FRAG,
      transparent: true,
      depthWrite: false,
      side: opts.side ?? THREE.FrontSide,
    }));
    this._ghostMats.push(m);
    return m;
  }

  _obsidian() {
    const m = this._mat(new THREE.MeshStandardMaterial({
      color: 0x15181d,
      metalness: 0.55,
      roughness: 0.32,
      emissive: new THREE.Color(0x0a2a22),
      emissiveIntensity: 0.6,
      transparent: true,
      opacity: 0,
    }));
    this._solidMats.push({ mat: m, base: 0.94 });
    return m;
  }

  _gold(emissive = 1.6) {
    const m = this._mat(new THREE.MeshStandardMaterial({
      color: 0xc99a3c,
      metalness: 1.0,
      roughness: 0.28,
      emissive: GOLD.clone(),
      emissiveIntensity: emissive,
      transparent: true,
      opacity: 0,
    }));
    this._solidMats.push({ mat: m, base: 1.0 });
    return m;
  }

  _runeBandMaterial(repeat = 4) {
    const tex = this._tex(this._runeTex.clone());
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(repeat, 1);
    tex.needsUpdate = true;
    const m = this._mat(new THREE.MeshStandardMaterial({
      color: 0x2a2116,
      metalness: 0.9,
      roughness: 0.35,
      emissive: GOLD.clone(),
      emissiveMap: tex,
      emissiveIntensity: 3.2,
      transparent: true,
      opacity: 0,
    }));
    this._solidMats.push({ mat: m, base: 1.0 });
    this._runeBandMats = this._runeBandMats || [];
    this._runeBandMats.push(m);
    return m;
  }

  _mesh(geo, mat, order = 0) {
    const mesh = new THREE.Mesh(this._geo(geo), mat);
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    return mesh;
  }

  // ---------------------------------------------------------------------------
  // Sculpt
  // ---------------------------------------------------------------------------
  _buildRobe() {
    const prof = [
      [0.004, -0.66], [0.04, -0.61], [0.1, -0.52], [0.165, -0.4], [0.21, -0.26],
      [0.218, -0.17], [0.198, -0.07], [0.168, 0.0], [0.16, 0.06], [0.172, 0.13],
      [0.192, 0.18], [0.17, 0.215], [0.1, 0.236], [0.04, 0.245],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const geo = new THREE.LatheGeometry(prof, 64);
    // Curl the wisp tail and ripple the hem
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const t = THREE.MathUtils.clamp((-0.1 - y) / 0.56, 0, 1);
      const ang = Math.atan2(x, z);
      const foldW = THREE.MathUtils.clamp((0.05 - y) / 0.3, 0, 1);
      const ripple = 1 + 0.07 * t * Math.sin(ang * 7 + y * 18) + 0.045 * foldW * Math.sin(ang * 9 + Math.sin(y * 7) * 0.8);
      p.setXYZ(i, x * ripple + Math.sin(t * 2.4) * 0.09 * t, y, z * ripple - t * t * 0.05);
    }
    geo.computeVertexNormals();
    this.robeMat = this._ghostMaterial({ runes: true, hemY: -0.235, hemH: 0.05, density: 0.24 });
    this.robe = this._mesh(geo, this.robeMat, 2);
    this.figure.add(this.robe);

    // Wisp tendrils trailing from the hem instead of legs
    const wispMat = this._ghostMaterial({ density: 0.3, strand: 0.6 });
    this.wisps = [];
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + 0.3;
      const r0 = 0.16;
      const pts = [];
      for (let j = 0; j <= 6; j++) {
        const u = j / 6;
        const rr = r0 * (1 - u * 0.75);
        const aa = a + u * 1.6;
        pts.push(new THREE.Vector3(Math.sin(aa) * rr, -0.3 - u * 0.36 - (k % 2) * u * 0.06, Math.cos(aa) * rr));
      }
      const tgeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.03, 10, false);
      const tp = tgeo.attributes.position;
      const center = new THREE.Vector3();
      const curve = new THREE.CatmullRomCurve3(pts);
      for (let i = 0; i < tp.count; i++) {
        const seg = Math.floor(i / 11);
        const u = Math.min(1, seg / 40);
        curve.getPoint(u, center);
        const taper = 1 - u * 0.92;
        tp.setXYZ(i,
          center.x + (tp.getX(i) - center.x) * taper,
          center.y + (tp.getY(i) - center.y) * taper,
          center.z + (tp.getZ(i) - center.z) * taper);
      }
      tgeo.computeVertexNormals();
      const wisp = this._mesh(tgeo, wispMat, 1);
      this.wisps.push(wisp);
      this.figure.add(wisp);
    }

    // Obsidian belt with gold edges and a rune clasp
    const belt = this._mesh(new THREE.CylinderGeometry(0.171, 0.174, 0.034, 64, 1, true), this._obsidian(), 5);
    belt.position.y = 0.0;
    this.figure.add(belt);
    const beltGold = this._gold(1.5);
    for (const by of [-0.017, 0.017]) {
      const edge = this._mesh(new THREE.TorusGeometry(by < 0 ? 0.175 : 0.172, 0.0032, 6, 72), beltGold, 6);
      edge.rotation.x = Math.PI / 2;
      edge.position.y = by;
      this.figure.add(edge);
    }
    const clasp = this._mesh(new THREE.OctahedronGeometry(0.022, 0), this._gold(2.6), 7);
    clasp.position.set(0, 0.0, 0.178);
    clasp.scale.set(1, 1.35, 0.45);
    this.figure.add(clasp);

    // High obsidian collar / mantle with gold rune band
    const collarProf = [
      [0.205, 0.1], [0.212, 0.14], [0.2, 0.185], [0.158, 0.222], [0.1, 0.245], [0.082, 0.262],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const collarGeo = new THREE.LatheGeometry(collarProf, 48, Math.PI * 0.2, Math.PI * 1.6);
    const collar = this._mesh(collarGeo, this._obsidian(), 6);
    collar.material.side = THREE.DoubleSide;
    this.figure.add(collar);
    const collarBand = this._mesh(
      new THREE.CylinderGeometry(0.207, 0.207, 0.024, 64, 1, true, Math.PI * 0.2, Math.PI * 1.6),
      this._runeBandMaterial(5), 7
    );
    collarBand.position.y = 0.116;
    collarBand.material.side = THREE.DoubleSide;
    this.figure.add(collarBand);
  }

  _buildHead() {
    const head = new THREE.Group();
    head.position.set(0, 0.315, 0.012);
    this.figure.add(head);
    this.head = head;

    const skullMat = this._ghostMaterial({ density: 0.42, tailFade: 0, base: new THREE.Color(0x2f5a55) });
    const skull = this._mesh(new THREE.SphereGeometry(0.068, 32, 24), skullMat, 3);
    skull.scale.set(0.92, 1.08, 0.96);
    head.add(skull);

    // Nose: a long, hooked old man's nose
    const nose = this._mesh(new THREE.ConeGeometry(0.014, 0.05, 12), skullMat, 4);
    nose.position.set(0, -0.004, 0.068);
    nose.rotation.x = Math.PI * 0.58;
    head.add(nose);

    // Glowing emerald eyes deep under the brows
    this.eyeMat = this._mat(new THREE.MeshBasicMaterial({
      color: EMERALD.clone().multiplyScalar(3.5), transparent: true, opacity: 0, depthWrite: false,
    }));
    this._solidMats.push({ mat: this.eyeMat, base: 1.0 });
    for (const sx of [-1, 1]) {
      const eye = this._mesh(new THREE.SphereGeometry(0.0085, 12, 8), this.eyeMat, 8);
      eye.position.set(sx * 0.024, 0.012, 0.058);
      eye.scale.set(1.25, 0.7, 0.6);
      head.add(eye);
      const glint = new THREE.Sprite(this._mat(new THREE.SpriteMaterial({
        map: this._dotTex, color: EMERALD.clone().multiplyScalar(2.2), transparent: true, opacity: 0,
        depthWrite: false, blending: THREE.AdditiveBlending,
      })));
      this._solidMats.push({ mat: glint.material, base: 0.8 });
      this._eyeGlows = this._eyeGlows || [];
      this._eyeGlows.push(glint);
      glint.scale.setScalar(0.045);
      glint.position.set(sx * 0.024, 0.012, 0.064);
      glint.renderOrder = 9;
      head.add(glint);
    }

    // Bushy drooping brows, moustache and the long beard (strand-flow ghost)
    const hairMat = this._ghostMaterial({ strand: 1, density: 0.62, base: BEARD_BASE, rim: BEARD_RIM, tailFade: 0 });
    this.hairMat = hairMat;
    const tube = (pts, r) => this._mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, r, 8, false), hairMat, 6);
    for (const sx of [-1, 1]) {
      head.add(tube([
        new THREE.Vector3(sx * 0.006, 0.03, 0.066),
        new THREE.Vector3(sx * 0.03, 0.036, 0.064),
        new THREE.Vector3(sx * 0.058, 0.026, 0.05),
        new THREE.Vector3(sx * 0.078, 0.004, 0.036),
      ], 0.0085));
      head.add(tube([
        new THREE.Vector3(sx * 0.004, -0.03, 0.074),
        new THREE.Vector3(sx * 0.03, -0.036, 0.07),
        new THREE.Vector3(sx * 0.05, -0.06, 0.058),
        new THREE.Vector3(sx * 0.056, -0.1, 0.05),
      ], 0.008));
    }

    // Beard: a long tapered lathe pulled forward over the chest, split into two locks at the tip
    const beardProf = [
      [0.0, 0.03], [0.055, 0.02], [0.074, -0.03], [0.074, -0.11], [0.064, -0.2],
      [0.048, -0.28], [0.026, -0.36], [0.0, -0.4],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const bGeo = new THREE.LatheGeometry(beardProf, 40);
    const bp = bGeo.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const x = bp.getX(i);
      const y = bp.getY(i);
      let z = bp.getZ(i);
      const t = THREE.MathUtils.clamp(-y / 0.4, 0, 1);
      z = z * 0.5 + 0.055 + t * 0.15;           // flatten and push forward over the chest
      const fork = Math.sign(x) * Math.pow(t, 3) * 0.02;
      const wave = Math.sin(y * 40 + x * 60) * 0.004;
      bp.setXYZ(i, x + fork + wave, y, z);
    }
    bGeo.computeVertexNormals();
    this.beard = this._mesh(bGeo, hairMat, 7);
    this.beard.position.set(0, -0.045, 0.0);
    head.add(this.beard);

    // Long white locks of hair falling behind the shoulders
    for (const sx of [-1, 1]) {
      head.add(tube([
        new THREE.Vector3(sx * 0.06, 0.02, -0.01),
        new THREE.Vector3(sx * 0.082, -0.05, -0.02),
        new THREE.Vector3(sx * 0.1, -0.13, -0.035),
        new THREE.Vector3(sx * 0.115, -0.2, -0.04),
      ], 0.017));
    }
  }

  _buildHat() {
    const hat = new THREE.Group();
    hat.position.set(0, 0.36, 0.005);
    hat.rotation.set(-0.12, 0, 0.1);
    this.figure.add(hat);
    this.hat = hat;

    const obsidian = this._obsidian();
    // Wide, slightly drooping brim
    const brimGeo = new THREE.RingGeometry(0.06, 0.2, 72, 3);
    const bp = brimGeo.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const x = bp.getX(i);
      const y = bp.getY(i);
      const r = Math.hypot(x, y);
      const droop = Math.pow(Math.max(0, r - 0.09) / 0.11, 2) * 0.035;
      const ang = Math.atan2(y, x);
      bp.setXYZ(i, x, y, -droop * (1 + 0.35 * Math.sin(ang * 3)));
    }
    brimGeo.computeVertexNormals();
    const brim = this._mesh(brimGeo, obsidian, 10);
    brim.material.side = THREE.DoubleSide;
    brim.rotation.x = -Math.PI / 2;
    hat.add(brim);

    // Tall crooked cone whose tip bends back and droops
    const coneGeo = new THREE.CylinderGeometry(0.0, 0.088, 0.36, 40, 24, true);
    const cp = coneGeo.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const x = cp.getX(i);
      let y = cp.getY(i);
      let z = cp.getZ(i);
      const t = THREE.MathUtils.clamp((y + 0.18) / 0.36, 0, 1); // 0 base -> 1 tip
      const bend = Math.pow(t, 2.4);
      z -= bend * 0.15;
      y = y - Math.pow(t, 4) * 0.05 + 0.18;
      const crumple = 1 + 0.06 * Math.sin(t * 14) * t;
      cp.setXYZ(i, x * crumple + Math.sin(t * 3.0) * 0.012, y, z * crumple);
    }
    coneGeo.computeVertexNormals();
    const cone = this._mesh(coneGeo, obsidian, 10);
    cone.material.side = THREE.DoubleSide;
    hat.add(cone);

    // Gold rune hatband and a crescent-and-star emblem
    const band = this._mesh(new THREE.CylinderGeometry(0.081, 0.088, 0.026, 56, 1, true), this._runeBandMaterial(3), 11);
    band.position.y = 0.016;
    band.material.side = THREE.DoubleSide;
    hat.add(band);
    const gold = this._gold(2.6);
    const crescent = this._mesh(new THREE.TorusGeometry(0.016, 0.0035, 8, 24, Math.PI * 1.3), gold, 12);
    crescent.position.set(0.0, 0.085, 0.078);
    crescent.rotation.set(-0.25, 0, Math.PI * 0.85);
    hat.add(crescent);
    const star = this._mesh(new THREE.OctahedronGeometry(0.0085, 0), gold, 12);
    star.position.set(0.016, 0.105, 0.072);
    hat.add(star);
    this.hatStar = star;
  }

  _buildArms() {
    const sleeveMat = this._ghostMaterial({ density: 0.34, tailFade: 0, side: THREE.DoubleSide });
    const handMat = this._ghostMaterial({ density: 0.5, tailFade: 0, base: new THREE.Color(0x3c6a63) });
    const goldCuff = this._gold(1.1);
    const makeArm = (shoulder, wrist) => {
      const g = new THREE.Group();
      const dir = new THREE.Vector3().subVectors(wrist, shoulder);
      const len = dir.length();
      const sleeve = this._mesh(new THREE.CylinderGeometry(0.045, 0.068, len, 28, 4, true), sleeveMat, 4);
      sleeve.position.copy(shoulder).addScaledVector(dir, 0.5);
      sleeve.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.clone().normalize());
      g.add(sleeve);
      const cuff = this._mesh(new THREE.TorusGeometry(0.067, 0.0036, 8, 40), goldCuff, 5);
      cuff.position.copy(wrist).addScaledVector(dir.clone().normalize(), -0.006);
      cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize());
      g.add(cuff);
      const hand = this._mesh(new THREE.SphereGeometry(0.03, 16, 12), handMat, 5);
      hand.position.copy(wrist).addScaledVector(dir.clone().normalize(), 0.025);
      hand.scale.set(0.85, 1.15, 0.8);
      g.add(hand);
      return g;
    };
    // Staff arm (viewer's left) and the free, gesturing arm
    this.staffArm = makeArm(new THREE.Vector3(-0.16, 0.18, 0.01), new THREE.Vector3(-0.235, 0.0, 0.05));
    this.figure.add(this.staffArm);
    this.freeArm = new THREE.Group();
    this.freeArm.position.set(0.16, 0.18, 0.01);
    const free = makeArm(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.045, -0.215, 0.05));
    this.freeArm.add(free);
    this.figure.add(this.freeArm);
  }

  _buildStaff() {
    const staff = new THREE.Group();
    staff.position.set(-0.25, 0, 0.055);
    this.figure.add(staff);
    this.staff = staff;

    const shaftCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.012, -0.56, 0.0),
      new THREE.Vector3(-0.006, -0.3, 0.008),
      new THREE.Vector3(0.008, -0.02, -0.004),
      new THREE.Vector3(-0.01, 0.24, 0.006),
      new THREE.Vector3(0.0, 0.44, 0.0),
    ]);
    const shaft = this._mesh(new THREE.TubeGeometry(shaftCurve, 64, 0.0105, 10, false), this._obsidian(), 6);
    staff.add(shaft);
    // Twisting gold filigree spiralling up the shaft
    const spiralPts = [];
    for (let i = 0; i <= 80; i++) {
      const t = i / 80;
      const base = shaftCurve.getPoint(0.55 + t * 0.45);
      const a = t * Math.PI * 7;
      spiralPts.push(new THREE.Vector3(base.x + Math.cos(a) * 0.0125, base.y, base.z + Math.sin(a) * 0.0125));
    }
    staff.add(this._mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spiralPts), 160, 0.0024, 5, false), this._gold(2.0), 7));
    const ringMat = this._gold(1.6);
    for (const t of [0.12, 0.5, 0.97]) {
      const p = shaftCurve.getPoint(t);
      const ring = this._mesh(new THREE.TorusGeometry(0.014, 0.0038, 8, 24), ringMat, 7);
      ring.position.copy(p);
      ring.rotation.x = Math.PI / 2;
      staff.add(ring);
    }

    // Gold claw prongs cradling the crystal
    const top = new THREE.Vector3(0, 0.44, 0);
    const prongMat = this._gold(2.2);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.4;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const pts = [
        new THREE.Vector3(top.x, top.y, top.z),
        new THREE.Vector3(c * 0.03, top.y + 0.03, s * 0.03),
        new THREE.Vector3(c * 0.038, top.y + 0.075, s * 0.038),
        new THREE.Vector3(c * 0.018, top.y + 0.115, s * 0.018),
      ];
      staff.add(this._mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.0035, 6, false), prongMat, 7));
    }

    // Emerald crystal with an inner core and a bloom halo
    this.crystalMat = this._mat(new THREE.MeshStandardMaterial({
      color: 0x0f5c44, metalness: 0.1, roughness: 0.08, emissive: EMERALD.clone(), emissiveIntensity: 2.6,
      transparent: true, opacity: 0, flatShading: true,
    }));
    this._solidMats.push({ mat: this.crystalMat, base: 0.92 });
    this.crystal = this._mesh(new THREE.OctahedronGeometry(0.026, 0), this.crystalMat, 8);
    this.crystal.position.set(0, top.y + 0.07, 0);
    this.crystal.scale.set(1, 1.7, 1);
    staff.add(this.crystal);
    this.crystalGlow = new THREE.Sprite(this._mat(new THREE.SpriteMaterial({
      map: this._dotTex, color: EMERALD.clone().multiplyScalar(1.6), transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.AdditiveBlending,
    })));
    this._solidMats.push({ mat: this.crystalGlow.material, base: 0.9 });
    this.crystalGlow.position.copy(this.crystal.position);
    this.crystalGlow.scale.setScalar(0.22);
    this.crystalGlow.renderOrder = 9;
    staff.add(this.crystalGlow);

    // Orbiting gold rune ring (echoes the gauntlet's wrist band)
    const ringTex = this._tex(this._runeTex.clone());
    ringTex.wrapS = THREE.RepeatWrapping;
    ringTex.repeat.set(2, 1);
    ringTex.needsUpdate = true;
    const orbitMat = this._mat(new THREE.MeshBasicMaterial({
      map: ringTex, color: GOLD.clone().multiplyScalar(2.4), transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
    this._solidMats.push({ mat: orbitMat, base: 1.0 });
    this.runeOrbit = this._mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.02, 64, 1, true), orbitMat, 9);
    this.runeOrbit.position.copy(this.crystal.position);
    this.runeOrbit.rotation.set(0.5, 0, 0.3);
    staff.add(this.runeOrbit);
  }

  _buildMotes() {
    const pos = new Float32Array(MOTE_COUNT * 3);
    const col = new Float32Array(MOTE_COUNT * 3);
    this._moteSeeds = new Float32Array(MOTE_COUNT * 4);
    for (let i = 0; i < MOTE_COUNT; i++) {
      const fromCrystal = i % 3 === 0;
      this._moteSeeds[i * 4] = Math.random();               // phase
      this._moteSeeds[i * 4 + 1] = 0.25 + Math.random() * 0.5; // speed
      this._moteSeeds[i * 4 + 2] = Math.random() * Math.PI * 2; // angle
      this._moteSeeds[i * 4 + 3] = fromCrystal ? 1 : 0;
      const c = fromCrystal ? EMERALD : (i % 2 ? GOLD : SPIRIT_RIM);
      col[i * 3] = c.r * 1.6; col[i * 3 + 1] = c.g * 1.6; col[i * 3 + 2] = c.b * 1.6;
    }
    const geo = this._geo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.moteMat = this._mat(new THREE.PointsMaterial({
      size: 0.022, map: this._dotTex, vertexColors: true, transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
    }));
    this._solidMats.push({ mat: this.moteMat, base: 0.9 });
    this.motes = new THREE.Points(geo, this.moteMat);
    this.motes.frustumCulled = false;
    this.motes.renderOrder = 12;
    this.figure.add(this.motes);
  }

  _buildHalo() {
    this.halo = new THREE.Sprite(this._mat(new THREE.SpriteMaterial({
      map: this._dotTex, color: new THREE.Color(0x1f8a6a), transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.AdditiveBlending,
    })));
    this._solidMats.push({ mat: this.halo.material, base: 0.32 });
    this.halo.scale.set(0.9, 1.35, 1);
    this.halo.position.set(0, 0.05, -0.25);
    this.halo.renderOrder = 1;
    this.figure.add(this.halo);
  }

  // ---------------------------------------------------------------------------
  // Runtime
  // ---------------------------------------------------------------------------
  setReducedMotion(enabled) {
    this._reducedMotion = Boolean(enabled);
  }

  /**
   * Swaps the procedural sculpt for the Meshy "Frostbound Wraith Mage" (public/assets/models/
   * sylva_ghost.glb, normalized by AssetManager to SYLVA_MODEL height with its feet at y = 0).
   * The model is drawn with the same ectoplasm shader (reveal from the wisps, gold seam,
   * fresnel rim, wisp tail) sampling its own painted texture; the halo, motes, eye glints and
   * the crystal glow + orbiting rune ring (moved onto his lantern) stay as living magic.
   */
  setModel(glbRoot) {
    if (!glbRoot || this.model) return;
    const meshes = [];
    glbRoot.traverse((o) => { if (o.isMesh && o.geometry) meshes.push(o); });
    if (meshes.length === 0) return;

    const keep = new Set([this.motes, this.halo, this.staff]);
    for (const child of this.figure.children) {
      if (!keep.has(child)) child.visible = false;
    }
    // Staff: only its glow and orbiting rune ring survive, hung on the model's lantern
    for (const child of this.staff.children) {
      child.visible = child === this.crystalGlow || child === this.runeOrbit;
    }
    this.staff.position.set(
      SYLVA_LANTERN[0] - this.crystal.position.x,
      SYLVA_LANTERN[1] - this.crystal.position.y,
      SYLVA_LANTERN[2] - this.crystal.position.z
    );
    this.crystalGlow.scale.setScalar(0.18);

    const matCache = new Map();
    for (const m of meshes) {
      const src = Array.isArray(m.material) ? m.material[0] : m.material;
      if (!matCache.has(src)) {
        matCache.set(src, this._ghostMaterial({ map: src?.map || null, density: 0.5, side: THREE.DoubleSide }));
      }
      m.material = matCache.get(src);
      m.renderOrder = 3;
      m.frustumCulled = false;
      m.castShadow = false;
      m.receiveShadow = false;
    }
    this.model = glbRoot;
    this.model.position.y = FIGURE_BOTTOM;
    this.figure.add(this.model);

    // Emerald glints in the shadow of the hood
    if (this._eyeGlows) {
      for (let i = 0; i < this._eyeGlows.length; i++) {
        const g = this._eyeGlows[i];
        g.removeFromParent();
        g.position.set((i === 0 ? -1 : 1) * SYLVA_EYES[0], SYLVA_EYES[1], SYLVA_EYES[2]);
        this.figure.add(g);
      }
    }
    this._applyFade(this._fade);
  }

  /** Viewport aspect of the viewmodel camera: keeps SYLVA in the left third of any screen */
  setAspect(aspect) {
    if (Number.isFinite(aspect) && aspect > 0.2) this._aspect = aspect;
  }

  /** Shows him at full strength immediately (trailer shots, previews, tests) */
  showNow() {
    this._present = true;
    this._fade = 1;
    this._applyFade(1);
  }

  /**
   * @param {number} dt seconds
   * @param {boolean} speaking SYLVA's line is playing (or its subtitle is up)
   * @param {number} amplitude 0..1 live voice energy
   */
  update(dt, speaking, amplitude = 0) {
    const d = Math.min(0.1, Math.max(0, Number(dt) || 0));
    this._time += d;

    if (speaking) {
      this._present = true;
      this._linger = 0.9;
    } else if (this._linger > 0) {
      this._linger -= d;
      if (this._linger <= 0) this._present = false;
    }
    const target = this._present ? 1 : 0;
    const rate = target > this._fade ? 1 / 0.85 : 1 / 1.3;
    this._fade += Math.sign(target - this._fade) * Math.min(Math.abs(target - this._fade), rate * d);
    this._amp += ((Number(amplitude) || 0) - this._amp) * Math.min(1, d * 12);

    if (this._fade <= 0.001) {
      if (this.group.visible) this.group.visible = false;
      return;
    }
    this.group.visible = true;
    this._applyFade(this._fade);
    this._animate();
  }

  _applyFade(f) {
    const eased = f * f * (3 - 2 * f);
    for (const m of this._ghostMats) {
      m.uniforms.uOpacity.value = Math.min(1, eased * 1.15);
      m.uniforms.uReveal.value = eased;
    }
    // Solid parts (gold, obsidian, glows) bloom in once the reveal passes them
    for (const { mat, base } of this._solidMats) {
      mat.opacity = base * THREE.MathUtils.clamp((eased - 0.5) / 0.42, 0, 1);
    }
  }

  _animate() {
    const t = this._time;
    const amp = this._amp;
    const motion = this._reducedMotion ? 0.25 : 1;

    // Placement: left third of the viewmodel camera (fov 54, figure at z = -2.3)
    const depth = 2.3;
    const halfH = depth * Math.tan(THREE.MathUtils.degToRad(27));
    const halfW = halfH * this._aspect;
    this.group.position.set(-halfW * 0.64, -0.02 + Math.sin(t * 1.1) * 0.03 * motion, -depth);
    this.group.rotation.set(
      0.04 + Math.sin(t * 0.53) * 0.015 * motion,
      0.38 + Math.sin(t * 0.37) * 0.06 * motion,
      Math.sin(t * 0.71) * 0.028 * motion
    );

    this.group.updateMatrixWorld(true);
    this._figureInverse.copy(this.figure.matrixWorld).invert();
    for (const m of this._ghostMats) {
      m.uniforms.uTime.value = t;
      m.uniforms.uAmp.value = amp;
    }

    // Speech: head nods, beard sways, eyes and crystal flare with the voice
    this.head.rotation.x = Math.sin(t * 2.3) * 0.03 * amp * motion + 0.05;
    this.head.rotation.y = Math.sin(t * 0.8) * 0.05 * motion;
    this.beard.rotation.x = Math.sin(t * 1.4) * 0.03 * motion + amp * 0.05;
    this.beard.scale.set(1, 1 + amp * 0.03, 1);
    this.hat.rotation.z = 0.1 + Math.sin(t * 0.9 + 0.5) * 0.025 * motion;
    this.freeArm.rotation.set(-0.12 - amp * 0.55 * motion, 0, 0.1 + Math.sin(t * 1.3) * 0.05 * motion);
    if (this.model) {
      // The sculpt drifts and leans into his words
      this.model.rotation.set(
        Math.sin(t * 2.3) * 0.025 * amp * motion + amp * 0.03,
        Math.sin(t * 0.8) * 0.05 * motion,
        Math.sin(t * 0.9) * 0.015 * motion
      );
    }

    const eye = 3.0 + amp * 5.0;
    this.eyeMat.color.copy(EMERALD).multiplyScalar(eye);
    for (const g of this._eyeGlows) g.scale.setScalar(0.04 + amp * 0.03);
    this.crystalMat.emissiveIntensity = 2.4 + amp * 4.5 + Math.sin(t * 3.1) * 0.4;
    this.crystalGlow.scale.setScalar(0.2 + amp * 0.14 + Math.sin(t * 2.2) * 0.015);
    this.crystal.rotation.y = t * 0.9;
    this.runeOrbit.rotation.y = t * (0.9 + amp * 2.0);
    this.hatStar.rotation.y = t * 1.6;
    if (this._runeBandMats) {
      for (const m of this._runeBandMats) {
        m.emissiveIntensity = 2.6 + amp * 2.5;
        if (m.emissiveMap) m.emissiveMap.offset.x = t * 0.03;
      }
    }

    // Motes rise from the wisps and spiral off the crystal
    const pos = this.motes.geometry.attributes.position;
    const crystalWorld = this.crystal.position;
    for (let i = 0; i < MOTE_COUNT; i++) {
      const s = this._moteSeeds;
      const life = (s[i * 4] + t * s[i * 4 + 1] * 0.35) % 1;
      const a = s[i * 4 + 2] + t * 0.6;
      if (s[i * 4 + 3] > 0.5) {
        const r = 0.03 + life * 0.08;
        pos.setXYZ(i,
          this.staff.position.x + crystalWorld.x + Math.cos(a) * r,
          crystalWorld.y + life * 0.22,
          this.staff.position.z + crystalWorld.z + Math.sin(a) * r);
      } else {
        const r = 0.08 + 0.12 * (1 - life);
        pos.setXYZ(i, Math.cos(a) * r + Math.sin(t + i) * 0.02, -0.62 + life * 0.9, Math.sin(a) * r * 0.7);
      }
    }
    pos.needsUpdate = true;
  }

  dispose() {
    this.group.removeFromParent();
    for (const g of this._geos) g.dispose();
    for (const m of this._mats) m.dispose();
    for (const t of this._texs) t.dispose();
  }
}
