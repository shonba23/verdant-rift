import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CUSTOM_MODEL_FRAME } from './RiftHand.js';

/**
 * The Rift Warden: the player's own body, forged in the same language as the gauntlet.
 *  - A magician first: tall crooked wizard's hat with a rune band and ember star, a long
 *    open-front robe, bell sleeves, a gold-trimmed mantle, and a staff crowned with a floating
 *    rift crystal. Obsidian plate (breastplate, greaves, sabatons) shows beneath, like the gauntlet.
 *  - A gold arcane sigil on the breastplate around a rift-coloured core gem (palette aware).
 *  - Living magic: a floating rune band orbiting the waist, a rune halo behind the hood,
 *    gold motes spiralling around the body, ember eyes in the shadow of the hood.
 *  - The right hand is the sculpted Meshy gauntlet itself once the GLB has loaded.
 *
 * Two variants share one class:
 *  - 'echo'        full figure, seen only through rifts (layer 1, the portal camera).
 *  - 'firstPerson' headless/armless body under the eye, seen only by the main camera
 *                  (layer 2) when looking down: belt, rune band, tabard, legs walking.
 *
 * Origin is at the feet; the figure faces -Z. Zero allocations per frame.
 */
const GOLD = 0xffc65a;
// Sculpted body (rift_warden.glb) anchors in raw model units (1.9 tall, centred on y = 0)
const BODY_MODEL_HIP_Y = 0.0;
const BODY_MODEL_FP_CUT_Y = 0.5;
const MOTE_COUNT = 34;

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Angular gold glyph strip (wraps horizontally). Transparent-black background. */
function drawRuneStrip(ctx, w, h, color, seed = 1) {
  let s = seed * 9301 + 49297;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, h * 0.06);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Rails
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.12); ctx.lineTo(w, h * 0.12);
  ctx.moveTo(0, h * 0.88); ctx.lineTo(w, h * 0.88);
  ctx.stroke();
  ctx.globalAlpha = 1;
  const cell = h * 0.72;
  const n = Math.floor(w / cell);
  const step = w / n;
  for (let i = 0; i < n; i++) {
    const cx = i * step + step * 0.5;
    const top = h * 0.24;
    const bot = h * 0.76;
    const half = step * 0.26;
    ctx.beginPath();
    ctx.moveTo(cx, top); ctx.lineTo(cx, bot); // stave
    const kind = Math.floor(rnd() * 6);
    if (kind === 0) { ctx.moveTo(cx, top); ctx.lineTo(cx + half, top + (bot - top) * 0.3); }
    if (kind === 1) { ctx.moveTo(cx - half, top); ctx.lineTo(cx + half, bot); }
    if (kind === 2) { ctx.moveTo(cx, (top + bot) / 2); ctx.lineTo(cx + half, top); ctx.moveTo(cx, (top + bot) / 2); ctx.lineTo(cx - half, bot); }
    if (kind === 3) { ctx.moveTo(cx - half, top + 4); ctx.lineTo(cx, (top + bot) / 2); ctx.lineTo(cx - half, bot - 4); }
    if (kind === 4) { ctx.moveTo(cx, top); ctx.lineTo(cx + half, (top + bot) / 2); ctx.lineTo(cx, bot); }
    if (kind === 5) { ctx.moveTo(cx - half, (top + bot) / 2); ctx.lineTo(cx + half, (top + bot) / 2); }
    ctx.stroke();
    if (i % 4 === 2) { // small diamond separators, the rift motif
      ctx.beginPath();
      const dx = cx + step * 0.5;
      ctx.moveTo(dx, h * 0.38); ctx.lineTo(dx + 4, h * 0.5); ctx.lineTo(dx, h * 0.62); ctx.lineTo(dx - 4, h * 0.5); ctx.closePath();
      ctx.stroke();
    }
  }
}

function drawSigil(ctx, size, color) {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);
  const c = size / 2;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = size * 0.022;
  ctx.beginPath(); ctx.arc(c, c, size * 0.44, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = size * 0.012;
  ctx.beginPath(); ctx.arc(c, c, size * 0.37, 0, Math.PI * 2); ctx.stroke();
  // Twelve tick runes between the rings
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * size * 0.38, c + Math.sin(a) * size * 0.38);
    ctx.lineTo(c + Math.cos(a) * size * (i % 3 === 0 ? 0.47 : 0.43), c + Math.sin(a) * size * (i % 3 === 0 ? 0.47 : 0.43));
    ctx.stroke();
  }
  // Rift diamond with spear axis (echoes the gauntlet's dorsal sigil)
  ctx.lineWidth = size * 0.02;
  ctx.beginPath();
  ctx.moveTo(c, size * 0.1); ctx.lineTo(c, size * 0.9);
  ctx.moveTo(c, size * 0.2); ctx.lineTo(c + size * 0.17, c); ctx.lineTo(c, size * 0.8); ctx.lineTo(c - size * 0.17, c); ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c, c, size * 0.1, Math.PI * 0.15, Math.PI * 0.85, true);
  ctx.stroke();
}

function drawSpark(ctx, size) {
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,230,170,0.85)');
  g.addColorStop(1, 'rgba(255,190,80,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
}

function canvasTexture(w, h, draw, srgb = true) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  if (ctx) draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Shared kit (textures + materials) so the echo and first-person body cost one set of programs.
 */
export class RiftWardenKit {
  constructor() {
    this.textures = [];
    this.materials = [];
    const track = (t) => { this.textures.push(t); return t; };
    const mat = (m) => { this.materials.push(m); m.userData.shared = true; return m; };

    this.runeTex = track(canvasTexture(512, 64, (ctx, w, h) => drawRuneStrip(ctx, w, h, '#ffd27a', 3)));
    this.runeTex.wrapS = THREE.RepeatWrapping;
    this.hemTex = track(canvasTexture(512, 256, (ctx, w, h) => {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
      const strip = makeCanvas(w, 40);
      const sctx = strip.getContext('2d');
      if (sctx) { drawRuneStrip(sctx, w, 40, '#ffd27a', 7); ctx.drawImage(strip, 0, h - 46); }
      // Thin vertical seams rising from the hem
      ctx.strokeStyle = 'rgba(255,200,110,0.35)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const x = (i + 0.5) * (w / 8);
        ctx.beginPath(); ctx.moveTo(x, h - 46); ctx.lineTo(x, h - 46 - 30 - (i % 3) * 18); ctx.stroke();
      }
    }));
    this.hemTex.wrapS = THREE.RepeatWrapping;
    this.sigilTex = track(canvasTexture(256, 256, (ctx, w) => drawSigil(ctx, w, '#ffd27a')));
    this.sparkTex = track(canvasTexture(64, 64, (ctx, w) => drawSpark(ctx, w)));
    this.glyphTex = track(canvasTexture(256, 256, (ctx, w) => {
      ctx.clearRect(0, 0, w, w);
      ctx.globalAlpha = 0.9;
      drawSigil(ctx, w, '#ffd27a');
    }));

    const gold = new THREE.Color(GOLD);
    this.obsidian = mat(new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.32, metalness: 0.82 }));
    // Plate with an inlaid gold rune band (rune strip as emissive map along the part's U)
    this.obsidianRunes = mat(new THREE.MeshStandardMaterial({
      color: 0x1a1d22, roughness: 0.32, metalness: 0.82,
      emissive: gold, emissiveMap: this.runeTex, emissiveIntensity: 1.6,
    }));
    this.breastSigil = mat(new THREE.MeshStandardMaterial({
      color: 0x16191e, roughness: 0.3, metalness: 0.85,
      emissive: gold, emissiveMap: this.sigilTex, emissiveIntensity: 2.0,
    }));
    this.leather = mat(new THREE.MeshStandardMaterial({ color: 0x121316, roughness: 0.86, metalness: 0.06 }));
    this.bronze = mat(new THREE.MeshStandardMaterial({ color: 0x8a6a36, roughness: 0.36, metalness: 0.9, emissive: gold, emissiveIntensity: 0.08 }));
    this.cloak = mat(new THREE.MeshStandardMaterial({
      color: 0x0f1a15, roughness: 0.78, metalness: 0.05, side: THREE.DoubleSide,
      emissive: gold, emissiveMap: this.hemTex, emissiveIntensity: 1.4,
    }));
    this.robe = mat(new THREE.MeshStandardMaterial({ color: 0x0f1a15, roughness: 0.8, metalness: 0.04, side: THREE.DoubleSide }));
    this.staffWood = mat(new THREE.MeshStandardMaterial({ color: 0x1b1510, roughness: 0.62, metalness: 0.2 }));
    this.hoodVoid = mat(new THREE.MeshBasicMaterial({ color: 0x020304 }));
    this.ember = mat(new THREE.MeshBasicMaterial({ color: new THREE.Color(GOLD).multiplyScalar(2.6), toneMapped: false }));
    this.core = mat(new THREE.MeshBasicMaterial({ color: new THREE.Color(0x6effc0).multiplyScalar(1.6), toneMapped: false }));
    this.floatingBand = mat(new THREE.MeshBasicMaterial({
      map: this.runeTex, color: new THREE.Color(GOLD).multiplyScalar(1.6),
      transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    }));
    // GLB UVs map only the dorsal plate into 0..1 (everything else sits at -1 and clamps to the
    // sigil's black border), so the sigil texture lights just the back of the hand.
    this.gauntletArmor = mat(new THREE.MeshStandardMaterial({
      color: 0x16191e, roughness: 0.34, metalness: 0.82, emissive: gold, emissiveMap: this.sigilTex, emissiveIntensity: 2.0,
    }));
    this.gauntletRing = mat(new THREE.MeshStandardMaterial({
      color: 0xc99a3c, roughness: 0.26, metalness: 1.0, emissive: gold, emissiveMap: this.runeTex, emissiveIntensity: 1.3,
    }));
  }

  setAccent(hex) {
    this.core.color.setHex(hex).multiplyScalar(1.6);
  }

  dispose() {
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
  }
}

export class RiftWardenAvatar {
  /**
   * @param {RiftWardenKit} kit
   * @param {{ variant?: 'echo'|'firstPerson', layer?: number }} opts
   */
  constructor(kit, opts = {}) {
    this.kit = kit;
    this.variant = opts.variant || 'echo';
    this.firstPerson = this.variant === 'firstPerson';
    this.layer = Number.isInteger(opts.layer) ? opts.layer : (this.firstPerson ? 2 : 1);
    this.geometries = [];
    this.group = new THREE.Group();
    this.group.name = this.firstPerson ? 'RiftWardenFirstPerson' : 'RiftWardenEcho';
    this.body = new THREE.Group(); // bobs/leans; legs hang from it
    this.group.add(this.body);

    this._t = 0;
    this._walk = 0;
    this._lean = 0;
    this._air = 0;
    this._hold = 0;
    this._cloakSwing = 0;

    this._build();
    this._applyLayer();
  }

  _geo(g) { this.geometries.push(g); return g; }

  _mesh(geo, mat, parent, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = false;
    m.receiveShadow = false;
    parent.add(m);
    return m;
  }

  _build() {
    const K = this.kit;
    const fp = this.firstPerson;
    const body = this.body;

    // ---------- Legs (hip pivots) ----------
    this.legs = [];
    const thighGeo = this._geo(new THREE.CylinderGeometry(0.078, 0.064, 0.44, 10));
    thighGeo.translate(0, -0.22, 0);
    const greaveGeo = this._geo(new THREE.CylinderGeometry(0.066, 0.052, 0.4, 10, 1));
    greaveGeo.translate(0, -0.2, 0);
    const greaveBandGeo = this._geo(new THREE.CylinderGeometry(0.069, 0.066, 0.06, 14, 1, true));
    const kneeGeo = this._geo(new THREE.SphereGeometry(0.068, 10, 8));
    const bootGeo = this._geo(new THREE.BoxGeometry(0.12, 0.1, 0.27, 1, 1, 2));
    {
      // Taper the sabaton toe and lift it slightly
      const p = bootGeo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const z = p.getZ(i);
        if (z < -0.05) { p.setX(i, p.getX(i) * 0.7); if (p.getY(i) > 0) p.setY(i, p.getY(i) - 0.025); }
      }
      bootGeo.computeVertexNormals();
    }
    const toeTrimGeo = this._geo(new THREE.BoxGeometry(0.086, 0.012, 0.02));
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.105, 0.94, 0);
      this._mesh(thighGeo, K.leather, hip);
      const knee = new THREE.Group();
      knee.position.set(0, -0.44, 0);
      hip.add(knee);
      const kneeCop = this._mesh(kneeGeo, K.obsidian, knee, 0, 0, -0.03);
      kneeCop.scale.set(1, 0.9, 0.85);
      this._mesh(greaveGeo, K.obsidian, knee);
      this._mesh(greaveBandGeo, K.obsidianRunes, knee, 0, -0.17, 0);
      const ankle = new THREE.Group();
      ankle.position.set(0, -0.40, 0);
      knee.add(ankle);
      this._mesh(bootGeo, K.obsidian, ankle, 0, -0.04, -0.05);
      this._mesh(toeTrimGeo, K.bronze, ankle, 0, -0.01, -0.165);
      body.add(hip);
      this._mergeStatic(knee);
      this.legs.push({ hip, knee, ankle, side });
    }

    // ---------- Pelvis, belt, tabard ----------
    const hipsGeo = this._geo(new THREE.CylinderGeometry(0.19, 0.21, 0.2, 14));
    this._mesh(hipsGeo, K.leather, body, 0, 0.98, 0).scale.set(fp ? 0.9 : 1, 1, fp ? 0.62 : 0.74);
    const beltGeo = this._geo(new THREE.TorusGeometry(0.205, 0.026, 8, 28));
    beltGeo.rotateX(Math.PI / 2);
    this._mesh(beltGeo, K.bronze, body, 0, 1.03, 0).scale.set(1, 1, 0.76);
    const buckleGeo = this._geo(new THREE.CircleGeometry(0.05, 20));
    this._mesh(buckleGeo, K.breastSigil, body, 0, 1.03, -0.162);

    // Tabard panels hang from the belt and swing with the stride
    const tabardGeo = this._geo(new THREE.PlaneGeometry(0.2, 0.5, 1, 4));
    tabardGeo.translate(0, -0.25, 0);
    this.tabardFront = new THREE.Group();
    this.tabardFront.position.set(0, 1.0, -0.165);
    this._mesh(tabardGeo, K.cloak, this.tabardFront).rotation.y = Math.PI; // hem side faces out
    body.add(this.tabardFront);

    // Long open-front wizard's robe from the belt to the ankles (rune hem); the legs stride
    // through the front slit, which is also what you see when you look down.
    const slit = 0.62;
    const robeGeo = this._geo(new THREE.CylinderGeometry(0.215, 0.5, 0.92, 28, 5, true, Math.PI + slit, Math.PI * 2 - slit * 2));
    robeGeo.translate(0, -0.46, 0);
    {
      const p = robeGeo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const z = p.getZ(i);
        const a = Math.atan2(x, z);
        const r = Math.hypot(x, z);
        const fold = 1 + Math.sin(a * 11) * 0.04 * (-p.getY(i) / 0.92);
        p.setX(i, Math.sin(a) * r * fold);
        p.setZ(i, Math.cos(a) * r * fold * 0.86);
      }
      robeGeo.computeVertexNormals();
    }
    this.robePivot = new THREE.Group();
    this.robePivot.position.set(0, 1.03, 0);
    this._mesh(robeGeo, K.cloak, this.robePivot);
    body.add(this.robePivot);

    // Tassets (hip plates)
    const tassetGeo = this._geo(new THREE.CylinderGeometry(0.215, 0.255, 0.16, 16, 1, true, Math.PI * 0.62, Math.PI * 0.76));
    for (const side of [-1, 1]) {
      const t = this._mesh(tassetGeo, K.obsidianRunes, body, 0, 0.91, 0);
      t.scale.set(1, 1, 0.8);
      if (side < 0) t.rotation.y = Math.PI;
    }

    // ---------- Waist rune band: the signature floating magic ----------
    const bandGeo = this._geo(new THREE.CylinderGeometry(0.33, 0.33, 0.045, 48, 1, true));
    this.waistBand = this._mesh(bandGeo, K.floatingBand, body, 0, 1.02, 0);
    this.waistBand.userData.animated = true;
    this.waistBand.rotation.set(0.16, 0, -0.1);

    // ---------- Torso (first person: from the belt down only, so looking down shows legs) ----------
    if (fp) { this._mergeStatic(body); return this._buildMotes(); }
    const absGeo = this._geo(new THREE.CylinderGeometry(0.18, 0.19, 0.22, 14));
    this._mesh(absGeo, K.leather, body, 0, 1.16, 0).scale.set(1, 1, 0.72);
    const chestGeo = this._geo(new THREE.SphereGeometry(0.25, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62));
    this.chest = this._mesh(chestGeo, K.obsidian, body, 0, 1.24, 0);
    this.chest.scale.set(1, 1.05, 0.68);
    this.chest.userData.animated = true;
    const sigilGeo = this._geo(new THREE.CircleGeometry(0.085, 28));
    this.sigil = this._mesh(sigilGeo, K.breastSigil, body, 0, 1.34, -0.186);
    this.sigil.rotation.x = -0.32;
    this.sigil.rotation.y = Math.PI; // CircleGeometry faces +Z: turn it to face forward (-Z)
    const coreGeo = this._geo(new THREE.OctahedronGeometry(0.024, 0));
    this.coreGem = this._mesh(coreGeo, K.core, body, 0, 1.345, -0.2);
    this.coreGem.scale.set(0.75, 1.25, 0.6);
    this.coreGem.userData.animated = true;

    {
      const gorgetGeo = this._geo(new THREE.CylinderGeometry(0.1, 0.15, 0.09, 16));
      this._mesh(gorgetGeo, K.bronze, body, 0, 1.47, 0).scale.set(1, 1, 0.85);

      // ---------- Mantle: a short gold-trimmed capelet over the shoulders ----------
      // Open at the front so the breastplate sigil shows; the rune hem glows along its edge
      const mantleSlit = 0.5;
      const mantleGeo = this._geo(new THREE.CylinderGeometry(0.14, 0.35, 0.24, 24, 2, true, Math.PI + mantleSlit, Math.PI * 2 - mantleSlit * 2));
      const mantle = this._mesh(mantleGeo, K.cloak, body, 0, 1.4, 0.0);
      mantle.scale.set(1, 1, 0.78);
      const claspGeo = this._geo(new THREE.CircleGeometry(0.035, 20));
      const clasp = this._mesh(claspGeo, K.breastSigil, body, 0, 1.47, -0.13);
      clasp.rotation.set(-0.5, Math.PI, 0);

      // ---------- Arms ----------
      this.arms = [];
      const upperGeo = this._geo(new THREE.CylinderGeometry(0.058, 0.05, 0.3, 10));
      upperGeo.translate(0, -0.15, 0);
      const foreGeo = this._geo(new THREE.CylinderGeometry(0.054, 0.042, 0.26, 10));
      foreGeo.translate(0, -0.13, 0);
      const vambraceBandGeo = this._geo(new THREE.CylinderGeometry(0.056, 0.054, 0.05, 14, 1, true));
      const fistGeo = this._geo(new THREE.BoxGeometry(0.075, 0.1, 0.085));
      // Wide bell sleeve hanging from the elbow, rune hem at the cuff
      const sleeveGeo = this._geo(new THREE.CylinderGeometry(0.065, 0.13, 0.27, 16, 1, true));
      sleeveGeo.translate(0, -0.145, 0);
      for (const side of [-1, 1]) {
        const shoulder = new THREE.Group();
        shoulder.position.set(side * 0.27, 1.43, 0);
        this._mesh(upperGeo, K.robe, shoulder);
        const elbow = new THREE.Group();
        elbow.position.set(0, -0.3, 0);
        shoulder.add(elbow);
        this._mesh(foreGeo, K.obsidian, elbow);
        this._mesh(vambraceBandGeo, K.obsidianRunes, elbow, 0, -0.08, 0);
        this._mesh(sleeveGeo, K.cloak, elbow);
        const wrist = new THREE.Group();
        wrist.position.set(0, -0.27, 0);
        elbow.add(wrist);
        const fist = this._mesh(fistGeo, K.obsidian, wrist, 0, -0.05, 0);
        body.add(shoulder);
        this.arms.push({ shoulder, elbow, wrist, fist, side });
      }

      // ---------- Staff in the left hand: obsidian-wood shaft, gold rings, floating rift crystal ----------
      const left = this.arms.find((a) => a.side < 0);
      this.staff = new THREE.Group();
      left.wrist.add(this.staff);
      this.staff.position.set(0, -0.05, -0.02);
      const shaftGeo = this._geo(new THREE.CylinderGeometry(0.017, 0.021, 1.72, 8));
      this._mesh(shaftGeo, K.staffWood, this.staff, 0, 0.1, 0);
      const ringGeo = this._geo(new THREE.CylinderGeometry(0.026, 0.026, 0.035, 12));
      for (const y of [-0.7, 0.0, 0.62, 0.82]) this._mesh(ringGeo, K.bronze, this.staff, 0, y, 0);
      const runeSleeveGeo = this._geo(new THREE.CylinderGeometry(0.024, 0.024, 0.16, 12, 1, true));
      this._mesh(runeSleeveGeo, K.obsidianRunes, this.staff, 0, 0.72, 0);
      // Gold claw cradling the crystal
      const prongGeo = this._geo(new THREE.ConeGeometry(0.012, 0.16, 6));
      prongGeo.translate(0, 0.08, 0);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const pr = this._mesh(prongGeo, K.bronze, this.staff, Math.cos(a) * 0.02, 0.96, Math.sin(a) * 0.02);
        pr.rotation.set(Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45);
      }
      const crystalGeo = this._geo(new THREE.OctahedronGeometry(0.045, 0));
      this.crystal = this._mesh(crystalGeo, K.core, this.staff, 0, 1.12, 0);
      this.crystal.scale.set(0.8, 1.5, 0.8);
      this.crystal.userData.animated = true;
      const crystalRingGeo = this._geo(new THREE.CylinderGeometry(0.085, 0.085, 0.022, 32, 1, true));
      this.crystalRing = this._mesh(crystalRingGeo, K.floatingBand, this.staff, 0, 1.12, 0);
      this.crystalRing.userData.animated = true;
      this._mergeStatic(this.staff);

      // ---------- Hood, ember eyes, rune halo ----------
      const hoodGeo = this._geo(new THREE.SphereGeometry(0.15, 18, 14));
      {
        // Pull a soft peak up and back
        const p = hoodGeo.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const y = p.getY(i);
          const z = p.getZ(i);
          if (y > 0.05) p.setZ(i, z + (y - 0.05) * 0.25);
        }
        hoodGeo.computeVertexNormals();
      }
      this.hood = this._mesh(hoodGeo, K.cloak, body, 0, 1.64, 0.01);
      this.hood.scale.set(1, 1.1, 1.05);
      const faceGeo = this._geo(new THREE.CircleGeometry(0.1, 20));
      const face = this._mesh(faceGeo, K.hoodVoid, body, 0, 1.62, -0.14);
      face.rotation.y = Math.PI;
      face.scale.set(0.95, 1.1, 1);
      // Gold-stitched hood opening
      const hoodRimGeo = this._geo(new THREE.TorusGeometry(0.1, 0.008, 6, 28));
      const hoodRim = this._mesh(hoodRimGeo, K.bronze, body, 0, 1.62, -0.142);
      hoodRim.scale.set(0.98, 1.12, 1);
      const eyeGeo = this._geo(new THREE.SphereGeometry(0.011, 8, 6));
      this.eyes = [];
      for (const side of [-1, 1]) {
        const e = this._mesh(eyeGeo, K.ember, body, side * 0.036, 1.64, -0.145);
        e.scale.set(1.9, 0.9, 0.6);
        e.userData.animated = true;
        this.eyes.push(e);
      }
      // ---------- Wizard hat: wide brim, tall crooked cone, rune band, ember star at the tip ----------
      this.hat = new THREE.Group();
      this.hat.position.set(0, 1.74, 0.015);
      this.hat.rotation.x = 0.08;
      const brimGeo = this._geo(new THREE.CylinderGeometry(0.29, 0.31, 0.014, 32));
      {
        // Brim droops slightly at the edge
        const p = brimGeo.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const r = Math.hypot(p.getX(i), p.getZ(i));
          p.setY(i, p.getY(i) - Math.max(0, r - 0.17) * 0.22);
        }
        brimGeo.computeVertexNormals();
      }
      this._mesh(brimGeo, K.robe, this.hat);
      const brimRimGeo = this._geo(new THREE.TorusGeometry(0.3, 0.007, 6, 40));
      brimRimGeo.rotateX(Math.PI / 2);
      this._mesh(brimRimGeo, K.bronze, this.hat, 0, -0.03, 0);
      const coneH = 0.56;
      const coneGeo = this._geo(new THREE.CylinderGeometry(0.004, 0.155, coneH, 20, 10, true));
      coneGeo.translate(0, coneH / 2, 0);
      {
        // Crook the cone backward toward the tip, with a slight wobble
        const p = coneGeo.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const k = p.getY(i) / coneH;
          p.setZ(i, p.getZ(i) + k * k * 0.24);
          p.setX(i, p.getX(i) + Math.sin(k * 3.2) * 0.02 * k);
          p.setY(i, p.getY(i) - k * k * 0.05);
        }
        coneGeo.computeVertexNormals();
      }
      this._mesh(coneGeo, K.robe, this.hat);
      const hatBandGeo = this._geo(new THREE.CylinderGeometry(0.138, 0.153, 0.05, 28, 1, true));
      this._mesh(hatBandGeo, K.obsidianRunes, this.hat, 0, 0.035, 0);
      const starGeo = this._geo(new THREE.OctahedronGeometry(0.018, 0));
      this.hatStar = this._mesh(starGeo, K.ember, this.hat, 0.006, coneH - 0.05 + 0.005, 0.24);
      this.hatStar.userData.animated = true;
      body.add(this.hat);
      this._mergeStatic(this.hat);

      const haloGeo = this._geo(new THREE.CylinderGeometry(0.21, 0.21, 0.03, 48, 1, true));
      haloGeo.rotateX(Math.PI / 2);
      this.halo = this._mesh(haloGeo, K.floatingBand, body, 0, 1.66, 0.2);
      this.halo.userData.animated = true;

      // ---------- Cloak (back half of an open cone, hem of runes) ----------
      const cloakGeo = this._geo(new THREE.CylinderGeometry(0.25, 0.44, 1.22, 24, 6, true, -Math.PI * 0.6, Math.PI * 1.2));
      cloakGeo.translate(0, -0.61, 0);
      {
        // Ripple folds into the cloth
        const p = cloakGeo.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i);
          const z = p.getZ(i);
          const a = Math.atan2(x, z);
          const r = Math.hypot(x, z);
          const fold = 1 + Math.sin(a * 9) * 0.035 * (-p.getY(i) / 1.22);
          p.setX(i, Math.sin(a) * r * fold);
          p.setZ(i, Math.cos(a) * r * fold);
        }
        cloakGeo.computeVertexNormals();
      }
      this.cloakPivot = new THREE.Group();
      this.cloakPivot.position.set(0, 1.47, 0.02);
      this._mesh(cloakGeo, K.cloak, this.cloakPivot);
      body.add(this.cloakPivot);
    }

    this._mergeStatic(body);
    this._buildMotes();
  }

  _buildMotes() {
    const K = this.kit;
    const fp = this.firstPerson;
    // ---------- Gold motes ----------
    const count = fp ? 14 : MOTE_COUNT;
    this._moteData = [];
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this._moteData.push({
        t: (i * 0.618034) % 1,
        speed: 0.06 + (i % 5) * 0.012,
        angle: (i * 2.39996) % (Math.PI * 2),
        spin: (i % 2 ? 1 : -1) * (0.5 + (i % 4) * 0.15),
        radius: 0.3 + (i % 6) * 0.03,
      });
    }
    const moteGeo = this._geo(new THREE.BufferGeometry());
    this._motePos = new THREE.BufferAttribute(pos, 3);
    this._motePos.setUsage(THREE.DynamicDrawUsage);
    moteGeo.setAttribute('position', this._motePos);
    if (!K.moteMat) {
      K.moteMat = new THREE.PointsMaterial({
        map: K.sparkTex, color: new THREE.Color(GOLD).multiplyScalar(1.8), size: 0.05,
        transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false,
        sizeAttenuation: true, toneMapped: false,
      });
      K.moteMat.userData.shared = true;
      K.materials.push(K.moteMat);
    }
    this.motes = new THREE.Points(moteGeo, K.moteMat);
    this.motes.frustumCulled = false;
    this.group.add(this.motes);
    this._moteCount = count;
  }

  /**
   * Bakes the static Mesh children of `parent` into one mesh per material (fewer draw calls in
   * the main and portal passes). Meshes flagged userData.animated keep their own transform.
   */
  _mergeStatic(parent) {
    const buckets = new Map();
    for (const child of parent.children.slice()) {
      if (!child.isMesh || child.userData.animated || child.children.length) continue;
      if (!buckets.has(child.material)) buckets.set(child.material, []);
      buckets.get(child.material).push(child);
    }
    for (const [material, meshes] of buckets) {
      if (meshes.length < 2) continue;
      const geos = meshes.map((m) => {
        m.updateMatrix();
        const g = m.geometry.clone();
        g.applyMatrix4(m.matrix);
        return g;
      });
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!merged) continue;
      for (const m of meshes) parent.remove(m);
      this._mesh(this._geo(merged), material, parent);
    }
  }

  _applyLayer() {
    const layer = this.layer;
    this.group.traverse((o) => { o.layers.set(layer); });
  }

  /**
   * Swap the right fist for the sculpted Meshy gauntlet (same GLB as the first-person hand).
   * Model frame: fingers along -Z, back of hand +Y, wrist at origin after `CUSTOM_MODEL_FRAME`.
   */
  setGauntletModel(glbRoot) {
    // The sculpted body already wears its own gauntlets
    if (!glbRoot || !this.arms || this._bodyModel) return;
    const right = this.arms.find((a) => a.side > 0);
    if (!right) return;
    const meshes = [];
    glbRoot.traverse((o) => { if (o.isMesh && o.geometry) meshes.push(o); });
    if (meshes.length === 0) return;

    const F = CUSTOM_MODEL_FRAME;
    const axis = new THREE.Vector3().fromArray(F.axis).normalize();
    const dorsal = new THREE.Vector3().fromArray(F.dorsal).normalize();
    const zM = axis.clone().negate();
    const xM = new THREE.Vector3().crossVectors(dorsal, zM).normalize();
    const basis = new THREE.Matrix4().makeBasis(xM, dorsal, zM).transpose();
    const scale = F.scale * 0.5;

    const inner = new THREE.Group();
    inner.quaternion.setFromRotationMatrix(basis);
    inner.scale.setScalar(scale);
    const off = new THREE.Vector3().fromArray(F.wrist).applyMatrix4(basis).multiplyScalar(scale);
    inner.position.set(-off.x, -off.y, -off.z);
    for (const src of meshes) {
      const name = (Array.isArray(src.material) ? src.material[0]?.name : src.material?.name) || '';
      const m = new THREE.Mesh(src.geometry, /ring/i.test(name) ? this.kit.gauntletRing : this.kit.gauntletArmor);
      m.frustumCulled = false;
      inner.add(m);
    }
    // Hang it from the wrist: fingers point down (-Y), back of the hand faces outward (+X)
    const holder = new THREE.Group();
    holder.rotation.set(-Math.PI / 2, 0, 0);
    const outer = new THREE.Group();
    outer.rotation.set(0, -Math.PI / 2, 0);
    holder.add(inner);
    outer.add(holder);
    if (this._gauntlet) right.wrist.remove(this._gauntlet);
    this._gauntlet = outer;
    right.wrist.add(outer);
    right.fist.visible = false;
    this._applyLayer();
  }

  /**
   * Replaces the procedural figure with the sculpted Meshy body (public/assets/models/
   * rift_warden.glb, "Arcane Shadow Sentinel"), normalized by AssetManager to stand on y = 0.
   * The sculpt is a single static mesh, so its stride is done in the vertex shader: everything
   * below the hips swings about the hip line, left and right legs in opposite phase (fed from the
   * same stride phase as the footfalls). The first-person variant discards everything above the
   * belt (and the hands at the sides) so looking down shows the legs and robe, never the inside
   * of the hood. The floating waist rune band, rune halo and gold motes stay.
   */
  setBodyModel(glbRoot) {
    if (!glbRoot || this._bodyModel) return;
    const meshes = [];
    glbRoot.traverse((o) => { if (o.isMesh && o.geometry) meshes.push(o); });
    if (meshes.length === 0) return;

    if (this._gauntlet) {
      this._gauntlet.removeFromParent();
      this._gauntlet = null;
    }
    for (const child of this.body.children) {
      child.visible = child === this.waistBand || child === this.halo;
    }

    this._bodyUniforms = {
      uStride: { value: 0 },
      uHipY: { value: BODY_MODEL_HIP_Y },
      uCutY: { value: this.firstPerson ? BODY_MODEL_FP_CUT_Y : 1e5 },
      uCutHands: { value: this.firstPerson ? 1 : 0 },
    };
    const U = this._bodyUniforms;
    const matCache = new Map();
    for (const m of meshes) {
      const src = Array.isArray(m.material) ? m.material[0] : m.material;
      if (!matCache.has(src)) {
        const hasMap = Boolean(src?.map);
        const mat = new THREE.MeshStandardMaterial({
          map: src?.map || null,
          normalMap: src?.normalMap || null,
          roughnessMap: src?.roughnessMap || null,
          metalnessMap: src?.metalnessMap || null,
          color: src?.map ? 0xffffff : 0x1a1d22,
          roughness: src?.roughnessMap ? 1.0 : 0.5,
          metalness: src?.metalnessMap ? 1.0 : 0.5,
          emissive: new THREE.Color(0x6fd8ff),
          emissiveIntensity: 1.0,
          side: THREE.DoubleSide,
        });
        mat.onBeforeCompile = (shader) => {
          Object.assign(shader.uniforms, U);
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', [
              '#include <common>',
              'uniform float uStride;',
              'uniform float uHipY;',
              'varying vec3 vBodyRaw;',
            ].join('\n'))
            .replace('#include <begin_vertex>', [
              '#include <begin_vertex>',
              'vBodyRaw = position;',
              '{',
              '  float legW = 1.0 - smoothstep(uHipY - 0.26, uHipY + 0.02, position.y);',
              '  float sideW = smoothstep(0.0, 0.07, abs(position.x)) * (1.0 - smoothstep(0.25, 0.31, abs(position.x)));',
              '  float ang = uStride * sign(position.x) * legW * sideW;',
              '  float dy = transformed.y - uHipY;',
              '  float cz = transformed.z;',
              '  transformed.y = uHipY + dy * cos(ang) - cz * sin(ang);',
              '  transformed.z = dy * sin(ang) + cz * cos(ang);',
              '}',
            ].join('\n'));
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', [
              '#include <common>',
              'uniform float uCutY;',
              'uniform float uCutHands;',
              'varying vec3 vBodyRaw;',
            ].join('\n'))
            .replace('#include <clipping_planes_fragment>', [
              '#include <clipping_planes_fragment>',
              'if (vBodyRaw.y > uCutY) discard;',
              'if (uCutHands > 0.5 && abs(vBodyRaw.x) > 0.27 && vBodyRaw.y > -0.2) discard;',
            ].join('\n'))
            // First person looks down into the body cut at the shoulders: its inside is drawn as a
            // flat dark core so it reads solid instead of hollow
            .replace('#include <dithering_fragment>', this.firstPerson
              ? '#include <dithering_fragment>\nif (!gl_FrontFacing) gl_FragColor = vec4(0.022, 0.025, 0.03, 1.0);'
              : '#include <dithering_fragment>')
            .replace('#include <emissivemap_fragment>', !hasMap ? '#include <emissivemap_fragment>' : [
              '#include <emissivemap_fragment>',
              // Painted glowing runes (bright saturated cyan/blue texels) light up for real
              'vec4 bodyTex = texture2D( map, vMapUv );',
              'float bodyGlow = smoothstep( 0.08, 0.35, bodyTex.b - bodyTex.r ) * smoothstep( 0.35, 0.75, bodyTex.b );',
              'totalEmissiveRadiance = emissive * bodyGlow;',
            ].join('\n'));
        };
        mat.customProgramCacheKey = () => (this.firstPerson ? 'riftWardenBodyFP' : 'riftWardenBody');
        this.kit.materials.push(mat);
        matCache.set(src, mat);
      }
      m.material = matCache.get(src);
      m.castShadow = false;
      m.receiveShadow = false;
      m.frustumCulled = false;
    }
    this._bodyMaterials = [...matCache.values()];

    // Sculpt faces +Z; the avatar faces -Z
    const holder = new THREE.Group();
    holder.rotation.y = Math.PI;
    holder.add(glbRoot);
    this._bodyModel = holder;
    this.body.add(holder);
    if (this.motes) this.motes.visible = true;
    this._applyLayer();
  }

  setVisible(v) {
    this.group.visible = Boolean(v);
  }

  /**
   * @param {number} dt
   * @param {{ x:number, y:number, z:number }} pos   feet position (world)
   * @param {number} yaw
   * @param {{ speed?:number, stridePhase?:number, grounded?:boolean, velY?:number, holding?:boolean,
   *           pitch?:number, offsetBack?:number }} s
   */
  update(dt, pos, yaw, s = {}) {
    const d = Math.min(0.05, Math.max(0, dt || 0));
    this._t += d;
    const t = this._t;
    const walkTarget = s.grounded === false ? 0 : Math.min(1, (s.speed || 0) / 7.8);
    this._walk += (walkTarget - this._walk) * Math.min(1, d * 8);
    this._air += ((s.grounded === false ? 1 : 0) - this._air) * Math.min(1, d * 6);
    this._hold += ((s.holding ? 1 : 0) - this._hold) * Math.min(1, d * 6);
    const w = this._walk;
    // Stride phase from the controller: PI per footstep, so a full leg cycle is 2 PI
    const ph = Number.isFinite(s.stridePhase) ? s.stridePhase : t * 4.0;

    this.group.position.set(pos.x, pos.y, pos.z);
    this.group.rotation.y = yaw;
    if (s.offsetBack) {
      this.group.position.x += Math.sin(yaw) * s.offsetBack;
      this.group.position.z += Math.cos(yaw) * s.offsetBack;
    }

    // Body: bob on footfalls, breathe at rest, lean into the run, tuck in the air
    const breathe = Math.sin(t * 1.55) * 0.006 * (1 - w);
    this.body.position.y = (Math.abs(Math.sin(ph)) - 0.5) * 0.04 * w + breathe - this._air * 0.03;
    this.body.rotation.x = -0.08 * w;
    this.body.rotation.z = Math.sin(ph) * 0.025 * w;
    if (this.chest) this.chest.scale.set(1 + breathe * 1.2, 1.05 + breathe * 2.0, 0.68 + breathe * 1.0);

    // Legs: thigh swing + knee bend on the forward-swinging leg; tucked knees in the air
    for (const leg of this.legs) {
      const p = ph + (leg.side > 0 ? 0 : Math.PI);
      const swing = Math.sin(p) * 0.55 * w;
      const lift = Math.max(0, Math.cos(p)) * 0.9 * w;
      // First person: feet sit a touch forward so a glance down finds your boots past the belt
      leg.hip.rotation.x = swing + this._air * 0.35 + (this.firstPerson ? 0.2 : 0);
      leg.knee.rotation.x = -lift - this._air * 0.55;
      leg.ankle.rotation.x = lift * 0.35 - swing * 0.2;
    }
    if (this._bodyUniforms) {
      // Sculpted body: thigh swing about the hip line (right leg = +x in model space)
      this._bodyUniforms.uStride.value = Math.sin(ph) * 0.42 * w * (1 - this._air * 0.6);
      const glow = 0.75 + 0.35 * Math.sin(t * 2.1);
      for (const m of this._bodyMaterials) m.emissiveIntensity = glow;
    }

    // Tabard + cloak trail behind the motion and ripple
    if (this.tabardFront) {
      this.tabardFront.rotation.x = -0.18 * w + Math.sin(ph * 2) * 0.05 * w + Math.sin(t * 1.3) * 0.02 + this._air * 0.3;
      this.robePivot.rotation.x = 0.1 * w + Math.sin(ph * 2 + 1) * 0.03 * w + Math.sin(t * 1.1) * 0.012 - this._air * 0.12;
      this.robePivot.rotation.z = Math.sin(ph) * 0.03 * w;
      const flare = 1 + this._air * 0.12 + w * 0.05;
      this.robePivot.scale.set(flare, 1, flare);
    }
    if (this.cloakPivot) {
      this._cloakSwing += ((0.3 * w + this._air * 0.45) - this._cloakSwing) * Math.min(1, d * 3);
      this.cloakPivot.rotation.x = this._cloakSwing + Math.sin(t * 1.4) * 0.03 + Math.sin(ph * 2) * 0.03 * w;
      this.cloakPivot.rotation.z = Math.sin(t * 0.9) * 0.02;
    }

    // Arms: counter-swing; the gauntlet hand rises to channel when holding a relic
    if (this.arms) {
      for (const arm of this.arms) {
        const p = ph + (arm.side > 0 ? Math.PI : 0);
        const isRight = arm.side > 0;
        const hold = isRight ? this._hold : 0;
        if (!isRight && this.staff) {
          // Staff hand: forearm forward, staff planted upright and striding with the walk
          arm.shoulder.rotation.x = -0.2 + Math.sin(p) * 0.18 * w - this._air * 0.3;
          arm.shoulder.rotation.z = -0.16 + Math.sin(t * 1.55) * 0.01;
          arm.elbow.rotation.x = -0.75;
          this.staff.rotation.x = -(arm.shoulder.rotation.x + arm.elbow.rotation.x) + Math.sin(p) * 0.06 * w;
          this.staff.rotation.z = -arm.shoulder.rotation.z;
          continue;
        }
        arm.shoulder.rotation.x = Math.sin(p) * 0.45 * w * (1 - hold) - hold * 1.25 + this._air * -0.4;
        arm.shoulder.rotation.z = arm.side * (0.12 + this._air * 0.35 + Math.sin(t * 1.55) * 0.015);
        arm.elbow.rotation.x = -0.2 - Math.max(0, Math.sin(p)) * 0.35 * w - hold * 0.5;
      }
    }

    // Living magic
    if (this.waistBand) {
      this.waistBand.rotation.y += d * (0.6 + w * 1.2);
      this.waistBand.rotation.x = 0.16 + Math.sin(t * 0.8) * 0.06;
      this.waistBand.position.y = 1.02 + Math.sin(t * 1.3) * 0.012;
    }
    if (this.crystal) {
      this.crystal.rotation.y += d * 1.3;
      this.crystal.position.y = 1.12 + Math.sin(t * 2.0) * 0.015;
      this.crystalRing.rotation.set(0.5 + Math.sin(t * 0.9) * 0.15, t * 1.8, 0.3);
      this.crystalRing.position.y = this.crystal.position.y;
    }
    if (this.hat) {
      this.hat.rotation.z = Math.sin(t * 1.2) * 0.02 + Math.sin(ph) * 0.03 * w;
      this.hat.rotation.x = 0.08 + this._walk * 0.06 + this._air * 0.1;
      this.hatStar.rotation.y += d * 2.0;
      this.hatStar.scale.setScalar(0.9 + 0.3 * (0.5 + 0.5 * Math.sin(t * 3.1)));
    }
    if (this.halo) {
      this.halo.rotation.z += d * 0.5;
      this.halo.position.y = 1.66 + Math.sin(t * 1.1) * 0.01;
    }
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.1);
    this.kit.breastSigil.emissiveIntensity = 1.6 + pulse * 0.9;
    this.kit.obsidianRunes.emissiveIntensity = 1.3 + pulse * 0.5;
    if (this.coreGem) {
      this.coreGem.rotation.y += d * 1.6;
      this.coreGem.scale.setScalar(1);
      this.coreGem.scale.set(0.75 + pulse * 0.12, 1.25 + pulse * 0.18, 0.6);
    }
    if (this.eyes) {
      const blink = (t % 5.3) < 0.12 ? 0.15 : 1;
      for (const e of this.eyes) e.scale.y = 0.9 * blink;
    }

    // Motes spiral from the boots up past the shoulders
    const arr = this._motePos.array;
    const top = this.firstPerson ? 1.25 : 1.85;
    for (let i = 0; i < this._moteCount; i++) {
      const m = this._moteData[i];
      m.t += d * m.speed * (1 + w * 0.8);
      if (m.t >= 1) m.t -= 1;
      m.angle += d * m.spin;
      const r = m.radius * (0.9 + Math.sin(m.t * Math.PI) * 0.25);
      arr[i * 3] = Math.cos(m.angle) * r;
      arr[i * 3 + 1] = 0.08 + m.t * top;
      arr[i * 3 + 2] = Math.sin(m.angle) * r;
    }
    this._motePos.needsUpdate = true;
    this.motes.position.copy(this.body.position);
  }

  dispose() {
    for (const g of this.geometries) g.dispose();
    this.group.removeFromParent();
  }
}

/**
 * Footfall glyphs: each step leaves a faint gold sigil on the floor that blooms and fades.
 * Pooled, additive, depth-tested; visible in the main view and through rifts.
 */
export class FootfallGlyphs {
  constructor(kit, scene, count = 8) {
    this.pool = [];
    this.geometry = new THREE.PlaneGeometry(0.34, 0.34);
    this.geometry.rotateX(-Math.PI / 2);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: kit.glyphTex, color: new THREE.Color(GOLD).multiplyScalar(1.4), transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      });
      mat.userData.shared = true;
      const m = new THREE.Mesh(this.geometry, mat);
      m.visible = false;
      m.frustumCulled = false;
      m.renderOrder = 2;
      m.layers.enableAll();
      scene.add(m);
      this.pool.push({ mesh: m, age: 0, life: 1.3 });
    }
    this._next = 0;
  }

  spawn(x, y, z, yaw) {
    const g = this.pool[this._next];
    this._next = (this._next + 1) % this.pool.length;
    g.mesh.position.set(x, y + 0.012, z);
    g.mesh.rotation.y = yaw;
    g.age = 0;
    g.mesh.visible = true;
  }

  update(dt) {
    for (const g of this.pool) {
      if (!g.mesh.visible) continue;
      g.age += dt;
      const k = g.age / g.life;
      if (k >= 1) { g.mesh.visible = false; continue; }
      g.mesh.material.opacity = (k < 0.12 ? k / 0.12 : 1 - (k - 0.12) / 0.88) * 0.42;
      g.mesh.scale.setScalar(0.75 + k * 0.45);
      g.mesh.rotation.y += dt * 0.6;
    }
  }

  hideAll() {
    for (const g of this.pool) g.mesh.visible = false;
  }

  dispose() {
    for (const g of this.pool) { g.mesh.removeFromParent(); g.mesh.material.dispose(); }
    this.geometry.dispose();
  }
}
